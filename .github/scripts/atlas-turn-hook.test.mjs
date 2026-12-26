// Characterisation of the Atlas turn hook (.claude/skills/atlas/turn-hook.mjs).
import { test, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const hook = fileURLToPath(new URL("../../.claude/skills/atlas/turn-hook.mjs", import.meta.url));
const tempDirs = [];
after(() => tempDirs.forEach((dir) => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 })));

function makeRepo({ enabled = true } = {}) {
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), "atlas-hook-"));
  tempDirs.push(repo);
  const git = (...args) => execFileSync("git", ["-C", repo, "-c", "user.name=t", "-c", "user.email=t@example.com", ...args], { encoding: "utf8" }).trim();
  fs.mkdirSync(path.join(repo, ".atlas"));
  fs.writeFileSync(path.join(repo, ".atlas", "model.json"), JSON.stringify({ name: "t", root: { id: "w", children: [{ id: "all", paths: ["**"] }] } }));
  fs.writeFileSync(path.join(repo, "a.js"), "1\n");
  git("init", "-q");
  git("add", ".");
  git("commit", "-qm", "first");
  fs.mkdirSync(path.join(repo, ".git", "atlas"));
  if (enabled) fs.writeFileSync(path.join(repo, ".git", "atlas", "enabled"), "");
  return { repo, git };
}
const send = (repo, event, payload) => spawnSync(process.execPath, [hook, event], { input: JSON.stringify({ cwd: repo, session_id: "s/1", ...payload }), encoding: "utf8" });
const inAtlas = (repo, name) => path.join(repo, ".git", "atlas", name);
const turns = (repo) => fs.readFileSync(inAtlas(repo, "turns.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));

test("given a prompt, when a turn starts, then its text and agent are remembered and nothing is printed", () => {
  const { repo } = makeRepo();

  const result = send(repo, "start", { prompt: "  do\n it ", agent: "pi<>" });

  const state = JSON.parse(fs.readFileSync(inAtlas(repo, "turn-s1.json"), "utf8"));
  assert.deepEqual([result.status, result.stdout, state.prompt, state.agent], [0, "", "do it", "pi"]);
});

test("given a turn that changed a file, when it stops, then both snapshots are kept under one turn", () => {
  const { repo, git } = makeRepo();
  send(repo, "start", { prompt: "add b" });
  fs.writeFileSync(path.join(repo, "b.js"), "2\n");

  send(repo, "stop", {});

  const [turn] = turns(repo);
  assert.equal(git("diff", "--name-only", `refs/atlas/turns/${turn.id}/a`, `refs/atlas/turns/${turn.id}/b`), "b.js");
  assert.deepEqual([turn.session, turn.prompt, git("diff", "--cached", "--name-only")], ["s1", "add b", ""]);
});

test("given a turn that changed nothing, when it stops, then no turn is logged", () => {
  const { repo } = makeRepo();
  send(repo, "start", { prompt: "look" });

  send(repo, "stop", {});

  assert.equal(fs.existsSync(inAtlas(repo, "turns.jsonl")), false);
});

test("given a clone that never ran the builder, when a turn starts, then nothing is recorded", () => {
  const { repo } = makeRepo({ enabled: false });

  send(repo, "start", { prompt: "x" });

  assert.equal(fs.existsSync(inAtlas(repo, "turn-s1.json")), false);
});
