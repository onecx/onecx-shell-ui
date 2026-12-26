// atlas-preview.mjs: reading name status output, model drift and the dispatch context.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { newPaths, drift, dispatchContext, isOther } from "./atlas-preview.mjs";
import { tempDir } from "./atlas-preview.test-support.mjs";

// `git diff --name-status -z` output: every field ends with NUL.
const z = (...fields) => fields.map((f) => `${f}\0`).join("");

test("given a name status, when new paths are read, then only added, renamed-to and copied-to paths are kept", () => {
  const ns = z("A", "new.ts", "M", "changed.ts", "D", "gone.ts", "R087", "old.ts", "moved.ts", "C100", "src.ts", "copy.ts");
  assert.deepEqual(newPaths(ns), ["new.ts", "moved.ts", "copy.ts"]);
});

// The name status git prints for newly staged files of these names.
function stagedNameStatus(names) {
  const dir = tempDir();
  const git = (...args) => execFileSync("git", ["-C", dir, ...args], { encoding: "utf8", env: { PATH: process.env.PATH, HOME: dir } });
  git("init", "-q");
  names.forEach((name) => fs.writeFileSync(path.join(dir, name), name));
  git("add", "-A");
  return git("diff", "--cached", "--name-status", "-z");
}

test("given paths git would quote, when read from git diff -z, then they are unchanged", () => {
  const names = ['say "hi".ts', "tab\there.ts", "umlaut-\u00e4.ts"];
  const nameStatus = stagedNameStatus(names);

  assert.deepEqual(newPaths(nameStatus).sort(), [...names].sort());
});

const model = { root: { id: "world", children: [
  { id: "app", children: [
    { id: "core", paths: ["src/core/**"] },
    { id: "legacy", paths: ["src/legacy/**"] },
    { id: "other-app", paths: ["src/**"] },
  ] },
] } };

test("given new files in Other and an emptied group, when drift is computed, then both are listed", () => {
  const index = { "src/core/a.ts": "core", "src/new/b.ts": "other-app", "src/new/c.ts": "other-app" };
  const nameStatus = z("A", "src/new/b.ts", "M", "src/new/c.ts", "A", "src/core/a.ts", "D", "src/legacy/l.ts");
  assert.deepEqual(drift({ index, model, nameStatus }), { other: ["src/new/b.ts"], emptyGroups: ["legacy"] });
});

test("given a group that was already empty, when the change does not touch it, then it is not reported", () => {
  const index = { "src/core/a.ts": "core", "src/new/b.ts": "other-app" };
  const nameStatus = z("A", "src/new/b.ts", "D", "src/core/old.ts");
  assert.deepEqual(drift({ index, model, nameStatus }), { other: ["src/new/b.ts"], emptyGroups: [] });
});

test("given files renamed away from a group's glob, when drift is computed, then the group is reported", () => {
  const index = { "src/core/a.ts": "core", "src/new/l.ts": "other-app" };
  const nameStatus = z("R100", "src/legacy/l.ts", "src/new/l.ts");
  assert.deepEqual(drift({ index, model, nameStatus }), { other: ["src/new/l.ts"], emptyGroups: ["legacy"] });
});

test("given changes the pull request did not make, when drift is computed within its own, then they are ignored", () => {
  const index = { "src/core/a.ts": "core", "src/new/b.ts": "other-app", "src/new/main.ts": "other-app" };
  const nameStatus = z("A", "src/new/b.ts", "A", "src/new/main.ts", "D", "src/legacy/l.ts");
  const within = z("A", "src/new/b.ts", "M", "src/core/a.ts");
  assert.deepEqual(drift({ index, model, nameStatus, within }), { other: ["src/new/b.ts"], emptyGroups: [] });
});

test("given group ids, when checked, then only other and other-* are Other", () => {
  assert.ok(isOther("other"));
  assert.ok(isOther("other-app"));
  assert.ok(!isOther("otherwise-x"));
});

test("given a small drift, when turned into dispatch context, then it is unchanged", () => {
  const d = { other: ["src/new/b.ts"], emptyGroups: ["legacy"] };
  assert.deepEqual(JSON.parse(dispatchContext(d, 4000)), d);
});

test("given a long drift, when turned into dispatch context, then it is cut to the cap and marked truncated", () => {
  const d = { other: Array.from({ length: 500 }, (_, i) => `src/some/long/folder/file-${i}.ts`), emptyGroups: ["legacy", "core"] };
  const s = dispatchContext(d, 4000);
  assert.ok(s.length <= 4000, `${s.length} > 4000`);
  const out = JSON.parse(s);
  assert.equal(out.truncated, true);
  assert.ok(out.other.length > 0 && out.other.length < 500);
  assert.deepEqual(out.other, d.other.slice(0, out.other.length));
  assert.deepEqual(out.emptyGroups, ["legacy", "core"]);
});

test("given many empty groups, when over the cap, then all Other paths are dropped before groups", () => {
  const d = { other: ["a.ts"], emptyGroups: Array.from({ length: 50 }, (_, i) => `group-${i}`) };
  const s = dispatchContext(d, 200);
  assert.ok(s.length <= 200, `${s.length} > 200`);
  const out = JSON.parse(s);
  assert.deepEqual(out.other, []);
  assert.equal(out.truncated, true);
  assert.deepEqual(out.emptyGroups, d.emptyGroups.slice(0, out.emptyGroups.length));
});

test("given an Other group without files, when nothing changed, then drift is empty", () => {
  const index = { "src/core/a.ts": "core", "src/legacy/l.ts": "legacy" };
  assert.deepEqual(drift({ index, model, nameStatus: "" }), { other: [], emptyGroups: [] });
});
