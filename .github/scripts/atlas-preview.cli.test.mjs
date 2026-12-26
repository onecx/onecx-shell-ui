// The command line of atlas-preview.mjs, as the Atlas Preview workflow calls it.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("./atlas-preview.mjs", import.meta.url));
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "atlas-preview-cli-"));
after(() => fs.rmSync(dir, { recursive: true, force: true }));
const file = (name, content) => {
  fs.writeFileSync(path.join(dir, name), content);
  return path.join(dir, name);
};
const run = (...args) => spawnSync(process.execPath, [script, ...args], { encoding: "utf8" });

const model = file("model.json", JSON.stringify({ root: { id: "w", children: [{ id: "legacy", paths: ["old/**"] }] } }));
file("index.json", JSON.stringify({ "new.ts": "other" }));
const changed = file("changed.txt", "A\0new.ts\0D\0old/a.ts\0");

test("given a page, when inline runs with --focus-latest, then the page gets the focus script", () => {
  const page = file("atlas.html", "<body></body>");

  const result = run("inline", dir, "--focus-latest");

  assert.equal(result.status, 0);
  assert.match(fs.readFileSync(page, "utf8"), /atlas-preview:focus/);
});

test("given changed files, when drift runs, then it prints the drift as JSON", () => {
  const result = run("drift", dir, "--model", model, "--changed", changed);

  assert.equal(result.stdout, '{"other":["new.ts"],"emptyGroups":["legacy"]}\n');
});

test("given changes outside the pull request, when drift runs with --within, then they are ignored", () => {
  const within = file("within.txt", "A\0new.ts\0");

  const result = run("drift", dir, "--model", model, "--changed", changed, "--within", within);

  assert.equal(result.stdout, '{"other":["new.ts"],"emptyGroups":[]}\n');
});

test("given a drift file, when comment runs, then it prints the comment", () => {
  const drift = file("drift.json", '{"other":["new.ts"],"emptyGroups":[]}');

  const result = run("comment", "--drift", drift, "--artifact-url", "https://x/1", "--artifact", "atlas-pr-7", "--sha", "0123456789");

  assert.match(result.stdout, /`0123456`: \*\*\[download atlas-pr-7\]\(https:\/\/x\/1\)[\s\S]*1 new file in Other/);
});

test("given a failed drift check, when comment runs, then no drift file is needed", () => {
  const result = run("comment", "--drift-failed", "https://run/2", "--artifact-url", "u", "--sha", "abcdef1");

  assert.match(result.stdout, /drift check failed.*https:\/\/run\/2/s);
});

test("given a failed build, when comment runs, then it links the run", () => {
  const result = run("comment", "--failed", "https://run/1");

  assert.match(result.stdout, /could not be built.*https:\/\/run\/1/s);
});

test("given a good model, when check-model runs, then it passes silently", () => {
  const result = run("check-model", model);

  assert.deepEqual([result.status, result.stderr], [0, ""]);
});

test("given a model that points elsewhere, when check-model runs, then it reports an error", () => {
  const bad = file("bad.json", '{"repo":"~","root":{"id":"w"}}');

  const result = run("check-model", bad);

  assert.deepEqual([result.status, result.stderr], [1, '::error::model.repo must be absent or ".." (got "~")\n']);
});

test("given a missing model, when check-model runs, then it reports an error", () => {
  const result = run("check-model", path.join(dir, "none.json"));

  assert.equal(result.status, 1);
  assert.match(result.stderr, /^::error::ENOENT/);
});

test("given a long drift, when dispatch-context runs with --max-chars, then it is cut", () => {
  const drift = file("long.json", JSON.stringify({ other: ["a".repeat(100)], emptyGroups: [] }));

  const result = run("dispatch-context", drift, "--max-chars", "80");

  assert.equal(result.stdout, '{"other":[],"emptyGroups":[],"truncated":true}');
});

test("given an unknown command, when run, then it prints the usage and exits 2", () => {
  const result = run("toString");

  assert.equal(result.status, 2);
  assert.match(result.stderr, /^usage: atlas-preview\.mjs/);
});
