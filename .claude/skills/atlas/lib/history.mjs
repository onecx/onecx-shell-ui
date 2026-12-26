// History: the commits and agent turns, the arrows that appeared or went away, and the diffs in a side file the page
// loads only when asked. Off with --no-history; --commits N, --since DATE.
import { readCommits, readTurns } from "./commits.mjs";
import { addArrows } from "./arrows.mjs";
import { readDiffs } from "./diffs.mjs";
import { fid } from "./edges.mjs";
import { ruleFor } from "./tree.mjs";

// The diff card's editor link: "editorUrl" in the model, {path} = absolute file path, {line} = first changed line.
// "" (or false) hides the button. The absolute repo path goes in the page only when the template uses it.
// --share builds the copy that gets published: no editor link, so no local path in it.
function editorLink({ args, model, repo }) {
  const editorUrl = args.includes("--share") || model.editorUrl === false ? "" : typeof model.editorUrl === "string" ? model.editorUrl : "vscode://file/{path}:{line}";
  return { editorUrl, ...(editorUrl.includes("{path}") ? { repoPath: repo } : {}) };
}
export function readHistory(run, { owner, leafRules, scan }) {
  const none = { history: null, diffs: {} };
  if (run.args.includes("--no-history") || !run.git(["rev-parse", "--git-dir"])) return none;
  const placeOf = (p) => (owner.has(p) ? fid(p) : (ruleFor(leafRules, p) || {}).id || null);
  const commits = readCommits(run, placeOf), turns = readTurns(run, placeOf);
  addArrows([...commits, ...turns], { git: run.git, scan, placeOf });
  const diffs = run.args.includes("--no-diffs") ? {} : readDiffs({ commits, turns }, run);
  return { history: { ...editorLink(run), diffs: Object.keys(diffs).length ? "diffs.json" : null, commits, turns }, diffs };
}
