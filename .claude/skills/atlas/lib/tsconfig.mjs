// The "paths" aliases and "baseUrl" of the nearest tsconfig.json and the configs it extends.
import fs from "node:fs";
import path from "node:path";

const DEFAULT_ALIAS = { key: "@/", wild: true, pre: "", post: "" };
// Comments are stripped outside strings only: path keys such as "@app/*" hold "/*".
export const jsoncReader = (repo) => (rel) => JSON.parse(fs.readFileSync(path.join(repo, rel), "utf8").replace(/("(?:\\.|[^"\\])*")|\/\/[^\n]*|\/\*[\s\S]*?\*\//g, (m, str) => str ?? "").replace(/,(\s*[}\]])/g, "$1"));
// As tsc reads them: baseUrl is relative to the config that sets it, paths to baseUrl or else to the config that sets them.
function tsOptions(readJsonc, rel, seen = new Set()) {
  if (seen.has(rel)) return null;
  seen.add(rel);
  let ts;
  try { ts = readJsonc(rel); } catch { return null; }
  const dir = path.posix.dirname(rel), o = {}, c = ts.compilerOptions || {};
  for (const e of [].concat(ts.extends || [])) if (String(e).startsWith(".")) Object.assign(o, tsOptions(readJsonc, path.posix.join(dir, /\.json$/.test(e) ? e : e + ".json"), seen));
  if (c.baseUrl !== undefined) o.baseUrl = path.posix.join(dir, c.baseUrl);
  if (c.paths) Object.assign(o, { paths: c.paths, pathsDir: dir });
  return o;
}
function aliasOf(o, key, value) {
  const target = path.posix.join(o.baseUrl ?? o.pathsDir, String(value)).replace(/^\.\//, "").replace(/^\.$/, ""), star = target.indexOf("*");
  return { key: key.replace(/\*$/, ""), wild: key.endsWith("*"), pre: star < 0 ? target : target.slice(0, star), post: star < 0 ? "" : target.slice(star + 1) };
}
function configOf(o) {
  const aliases = Object.entries(o.paths || {}).flatMap(([k, v]) => [].concat(v).map((t) => aliasOf(o, k, t)));
  aliases.sort((a, b) => b.key.length - a.key.length);
  // The default goes last: ahead of the tsconfig's own "@/*" it sent every "@/x" to the repo root.
  return { aliases: [...aliases, DEFAULT_ALIAS], baseUrl: o.baseUrl ?? null };
}
// folder -> { aliases, baseUrl } of its nearest tsconfig.json
export function tsconfigLookup(readJsonc) {
  const tsconfigs = new Map();
  function tsconfigFor(dir) {
    if (tsconfigs.has(dir)) return tsconfigs.get(dir);
    const o = tsOptions(readJsonc, path.posix.join(dir, "tsconfig.json"));
    let cfg;
    if (!o) cfg = dir === "." ? { aliases: [DEFAULT_ALIAS], baseUrl: null } : tsconfigFor(path.posix.dirname(dir));
    else cfg = configOf(o);
    tsconfigs.set(dir, cfg);
    return cfg;
  }
  return tsconfigFor;
}
