import { test, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { inline, newPaths, drift, comment, checkModel, dispatchContext, isOther, readModel, MARKER } from "./atlas-preview.mjs";

const tempDirs = [];
after(() => { for (const dir of tempDirs) fs.rmSync(dir, { recursive: true, force: true }); });
function tempDir() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "atlas-preview-"));
  tempDirs.push(dir);
  return dir;
}

function buildDir({ diffs = { a: 1 }, source = { "x.ts": "code" } } = {}) {
  const dir = tempDir();
  const data = { history: { diffs: diffs ? "diffs.json" : null, commits: [] }, source: source ? "source.json" : null };
  fs.writeFileSync(path.join(dir, "atlas.html"), `<html><body><script>const DATA=${JSON.stringify(data)}</script><script>/* viewer */</script></body></html>`);
  if (diffs) fs.writeFileSync(path.join(dir, "diffs.json"), JSON.stringify(diffs));
  if (source) fs.writeFileSync(path.join(dir, "source.json"), JSON.stringify(source));
  return dir;
}
// `git diff --name-status -z` output: every field ends with NUL.
const z = (...fields) => fields.map((f) => `${f}\0`).join("");
const pageData = (dir) => JSON.parse(fs.readFileSync(path.join(dir, "atlas.html"), "utf8").match(/const DATA=(\{.*?\})<\/script>/)[1]);
const decode = (url) => JSON.parse(Buffer.from(url.replace("data:application/json;base64,", ""), "base64").toString());

test("inline embeds diffs and source as data URLs", () => {
  const dir = buildDir();
  inline(dir);
  const d = pageData(dir);
  assert.deepEqual(decode(d.history.diffs), { a: 1 });
  assert.deepEqual(decode(d.source), { "x.ts": "code" });
  assert.ok(!fs.readFileSync(path.join(dir, "atlas.html"), "utf8").includes('"diffs.json"'));
});

test("inline replaces only the diffs and source references, not other equal strings", () => {
  const dir = buildDir();
  const page = path.join(dir, "atlas.html");
  fs.writeFileSync(page, fs.readFileSync(page, "utf8").replace('"commits":[]', '"commits":[{"s":"diffs.json","f":["source.json"]}]'));
  inline(dir);
  const d = pageData(dir);
  assert.deepEqual(d.history.commits, [{ s: "diffs.json", f: ["source.json"] }]);
  assert.deepEqual(decode(d.history.diffs), { a: 1 });
  assert.deepEqual(decode(d.source), { "x.ts": "code" });
});

for (const name of ["diffs", "source"]) {
  test(`inline fails when ${name}.json exists but the page does not reference it`, () => {
    const dir = buildDir();
    const page = path.join(dir, "atlas.html");
    fs.writeFileSync(page, fs.readFileSync(page, "utf8").replace(`"${name}":"${name}.json"`, `"${name}":null`));
    assert.throws(() => inline(dir), new RegExp(`does not reference ${name}\\.json`));
  });
}

test("inline leaves a page without diffs or source alone", () => {
  const dir = buildDir({ diffs: null, source: null });
  inline(dir);
  assert.equal(pageData(dir).history.diffs, null);
});

test("focus-latest injects the focus script once, before </body>", () => {
  const dir = buildDir();
  inline(dir, { focusLatest: true });
  inline(dir, { focusLatest: true });
  const html = fs.readFileSync(path.join(dir, "atlas.html"), "utf8");
  assert.equal(html.split("atlas-preview:focus").length - 1, 1);
  assert.ok(html.indexOf("atlas-preview:focus") < html.indexOf("</body>"));
  assert.ok(html.indexOf("/* viewer */") < html.indexOf("atlas-preview:focus"));
});

test("newPaths keeps added, renamed-to and copied-to paths only", () => {
  const ns = z("A", "new.ts", "M", "changed.ts", "D", "gone.ts", "R087", "old.ts", "moved.ts", "C100", "src.ts", "copy.ts");
  assert.deepEqual(newPaths(ns), ["new.ts", "moved.ts", "copy.ts"]);
});

