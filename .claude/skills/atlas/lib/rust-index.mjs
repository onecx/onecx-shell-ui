// Rust: one module index per Cargo package (src/a/b.rs and src/a/b/mod.rs are <crate>::a::b). `pub use x::*` globs
// are indexed too. Not read: #[path], modules made by macros, and a [lib] or [[bin]] with its own name or path.
import fs from "node:fs";
import path from "node:path";
import { langOf, walkFiles } from "./project.mjs";
import { rsStrip } from "./text.mjs";

function findCrates({ repo, rules, files }) {
  const crates = [];
  if (!files.some((f) => langOf(f) === "rs")) return crates;
  for (const { rel, dir, name } of walkFiles(rules)) {
    if (name !== "Cargo.toml") continue;
    const m = fs.readFileSync(path.join(repo, rel), "utf8").match(/^\[package\][^[]*?^name\s*=\s*"([^"]+)"/m);
    if (m) crates.push({ dir, name: m[1].replace(/-/g, "_") });
  }
  return crates.sort((a, b) => b.dir.length - a.dir.length);
}
// The module path of a file inside its crate, or null for tests, benches, examples and extra binaries (own crates).
function moduleOf(f, crate) {
  const rel = f.slice(crate.dir ? crate.dir.length + 1 : 0);
  if (!rel.startsWith("src/") || rel.startsWith("src/bin/")) return null;
  const parts = rel.slice(4).replace(/\.rs$/, "").split("/");
  if (parts[parts.length - 1] === "mod") parts.pop();
  const root = parts.length === 1 && (parts[0] === "lib" || parts[0] === "main");
  if (root) parts.pop();
  return { key: [crate.name, ...parts].join("::"), rootMain: root && rel === "src/main.rs" };
}
function indexModules({ files, fileSet }, ix) {
  for (const f of files) if (langOf(f) === "rs") {
    const c = ix.crateOf(f), mod = c && moduleOf(f, c);
    if (!mod) continue;
    ix.self.set(f, mod.key);
    // with both lib.rs and main.rs, the library owns the crate name; main.rs still sees its own child modules
    if (!(mod.rootMain && fileSet.has((c.dir ? c.dir + "/" : "") + "src/lib.rs"))) ix.mods.set(mod.key, f);
  }
}
function indexGlobs({ src }, ix) {
  for (const [f, key] of ix.self) {
    const g = [...rsStrip(src.get(f)).matchAll(/\bpub\s+use\s+([\w:]+)::\*\s*;/g)].map((m) => m[1].split("::"));
    if (g.length && ix.mods.get(key) === f) ix.globs.set(key, g);
  }
}
export function rustIndex(project) {
  const crates = findCrates(project);
  const ix = {
    crateOf: (f) => crates.find((c) => !c.dir || f.startsWith(c.dir + "/")),
    names: new Set(crates.map((c) => c.name)),
    mods: new Map(), self: new Map(), globs: new Map(), // module path -> file, file -> module path, module path -> [glob re-export]
  };
  indexModules(project, ix);
  indexGlobs(project, ix);
  return ix;
}
