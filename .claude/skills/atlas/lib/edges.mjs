// Edges: file -> file, file -> outside service, plus the model's own links.
export const fid = (f) => "f:" + f;
export const tid = (name) => "t:" + name;

export function edgeSet() {
  const map = new Map();
  const add = (s, t, { label, w = 1 } = {}) => {
    if (!s || !t || s === t) return;
    const k = s + "|" + t, e = map.get(k) || map.set(k, { s, t, w: 0, labels: new Set() }).get(k);
    e.w += w; if (label) e.labels.add(label);
  };
  return { map, add };
}
// A file that reaches named tables doesn't also need an arrow to the schema file that declares them.
export function pruneEdges({ map }, nodes, drizzleFiles) {
  const toTables = new Set([...map.values()].filter((e) => e.t.startsWith("t:")).map((e) => e.s));
  for (const e of [...map.values()]) if ((!nodes.has(e.s) || !nodes.has(e.t)) || (toTables.has(e.s) && drizzleFiles.has(e.t.slice(2)))) map.delete(e.s + "|" + e.t);
}
