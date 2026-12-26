// The tables of the repo. Each table: { name, columns: [{ n, t, k: "pk"|"fk"|"" }], refs: [table], file, sym (the code
// name that points at it) }.
import fs from "node:fs";
import path from "node:path";
import { langOf } from "./project.mjs";
import { drizzleTables, jpaTables } from "./tables-code.mjs";
import { prismaTables, sqlTables } from "./tables-schema.mjs";

function addTable(tables, t) {
  if (!tables.has(t.name)) { tables.set(t.name, t); return; }
  const o = tables.get(t.name);
  for (const c of t.columns) if (!o.columns.some((x) => x.n === c.n)) o.columns.push(c);
  o.refs.push(...t.refs);
}
const inCode = { js: drizzleTables, jvm: jpaTables };
function fromCode({ files, src }) {
  const found = files.flatMap((f) => inCode[langOf(f)]?.(f, src.get(f)) ?? []);
  const sql = files.filter((f) => langOf(f) === "js" || langOf(f) === "py").flatMap((f) => sqlTables(f, src.get(f)));
  return [...found, ...sql];
}
// SQL migrations and Prisma schemas live outside the code files.
function fromSchemaFiles({ repo, repoFiles }) {
  return repoFiles.filter((f) => /\.(sql|prisma)$/.test(f)).sort().flatMap((f) => {
    const text = fs.readFileSync(path.join(repo, f), "utf8");
    return f.endsWith(".sql") ? sqlTables(f, text) : prismaTables(f, text);
  });
}
export function readTables(project) {
  const tables = new Map();
  for (const t of [...fromCode(project), ...fromSchemaFiles(project)]) addTable(tables, t);
  // refs can name a table, a Drizzle variable or a JPA/Prisma class: normalise to table names
  const bySym = new Map([...tables.values()].filter((t) => t.sym).map((t) => [t.sym, t.name]));
  for (const t of tables.values()) t.refs = [...new Set(t.refs.map((r) => (tables.has(r) ? r : bySym.get(r))).filter((r) => r && r !== t.name))];
  return { tables, bySym, drizzleFiles: new Set([...tables.values()].filter((t) => t.symRefs).map((t) => t.file)) };
}
