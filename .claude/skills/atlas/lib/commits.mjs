// The last N commits (first parent) and the agent turns, each change placed on the map.
import fs from "node:fs";
import path from "node:path";
import { readChanges } from "./changes.mjs";

function commitOf(rec, placeOf) {
  const [head, ...rest] = rec.split("\n");
  const [h, sh, a, d, subj] = head.split("\x1f");
  // A separator inside an author or subject forges a record and cuts the real one short.
  if (subj === undefined || !/^[0-9a-f]{40,64}$/.test(h)) return null;
  const c = { h, sh, a, d, s: subj, files: [], out: 0, edges: { add: [], del: [] } };
  Object.defineProperties(c, { base: { value: h + "^" }, head: { value: h } });
  readChanges(c, rest, placeOf);
  return c;
}
export function readCommits({ git, argVal }, placeOf) {
  const n = +(argVal("--commits") || 100), since = argVal("--since");
  const log = git(["log", "--first-parent", "--diff-merges=first-parent", "-M", `-n${n}`, ...(since ? [`--since=${since}`] : []), "--format=%x1e%H%x1f%h%x1f%an%x1f%aI%x1f%s", "--numstat", "--summary"])?.toString() ?? ""; // git log fails before the first commit
  const commits = log.split("\x1e").slice(1).map((rec) => commitOf(rec, placeOf)).filter(Boolean);
  return commits.reverse(); // oldest first, left to right
}
const parsed = (line) => { try { return JSON.parse(line); } catch { return null; } };
function turnRecords(turnLog, argVal) {
  const since = argVal("--since"), sinceT = since ? Date.parse(since) : 0;
  return fs.readFileSync(turnLog, "utf8").split("\n").filter(Boolean).map(parsed)
    .filter((r) => r && r.a && r.b && Date.parse(r.t) >= sinceT).slice(-(+(argVal("--turns") || 200)));
}
function turnOf(r, git, placeOf) {
  const ra = `refs/atlas/turns/${r.id}/a`, rb = `refs/atlas/turns/${r.id}/b`;
  const out = git(["diff", "--numstat", "--summary", "-M", ra, rb]); if (out == null) return null;
  const c = { h: "t-" + r.id, sh: r.id.slice(-6), a: r.agent || "Claude", d: r.t, s: r.prompt || "(no prompt)", sess: r.session, ra, rb, files: [], out: 0, edges: { add: [], del: [] } };
  Object.defineProperties(c, { base: { value: ra }, head: { value: rb }, turn: { value: true } });
  readChanges(c, out.toString().split("\n"), placeOf);
  return c.files.length || c.out ? c : null;
}
// Claude turns, recorded by the plugin's hook: each is a pair of working-tree snapshots kept under refs/atlas/turns/.
// The log lives inside .git (never committed), since it holds what the person asked.
export function readTurns({ repo, git, argVal }, placeOf) {
  const turnLog = path.resolve(repo, git(["rev-parse", "--git-path", "atlas/turns.jsonl"])?.toString().trim() || ".git/atlas/turns.jsonl");
  if (!fs.existsSync(turnLog)) return [];
  return turnRecords(turnLog, argVal).map((r) => turnOf(r, git, placeOf)).filter(Boolean);
}
