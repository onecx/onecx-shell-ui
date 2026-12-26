// atlas-preview.mjs: checking the pull request's model.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { checkModel, readModel } from "./atlas-preview.mjs";
import { tempDir } from "./atlas-preview.test-support.mjs";

const root = { id: "world", children: [] };

test("given a model without repo, when checked, then it is accepted", () => {
  assert.deepEqual(checkModel({ root }), []);
});

test("given repo \"..\", when checked, then it is accepted", () => {
  assert.deepEqual(checkModel({ repo: "..", root }), []);
});

test("given a repo under the home folder, when checked, then it is rejected", () => {
  assert.deepEqual(checkModel({ repo: "~", root }), ['model.repo must be absent or ".." (got "~")']);
});

test("given a repo outside the checkout, when checked, then it is rejected", () => {
  assert.deepEqual(checkModel({ repo: "../..", root }), ['model.repo must be absent or ".." (got "../..")']);
});

test("given a model without root.id, when checked, then it is rejected", () => {
  assert.deepEqual(checkModel({ root: { children: [] } }), ["model.root.id is missing"]);
});

test("given a plain model name, when checked, then it is accepted", () => {
  assert.deepEqual(checkModel({ name: "OneCX AI Workflows", root }), []);
});

test("given a model name with markup, when checked, then it is rejected", () => {
  assert.deepEqual(checkModel({ name: "x</title><script>alert(1)</script>", root }), ["model.name must be plain text without <, > or &"]);
});

test("given a model name that is not a string, when checked, then it is rejected", () => {
  assert.deepEqual(checkModel({ name: { toString: null }, root }), ["model.name must be plain text without <, > or &"]);
});

test("given a model that is a link, when read, then it is refused", () => {
  const dir = tempDir();
  fs.writeFileSync(path.join(dir, "secret"), "{}");
  fs.symlinkSync(path.join(dir, "secret"), path.join(dir, "model.json"));

  assert.throws(() => readModel(path.join(dir, "model.json")), /not a link/);
});

test("given a model folder that is a link, when read, then it is refused", () => {
  const dir = tempDir();
  fs.mkdirSync(path.join(dir, "real"));
  fs.writeFileSync(path.join(dir, "real", "model.json"), "{}");
  fs.symlinkSync(path.join(dir, "real"), path.join(dir, ".atlas"));

  assert.throws(() => readModel(path.join(dir, ".atlas", "model.json")), /not a link/);
});

test("given a model that is not JSON, when read, then the error does not quote it", () => {
  const file = path.join(tempDir(), "model.json");
  fs.writeFileSync(file, "TOKEN=abc");

  assert.throws(() => readModel(file), { message: "the model is not valid JSON" });
});
