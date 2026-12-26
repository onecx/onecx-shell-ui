// The repo being mapped: which files it holds, their text and their language.
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

export const LANG = { ".ts": "js", ".tsx": "js", ".mts": "js", ".cts": "js", ".js": "js", ".jsx": "js", ".mjs": "js", ".cjs": "js", ".java": "jvm", ".kt": "jvm", ".cls": "jvm", ".trigger": "jvm", ".py": "py", ".c": "cpp", ".cc": "cpp", ".cpp": "cpp", ".cxx": "cpp", ".h": "cpp", ".hh": "cpp", ".hpp": "cpp", ".hxx": "cpp", ".ipp": "cpp", ".go": "go", ".rs": "rs" };
// Salesforce Apex reads like Java. .cls is also LaTeX's class file, so Apex only counts inside classes/ (and triggers/).
const APEX_DIR = { ".cls": "classes", ".trigger": "triggers" };
export const isApex = (f) => { const d = APEX_DIR[path.extname(f)]; return !!d && f.split("/").slice(0, -1).includes(d); };
export const langOf = (f) => (APEX_DIR[path.extname(f)] && !isApex(f) ? undefined : LANG[path.extname(f)]);
// Build output is skipped by name only outside git: in a git repo, .gitignore says what is output, so a tracked
// scripts/build/ stays on the map. Third-party folders are skipped by name either way.
const OUTPUT = ["dist", "build", "target", "out", ".next", "coverage", "__pycache__"];
const THIRD_PARTY = ["node_modules", "venv", ".venv", "site-packages", "vendor", "Pods", ".gradle", "testdata"];

function gitFiles(repo) {
  const r = spawnSync("git", ["-C", repo, "ls-files", "-z", "--cached", "--others", "--exclude-standard"], { maxBuffer: 1 << 30 });
  return r.status === 0 ? r.stdout.toString().split("\0").filter((f) => f && fs.lstatSync(path.join(repo, f), { throwIfNoEntry: false })?.isFile()) : null;
}
// Whether a path listed by git is left off the map (hidden, third-party or excluded by the model).
function isSkipped(rel, { skip, exclude }) {
  return rel.split("/").some((name, i, parts) => {
    const sub = parts.slice(0, i + 1).join("/"), folder = i < parts.length - 1;
    return name.startsWith(".") || (folder && skip.includes(name)) || exclude.some((r) => r.test(sub) || (folder && r.test(sub + "/")));
  });
}
// Every file below `dir` that is not skipped, depth first in directory order.
export function* walkFiles(rules, dir = "") {
  for (const e of fs.readdirSync(path.join(rules.repo, dir), { withFileTypes: true })) {
    const rel = dir ? `${dir}/${e.name}` : e.name;
    if (e.name.startsWith(".") || rules.skip.includes(e.name) || rules.exclude.some((r) => r.test(rel) || r.test(rel + "/"))) continue;
    if (e.isDirectory()) yield* walkFiles(rules, rel);
    else yield { rel, dir, name: e.name };
  }
}
function listFiles(repo, exclude) {
  const listed = gitFiles(repo);
  const rules = { repo, exclude, skip: listed ? THIRD_PARTY : [...OUTPUT, ...THIRD_PARTY] };
  const repoFiles = listed ? listed.filter((f) => !isSkipped(f, rules)).sort() : Array.from(walkFiles(rules), (e) => e.rel);
  return { rules, repoFiles };
}
export function loadProject({ model, repo, exclude }) {
  const { rules, repoFiles } = listFiles(repo, exclude);
  const exts = model.extensions || Object.keys(LANG);
  const scanned = (rel) => { const name = path.basename(rel); return exts.includes(path.extname(name)) && !name.endsWith(".d.ts") && (!APEX_DIR[path.extname(name)] || isApex(rel)); };
  const files = repoFiles.filter(scanned);
  const src = new Map(files.map((f) => [f, fs.readFileSync(path.join(repo, f), "utf8")]));
  return { model, repo, rules, repoFiles, files, fileSet: new Set(files), src };
}
