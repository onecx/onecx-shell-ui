// JS/TS imports: relative paths, then the tsconfig aliases and baseUrl of the file, so each app in a monorepo resolves
// through its own (default "@/" -> repo root), then workspace packages.
// An alias key ending in "*" matches a prefix, any other key only itself; the longest key wins.
import path from "node:path";
import { jsoncReader, tsconfigLookup } from "./tsconfig.mjs";
import { packageResolver } from "./packages.mjs";
import { lwcResolver } from "./sfdx.mjs";
import { packageName } from "./text.mjs";

// TypeScript ESM imports name the compiled file: "./util.js" for util.ts.
const TS_OF = { ".js": [".ts", ".tsx"], ".jsx": [".tsx"], ".mjs": [".mts"], ".cjs": [".cts"] };
const SUFFIXES = ["", ".ts", ".tsx", ".mts", ".js", ".jsx", ".mjs", "/index.ts", "/index.tsx", "/index.js"];
const fileLookup = (fileSet) => (base) => SUFFIXES.map((x) => base + x).find((x) => fileSet.has(x))
  ?? (TS_OF[path.posix.extname(base)] || []).map((x) => base.replace(/\.\w+$/, x)).find((x) => fileSet.has(x));

// { hit } the first alias file found; { ours } true if an alias matched at all.
function aliasTarget(aliases, s, fileAt) {
  let ours = false;
  for (const a of aliases) if (a.wild ? s.startsWith(a.key) : s === a.key) {
    const hit = fileAt(path.posix.normalize(a.wild ? a.pre + s.slice(a.key.length) + a.post : a.pre));
    if (hit) return { hit };
    ours = true;
  }
  return { ours };
}
// The file an import names; "" when it is the repo's own but names no scanned file (a stylesheet, say); null for a package.
function jsTarget({ fileAt, tsconfigFor, packageTarget }, f, s) {
  const dir = path.posix.dirname(f);
  if (s.startsWith(".")) return fileAt(path.posix.normalize(path.posix.join(dir, s))) ?? "";
  const { aliases, baseUrl } = tsconfigFor(dir);
  const { hit, ours } = aliasTarget(aliases, s, fileAt);
  if (hit) return hit;
  const based = baseUrl === null ? undefined : fileAt(path.posix.normalize(path.posix.join(baseUrl, s)));
  if (based) return based;
  return packageTarget(s) ?? (ours ? "" : null);
}
const specifiers = (text) => [...text.matchAll(/(?:^|\n)\s*(?:import|export)(?!\s+type\b)[^'"`;]*?from\s*['"]([^'"]+)['"]/g), ...text.matchAll(/(?:import|require)\(\s*['"]([^'"]+)['"]\s*\)/g), ...text.matchAll(/(?:^|\n)\s*import\s+['"]([^'"]+)['"]/g)].map((m) => m[1]);

export function jsScanner(project, rootOf) {
  const lwcImport = lwcResolver(project, rootOf);
  const readJsonc = jsoncReader(project.repo), fileAt = fileLookup(project.fileSet);
  const lookup = { fileAt, tsconfigFor: tsconfigLookup(readJsonc), packageTarget: packageResolver(project, { readJsonc, fileAt }) };
  return (f, text) => {
    const local = [], external = [];
    for (const s of specifiers(text)) {
      const sf = lwcImport(f, s);
      if (sf) { local.push(sf); continue; }
      const hit = jsTarget(lookup, f, s);
      if (hit === null) external.push(packageName(s));
      else if (hit) local.push(hit);
    }
    return { local, external };
  };
}
