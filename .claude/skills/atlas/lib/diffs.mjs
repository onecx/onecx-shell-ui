// Diffs, one git show per commit, capped per file and overall; kept out of the page.
const CAP_FILE = 30000;

const gitArgs = (c) => (c.turn ? ["diff", "--no-color", "-U3", "-M", c.base, c.head] : ["show", "--format=", "--no-color", "-U3", "-M", "--diff-merges=first-parent", "--end-of-options", c.h]);
// The diff of each file on the map, and where its first change starts.
function fileDiffs(c, out) {
  const onMap = new Set(c.files.map((f) => f.p)), per = {};
  let size = 0;
  for (const chunk of out.split(/^(?=diff --git )/m)) {
    const m = chunk.match(/^diff --git a\/(.+?) b\/(.+)$/m); if (!m || !onMap.has(m[2])) continue;
    const body = chunk.length > CAP_FILE ? chunk.slice(0, CAP_FILE) + "\n… (cut)" : chunk;
    per[m[2]] = body; size += body.length;
    const f = c.files.find((x) => x.p === m[2]), hl = body.match(/^@@ -\d+(?:,\d+)? \+(\d+)/m); if (f && hl) f.line = +hl[1];
  }
  return { per, size };
}
export function readDiffs({ commits, turns }, { git, argVal }) {
  const diffs = {}, capAll = +(argVal("--diff-cap") || 3e6);
  let total = 0;
  for (const c of [...turns].reverse().concat([...commits].reverse())) {
    if (total > capAll || !c.files.length) continue;
    const out = git(gitArgs(c)); if (!out) continue;
    const { per, size } = fileDiffs(c, out.toString());
    total += size;
    diffs[c.h] = per;
  }
  return diffs;
}
