// Runs Stryker the way the pull request check does, on the working directory or on another commit.
const { execFileSync, spawnSync } = require('node:child_process')
const { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { join, resolve } = require('node:path')
const { git } = require('./mutation-changes.js')

const REPORTS = 'reports/mutation'
const FIRST_REPORTS = `${REPORTS}-first-run`
const REPORT = `${REPORTS}/mutation.json`
const STRYKER = 'node_modules/@stryker-mutator/core/bin/stryker.js'

// A small source with a spec, always mutated too. If no spec loads any mutated source, Stryker has no coverage data: it
// then writes no report, or runs every mutant against all specs, where a slow run counts as `Timeout`, so as detected.
// With this source, the mutants without a test are reported as `NoCoverage`. It must exist in the merge base too: to
// replace it, merge the change of this constant to a source that is already there before removing the old source.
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

// The targets are files, or places in files: `a.ts:1:0-2:5`. The report is about their files.
function run(directory, targets, options = []) {
  rmSync(join(directory, REPORT), { force: true })
  const mutated = [...new Set([...targets, COVERED_SOURCE])]
  // The configuration is named, so that no other Stryker configuration file takes precedence.
  const command = [STRYKER, 'run', 'stryker.config.mjs', '--mutate', mutated.join(','), ...options]
  const { status } = spawnSync(process.execPath, command, { cwd: directory, stdio: 'inherit' })
  if (status !== 0) {
    throw new Error(`Stryker failed for ${targets}, see its output above`)
  }
  const report = readReport(directory, mutated)
  const files = targets.map((target) => target.split(':')[0])
  return { ...report, files: Object.fromEntries(Object.entries(report.files).filter(([file]) => files.includes(file))) }
}

/**
 * Runs Stryker on the files in the directory. It ignores the static mutants: those in code that no test runs
 * between its `beforeEach` and `afterEach`. Each of them needs all tests that load the file.
 */
function mutateFiles(directory, files) {
  rmSync(join(directory, FIRST_REPORTS), { recursive: true, force: true })
  return run(directory, files, ['--ignoreStatic'])
}

/** Runs Stryker on places in the directory, static mutants included. Keeps the report of the run before. */
function mutatePlaces(directory, places) {
  cpSync(join(directory, REPORTS), join(directory, FIRST_REPORTS), { recursive: true, force: true })
  return run(directory, places)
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

/** Runs Stryker on places in a temporary worktree of the commit, static mutants included. */
function mutatePlacesAt(commit, places) {
  const parent = mkdtempSync(join(tmpdir(), 'mutation-base-'))
  const directory = join(parent, 'checkout')
  try {
    git('worktree', 'add', '--detach', directory, commit)
    installAt(commit, directory)
    return run(directory, places)
  } finally {
    rmSync(parent, { recursive: true, force: true })
    git('worktree', 'prune')
  }
}

module.exports = { COVERED_SOURCE, mutateFiles, mutatePlaces, mutatePlacesAt }
