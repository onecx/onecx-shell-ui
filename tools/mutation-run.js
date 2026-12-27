// Runs Stryker the way the pull request check does, on the working directory or on another commit.
const { execFileSync, spawnSync } = require('node:child_process')
const {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync
} = require('node:fs')
const { tmpdir } = require('node:os')
const { join, resolve } = require('node:path')
const { git } = require('./mutation-changes.js')

const REPORT = 'reports/mutation/mutation.json'
const BASE_REPORT = 'reports/mutation/mutation-base.json'
const STRYKER = 'node_modules/@stryker-mutator/core/bin/stryker.js'

// A small source with a spec, always mutated too. If no spec loads any mutated source, Stryker has no coverage data: it
// then writes no report, or runs every mutant against all specs, where a slow run counts as `Timeout`, so as detected.
// With this source, the mutants without a test are reported as `NoCoverage`.
const COVERED_SOURCE = 'src/app/shell/services/permissions-cache.service.ts'

const isCovered = ({ coveredBy = [] }) => coveredBy.length > 0

/** The report of a run on the files and the covered source. Throws if it is about others or has no coverage data. */
function readReport(directory, mutated) {
  const report = JSON.parse(readFileSync(join(directory, REPORT), 'utf8'))
  if (String(report.config?.mutate) !== String(mutated)) {
    throw new Error(`the Stryker report is about ${report.config?.mutate}, expected ${mutated}`)
  }
  if (!report.files[COVERED_SOURCE]?.mutants.some(isCovered)) {
    throw new Error(`no spec covers ${COVERED_SOURCE}, choose another source in tools/mutation-run.js`)
  }
  return report
}

/** Runs Stryker in the directory and returns its report about the files. */
function runStryker(directory, files) {
  rmSync(join(directory, REPORT), { force: true })
  const mutated = [...new Set([...files, COVERED_SOURCE])]
  // The configuration is named, so that no other Stryker configuration file takes precedence.
  // Static mutants (module level code) need the whole suite each; the nightly run covers them.
  const options = ['run', 'stryker.config.mjs', '--mutate', mutated.join(','), '--ignoreStatic']
  const { status } = spawnSync(process.execPath, [STRYKER, ...options], { cwd: directory, stdio: 'inherit' })
  if (status !== 0) {
    throw new Error(`Stryker failed for ${files}, see its output above`)
  }
  const report = readReport(directory, mutated)
  return { ...report, files: Object.fromEntries(Object.entries(report.files).filter(([file]) => files.includes(file))) }
}

// Stryker and specs that load styles need a real `node_modules` directory: Stryker does not follow a linked one.
function linkDependencies(directory) {
  const target = join(directory, 'node_modules')
  mkdirSync(target)
  for (const name of readdirSync('node_modules')) {
    symlinkSync(resolve('node_modules', name), join(target, name))
  }
}

// The installed dependencies fit another commit only if it has the same lock file.
function installAt(commit, directory) {
  if (git('diff', '--name-only', commit, 'HEAD', '--', 'package-lock.json') === '') {
    linkDependencies(directory)
    return
  }
  execFileSync('npm', ['ci', '--ignore-scripts'], { cwd: directory, stdio: 'inherit' })
}

/** Runs Stryker in a temporary worktree of the commit. */
function runStrykerAt(commit, files) {
  const parent = mkdtempSync(join(tmpdir(), 'mutation-base-'))
  const directory = join(parent, 'checkout')
  try {
    git('worktree', 'add', '--detach', directory, commit)
    installAt(commit, directory)
    const report = runStryker(directory, files)
    copyFileSync(join(directory, REPORT), BASE_REPORT)
    return report
  } finally {
    rmSync(parent, { recursive: true, force: true })
    git('worktree', 'prune')
  }
}

module.exports = { COVERED_SOURCE, runStryker, runStrykerAt }
