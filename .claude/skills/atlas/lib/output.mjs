// The page, its side files, and an index of file -> group for tools that map changes onto the map.
import fs from "node:fs";
import path from "node:path";

function writePage({ out }, { model, data, template }) {
  const tpl = fs.readFileSync(template, "utf8");
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, tpl.replace("/*__TITLE__*/", () => `${model.name} atlas`).replace("/*__DATA__*/null", () => JSON.stringify(data).replace(/</g, "\\u003c")));
}
// Opt this clone in to the turn hook. The marker lives in .git, which a clone never copies, so a repo that ships its
// own .atlas/model.json isn't recorded or rebuilt until someone here builds it on purpose. The hook's rebuilds set
// ATLAS_HOOK and don't count.
function enableHook({ repo, git, modelPath }) {
  if (process.env.ATLAS_HOOK) return;
  const mark = git(["rev-parse", "--git-path", "atlas/enabled"])?.toString().trim();
  if (mark) try { const f = path.resolve(repo, mark); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, path.resolve(modelPath) + "\n"); } catch {}
}
export function writeOutput(run, { model, data, template, diffs, source, owner, redact }) {
  writePage(run, { model, data, template });
  enableHook(run);
  const beside = (name) => path.join(path.dirname(run.out), name);
  if (data.history?.diffs) fs.writeFileSync(beside("diffs.json"), JSON.stringify(diffs, (k, v) => (typeof v === "string" ? redact(v) : v)));
  if (source) fs.writeFileSync(beside("source.json"), JSON.stringify(source.files));
  else fs.rmSync(beside("source.json"), { force: true });
  fs.writeFileSync(beside("index.json"), JSON.stringify(Object.fromEntries([...owner].sort()), null, 0));
}
