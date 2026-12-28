// Arrows that a change added or removed: imports of the changed code files before and after.
import { langOf } from "./project.mjs";

// Reads `<rev>:<path>` objects in one batch through git cat-file; missing ones are left out.
function readBlobs(git, want) {
  const blobs = new Map();
  if (!want.length) return blobs;
  const buf = git(["cat-file", "--batch"], want.join("\n") + "\n");
  let i = 0, k = 0;
  while (buf && i < buf.length && k < want.length) {
    const nl = buf.indexOf(10, i), hdr = buf.slice(i, nl).toString();
    if (/ missing$/.test(hdr)) { i = nl + 1; k++; continue; }
    const size = +hdr.split(" ")[2];
    blobs.set(want[k], buf.slice(nl + 1, nl + 1 + size).toString()); i = nl + 1 + size + 1; k++;
  }
  return blobs;
}
const afterKey = (c, f) => `${c.head}:${f.p}`;
const beforeKey = (c, f) => `${c.base}:${f.from || f.p}`;
function changedArrows(c, f, { blobs, scan, placeOf }) {
  const imp = (t, p) => (t == null ? new Set() : new Set(scan(p, t).local.map((x) => placeOf(x)).filter(Boolean)));
  const after = imp(blobs.get(afterKey(c, f)), f.p), before = imp(blobs.get(beforeKey(c, f)), f.from || f.p);
  const me = f.n;
  for (const t of after) if (!before.has(t) && t !== me) c.edges.add.push([me, t]);
  for (const t of before) if (!after.has(t) && t !== me) c.edges.del.push([me, t]);
}
export function addArrows(changes, { git, scan, placeOf }) {
  const code = changes.flatMap((c) => c.files.filter((f) => langOf(f.p)).map((f) => [c, f]));
  const blobs = readBlobs(git, code.flatMap(([c, f]) => [afterKey(c, f), beforeKey(c, f)]));
  for (const [c, f] of code) changedArrows(c, f, { blobs, scan, placeOf });
}
