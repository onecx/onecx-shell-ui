// Java/Kotlin: package + class name index; explicit imports, wildcard imports, and same-package references.
// Apex has no package or import lines: its package is the SFDX root, names are case-insensitive, and triggers
// are left out of the index (nothing refers to a trigger by name).
import path from "node:path";
import { isApex, langOf } from "./project.mjs";
import { getOrAdd } from "./text.mjs";

function classIndex({ files, src }, pkgOf) {
  const jvm = new Map(), byPkg = new Map();
  for (const f of files) if (langOf(f) === "jvm" && !f.endsWith(".trigger")) {
    const pkg = pkgOf(f, src.get(f));
    let cls = path.basename(f).replace(/\.(java|kt|cls)$/, "");
    if (isApex(f)) cls = cls.toLowerCase();
    else jvm.set(pkg ? `${pkg}.${cls}` : cls, f);
    getOrAdd(byPkg, pkg, () => []).push({ f, cls });
  }
  return { jvm, byPkg };
}
// The file declaring the longest prefix of an imported name (a nested class or static member imports its outer class).
function classFile(jvm, name) {
  let parts = name.split("."), hit = null;
  while (parts.length && !(hit = jvm.get(parts.join(".")))) parts = parts.slice(0, -1);
  return hit;
}
function importLines({ jvm, byPkg }, text, found) {
  for (const m of text.matchAll(/^\s*import\s+(?:static\s+)?([\w.]+?)(\.\*)?\s*;?\s*$/gm)) {
    if (m[2]) { if (byPkg.has(m[1])) found.scan.add(m[1]); else found.external.push(m[1]); continue; }
    const hit = classFile(jvm, m[1]);
    if (hit) found.local.add(hit); else found.external.push(m[1]);
  }
}
const codeWords = (f, text) => {
  const code = isApex(f) ? text.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*|'(?:\\.|[^'\\\n])*'/g, " ").toLowerCase() : text.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, "");
  return new Set(code.match(/\w+/g));
};
export function jvmScanner(project, rootOf) {
  const pkgOf = (f, text) => (isApex(f) ? "apex:" + rootOf(f) : (text.match(/^\s*package\s+([\w.]+)/m) || [])[1] || "");
  const index = classIndex(project, pkgOf);
  return (f, text) => {
    const found = { local: new Set(), external: [], scan: new Set([pkgOf(f, text)]) };
    importLines(index, text, found);
    // one set of words per file (\w+ splits exactly where \b would), not a regex per class: Apex namespaces get big
    const words = codeWords(f, text);
    for (const p of found.scan) for (const { f: g, cls } of index.byPkg.get(p) || []) if (g !== f && words.has(cls)) found.local.add(g);
    return { local: [...found.local], external: found.external };
  };
}
