// atlas-preview.mjs: inlining the built page, and the contract with the vendored builder and viewer.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { inline } from "./atlas-preview.mjs";
import { tempDir } from "./atlas-preview.test-support.mjs";

function buildDir({ diffs = { a: 1 }, source = { "x.ts": "code" } } = {}) {
  const dir = tempDir();
  const data = { history: { diffs: diffs ? "diffs.json" : null, commits: [] }, source: source ? "source.json" : null };
  fs.writeFileSync(path.join(dir, "atlas.html"), `<html><body><script>const DATA=${JSON.stringify(data)}</script><script>/* viewer */</script></body></html>`);
  if (diffs) fs.writeFileSync(path.join(dir, "diffs.json"), JSON.stringify(diffs));
  if (source) fs.writeFileSync(path.join(dir, "source.json"), JSON.stringify(source));
  return dir;
}
const pageData = (dir) => JSON.parse(fs.readFileSync(path.join(dir, "atlas.html"), "utf8").match(/const DATA=(\{.*?\})<\/script>/)[1]);
const decode = (url) => JSON.parse(Buffer.from(url.replace("data:application/json;base64,", ""), "base64").toString());

function editPage(dir, from, to) {
  const page = path.join(dir, "atlas.html");
  fs.writeFileSync(page, fs.readFileSync(page, "utf8").replace(from, to));
}

test("given a built page, when inlined, then diffs and source are embedded as data URLs", () => {
  const dir = buildDir();
  inline(dir);
  const d = pageData(dir);
  assert.deepEqual(decode(d.history.diffs), { a: 1 });
  assert.deepEqual(decode(d.source), { "x.ts": "code" });
  assert.ok(!fs.readFileSync(path.join(dir, "atlas.html"), "utf8").includes('"diffs.json"'));
});

test("given equal strings elsewhere in the data, when inlined, then only the two references are replaced", () => {
  const dir = buildDir();
  editPage(dir, '"commits":[]', '"commits":[{"s":"diffs.json","f":["source.json"]}]');
  inline(dir);
  const d = pageData(dir);
  assert.deepEqual(d.history.commits, [{ s: "diffs.json", f: ["source.json"] }]);
  assert.deepEqual(decode(d.history.diffs), { a: 1 });
  assert.deepEqual(decode(d.source), { "x.ts": "code" });
});

function buildDirWithout(name) {
  const dir = buildDir();
  editPage(dir, `"${name}":"${name}.json"`, `"${name}":null`);
  return dir;
}

test("given diffs.json the page does not reference, when inlined, then it fails", () => {
  const dir = buildDirWithout("diffs");

  assert.throws(() => inline(dir), /does not reference diffs\.json/);
});

test("given source.json the page does not reference, when inlined, then it fails", () => {
  const dir = buildDirWithout("source");

  assert.throws(() => inline(dir), /does not reference source\.json/);
});

test("given a page without diffs or source, when inlined, then they stay absent", () => {
  const dir = buildDir({ diffs: null, source: null });
  inline(dir);
  assert.equal(pageData(dir).history.diffs, null);
});

test("given focusLatest, when inlined twice, then the focus script is added once before </body>", () => {
  const dir = buildDir();
  inline(dir, { focusLatest: true });
  inline(dir, { focusLatest: true });
  const html = fs.readFileSync(path.join(dir, "atlas.html"), "utf8");
  assert.equal(html.split("atlas-preview:focus").length - 1, 1);
  assert.ok(html.indexOf("atlas-preview:focus") < html.indexOf("</body>"));
  assert.ok(html.indexOf("/* viewer */") < html.indexOf("atlas-preview:focus"));
});

const read = (rel) => fs.readFileSync(new URL(rel, import.meta.url), "utf8");
const globRe = (source) => source.match(/^const globRe = .*$/m)?.[0];

test("given the vendored builder, when its glob rule is compared, then drift uses the same one", () => {
  const builder = globRe(read("../../.claude/skills/atlas/build.mjs"));
  assert.ok(builder);
  assert.equal(globRe(read("./atlas-preview.mjs")), builder);
});

test("given the vendored viewer, when read, then it still has what the focus script uses", () => {
  const viewer = read("../../.claude/skills/atlas/viewer.html");

  assert.match(viewer, /function setSpan\(/);
  assert.match(viewer, /function openChanges\(/);
  assert.match(viewer, /id="ticks"/);
});

// A repo whose first commit was made by an author of this name, with one more commit on top.
function repoByAuthor(author) {
  const repo = tempDir();
  const git = (...args) => execFileSync("git", ["-C", repo, ...args], { stdio: "pipe" });
  fs.mkdirSync(path.join(repo, ".atlas"));
  fs.writeFileSync(path.join(repo, ".atlas", "model.json"), JSON.stringify({ name: "t", root: { id: "world", children: [{ id: "all", paths: ["**"] }] } }));
  fs.writeFileSync(path.join(repo, "a.js"), "1\n");
  git("init", "-q");
  git("add", ".");
  git("-c", "user.name=t", "-c", "user.email=t@example.com", "commit", "-qm", "c", `--author=${author} <t@example.com>`);
  git("-c", "user.name=t", "-c", "user.email=t@example.com", "commit", "-qm", "later", "--allow-empty");
  return repo;
}

test("given an author name that forges a log record, when the map is built, then git writes no file", () => {
  const target = path.join(tempDir(), "written");
  const repo = repoByAuthor(`x\x1e--output=${target}\x1fsh\x1fa\x1fd\x1fs`);
  const builder = new URL("../../.claude/skills/atlas/build.mjs", import.meta.url).pathname;

  execFileSync("node", [builder, path.join(repo, ".atlas", "model.json"), "--out", path.join(tempDir(), "atlas.html")], { stdio: "pipe" });

  assert.equal(fs.existsSync(target), false);
});
