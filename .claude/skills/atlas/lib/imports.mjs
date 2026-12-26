// Imports, per language. Each scanner returns { local: [file], external: [package-ish name] }.
import { langOf } from "./project.mjs";
import { sfdxRoots } from "./sfdx.mjs";
import { jsScanner } from "./imports-js.mjs";
import { jvmScanner } from "./imports-jvm.mjs";
import { pyScanner } from "./imports-py.mjs";
import { rustScanner } from "./imports-rust.mjs";
import { cppScanner } from "./imports-cpp.mjs";
import { goScanner } from "./imports-go.mjs";

export function importScanner(project) {
  const rootOf = sfdxRoots(project.repo);
  const importsOf = { js: jsScanner(project, rootOf), jvm: jvmScanner(project, rootOf), py: pyScanner(project), rs: rustScanner(project), go: goScanner(project), cpp: cppScanner(project) };
  return {
    js: importsOf.js,
    scan: (f, text) => importsOf[langOf(f)]?.(f, text) ?? { local: [], external: [] },
  };
}
