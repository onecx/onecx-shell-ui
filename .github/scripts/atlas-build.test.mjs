// Characterisation of the Atlas builder (.claude/skills/atlas): what a built map holds for a small repo.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const builder = fileURLToPath(new URL("../../.claude/skills/atlas/build.mjs", import.meta.url));
const FILES = {
  "web/a.ts": "import { b } from './b.js';\nimport { u } from '@lib/u';\n// Reads users.\nconst sql = 'SELECT * FROM users';\nconst token = 'abcdefgh1234';\n",
  "web/b.ts": "/** Second module of the web group. */\nexport const b = 1;\n",
  "web/lib/u.ts": "export const u = 1;\n",
  "tsconfig.json": '{ "compilerOptions": { "paths": { "@lib/*": ["web/lib/*"] } } }',
  "java/A.java": "package p;\nimport p.B;\nclass A {}\n",
  "java/B.java": "package p;\nclass B {}\n",
  "py/app/main.py": "from py.app import util\n",
  "py/app/util.py": "x = 1\n",
  "rust/Cargo.toml": '[package]\nname = "r"\n',
  "rust/src/lib.rs": "mod a;\nmod b;\n",
  "rust/src/a.rs": "use crate::b::{self, c};\n",
  "rust/src/b.rs": "pub fn c() {}\n",
  "c/m.cpp": '#include "m.h"\n',
  "c/m.h": "#pragma once\n",
  "go/go.mod": "module example.com/m\n",
  "go/main.go": 'package main\nimport "example.com/m/util"\nfunc main() { util.Do() }\n',
  "go/util/do.go": "package util\nfunc Do() {}\n",
  "db/schema.sql": "CREATE TABLE users (id int PRIMARY KEY);\nCREATE TABLE posts (id int, author int REFERENCES users(id));\n",
};
const MODEL = {
  name: "t",
  root: { id: "world", children: [{ id: "code", paths: ["web/**", "java/**", "py/**", "rust/**", "c/**", "go/**"] }, { id: "db", kind: "datastore" }] },
};
const root = fs.mkdtempSync(path.join(os.tmpdir(), "atlas-build-"));
const repo = path.join(root, "repo");
const out = (name) => path.join(root, "out", name);
const read = (name) => fs.readFileSync(out(name), "utf8");
const git = (...args) => execFileSync("git", ["-C", repo, "-c", "user.name=t", "-c", "user.email=t@example.com", ...args], { stdio: "pipe" });
const write = ([file, text]) => {
  fs.mkdirSync(path.dirname(path.join(repo, file)), { recursive: true });
  fs.writeFileSync(path.join(repo, file), text);
};
let data;
let stdout;

before(() => {
  Object.entries({ ...FILES, ".atlas/model.json": JSON.stringify(MODEL) }).forEach(write);
  git("init", "-q");
  git("add", ".");
  git("commit", "-qm", "first");
  git("mv", "web/b.ts", "web/c.ts");
  git("commit", "-qm", "rename");
  stdout = execFileSync(process.execPath, [builder, path.join(repo, ".atlas", "model.json"), "--share", "--summary", "--out", out("atlas.html")], { encoding: "utf8" });
  data = JSON.parse(read("atlas.html").match(/<script>const DATA=(.*)<\/script>/)[1]);
});
after(() => fs.rmSync(root, { recursive: true, force: true }));

const EDGES = [
  ["JavaScript alias imports", "f:web/a.ts", "f:web/lib/u.ts"],
  ["Java imports", "f:java/A.java", "f:java/B.java"],
  ["Python imports", "f:py/app/main.py", "f:py/app/util.py"],
  ["Rust use trees", "f:rust/src/a.rs", "f:rust/src/b.rs"],
  ["C++ includes", "f:c/m.cpp", "f:c/m.h"],
  ["Go package imports", "f:go/main.go", "f:go/util/do.go"],
  ["SQL in code", "f:web/a.ts", "t:users"],
  ["table references", "t:posts", "t:users"],
];
for (const [what, s, t] of EDGES) {
  test(`given ${what}, when the map is built, then it draws the arrow`, () => {
    assert.ok(data.edges.some((e) => e.s === s && e.t === t));
  });
}

test("given placed files, when the map is built, then index.json names their group", () => {
  assert.equal(JSON.parse(read("index.json"))["java/A.java"], "code");
});

test("given a renamed file, when the map is built, then the history records the rename", () => {
  assert.deepEqual(data.history.commits.at(-1).files, [{ p: "web/c.ts", n: "f:web/c.ts", add: 0, del: 0, st: "R", from: "web/b.ts" }]);
});

test("given --share, when the map is built, then it holds no local path", () => {
  assert.equal(data.history.editorUrl, "");
  assert.ok(!read("atlas.html").includes(repo));
});

test("given a secret-looking value, when the map is built, then the side files mask it", () => {
  assert.doesNotMatch(read("source.json") + read("diffs.json"), /abcdefgh1234/);
});

test("given --summary, when the map is built, then it prints the connections between groups", () => {
  assert.match(stdout, /\n {2}code -> t:users {2}1\n/);
});
