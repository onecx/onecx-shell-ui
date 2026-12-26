// Go: a package is a folder, and go.mod gives the module path, so an import path names a folder in the repo.
// Methods aren't indexed: they're reached through values, not names.
import fs from "node:fs";
import path from "node:path";
import { langOf, walkFiles } from "./project.mjs";
import { getOrAdd } from "./text.mjs";

export const goCode = (text) => text.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*|"(?:\\.|[^"\\\n])*"|`[^`]*`|'(?:\\.|[^'\\\n])*'/g, " ");
export const goDir = (f) => (f.includes("/") ? f.slice(0, f.lastIndexOf("/")) : "");
export const goPackage = (code) => (code.match(/^package\s+(\w+)/m) || [])[1] || "";
function goNames(code) { // top-level funcs, types, vars and consts, including those in ( … ) blocks
  const names = new Set(), add = (list) => list.split(",").map((x) => x.trim()).forEach((x) => x && x !== "_" && names.add(x));
  for (const m of code.matchAll(/^func\s+(\w+)/gm)) if (m[1] !== "init" && m[1] !== "main") names.add(m[1]);
  for (const m of code.matchAll(/^(?:type|var|const)\s+(\w+(?:\s*,\s*\w+)*)/gm)) add(m[1]);
  for (const m of code.matchAll(/^(?:type|var|const)\s*\(([\s\S]*?)^\)/gm)) for (const l of m[1].matchAll(/^\t(\w+(?:\s*,\s*\w+)*)/gm)) add(l[1]);
  return names;
}
function findModules({ repo, rules }) {
  const goMods = []; // { mod, dir }
  for (const { rel, dir, name } of walkFiles(rules)) {
    if (name !== "go.mod") continue;
    const m = fs.readFileSync(path.join(repo, rel), "utf8").match(/^module\s+"?([^\s"]+)"?/m);
    if (m) goMods.push({ mod: m[1], dir });
  }
  return goMods;
}
function indexPackages({ src }, goFiles) {
  const goPkgs = new Map(); // folder -> [{ f, dir, pkg, names, init }]
  for (const f of goFiles) {
    const code = goCode(src.get(f)), dir = goDir(f);
    const info = { f, dir, pkg: goPackage(code), names: goNames(code), init: /^func\s+init\s*\(/m.test(code) };
    getOrAdd(goPkgs, dir, () => []).push(info);
  }
  return goPkgs;
}
export function goIndex(project) {
  const goFiles = project.files.filter((f) => langOf(f) === "go");
  const goMods = goFiles.length ? findModules(project) : [];
  // the repo folder an import path names, by the longest matching module path
  const dirOf = (imp) => {
    let best = null;
    for (const m of goMods) if ((imp === m.mod || imp.startsWith(m.mod + "/")) && (!best || m.mod.length > best.mod.length)) best = m;
    return best ? [best.dir, imp.slice(best.mod.length + 1)].filter(Boolean).join("/") : null;
  };
  return { dirOf, pkgs: indexPackages(project, goFiles) };
}
