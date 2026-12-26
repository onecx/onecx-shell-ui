// atlas-preview.mjs: the pull request comment.
import { test } from "node:test";
import assert from "node:assert/strict";
import { comment, MARKER } from "./atlas-preview.mjs";

test("given drift, when commented, then the artifact is linked and the drift listed", () => {
  const body = comment({ drift: { other: ["src/new/b.ts"], emptyGroups: ["legacy"] }, artifactUrl: "https://x/artifacts/1", artifact: "atlas-pr-7", sha: "0123456789abcdef" });
  assert.ok(body.startsWith(MARKER));
  assert.match(body, /\[download atlas-pr-7\]\(https:\/\/x\/artifacts\/1\)/);
  assert.match(body, /`0123456`/);
  assert.match(body, /1 new file in Other/);
  assert.match(body, /- <code>src\/new\/b&#46;ts<\/code>/);
  assert.match(body, /- <code>legacy<\/code>/);
});

test("given a file name with markup, when commented, then it is escaped", () => {
  const body = comment({ drift: { other: ["src/a`b<img>&.ts"], emptyGroups: [] }, artifactUrl: "u", sha: "abcdef1" });
  assert.match(body, /- <code>src\/a&#96;b&lt;img&gt;&amp;&#46;ts<\/code>/);
  assert.doesNotMatch(body, /<img>/);
});

const listItem = (name) => comment({ drift: { other: [name], emptyGroups: [] }, artifactUrl: "u", sha: "abcdef1" }).split("\n").find((l) => l.startsWith("- "));

test("given a markdown link as file name, when commented, then it is shown as text", () => {
  assert.equal(listItem("![x](https://e.example/p)"), "- <code>&#33;&#91;x&#93;&#40;https&#58;//e&#46;example/p&#41;</code>");
});

test("given emphasis characters in a file name, when commented, then they are kept", () => {
  assert.equal(listItem("__init__*~|\\$.py"), "- <code>&#95;&#95;init&#95;&#95;&#42;&#126;&#124;&#92;&#36;&#46;py</code>");
});

test("given a line break in a file name, when commented, then it stays in its list item", () => {
  assert.equal(listItem("a\n# b"), "- <code>a&#10;# b</code>");
});

test("given a failed drift check, when commented, then the artifact and the run are linked", () => {
  const body = comment({ artifactUrl: "https://x/artifacts/1", sha: "0123456789", driftFailed: "https://run/2" });
  assert.match(body, /\[download atlas preview\]\(https:\/\/x\/artifacts\/1\)/);
  assert.match(body, /drift check failed.*https:\/\/run\/2/s);
  assert.doesNotMatch(body, /could not be built|in Other/);
});

test("given no drift, when commented, then there are no drift sections", () => {
  const body = comment({ drift: { other: [], emptyGroups: [] }, artifactUrl: "u", sha: "abcdef1" });
  assert.doesNotMatch(body, /Other|no longer/);
});

test("given a long drift list, when commented, then it is capped", () => {
  const other = Array.from({ length: 25 }, (_, i) => `f${i}.ts`);
  const body = comment({ drift: { other, emptyGroups: [] }, artifactUrl: "u", sha: "abcdef1" });
  assert.match(body, /… and 5 more/);
});

test("given a failed build, when commented, then the run is linked", () => {
  const body = comment({ failed: "https://run/1" });
  assert.ok(body.startsWith(MARKER));
  assert.match(body, /could not be built.*https:\/\/run\/1/s);
});
