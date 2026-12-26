// A Go file links to the files of an imported package that declare the names it uses (alias.Name), and to the files of
// its own package whose top-level names it uses.
import { goCode, goDir, goIndex, goPackage } from "./go-index.mjs";
import { getOrAdd } from "./text.mjs";

function importSpecs(text) { // [alias, import path]
  const specs = [];
  const head = text.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, "");
  for (const m of head.matchAll(/^import\s*\(([^)]*)\)/gm)) for (const s of m[1].matchAll(/^\s*([\w.]+\s+)?"([^"]+)"/gm)) specs.push([s[1]?.trim(), s[2]]);
  for (const m of head.matchAll(/^import\s+([\w.]+\s+)?"([^"]+)"/gm)) specs.push([m[1]?.trim(), m[2]]);
  return specs;
}
function namesUsed(code) {
  const words = new Set(code.match(/\w+/g)), sel = new Map();
  for (const m of code.matchAll(/\b(\w+)\.(\w+)/g)) getOrAdd(sel, m[1], () => new Set()).add(m[2]);
  return { words, sel };
}
// The files of an imported package that declare what is used of it; all of them if no name is matched.
function filesUsed(pkg, alias, { words, sel }) {
  const used = alias === "." ? words : sel.get(alias || pkg[0].pkg) || new Set();
  const hit = alias === "_" ? pkg.filter((x) => x.init) : pkg.filter((x) => [...x.names].some((n) => used.has(n)));
  return hit.length ? hit : pkg; // the import is real even when no name is matched
}
function addImported(ix, { specs, used }, found) {
  for (const [alias, imp] of specs) {
    const dir = ix.dirOf(imp), pkg = dir === null ? [] : (ix.pkgs.get(dir) || []).filter((x) => !x.f.endsWith("_test.go"));
    if (!pkg.length) { if (dir === null) found.external.push(imp); continue; }
    for (const x of filesUsed(pkg, alias, used)) found.local.add(x.f);
  }
}
export function goScanner(project) {
  const ix = goIndex(project);
  return (f, text) => {
    // from the text given, not the index: history scans old versions of files, some no longer in the tree
    const code = goCode(text), me = { dir: goDir(f), pkg: goPackage(code) };
    const found = { local: new Set(), external: [] }, used = namesUsed(code);
    addImported(ix, { specs: importSpecs(text), used }, found);
    for (const x of ix.pkgs.get(me.dir) || []) if (x.f !== f && x.pkg === me.pkg && [...x.names].some((n) => used.words.has(n))) found.local.add(x.f);
    return { local: [...found.local].filter((x) => x !== f), external: found.external };
  };
}
