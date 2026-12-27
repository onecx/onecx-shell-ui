// The map itself: groups, files and tables as nodes, and the edges between them.
import { importScanner } from "./imports.mjs";
import { readTables } from "./tables.mjs";
import { summarizer } from "./summary.mjs";
import { edgeSet, pruneEdges } from "./edges.mjs";
import { addCodeEdges, addModelLinks } from "./file-edges.mjs";
import { addTableEdges } from "./table-edges.mjs";
import { addFileNodes, addTableNodes, tallyCounts } from "./nodes.mjs";
import { modelTree, ownFiles } from "./tree.mjs";

function connect(project, { nodes, owner, scanner, db, globRe }) {
  const edges = edgeSet(), warnings = [];
  const externals = [...nodes.values()].filter((n) => n.detect);
  const usedExternal = addCodeEdges(project, { edges, scan: scanner.scan, owner, externals, globRe });
  addTableEdges(project, { ...db, owner, edges, js: scanner.js });
  addModelLinks(project, { edges, nodes, usedExternal, warnings, globRe });
  return { edges, warnings, externals, usedExternal };
}
function unused({ leafRules, byGroup, externals, usedExternal }) {
  return [
    ...leafRules.filter((r) => !byGroup.has(r.id)).map((r) => `group "${r.id}" owns no files`),
    ...externals.filter((x) => !usedExternal.has(x.id)).map((x) => `outside service "${x.id}" is never used`),
  ];
}
export function buildGraph(project, globRe) {
  const { model } = project;
  const { nodes, leafRules } = modelTree(model.root, globRe);
  const { owner, unowned } = ownFiles(project.files, leafRules);
  const scanner = importScanner(project);
  const db = readTables(project);
  const summaryOf = summarizer(model);
  const { edges, warnings, externals, usedExternal } = connect(project, { nodes, owner, scanner, db, globRe });
  const byGroup = addFileNodes(project, { nodes, owner, summaryOf });
  addTableNodes(project, { nodes, tables: db.tables, edges, warnings });
  pruneEdges(edges, nodes, db.drizzleFiles);
  tallyCounts(nodes, model.root.id);
  for (const n of nodes.values()) delete n.detect;
  warnings.push(...unused({ leafRules, byGroup, externals, usedExternal }));
  return { nodes, edges, warnings, owner, unowned, leafRules, scan: scanner.scan, tables: db.tables };
}
