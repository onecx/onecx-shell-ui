// A file's own summary: its opening comment or docstring, first sentence.
// Legal banners are skipped whatever their first word ("ACME CONFIDENTIAL … Copyright (c) …"), but a summary that just
// mentions licences ("Checks license keys") is kept. "summaryIgnore" (a regex, case-insensitive) drops the rest.
import { langOf } from "./project.mjs";

const COMMENT = /^(?:\/\*\*?([\s\S]*?)\*\/|((?:\/\/[^\n]*\n?)+)|"""([\s\S]*?)"""|'''([\s\S]*?)'''|((?:#[^\n]*\n?)+))/;
const BANNER = /^(copyright|licen[cs]e|spdx)|copyright\s*(\(c\)|©|\d{4})|©|all rights reserved|confidential|proprietary|licensed under|spdx-license|permission is hereby granted|this file is part of/i;
// Comments for tools, not people: lint and type-check switches, editor modelines, coverage hints.
const DIRECTIVE = /^(eslint|deno-lint|deno-fmt|tslint|jshint|jslint|biome-ignore|prettier-ignore|istanbul|c8|@ts-|ts-(no)?check|global |noinspection|pylint|mypy|type:|noqa|flake8|pragma|fmt:|-\*-|vim?:|@flow|@jsx|@refresh|@vitest-environment|@jest-environment)/; // lowercase, as tools write them: "Global …" is prose
const DOC_TAG = /^@(description|file|fileoverview|overview)\b:?\s*/i;
// What is dropped above the opening comment, per language (imports, attributes, package lines).
const HEADER = {
  js: (body) => body.replace(/^\s*import[\s\S]*?from\s*["'][^"']+["'];?|^\s*import\s*["'][^"']+["'];?/gm, ""),
  rs: (body) => body.replace(/^\s*#!?\[[^\n]*\]\s*$/gm, "").replace(/^\s*(pub\s+)?(use|mod|extern\s+crate)\s[^;{]*;\s*$/gm, ""),
  go: (body) => body.replace(/^\/\/(go:build|\s*\+build|\s*Code generated)[^\n]*$/gm, "").replace(/^import\s*\([^)]*\)/m, "").replace(/^\s*(package|import)\s[^\n]*$/gm, ""),
};
const otherHeader = (body) => body.replace(/^\s*(package|import|from)\s[^\n]*$/gm, "").replace(/^#![^\n]*$/m, "");
// The run of comments at the top (annotations between them allowed), up to the first code.
function commentBlocks(body) {
  const blocks = [];
  for (let rest = body; blocks.length < 6; ) {
    rest = rest.replace(/^\s*(@\w+(\([^)]*\))?\s*)+(?=\/\*)/, "").trimStart();
    const m = rest.match(COMMENT);
    if (!m) break;
    blocks.push((m[1] ?? m[2] ?? m[3] ?? m[4] ?? m[5]).split("\n").map((l) => l.trim().replace(/^(\/\/+!?|\*|#+)\s?/, "")));
    rest = rest.slice(m[0].length);
  }
  return blocks;
}
const flat = (ls) => ls.filter((l) => !/^[-=*#/_~+ ]+$/.test(l)).join(" ").replace(/\s+/g, " ").trim(); // no ----- rules
const first = (t) => { const dot = t.search(/[.!?](\s|$)/); return dot > 15 ? t.slice(0, dot + 1) : t; };
// A doc tag says what the file is for: @description (ApexDoc, JSDoc), @file / @fileoverview / @overview.
function taggedSummary(blocks, skip) {
  for (const ls of blocks) {
    const i = ls.findIndex((l) => DOC_TAG.test(l));
    if (i < 0) continue;
    const end = ls.findIndex((l, j) => j > i && l.startsWith("@"));
    const t = flat([ls[i].replace(DOC_TAG, ""), ...ls.slice(i + 1, end < 0 ? undefined : end)]);
    if (t && !skip(t)) return t;
  }
  return "";
}
// Otherwise the first comment that isn't a legal banner or ignored.
// Past the first comment, a label ("Validation Rules", "IsLabel") isn't a summary: ask for three words.
function plainSummary(blocks, skip) {
  for (const [i, ls] of blocks.entries()) {
    const t = flat(ls.filter((l) => !l.startsWith("@")));
    if (t && !skip(t) && (i === 0 || t.split(" ").length >= 3)) return t;
  }
  return "";
}
function nextRouteSummary(f) {
  const route = "/" + f.slice(4).replace(/(^|\/)(page|route|layout)\.tsx?$/, "").replace(/\.(tsx?|mts)$/, "");
  if (/page\.tsx$/.test(f)) return `Page at ${route}`;
  return /route\.tsx?$/.test(f) ? `Route ${route}` : "";
}
function compileIgnore(pattern) {
  try { return pattern ? new RegExp(pattern, "i") : null; }
  catch (e) { console.error(`summaryIgnore isn't a valid regex: ${e.message}`); process.exit(1); }
}
const clip = (s) => (s.length > 120 ? s.slice(0, 117).replace(/\s\S*$/, "") + "…" : s);
export function summarizer(model) {
  const summaryIgnore = compileIgnore(model.summaryIgnore);
  // Judged on the sentence that would show: a real summary may credit someone's MIT code further down.
  // Banners say so up front; a description that credits ported code mid-sentence keeps its place.
  const skip = (t) => BANNER.test(first(t).slice(0, 60)) || DIRECTIVE.test(t) || summaryIgnore?.test(first(t));
  return (f, text) => {
    const body = (HEADER[langOf(f)] || otherHeader)(text.replace(/^\s*(["']use (client|server)["'];?\s*)/, ""));
    const blocks = commentBlocks(body);
    const s = clip(first(taggedSummary(blocks, skip) || plainSummary(blocks, skip)));
    if (!s && model.framework === "next" && f.startsWith("app/")) return nextRouteSummary(f);
    return s;
  };
}
