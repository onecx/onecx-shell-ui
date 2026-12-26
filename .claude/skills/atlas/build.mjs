#!/usr/bin/env node
// Atlas builder: a model (the meaning: boxes, names, which files each group owns) + a scan of the repo (the facts:
// files, imports, outside services) -> one self-contained HTML page. The parts are in lib/.
//
//   node build.mjs <repo>/.atlas/model.json [--out file.html] [--share]
//   --share: the copy to publish. Leaves out the repo's local path (and with it the editor button).
//
// The repo is model.repo (relative to the model file), or the folder above .atlas/. The page goes beside the model.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { loadProject } from "./lib/project.mjs";
import { buildGraph } from "./lib/graph.mjs";
import { readHistory } from "./lib/history.mjs";
import { redactor } from "./lib/redact.mjs";
import { collectSource } from "./lib/source.mjs";
import { writeOutput } from "./lib/output.mjs";
import { report } from "./lib/report.mjs";

const globRe = (g) => new RegExp("^" + g.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*\*\/?/g, "\u0000").replace(/\*/g, "[^/]*").replace(/\?/g, "[^/]").replace(/\u0000/g, ".*") + "$");

// The command line and the model, plus the helpers that read them and the repo's git.
function readRun(args) {
  const modelPath = args.find((a) => !a.startsWith("--"));
  if (!modelPath) { console.error("usage: node build.mjs <model.json> [--out file.html]"); process.exit(1); }
  const model = JSON.parse(fs.readFileSync(modelPath, "utf8"));
  const modelDir = path.dirname(path.resolve(modelPath));
  const repo = path.resolve(modelDir, (model.repo || "..").replace(/^~/, process.env.HOME));
  const argVal = (k) => { const i = args.indexOf(k); return i > -1 ? args[i + 1] : null; };
  const git = (a, input) => { const r = spawnSync("git", ["-C", repo, ...a], { input, maxBuffer: 1 << 30 }); return r.status === 0 ? r.stdout : null; };
  const outArg = args.indexOf("--out");
  const out = outArg > -1 ? path.resolve(args[outArg + 1]) : path.join(modelDir, "atlas.html");
  return { args, argVal, git, model, modelPath, repo, out };
}
function pageData({ model }, { nodes, edges }, { history, source }) {
  return {
    name: model.name, theme: model.theme, generated: new Date().toISOString().slice(0, 10),
    root: model.root.id, open: model.open || [], history, source: source ? "source.json" : null,
    nodes: [...nodes.values()],
    edges: [...edges.map.values()].map((e) => ({ s: e.s, t: e.t, w: e.w, l: [...e.labels] })),
  };
}
function main(args) {
  const run = readRun(args), { model, repo } = run;
  const project = loadProject({ model, repo, exclude: (model.exclude || []).map(globRe) });
  const graph = buildGraph(project, globRe);
  const { history, diffs } = readHistory(run, graph);
  const secrets = redactor();
  const source = collectSource(run, project, { ...graph, redact: secrets.redact });
  const data = pageData(run, graph, { history, source });
  const template = path.join(path.dirname(fileURLToPath(import.meta.url)), "viewer.html");
  writeOutput(run, { model, data, template, diffs, source, owner: graph.owner, redact: secrets.redact });
  report(run, { ...graph, files: project.files, data, history, source, masked: secrets.masked() });
}
main(process.argv.slice(2));
