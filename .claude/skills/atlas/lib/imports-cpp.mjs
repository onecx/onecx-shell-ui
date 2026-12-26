// C/C++: #include, resolved the way the compiler does. A quoted include looks next to the including file
// first, then the include roots; an angle include only looks at the roots. "include" and "src" cover the usual
// layout (<project/thing.h> living in include/project/thing.h); override with "includeRoots" in the model.
import path from "node:path";

export function cppScanner({ model, fileSet }) {
  const cppRoots = (model.includeRoots || ["", "include", "src"]).map((r) => r.replace(/\/+$/, ""));
  return (f, text) => {
    const local = new Set(), external = [];
    for (const m of text.matchAll(/^[ \t]*#[ \t]*include[ \t]*(?:"([^"]+)"|<([^>]+)>)/gm)) {
      const spec = m[1] ?? m[2];
      const bases = m[1] ? [path.posix.join(path.posix.dirname(f), spec)] : [];
      for (const r of cppRoots) bases.push(r ? `${r}/${spec}` : spec);
      const hit = bases.map((b) => path.posix.normalize(b)).find((b) => fileSet.has(b));
      if (!hit) external.push(spec.split("/")[0]);
      else if (hit !== f) local.add(hit);
    }
    return { local: [...local], external };
  };
}
