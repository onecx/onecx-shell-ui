// Python: module index from file paths (with or without the src/ folder above a package), absolute and relative imports.
import { langOf } from "./project.mjs";

function moduleIndex(files) {
  const pyMods = new Map();
  for (const f of files) if (langOf(f) === "py") {
    const mod = f.replace(/\.py$/, "").replace(/\/__init__$/, "").split("/").join(".");
    pyMods.set(mod, f);
    // A project in a subfolder (services/api/src/api/...) imports its package from below src/ too.
    const m = mod.match(/^(?:src|lib|app)\.(.+)$/) || mod.match(/\.src\.(.+)$/); if (m && !pyMods.has(m[1])) pyMods.set(m[1], f);
  }
  return pyMods;
}
function deepest(pyMods, mod) {
  let parts = mod.split(".");
  while (parts.length) { const hit = pyMods.get(parts.join(".")); if (hit) return hit; parts = parts.slice(0, -1); }
  return null;
}
const absolute = (f, dots, mod) => {
  if (!dots) return mod;
  const here = f.replace(/\.py$/, "").split("/").slice(0, -1);
  return [...here.slice(0, here.length - (dots - 1)), ...(mod ? mod.split(".") : [])].join(".");
};
const importedNames = (list) => list.replace(/#.*/g, "").split(",").map((x) => x.trim().split(/\s+/)[0]).filter((x) => x && x !== "*");
// Submodules named in `from base import a, b`; returns whether any was one of the repo's.
function addSubmodules(pyMods, { base, names }, local) {
  let any = false;
  for (const name of names) { const hit = pyMods.get(base ? `${base}.${name}` : name); if (hit) { local.add(hit); any = true; } }
  return any;
}
function fromImports(pyMods, { f, text }, found) {
  // Names end at the line end unless parenthesized: letting them cross lines swallowed the next import line.
  for (const m of text.matchAll(/^\s*from\s+(\.*)([\w.]*)\s+import\s+(?:\(([^)]*)\)|([\w \t,*]+))/gm)) {
    const base = absolute(f, m[1].length, m[2]);
    if (addSubmodules(pyMods, { base, names: importedNames(m[3] ?? m[4]) }, found.local)) continue;
    const hit = deepest(pyMods, base);
    if (hit) found.local.add(hit); else if (!m[1]) found.external.push(m[2].split(".")[0]);
  }
}
function plainImports(pyMods, { text }, found) {
  for (const m of text.matchAll(/^\s*import\s+([\w., ]+)$/gm)) for (const mod of m[1].split(",").map((x) => x.trim().split(/\s+/)[0])) {
    const hit = deepest(pyMods, mod); if (hit) found.local.add(hit); else found.external.push(mod.split(".")[0]);
  }
}
export function pyScanner({ files }) {
  const pyMods = moduleIndex(files);
  return (f, text) => {
    const found = { local: new Set(), external: [] };
    fromImports(pyMods, { f, text }, found);
    plainImports(pyMods, { f, text }, found);
    return { local: [...found.local].filter((x) => x !== f), external: found.external };
  };
}
