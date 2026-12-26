// A file box is named by its path inside the group's common folder, as long as that's short (4 parts, 32 characters).
// Longer paths shrink to folder + name, or the class name alone for JVM/Apex files (Module/src/main/java/com/acme/…).
// Only clashing names reach further up, with "…" for what's skipped: "webapp/…/Startup". The JVM layout folders
// (src/main/java) never count, generic names (index, page, route, __init__) keep their folder, and a prefix every top-level module shares
// ("OrderService-") is dropped. The full path stays in the tooltip.
import { getOrAdd } from "./text.mjs";

const JVM_LAYOUT = /(^|\/)src\/(main|test)\/(java|kotlin|scala|groovy|resources)(?=\/)/;
const GENERIC = /^(index|page|layout|route|loading|error|template|default|not-found|mod|main|doc|__init__|__main__|package-info|\+page|\+layout|\+server)$/i;
const SHORT = { parts: 4, chars: 32 };
const JVM_FILE = /\.(java|kt|scala|groovy|cls|trigger)$/; // the class name is the identity: no folder unless it clashes

function modulePrefix(paths) {
  const tops = [...new Set(paths.filter((f) => f.includes("/")).map((f) => f.split("/")[0]))];
  let modPre = tops.length > 1 ? tops.reduce((a, b) => { let i = 0; while (i < a.length && a[i] === b[i]) i++; return a.slice(0, i); }) : "";
  modPre = modPre.slice(0, Math.max(modPre.search(/[-_.][^-_.]*$/) + 1, 0)); // cut back to a separator
  return modPre.length < 3 || tops.includes(modPre.replace(/[-_.]$/, "")) ? "" : modPre;
}
function segmenter(paths) {
  const modPre = modulePrefix(paths);
  return (f) => {
    const s = f.replace(/\.\w+$/, "").replace(JVM_LAYOUT, "").split("/");
    if (modPre && s.length > 1 && s[0].startsWith(modPre)) s[0] = s[0].slice(modPre.length);
    return s;
  };
}
// folders every file in the group shares are left out, as before
function commonDepth(all) {
  let common = Infinity;
  for (const s of all) { let i = 0; while (i < s.length - 1 && i < all[0].length - 1 && s[i] === all[0][i]) i++; common = Math.min(common, i); }
  return common;
}
// the tail a name starts from: the path inside the group if short, else folder + name; generic names keep folders
function tailRule(segs) {
  const common = commonDepth([...segs.values()]);
  const short = (s) => s.length - common <= SHORT.parts && s.slice(common).join("/").length <= SHORT.chars;
  // one style per group for JVM files: if any of them shrinks to its class name, they all do
  const jvmShrinks = [...segs].some(([f, s]) => JVM_FILE.test(f) && !short(s));
  const baseTail = (s, jvm) => {
    if (jvm && jvmShrinks) return 1;
    if (short(s)) return s.length - common;
    return jvm ? 1 : Math.min(2, s.length - common);
  };
  return (s, f) => {
    let t = baseTail(s, JVM_FILE.test(f));
    if (t === 1 && GENERIC.test(s[s.length - 1]) && s.length > 1) t = 2;
    while (t > 1 && t < s.length && /^[[(@]/.test(s[s.length - t])) t++; // keep [param], (group), @slot folders with their parent
    return t;
  };
}
// The name of one of several files sharing the tail `k`: as far up as it takes to differ from the others.
function widened([f, s, t], clash, k) {
  let pick = null;
  for (let d = t + 1; d <= s.length && !pick; d++) if (clash.every(([g, o]) => g === f || o[o.length - d] !== s[s.length - d])) pick = d;
  if (!pick) return s.join("/");
  return pick === t + 1 ? s.slice(-pick).join("/") : `${s[s.length - pick]}/…/${k}`;
}
// still the same (pathological layouts): fall back to the whole path
function wholePathIfSame(name) {
  const seen = new Map(); for (const n of name.values()) seen.set(n, (seen.get(n) || 0) + 1);
  for (const [f, n] of name) if (seen.get(n) > 1) name.set(f, f.replace(/\.\w+$/, ""));
  return name;
}
// `paths` are all placed files (for the shared module prefix); the result names one group's `list`.
export function fileNamer(paths) {
  const segsOf = segmenter(paths);
  return (list) => {
    const segs = new Map(list.map((f) => [f, segsOf(f)])), tailOf = tailRule(segs);
    const name = new Map(), byTail = new Map();
    for (const [f, s] of segs) { const t = tailOf(s, f), k = s.slice(-t).join("/"); name.set(f, k); getOrAdd(byTail, k, () => []).push([f, s, t]); }
    for (const [k, clash] of byTail) {
      if (clash.length < 2) continue;
      for (const entry of clash) name.set(entry[0], widened(entry, clash, k));
    }
    return wholePathIfSame(name);
  };
}
