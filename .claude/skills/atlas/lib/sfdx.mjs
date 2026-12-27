// Salesforce DX: each package directory in sfdx-project.json is one Apex namespace (force-app, 2gp-packages/<name>, …).
import fs from "node:fs";
import path from "node:path";
import { isApex } from "./project.mjs";
import { getOrAdd } from "./text.mjs";

function packageDirs(repo) {
  try {
    return JSON.parse(fs.readFileSync(path.join(repo, "sfdx-project.json"), "utf8")).packageDirectories.map((d) => String(d.path).replace(/^\.\//, "").replace(/\/+$/, "").replace(/^\.$/, "")).sort((a, b) => b.length - a.length);
  } catch {
    return [];
  }
}
export function sfdxRoots(repo) {
  const dirs = packageDirs(repo);
  return (f) => dirs.find((d) => !d || f.startsWith(d + "/")) ?? (f.match(/^(?:(.*?)\/)?main\/default\//) || [])[1] ?? "";
}
// LWC: "c/fooBar" -> lwc/fooBar/fooBar.js, "@salesforce/apex/[ns.]Class.method" -> Class.cls. Same package root first.
export function lwcResolver({ files }, rootOf) {
  const lwc = new Map(), apexClasses = new Map(); // component name / lowercased class name -> [{ f, root }]
  for (const f of files) {
    const m = f.match(/(?:^|\/)lwc\/([^/]+)\/([^/]+)\.(?:js|ts)$/);
    if (m && m[1] === m[2]) getOrAdd(lwc, m[1], () => []).push({ f, root: rootOf(f) });
    if (isApex(f) && f.endsWith(".cls")) getOrAdd(apexClasses, path.basename(f, ".cls").toLowerCase(), () => []).push({ f, root: rootOf(f) });
  }
  const pickRoot = (list, f) => list && (list.find((x) => x.root === rootOf(f)) || list[0]).f;
  return (f, s) => {
    let m = s.match(/^c\/(\w+)$/);
    if (m) return pickRoot(lwc.get(m[1]), f);
    m = s.match(/^@salesforce\/apex\/([\w.]+)$/);
    if (!m) return null;
    const p = m[1].split(".");
    return pickRoot(apexClasses.get((p.length > 2 ? p[1] : p[0]).toLowerCase()), f);
  };
}