test("newPaths reads paths git would quote, as git diff -z prints them", () => {
  const dir = tempDir();
  const git = (...args) => execFileSync("git", ["-C", dir, ...args], { encoding: "utf8", env: { PATH: process.env.PATH, HOME: dir } });
  const names = ['say "hi".ts', "tab\there.ts", "umlaut-\u00e4.ts"];
  git("init", "-q");
  for (const name of names) fs.writeFileSync(path.join(dir, name), name);
  git("add", "-A");
  assert.deepEqual(newPaths(git("diff", "--cached", "--name-status", "-z")).sort(), [...names].sort());
});

const model = { root: { id: "world", children: [
  { id: "app", children: [
    { id: "core", paths: ["src/core/**"] },
    { id: "legacy", paths: ["src/legacy/**"] },
    { id: "other-app", paths: ["src/**"] },
  ] },
] } };

test("drift lists new files that landed in Other and groups the change emptied", () => {
  const index = { "src/core/a.ts": "core", "src/new/b.ts": "other-app", "src/new/c.ts": "other-app" };
  const nameStatus = z("A", "src/new/b.ts", "M", "src/new/c.ts", "A", "src/core/a.ts", "D", "src/legacy/l.ts");
  assert.deepEqual(drift({ index, model, nameStatus }), { other: ["src/new/b.ts"], emptyGroups: ["legacy"] });
});

test("drift does not report a group that was already empty and that the change did not touch", () => {
  const index = { "src/core/a.ts": "core", "src/new/b.ts": "other-app" };
  const nameStatus = z("A", "src/new/b.ts", "D", "src/core/old.ts");
  assert.deepEqual(drift({ index, model, nameStatus }), { other: ["src/new/b.ts"], emptyGroups: [] });
});

test("drift reports a group whose files were renamed away from its glob", () => {
  const index = { "src/core/a.ts": "core", "src/new/l.ts": "other-app" };
  const nameStatus = z("R100", "src/legacy/l.ts", "src/new/l.ts");
  assert.deepEqual(drift({ index, model, nameStatus }), { other: ["src/new/l.ts"], emptyGroups: ["legacy"] });
});

test("drift ignores changed paths the pull request itself did not change", () => {
  const index = { "src/core/a.ts": "core", "src/new/b.ts": "other-app", "src/new/main.ts": "other-app" };
  const nameStatus = z("A", "src/new/b.ts", "A", "src/new/main.ts", "D", "src/legacy/l.ts");
  const within = z("A", "src/new/b.ts", "M", "src/core/a.ts");
  assert.deepEqual(drift({ index, model, nameStatus, within }), { other: ["src/new/b.ts"], emptyGroups: [] });
});

test("isOther matches other and other-* ids only", () => {
  assert.ok(isOther("other"));
  assert.ok(isOther("other-app"));
  assert.ok(!isOther("otherwise-x"));
});

test("dispatchContext leaves a small drift unchanged", () => {
  const d = { other: ["src/new/b.ts"], emptyGroups: ["legacy"] };
  assert.deepEqual(JSON.parse(dispatchContext(d, 4000)), d);
});

test("dispatchContext cuts a long drift to the cap and marks it truncated", () => {
  const d = { other: Array.from({ length: 500 }, (_, i) => `src/some/long/folder/file-${i}.ts`), emptyGroups: ["legacy", "core"] };
  const s = dispatchContext(d, 4000);
  assert.ok(s.length <= 4000, `${s.length} > 4000`);
  const out = JSON.parse(s);
  assert.equal(out.truncated, true);
  assert.ok(out.other.length > 0 && out.other.length < 500);
  assert.deepEqual(out.other, d.other.slice(0, out.other.length));
  assert.deepEqual(out.emptyGroups, ["legacy", "core"]);
});

