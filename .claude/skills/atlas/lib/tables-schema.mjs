// Tables declared as schema: SQL CREATE TABLE and Prisma models.
import { block, topLevel } from "./text.mjs";

function sqlColumn(part, refs) {
  const r = part.match(/references\s+(?:["`]?\w+["`]?\.)?["`]?(\w+)/i); if (r) refs.push(r[1]);
  if (/^(constraint|primary\s+key|foreign\s+key|unique|check|exclude)\b/i.test(part)) return null;
  const c = part.match(/^["`]?(\w+)["`]?\s+([\w]+(?:\s*\([^)]*\))?)/); if (!c) return null;
  return { n: c[1], t: c[2].toLowerCase(), k: /primary\s+key/i.test(part) ? "pk" : r ? "fk" : "" };
}
// SQL CREATE TABLE: in .sql files, and in strings inside JS and Python code (node:sqlite, sqlite3, raw drivers).
export function sqlTables(f, text) {
  return [...text.matchAll(/create\s+table\s+(?:if\s+not\s+exists\s+)?(?:["`]?\w+["`]?\.)?["`]?(\w+)["`]?\s*\(/gi)].map((m) => {
    const refs = [];
    const cols = topLevel(block(text, m.index + m[0].length - 1)).map((part) => sqlColumn(part, refs)).filter(Boolean);
    return { name: m[1], columns: cols, refs, file: f, sql: true };
  });
}
function prismaFields(body) {
  const cols = [], refs = [];
  for (const line of body.split("\n")) {
    const c = line.trim().match(/^(\w+)\s+(\w+)(\[\])?(\?)?\s*(.*)$/); if (!c || c[1].startsWith("@@")) continue;
    if (/@relation/.test(c[5])) { refs.push(c[2]); continue; }
    if (c[3]) continue;
    cols.push({ n: (c[5].match(/@map\("(\w+)"\)/) || [])[1] || c[1], t: c[2], k: /@id\b/.test(c[5]) ? "pk" : "" });
  }
  return { cols, refs };
}
export function prismaTables(f, text) {
  return [...text.matchAll(/^model\s+(\w+)\s*\{([\s\S]*?)^\}/gm)].map((m) => {
    const { cols, refs } = prismaFields(m[2]);
    return { name: (m[2].match(/@@map\("(\w+)"\)/) || [])[1] || m[1], columns: cols, refs, file: f, sym: m[1] };
  });
}
