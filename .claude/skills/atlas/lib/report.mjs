// What the builder prints after writing the page.
import fs from "node:fs";
import path from "node:path";
import { fid } from "./edges.mjs";
import { langOf } from "./project.mjs";

function filesLine({ out }, { files, tables, owner, unowned, data }) {
  const langs = {};
  for (const f of files) {
    const lang = langOf(f) || "other";
    langs[lang] = (langs[lang] || 0) + 1;
  }
  console.log(`${files.length} files (${tables.size ? tables.size + " tables, " : ""}${Object.entries(langs).map(([k, v]) => `${v} ${k}`).join(", ")}), ${owner.size} placed, ${unowned.length} unplaced, ${data.edges.length} edges -> ${out}`);
}
function gaps({ owner, unowned, nodes, warnings }) {
  const bare = [...owner.keys()].filter((f) => !nodes.get(fid(f)).summary);
  if (unowned.length) console.log("unplaced:\n  " + unowned.join("\n  "));
  if (bare.length) console.log(`no summary (add to "notes"): ${bare.length}\n  ` + bare.join("\n  "));
  if (warnings.length) console.log("warnings:\n  " + warnings.join("\n  "));
}
function historyLine({ out }, { history }) {
  if (!history) return;
  const ch = history.commits;
  console.log(`history: ${ch.length} commits${ch.length ? ` (${ch[0].d.slice(0, 10)} → ${ch[ch.length - 1].d.slice(0, 10)})` : ""}, ${ch.reduce((a, c) => a + c.files.length, 0)} file changes on the map, ${ch.reduce((a, c) => a + c.edges.add.length + c.edges.del.length, 0)} arrow changes, ${history.turns.length} agent turns, diffs ${history.diffs ? Math.round(fs.statSync(path.join(path.dirname(out), "diffs.json")).size / 1024) + " KB" : "off"}`);
}
function sourceLine({ source, masked }) {
  console.log(source ? `source for Ask: ${source.full} files in full, ${source.outl} as outlines, ${source.kb} KB${masked ? `, ${masked} secret-looking values masked` : ""}` : "source for Ask: off");
}
// connections between groups (files rolled up), strongest first: the check that the grouping tells a true story
function connections({ nodes, edges }) {
  const g = (id) => { let n = nodes.get(id); while (n.kind === "file") n = nodes.get(n.parent); return n.id; };
  const agg = new Map();
  for (const e of edges.map.values()) { const a = g(e.s), b = g(e.t); if (a !== b) agg.set(a + " -> " + b, (agg.get(a + " -> " + b) || 0) + e.w); }
  console.log("connections:\n  " + [...agg].sort((x, y) => y[1] - x[1]).slice(0, 40).map(([k, w]) => `${k}  ${w}`).join("\n  "));
}
export function report(run, result) {
  filesLine(run, result);
  gaps(result);
  historyLine(run, result);
  sourceLine(result);
  if (run.args.includes("--summary")) connections(result);
}
