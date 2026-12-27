// Small text helpers shared by the scanners.
export const snake = (x) => x.replace(/([a-z0-9])([A-Z])/g, "$1_$2").toLowerCase();
export const rsStrip = (t) => t.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/\/\/[^\n]*/g, "");
export const packageName = (s) => (s.startsWith("@") ? s.split("/").slice(0, 2).join("/") : s.split("/")[0]);
export const getOrAdd = (map, key, make) => map.get(key) || map.set(key, make()).get(key);

const bracket = (c) => ("({[".includes(c) ? 1 : ")}]".includes(c) ? -1 : 0);
// The index a comment starting at `i` ends on, or null if none starts there.
function commentEnd(body, i) {
  const two = body.slice(i, i + 2);
  if (two === "//") { const e = body.indexOf("\n", i); return e < 0 ? body.length : e; }
  if (two === "/*") { const e = body.indexOf("*/", i + 2); return e < 0 ? body.length : e + 1; }
  return null;
}
function inString(st, body, i) {
  const c = body[i];
  st.cur += c;
  if (c === "\\") st.cur += body[++i] || "";
  else if (c === st.quote) st.quote = null;
  return i;
}
function inCode(st, body, i) {
  const skipped = commentEnd(body, i);
  if (skipped !== null) return skipped;
  const c = body[i];
  if (c === '"' || c === "'" || c === "`") st.quote = c;
  st.depth += bracket(c);
  if (c === "," && st.depth === 0) { st.parts.push(st.cur); st.cur = ""; } else st.cur += c;
  return i;
}
// split "a: x(), b: y({..})" at depth-0 commas, ignoring strings and comments
export function topLevel(body) {
  const st = { parts: [], depth: 0, cur: "", quote: null };
  for (let i = 0; i < body.length; i++) i = st.quote ? inString(st, body, i) : inCode(st, body, i);
  if (st.cur.trim()) st.parts.push(st.cur);
  return st.parts.map((x) => x.trim()).filter(Boolean);
}
// the text between the bracket at `open` and its match
export function block(text, open) {
  let d = 0;
  for (let i = open; i < text.length; i++) {
    d += bracket(text[i]);
    if (d === 0 && bracket(text[i]) === -1) return text.slice(open + 1, i);
  }
  return "";
}
