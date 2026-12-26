// Code -> table: Drizzle tables imported by name, Supabase .from("t"), JPA repositories and entities.
import { fid, tid } from "./edges.mjs";
import { langOf } from "./project.mjs";
import { rsStrip } from "./text.mjs";

const importedName = (x) => x.trim().split(/\s+as\s+/)[0].replace(/^type\s+/, "");
function drizzleImports({ f, text }, { tables, bySym, drizzleFiles, js, edges }) {
  for (const m of text.matchAll(/import\s*(?:type\s*)?\{([^}]*)\}\s*from\s*['"]([^'"]+)['"]/g)) {
    const hit = js(f, `import x from "${m[2]}"`).local[0];
    if (!hit || !drizzleFiles.has(hit)) continue;
    for (const nm of m[1].split(",").map(importedName)) if (bySym.has(nm) && tables.get(bySym.get(nm)).file === hit) edges.add(fid(f), tid(bySym.get(nm)), { label: "SQL" });
  }
}
function supabase({ f, text }, { tables, edges }) {
  for (const m of text.matchAll(/\.from\(\s*["'](\w+)["']\s*\)/g)) if (tables.has(m[1])) edges.add(fid(f), tid(m[1]), { label: "SQL" });
}
// raw SQL in strings: SELECT … FROM t, INSERT INTO t, UPDATE t, JOIN t
function rawSql({ f, text }, { tables, edges }) {
  for (const m of text.matchAll(/\b(?:FROM|INTO|UPDATE|JOIN|TABLE)\s+["`]?(\w+)/g)) if (tables.has(m[1])) edges.add(fid(f), tid(m[1]), { label: "SQL" });
}
// SeaORM entities, and table names after a SQL keyword inside string literals (sqlx and friends)
function rustSql({ f, text }, { tables, edges }) {
  for (const m of text.matchAll(/\btable_name\s*=\s*"(\w+)"/g)) if (tables.has(m[1])) edges.add(fid(f), tid(m[1]), { label: "maps" });
  for (const s of rsStrip(text).matchAll(/"(?:\\.|[^"\\])*"/g)) for (const m of s[0].matchAll(/\b(?:from|join|into|update)\s+(?:\w+\.)?(\w+)/gi)) if (tables.has(m[1])) edges.add(fid(f), tid(m[1]), { label: "SQL" });
}
function jpa({ f, text }, { tables, repoOf, edges }) {
  for (const t of tables.values()) if (t.entity && t.file === f) edges.add(fid(f), tid(t.name), { label: "maps" });
  for (const [r, name] of repoOf) if (new RegExp(`\\b${r}\\b`).test(text) && tables.get(name).file !== f) edges.add(fid(f), tid(name), { label: "JPA" });
}
const READERS = { js: [drizzleImports, supabase, rawSql], py: [rawSql], rs: [rustSql], jvm: [jpa] };
export function addTableEdges({ files, src }, { owner, ...db }) {
  if (!db.tables.size) return;
  const repoOf = new Map([...db.tables.values()].filter((t) => t.entity).map((t) => [t.sym + "Repository", t.name]));
  for (const f of files) {
    if (!owner.has(f)) continue;
    const file = { f, text: src.get(f) };
    for (const read of READERS[langOf(f)] ?? []) read(file, { ...db, repoOf });
  }
}
