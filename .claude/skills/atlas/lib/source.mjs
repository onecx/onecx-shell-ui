// Source for "Ask Claude": a side file the page loads on the first question, then sends only the code under the
// box asked about (see ASK limits in viewer.html). Limits: files over FILE_KB go as outlines only; once the total
// passes --source-kb (default 3072), the least-connected files go as outlines only. Off with --no-source or
// "source": false in the model.
import { langOf } from "./project.mjs";

const FILE_KB = 100;
const DECL = {
  js: /^\s*(export\s+(default\s+)?)?(async\s+)?(function\*?|class|interface|type|enum|const|let)\s+[\w$]+|^\s*export\s+\{|^\s*(public|private|protected|static|async|get|set)?\s*[\w$]+\s*\([^)]*\)\s*[:{]/,
  jvm: /^\s*(@\w+|((public|private|protected|internal|static|final|abstract|open|data|override|suspend)\s+)*(class|interface|enum|record|object|fun|val|var|void|[A-Z][\w<>,\[\] ?]*)\s+\w+\s*[({=:<]?)/,
  py: /^\s*(async\s+)?(def|class)\s+\w+|^[A-Z_][A-Z0-9_]*\s*=/,
  rs: /^\s*(pub(\([\w:\s]+\))?\s+)?((async|const|unsafe)\s+)*(fn|struct|enum|trait|impl|mod|type|static|const|macro_rules!)\b/,
  cpp: /^\s*(#\s*define\s+\w+|(template\s*<.*>\s*)?(class|struct|union|namespace|enum(\s+class)?|using)\s+\w+|[\w~][\w:*&<>, ]*\([^)]*\)\s*(const\s*)?[{;:])/,
  go: /^(func|type|var|const)\b/,
};
function outline(f, text) {
  const re = DECL[langOf(f)] || DECL.js;
  return text.split("\n").filter((l) => re.test(l) && l.trim().length > 2).slice(0, 40).map((l) => l.replace(/\s+$/, "").slice(0, 160)).join("\n");
}
// The placed files, best connected first, then smallest.
function byConnections({ src }, { owner, edges }) {
  const deg = new Map();
  for (const e of edges.map.values()) for (const x of [e.s, e.t]) if (x.startsWith("f:")) deg.set(x.slice(2), (deg.get(x.slice(2)) || 0) + e.w);
  return [...owner.keys()].sort((a, b) => (deg.get(b) || 0) - (deg.get(a) || 0) || src.get(a).length - src.get(b).length);
}
export function collectSource({ args, argVal }, project, { owner, edges, redact }) {
  if (args.includes("--no-source") || project.model.source === false) return null;
  const TOTAL = (+(argVal("--source-kb")) || 3072) * 1024;
  let total = 0, full = 0, outl = 0;
  const files = {};
  for (const f of byConnections(project, { owner, edges })) {
    const t = redact(project.src.get(f));
    if (t.length <= FILE_KB * 1024 && total + t.length <= TOTAL) { files[f] = { t }; total += t.length; full++; }
    else { files[f] = { o: outline(f, t) }; total += files[f].o.length; outl++; }
  }
  return { files, full, outl, kb: Math.round(total / 1024) };
}
