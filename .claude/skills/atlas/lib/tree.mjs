// Nodes from the model tree; leaf groups own files by glob (first match in tree order wins).
export function modelTree(root, globRe) {
  const nodes = new Map(), leafRules = [];
  (function add(n, parent, depth) {
    if (nodes.has(n.id)) throw new Error(`duplicate id ${n.id}`);
    nodes.set(n.id, { id: n.id, parent, name: n.name, summary: n.summary || "", kind: n.kind || (depth === 1 ? "container" : "group"), depth });
    if (n.paths) leafRules.push({ id: n.id, res: n.paths.map(globRe) });
    if (n.detect) nodes.get(n.id).detect = n.detect;
    if (n.quiet) nodes.get(n.id).quiet = true;
    for (const c of n.children || []) add(c, n.id, depth + 1);
  })(root, null, 0);
  return { nodes, leafRules };
}
export const ruleFor = (leafRules, f) => leafRules.find((r) => r.res.some((re) => re.test(f)));
export function findModel(root, id) {
  let hit = null;
  (function walk(n) { if (n.id === id) hit = n; (n.children || []).forEach(walk); })(root);
  return hit;
}
export function ownFiles(files, leafRules) {
  const owner = new Map(), unowned = [];
  for (const f of files) {
    const rule = ruleFor(leafRules, f);
    if (rule) owner.set(f, rule.id); else unowned.push(f);
  }
  return { owner, unowned };
}
