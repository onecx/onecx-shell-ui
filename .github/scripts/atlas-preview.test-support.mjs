// Temporary folders for the atlas-preview tests, removed when the test file ends.
import { after } from "node:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const tempDirs = [];
after(() => tempDirs.forEach((dir) => fs.rmSync(dir, { recursive: true, force: true })));

export function tempDir() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "atlas-preview-"));
  tempDirs.push(dir);
  return dir;
}
