// Workspace packages: an import by the name in one of the repo's package.json files goes to that package's source.
import path from "node:path";
import { packageName } from "./text.mjs";

const pickExport = (t) => (typeof t === "string" ? t : Array.isArray(t) ? t.map(pickExport).find(Boolean) : t && typeof t === "object" ? pickExport(t.source ?? t.types ?? t.import ?? t.default ?? t.require) : undefined);
const isSubpathMap = (exp) => !!exp && typeof exp === "object" && !Array.isArray(exp) && Object.keys(exp).some((k) => k.startsWith("."));
function patternExport(exp, key) {
  for (const [k, v] of Object.entries(exp)) {
    const [pre, post] = k.split("*");
    if (post !== undefined && key.startsWith(pre) && key.endsWith(post) && key.length >= pre.length + post.length) return pickExport(v)?.replace("*", key.slice(pre.length, key.length - post.length));
  }
}
function exportOf(exp, key) { // through conditions ("types", "import", …) and "./*" patterns
  if (!isSubpathMap(exp)) return key === "." ? pickExport(exp) : undefined;
  if (key in exp) return pickExport(exp[key]);
  return patternExport(exp, key);
}
const entriesOf = (p, sub) => [exportOf(p.exports, sub ? "./" + sub : "."), ...(sub ? [] : [p.source, p.types, p.typings, p.module, p.main])];
// Entries usually name build output (dist/x.js, dist/x.d.ts), which isn't scanned: look under src/ too.
function sourceOf(entry, dir, fileAt) {
  const t = entry.replace(/^\.\//, "").replace(/\.d\.[mc]?ts$/, "");
  return fileAt(path.posix.join(dir, t)) ?? fileAt(path.posix.join(dir, t.replace(/^(dist|build|lib|out)\//, "src/")));
}
function readWorkspace(repoFiles, readJsonc) {
  const workspace = new Map();
  for (const rel of repoFiles.filter((f) => path.basename(f) === "package.json")) try { const p = readJsonc(rel); if (typeof p.name === "string" && !workspace.has(p.name)) workspace.set(p.name, { dir: path.posix.dirname(rel), p }); } catch {}
  return workspace;
}
// The file a package import names; "" for a workspace package whose file isn't scanned; null for any other package.
export function packageResolver({ repoFiles }, { readJsonc, fileAt }) {
  const workspace = readWorkspace(repoFiles, readJsonc);
  return (s) => {
    const name = packageName(s), pkg = workspace.get(name);
    if (!pkg) return null;
    const sub = s.slice(name.length + 1), { p, dir } = pkg;
    for (const e of entriesOf(p, sub)) if (typeof e === "string") {
      const hit = sourceOf(e, dir, fileAt);
      if (hit) return hit;
    }
    return fileAt(path.posix.join(dir, "src", sub || "index")) ?? fileAt(path.posix.join(dir, sub || "index")) ?? "";
  };
}
