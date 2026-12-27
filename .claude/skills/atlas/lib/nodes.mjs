// File and table nodes under their groups; counts bubble up.
import { fid, tid } from "./edges.mjs";
import { fileNamer } from "./names.mjs";
import { findModel } from "./tree.mjs";
import { getOrAdd } from "./text.mjs";

// Notes: one-liners the model supplies for files without their own comment; keys match the end of the path.
const noteFor = (model, f) => { for (const [k, v] of Object.entries(model.notes || {})) if (f === k || f.endsWith("/" + k)) return v; return ""; };
function commonFolder(list) {
  const dirs = list.map((f) => f.split("/").slice(0, -1));
  let common = dirs[0];
  for (const d of dirs) { let i = 0; while (i < common.length && common[i] === d[i]) i++; common = common.slice(0, i); }
  return common.length ? common.join("/") + "/" : "";
}
function fileNode({ model, src }, { f, g, name }, { nodes, summaryOf }) {
  const text = src.get(f);
  return { id: fid(f), parent: g, name, summary: noteFor(model, f) || summaryOf(f, text), kind: "file", path: f, lines: text.split("\n").length, depth: nodes.get(g).depth + 1 };
}
export function addFileNodes(project, { nodes, owner, summaryOf }) {
  const byGroup = new Map(), namesOf = fileNamer([...owner.keys()]);
  for (const [f, g] of owner) getOrAdd(byGroup, g, () => []).push(f);
  for (const [g, list] of byGroup) {
    const pre = commonFolder(list), names = namesOf(list);
    for (const f of list.sort()) nodes.set(fid(f), fileNode(project, { f, g, name: names.get(f) }, { nodes, summaryOf }));
    if (pre) nodes.get(g).paths = [pre];
  }
  return byGroup;
}
function storeFor({ model }, nodes) {
  const stores = [...nodes.values()].filter((n) => n.kind === "datastore");
  return stores.find((n) => model.tables === n.id) || stores.find((n) => (findModel(model.root, n.id) || {}).tables) || stores[0];
}
// Files the datastore group already owns move into a group of their own, next to the tables.
function groupSchemaCode(nodes, store) {
  const own = [...nodes.values()].filter((n) => n.parent === store.id && n.kind === "file");
  if (!own.length) return;
  const cid = store.id + "-code";
  nodes.set(cid, { id: cid, parent: store.id, name: "Schema code", summary: "Table definitions and the database client", kind: "group", depth: store.depth + 1, paths: store.paths });
  for (const n of own) { n.parent = cid; n.depth++; }
}
export function addTableNodes(project, { nodes, tables, edges, warnings }) {
  if (!tables.size) return;
  const store = storeFor(project, nodes);
  if (!store) { warnings.push(`${tables.size} tables found but the model has no datastore to put them in`); return; }
  groupSchemaCode(nodes, store);
  for (const t of tables.values()) {
    nodes.set(tid(t.name), { id: tid(t.name), parent: store.id, name: t.name, summary: "", kind: "table", columns: t.columns, path: t.file, depth: store.depth + 1 });
    for (const r of t.refs) edges.add(tid(t.name), tid(r), { label: "", w: 2 });
  }
  store.tables = tables.size;
}
export function tallyCounts(nodes, rootId) {
  const kids = new Map();
  for (const n of nodes.values()) if (n.parent) getOrAdd(kids, n.parent, () => []).push(n.id);
  (function tally(id) {
    const n = nodes.get(id);
    if (n.kind === "file") { n.files = 1; return; }
    if (n.kind === "table") { n.files = 0; n.lines = 0; return; }
    n.files = 0; n.lines = 0;
    for (const c of kids.get(id) || []) { tally(c); const k = nodes.get(c); n.files += k.files || 0; n.lines += k.lines || 0; }
  })(rootId);
}
