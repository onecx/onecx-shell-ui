// The Atlas builder in a repository that has no commit yet.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const builder = fileURLToPath(new URL("../../.claude/skills/atlas/build.mjs", import.meta.url));

test("given a repository without commits, when built, then the map is written with an empty history", (t) => {
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), "atlas-empty-"));
  t.after(() => fs.rmSync(repo, { recursive: true, force: true }));
  fs.writeFileSync(path.join(repo, "a.js"), "export const a = 1;\n");
  fs.mkdirSync(path.join(repo, ".atlas"));
  fs.writeFileSync(path.join(repo, ".atlas", "model.json"), JSON.stringify({ name: "t", root: { id: "world", paths: ["*.js"] } }));
  execFileSync("git", ["-C", repo, "init", "-q"]);
  execFileSync("git", ["-C", repo, "add", "."]);

  const out = path.join(repo, "atlas.html");
  const stdout = execFileSync(process.execPath, [builder, path.join(repo, ".atlas", "model.json"), "--summary", "--out", out], { encoding: "utf8", timeout: 120_000 });

  assert.match(stdout, /\b0 commits\b/);
  assert.deepEqual(JSON.parse(fs.readFileSync(out, "utf8").match(/<script>const DATA=(.*)<\/script>/)[1]).history.commits, []);
});
