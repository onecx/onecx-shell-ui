#!/usr/bin/env node
// Claude Code hook for Atlas. Records what each Claude turn changed, then rebuilds the page.
//   UserPromptSubmit -> `turn-hook.mjs start`: snapshot the working tree, remember the prompt.
//   Stop             -> `turn-hook.mjs stop`:  snapshot again; if anything changed, keep both snapshots
//                       under refs/atlas/turns/<id>/{a,b} and log the turn in .git/atlas/turns.jsonl.
//                       Rebuild the page (in the background) when a turn changed files or HEAD moved.
// Snapshots are git trees written through a private index, so the real index, branch and stash are untouched,
// and edits made any way (Edit, Write, Bash, moves) are caught. Only repos with .atlas/model.json are recorded, and
// only once /atlas (build.mjs) has run in this clone: it leaves .git/atlas/enabled, which cloning never copies.
// Prints nothing (UserPromptSubmit output would reach Claude) and always exits 0.
import fs from "node:fs";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

try { main(); } catch { /* never get in the way */ }
process.exit(0);

function main() {
  const ev = process.argv[2];
  const event = readEvent();
  const repo = openRepo(event);
  if (!repo) return;
  if (ev === "start") start(repo, event);
  else if (ev === "stop") stop(repo);
}

function readEvent() {
  try { return JSON.parse(fs.readFileSync(0, "utf8") || "{}"); } catch { return {}; }
}

function run(dir, a, env) {
  const r = spawnSync("git", ["-C", dir, ...a], { env: { ...process.env, ...env }, encoding: "utf8", timeout: 8000 });
  return r.status === 0 ? r.stdout.trim() : null;
}

// The repo and session this event belongs to, or null if the repo is not recorded.
function openRepo(event) {
  const cwd = event.cwd || process.cwd();
  const top = run(cwd, ["rev-parse", "--show-toplevel"]); if (!top) return null;
  const model = path.join(top, ".atlas", "model.json"); if (!fs.existsSync(model)) return null;
  const git = (a, env) => run(top, a, env);
  const gdir = path.resolve(top, git(["rev-parse", "--git-dir"]) || ".git");
  const dir = path.join(gdir, "atlas"); if (!fs.existsSync(path.join(dir, "enabled"))) return null;
  const sid = String(event.session_id || "session").replace(/[^\w-]/g, "").slice(0, 64) || "session";
  return { top, model, git, gdir, dir, sid, stateF: path.join(dir, `turn-${sid}.json`) };
}

// Start from the real index: only changed files get re-read. Keep its mtime too: git trusts a cached entry
// unless it is as new as the index file, so a fresh mtime would hide a same-size edit made in the same second
// as the last index write.
function copyIndex(real, idx) {
  try {
    fs.copyFileSync(real, idx);
    try { const s = fs.statSync(real); fs.utimesSync(idx, s.atime, s.mtime); } catch {}
  } catch {}
}

function snapshot({ git, gdir, dir, sid }) {
  const idx = path.join(dir, `index-${sid}`);
  copyIndex(path.join(gdir, "index"), idx);
  const env = { GIT_INDEX_FILE: idx };
  if (git(["add", "-A", "--", ".", ":(exclude).atlas"], env) == null) return null;
  return git(["write-tree"], env);
}

function head({ git }) {
  return git(["rev-parse", "-q", "--verify", "HEAD"]) || "";
}

function start(repo, event) {
  const a = snapshot(repo); if (!a) return;
  const prompt = String(event.prompt || "").replace(/\s+/g, " ").trim().slice(0, 500);
  // Who made the turn: Claude Code sends no name; other hosts (the Pi extension) pass "agent".
  const agent = String(event.agent || "").replace(/[^\w .-]/g, "").trim().slice(0, 24) || undefined;
  fs.writeFileSync(repo.stateF, JSON.stringify({ a, prompt, agent, started: new Date().toISOString(), head: head(repo) }));
}

function readState({ stateF }) {
  try { return JSON.parse(fs.readFileSync(stateF, "utf8")); } catch { return undefined; }
}

function recordTurn({ git, dir, sid }, st, b) {
  const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  git(["update-ref", `refs/atlas/turns/${id}/a`, st.a]);
  git(["update-ref", `refs/atlas/turns/${id}/b`, b]);
  fs.appendFileSync(path.join(dir, "turns.jsonl"), JSON.stringify({ id, session: sid, t: new Date().toISOString(), started: st.started, prompt: st.prompt, ...(st.agent ? { agent: st.agent } : {}), a: st.a, b }) + "\n");
}

function rebuild({ top, model }) {
  const build = path.join(path.dirname(fileURLToPath(import.meta.url)), "build.mjs");
  spawn(process.execPath, [build, model], { cwd: top, detached: true, stdio: "ignore", env: { ...process.env, ATLAS_HOOK: "1" } }).unref();
}

function stop(repo) {
  const st = readState(repo); if (st === undefined) return;
  const b = snapshot(repo); if (!b) return;
  const h = head(repo);
  const changed = b !== st.a;
  if (changed) recordTurn(repo, st, b);
  if (changed || h !== st.head) rebuild(repo);
  // a turn that continues (another Stop for the same prompt) counts from here
  fs.writeFileSync(repo.stateF, JSON.stringify({ ...st, a: b, head: h }));
}
