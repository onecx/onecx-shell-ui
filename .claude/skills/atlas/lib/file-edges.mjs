// Edges from the code: imports, outside services, Next.js API calls, and the links the model adds by hand.
import { fid } from "./edges.mjs";

function labeller({ model, src }, globRe) {
  return (from, to) => { for (const r of model.labels || []) if (globRe(r.from).test(from) && globRe(r.to).test(to) && (!r.contains || src.get(from).includes(r.contains))) return r.label; return null; };
}
function usesService(detect, { text, external }, globRe) {
  const byPkg = (detect.packages || []).some((p) => external.some((k) => globRe(p).test(k)));
  const byHost = detect.hosts && new RegExp(`https?://[^\\s"'\`]*(${detect.hosts})`).test(text);
  const byText = detect.text && new RegExp(detect.text).test(text);
  return byPkg || byHost || byText;
}
function apiCalls({ model, files }, { f, text }, edges) {
  if (model.framework !== "next" || !f.startsWith("app/") || f.startsWith("app/api/")) return;
  for (const m of text.matchAll(/['"`]\/api\/([a-z0-9-]+)/g)) {
    const target = files.find((g) => g.startsWith(`app/api/${m[1]}/`) && /route\.tsx?$/.test(g));
    if (target) edges.add(fid(f), fid(target), { label: "HTTP" });
  }
}
export function addCodeEdges(project, { edges, scan, owner, externals, globRe }) {
  const usedExternal = new Set(), labelFor = labeller(project, globRe);
  for (const f of project.files) {
    if (!owner.has(f)) continue;
    const text = project.src.get(f), { local, external } = scan(f, text);
    for (const r of local) if (owner.has(r)) edges.add(fid(f), fid(r), { label: labelFor(f, r) });
    for (const x of externals) if (usesService(x.detect, { text, external }, globRe)) {
      edges.add(fid(f), x.id, { label: x.detect.label || "HTTPS" });
      usedExternal.add(x.id);
    }
    apiCalls(project, { f, text }, edges);
  }
  return usedExternal;
}
export function addModelLinks({ model, files, fileSet }, { edges, nodes, usedExternal, warnings, globRe }) {
  const refOf = (r) => (nodes.has(r) ? r : fileSet.has(r) ? fid(r) : null);
  for (const l of model.links || []) {
    const s = refOf(l.from), tos = l.to.includes("*") ? files.filter((f) => globRe(l.to).test(f)).map(fid) : [refOf(l.to)];
    if (!s) warnings.push(`link from unknown "${l.from}"`);
    for (const t of tos) if (t) edges.add(s, t, { label: l.label, w: l.weight || 10 }); else warnings.push(`link to unknown "${l.to}"`);
    if (nodes.has(l.from)) usedExternal.add(l.from); if (nodes.has(l.to)) usedExternal.add(l.to);
  }
}
