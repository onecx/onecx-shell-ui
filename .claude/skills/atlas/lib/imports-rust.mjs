// Rust: `use` trees and inline crate:: / super:: / self:: / <workspace crate>:: paths resolve to the deepest module
// file on the path, and `pub use x::*` is followed two levels. `mod` lines make no arrow: they say "contains", not "uses".
import { rustIndex } from "./rust-index.mjs";
import { rsStrip } from "./text.mjs";

const RS_ROOTS = new Set(["crate", "self", "super"]);
const segments = (s) => s.split("::").map((x) => x.trim()).filter(Boolean);
function plainUse(s, pre) {
  const p = segments(s.replace(/\s+as\s+\w+$/, "")).filter((x) => x !== "*");
  if (p[p.length - 1] === "self" && pre.length) p.pop();
  return [...pre, ...p];
}
function braceItems(s) {
  const items = [];
  let d = 0, cur = "";
  for (const ch of s) {
    if (ch === "{") d++; if (ch === "}") d--;
    if (ch === "," && d === 0) { if (cur.trim()) items.push(cur); cur = ""; } else cur += ch;
  }
  return items;
}
function rsUseTree(s, pre, out) { // "a::b::{c, d::{e, f}, self}" -> [a,b,c] [a,b,d,e] [a,b,d,f] [a,b]
  s = s.trim();
  const br = s.indexOf("{");
  if (br < 0) { out.push(plainUse(s, pre)); return; }
  const head = [...pre, ...segments(s.slice(0, br))];
  for (const item of braceItems(s.slice(br + 1, s.lastIndexOf("}")) + ",")) rsUseTree(item, head, out);
}
function superBase(segs, self) {
  const rest = segs.slice(), base = self && self.split("::");
  while (rest[0] === "super") { rest.shift(); if (base) base.pop(); }
  return { base, rest };
}
// Where a path starts: { base: module segments, rest, byName } | { ext: crate name }.
function startOf(ix, segs, f) {
  const c = ix.crateOf(f), self = ix.self.get(f), rest = segs.slice(1), first = segs[0];
  if (first === "crate") return { base: self && [c.name], rest };
  if (first === "self") return { base: self && self.split("::"), rest };
  if (first === "super") return superBase(segs, self);
  if (self && ix.mods.has(`${self}::${first}`)) return { base: self.split("::"), rest: segs.slice() }; // a child module, named without self::
  if (ix.names.has(first)) return { base: [first], rest, byName: true };
  return { ext: first };
}
function viaGlob(ix, { key, tail }, depth) {
  const from = ix.mods.get(key);
  for (const g of ix.globs.get(key) || []) {
    const r = resolve(ix, [...(RS_ROOTS.has(g[0]) || ix.names.has(g[0]) ? g : ["self", ...g]), ...tail], { f: from, depth: depth + 1 });
    if (r.file && r.file !== from) return r;
  }
  return null;
}
// Down the module tree as far as the path goes: { key } of the last module, or { found } through a glob re-export.
function descend(ix, { base, rest }, depth) {
  let key = base.join("::");
  for (let i = 0; i < rest.length; i++) {
    if (ix.mods.has(`${key}::${rest[i]}`)) { key += "::" + rest[i]; continue; }
    const found = depth < 2 ? viaGlob(ix, { key, tail: rest.slice(i) }, depth) : null;
    if (found) return { found };
    break;
  }
  return { key };
}
function resolve(ix, segs, { f, depth }) { // -> { file } | { ext: crate name } | {}
  const start = startOf(ix, segs, f);
  if (start.ext !== undefined) return { ext: start.ext };
  if (!start.base || !start.base.length || !ix.mods.has(start.base.join("::"))) return {};
  const { key, found } = descend(ix, start, depth);
  if (found) return found;
  const hit = ix.mods.get(key);
  if (!hit || hit === f) return {};
  if (!start.byName && !key.includes("::")) return {}; // crate::Thing: an item of the crate root, not a module
  return { file: hit };
}
function usedPaths(ix, f, code) {
  const paths = [], self = ix.self.get(f);
  for (const m of code.matchAll(/\buse\s+([^;]+);/g)) rsUseTree(m[1], [], paths);
  for (const m of code.matchAll(/\bextern\s+crate\s+(\w+)/g)) paths.push([m[1]]);
  for (const m of code.matchAll(/(?<![\w:])([a-z_][a-z0-9_]*)((?:::[A-Za-z_]\w*)+)/g)) if (RS_ROOTS.has(m[1]) || ix.names.has(m[1]) || (self && ix.mods.has(`${self}::${m[1]}`))) paths.push([m[1], ...m[2].split("::").filter(Boolean)]);
  return paths;
}
const isOutsideCrate = (name) => !!name && !/^(std|core|alloc)$/.test(name) && /^[a-z_]/.test(name);
export function rustScanner(project) {
  const ix = rustIndex(project);
  return (f, text) => {
    const local = new Set(), external = new Set();
    for (const p of usedPaths(ix, f, rsStrip(text))) {
      if (!p.length) continue;
      const r = resolve(ix, p, { f, depth: 0 });
      if (r.file) local.add(r.file); else if (isOutsideCrate(r.ext)) external.add(r.ext);
    }
    return { local: [...local], external: [...external] };
  };
}
