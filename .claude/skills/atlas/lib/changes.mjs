// The changes of one commit or agent turn, read from `git … --numstat --summary` lines.
function createdAndDeleted(lines) {
  const created = new Set(), deleted = new Set();
  for (const line of lines) {
    const m = line.match(/^ (create|delete) mode \d+ (.+)$/); if (m) (m[1] === "create" ? created : deleted).add(m[2]);
  }
  return { created, deleted };
}
// "a/{old => new}/b" or "old => new" -> the new path and where it came from.
function renamed(spec) {
  const br = spec.match(/^(.*)\{(.*) => (.*)\}(.*)$/);
  if (br) return { p: (br[1] + br[3] + br[4]).replace(/\/\//g, "/"), from: (br[1] + br[2] + br[4]).replace(/\/\//g, "/") };
  const plain = spec.match(/^(.+) => (.+)$/);
  return plain ? { p: plain[2], from: plain[1] } : { p: spec, from: null };
}
const statusOf = ({ p, from }, { created, deleted }) => (created.has(p) ? "A" : deleted.has(p) ? "D" : from ? "R" : "M");
// Fill c.files; changes outside the map only count.
export function readChanges(c, lines, placeOf) {
  const sets = createdAndDeleted(lines);
  for (const line of lines) {
    const m = line.match(/^(\d+|-)\t(\d+|-)\t(.+)$/); if (!m) continue;
    const { p, from } = renamed(m[3]);
    const node = placeOf(p) || (from && placeOf(from));
    if (!node) { c.out++; continue; }
    c.files.push({ p, n: node, add: +m[1] || 0, del: +m[2] || 0, st: statusOf({ p, from }, sets), ...(from ? { from } : {}) });
  }
}
