// Tables declared in code: Drizzle (pgTable/mysqlTable/sqliteTable) and JPA @Entity classes.
import { block, snake, topLevel } from "./text.mjs";

function drizzleColumn(part, refs) {
  const c = part.match(/^(\w+)\s*:\s*(\w+)\s*\(\s*(?:["'`](\w+)["'`])?/); if (!c) return null;
  const r = part.match(/references\(\s*\(\)\s*(?::\s*\w+\s*)?=>\s*(\w+)\./);
  if (r) refs.push(r[1]);
  return { n: c[3] || snake(c[1]), t: c[2].replace(/Enum$/, " enum"), k: /primaryKey\(/.test(part) ? "pk" : r ? "fk" : "" };
}
export function drizzleTables(f, text) {
  return [...text.matchAll(/export\s+const\s+(\w+)\s*=\s*(?:pg|mysql|sqlite)Table\(\s*["'`](\w+)["'`]\s*,\s*\{/g)].map((m) => {
    const refs = [];
    const cols = topLevel(block(text, m.index + m[0].length - 1)).map((part) => drizzleColumn(part, refs)).filter(Boolean);
    return { name: m[2], columns: cols, refs, file: f, sym: m[1], symRefs: true };
  });
}
const columnName = (ann, field, rel) => (ann.join(" ").match(/@(?:Join)?Column\s*\([^)]*name\s*=\s*"(\w+)"/) || [])[1] || (rel ? snake(field) + "_id" : snake(field));
// Adds the column a field line declares, given the annotations above it.
function jpaColumn(line, ann, { cols, refs }) {
  const fm = line.match(/^(?:private|protected|public)\s+(?!static|final)([\w<>,.? ]+?)\s+(\w+)\s*(?:=[^;]*)?;/);
  if (!fm || ann.some((a) => /@Transient|@OneToMany|@ManyToMany/.test(a))) return;
  const rel = ann.some((a) => /@(ManyToOne|OneToOne)/.test(a));
  const cn = columnName(ann, fm[2], rel);
  if (rel) refs.push(fm[1]);
  cols.push({ n: cn, t: rel ? "→ " + fm[1] : fm[1], k: ann.some((a) => /@Id\b/.test(a)) ? "pk" : rel ? "fk" : "" });
}
function braceDepth(line, depth) {
  for (const c of line.replace(/"[^"]*"/g, "")) { if (c === "{") depth++; if (c === "}") depth--; }
  return depth;
}
const endsAnnotations = (t) => !!t && !["@", "//", "*", "/*"].some((p) => t.startsWith(p));
function jpaFields(body) {
  const found = { cols: [], refs: [] };
  let ann = [], depth = 0;
  for (const line of body.split("\n")) {
    const t = line.trim();
    if (depth === 0 && t.startsWith("@")) ann.push(t);
    else if (depth === 0) {
      jpaColumn(t, ann, found);
      if (endsAnnotations(t)) ann = [];
    }
    depth = braceDepth(line, depth);
    if (depth < 0) break;
  }
  return found;
}
export function jpaTables(f, text) {
  if (!/@Entity\b/.test(text)) return [];
  const cls = (text.match(/@Entity[\s\S]*?\bclass\s+(\w+)/) || [])[1]; if (!cls) return [];
  const name = (text.match(/@Table\s*\(\s*name\s*=\s*"(\w+)"/) || [])[1] || snake(cls);
  const bodyStart = text.indexOf("{", text.indexOf("class " + cls));
  const { cols, refs } = jpaFields(text.slice(bodyStart + 1));
  return [{ name, columns: cols, refs, file: f, sym: cls, entity: true }];
}