test("dispatchContext drops emptyGroups after all other paths", () => {
  const d = { other: ["a.ts"], emptyGroups: Array.from({ length: 50 }, (_, i) => `group-${i}`) };
  const s = dispatchContext(d, 200);
  assert.ok(s.length <= 200, `${s.length} > 200`);
  const out = JSON.parse(s);
  assert.deepEqual(out.other, []);
  assert.equal(out.truncated, true);
  assert.deepEqual(out.emptyGroups, d.emptyGroups.slice(0, out.emptyGroups.length));
});

test("drift ignores an empty Other group", () => {
  const index = { "src/core/a.ts": "core", "src/legacy/l.ts": "legacy" };
  assert.deepEqual(drift({ index, model, nameStatus: "" }), { other: [], emptyGroups: [] });
});

test("comment links the artifact and lists drift", () => {
  const body = comment({ drift: { other: ["src/new/b.ts"], emptyGroups: ["legacy"] }, artifactUrl: "https://x/artifacts/1", artifact: "atlas-pr-7", sha: "0123456789abcdef" });
  assert.ok(body.startsWith(MARKER));
  assert.match(body, /\[download atlas-pr-7\]\(https:\/\/x\/artifacts\/1\)/);
  assert.match(body, /`0123456`/);
  assert.match(body, /1 new file in Other/);
  assert.match(body, /- <code>src\/new\/b&#46;ts<\/code>/);
  assert.match(body, /- <code>legacy<\/code>/);
});

test("comment escapes list items so a file name cannot break out of them", () => {
  const body = comment({ drift: { other: ["src/a`b<img>&.ts"], emptyGroups: [] }, artifactUrl: "u", sha: "abcdef1" });
  assert.match(body, /- <code>src\/a&#96;b&lt;img&gt;&amp;&#46;ts<\/code>/);
  assert.doesNotMatch(body, /<img>/);
});

const listItem = (name) => comment({ drift: { other: [name], emptyGroups: [] }, artifactUrl: "u", sha: "abcdef1" }).split("\n").find((l) => l.startsWith("- "));

test("comment renders a markdown link in a file name as text", () => {
  assert.equal(listItem("![x](https://e.example/p)"), "- <code>&#33;&#91;x&#93;&#40;https&#58;//e&#46;example/p&#41;</code>");
});

test("comment keeps underscores and other emphasis characters of a file name", () => {
  assert.equal(listItem("__init__*~|\\$.py"), "- <code>&#95;&#95;init&#95;&#95;&#42;&#126;&#124;&#92;&#36;&#46;py</code>");
});

test("comment keeps a file name with a line break in its list item", () => {
  assert.equal(listItem("a\n# b"), "- <code>a&#10;# b</code>");
});

test("comment links the artifact and the run when only the drift check failed", () => {
  const body = comment({ artifactUrl: "https://x/artifacts/1", sha: "0123456789", driftFailed: "https://run/2" });
  assert.match(body, /\[download atlas preview\]\(https:\/\/x\/artifacts\/1\)/);
  assert.match(body, /drift check failed.*https:\/\/run\/2/s);
  assert.doesNotMatch(body, /could not be built|in Other/);
});

test("comment without drift has no drift sections", () => {
  const body = comment({ drift: { other: [], emptyGroups: [] }, artifactUrl: "u", sha: "abcdef1" });
  assert.doesNotMatch(body, /Other|no longer/);
});

test("comment caps long drift lists", () => {
  const other = Array.from({ length: 25 }, (_, i) => `f${i}.ts`);
  const body = comment({ drift: { other, emptyGroups: [] }, artifactUrl: "u", sha: "abcdef1" });
  assert.match(body, /… and 5 more/);
});

test("failed comment links the run", () => {
  const body = comment({ failed: "https://run/1" });
  assert.ok(body.startsWith(MARKER));
  assert.match(body, /could not be built.*https:\/\/run\/1/s);
});

const root = { id: "world", children: [] };

test("checkModel accepts a model without repo", () => {
  assert.deepEqual(checkModel({ root }), []);
});

test("checkModel accepts repo \"..\"", () => {
  assert.deepEqual(checkModel({ repo: "..", root }), []);
});

test("checkModel rejects a repo under the home folder", () => {
  assert.deepEqual(checkModel({ repo: "~", root }), ['model.repo must be absent or ".." (got "~")']);
});

test("checkModel rejects a repo outside the checkout", () => {
  assert.deepEqual(checkModel({ repo: "../..", root }), ['model.repo must be absent or ".." (got "../..")']);
});

test("checkModel rejects a model without root.id", () => {
  assert.deepEqual(checkModel({ root: { children: [] } }), ["model.root.id is missing"]);
});

test("checkModel accepts a plain model name", () => {
  assert.deepEqual(checkModel({ name: "OneCX AI Workflows", root }), []);
});

test("checkModel rejects a model name with markup", () => {
  assert.deepEqual(checkModel({ name: "x</title><script>alert(1)</script>", root }), ["model.name must be plain text without <, > or &"]);
});

test("checkModel rejects a model name that is not a string", () => {
  assert.deepEqual(checkModel({ name: { toString: null }, root }), ["model.name must be plain text without <, > or &"]);
});

const read = (rel) => fs.readFileSync(new URL(rel, import.meta.url), "utf8");

test("drift matches group paths with the same glob rules as the vendored builder", () => {
  const globRe = (source) => source.match(/^const globRe = .*$/m)?.[0];
  const builder = globRe(read("../../.claude/skills/atlas/build.mjs"));
  assert.ok(builder);
  assert.equal(globRe(read("./atlas-preview.mjs")), builder);
});

test("the vendored viewer still has what the focus script uses", () => {
  const viewer = read("../../.claude/skills/atlas/viewer.html");
  for (const anchor of ["function setSpan(", "function openChanges(", 'id="ticks"']) assert.ok(viewer.includes(anchor), anchor);
});

test("given a model that is a link, when read, then it is refused", () => {
  const dir = tempDir();
  fs.writeFileSync(path.join(dir, "secret"), "{}");
  fs.symlinkSync(path.join(dir, "secret"), path.join(dir, "model.json"));

  assert.throws(() => readModel(path.join(dir, "model.json")), /not a link/);
});

test("given a model folder that is a link, when read, then it is refused", () => {
  const dir = tempDir();
  fs.mkdirSync(path.join(dir, "real"));
  fs.writeFileSync(path.join(dir, "real", "model.json"), "{}");
  fs.symlinkSync(path.join(dir, "real"), path.join(dir, ".atlas"));

  assert.throws(() => readModel(path.join(dir, ".atlas", "model.json")), /not a link/);
});

test("given a model that is not JSON, when read, then the error does not quote it", () => {
  const file = path.join(tempDir(), "model.json");
  fs.writeFileSync(file, "TOKEN=abc");

  assert.throws(() => readModel(file), { message: "the model is not valid JSON" });
});

test("given an author name that forges a log record, when the map is built, then git writes no file", () => {
  const repo = tempDir();
  const target = path.join(tempDir(), "written");
  const git = (...args) => execFileSync("git", ["-C", repo, ...args], { stdio: "pipe" });
  fs.mkdirSync(path.join(repo, ".atlas"));
  fs.writeFileSync(path.join(repo, ".atlas", "model.json"), JSON.stringify({ name: "t", root: { id: "world", children: [{ id: "all", paths: ["**"] }] } }));
  fs.writeFileSync(path.join(repo, "a.js"), "1\n");
  git("init", "-q");
  git("add", ".");
  const forged = `x\x1e--output=${target}\x1fsh\x1fa\x1fd\x1fs`;
  git("-c", "user.name=t", "-c", "user.email=t@example.com", "commit", "-qm", "c", `--author=${forged} <t@example.com>`);
  git("-c", "user.name=t", "-c", "user.email=t@example.com", "commit", "-qm", "later", "--allow-empty");
  const builder = new URL("../../.claude/skills/atlas/build.mjs", import.meta.url).pathname;

  execFileSync("node", [builder, path.join(repo, ".atlas", "model.json"), "--out", path.join(tempDir(), "atlas.html")], { stdio: "pipe" });

  assert.equal(fs.existsSync(target), false);
});
