const assert = require('node:assert/strict')
const { execFileSync, spawnSync } = require('node:child_process')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { test } = require('node:test')

const ROOT = path.join(__dirname, '..')
const OWNER = '@onecx/onecx-shell'

// GitHub matches CODEOWNERS like .gitignore, except for `!`, `[ ]`, `\` and `dir/*` (not recursive on GitHub).
// Only patterns that mean the same in both are allowed: `*` within a file name, never as its first character.
const PORTABLE_PATTERN = /^\/?([\w.-]+\/)*([\w.-][\w.*-]*)?$/

const GATE_FILES = [
  '.github/CODEOWNERS',
  '.github/copilot-instructions.md',
  '.github/scripts/new-script.mjs',
  '.github/workflows/new-check.yml',
  '.claude/skills/verification/SKILL.md',
  '.claude/skills/verification/shell-mock/smoke.mjs',
  '.commitlintrc.json',
  '.env',
  '.gitattributes',
  '.gitignore',
  '.guardrail-baseline.json',
  '.guardrailrc.json',
  '.husky/pre-commit',
  '.npmrc',
  '.nxignore',
  '.prettierignore',
  '.prettierrc.json',
  '.sonarcloud.properties',
  'AGENTS.md',
  'CLAUDE.md',
  'build-preloaders-parallel.sh',
  'build-preloaders.sh',
  'copy-preloaders.sh',
  'create-dummies.js',
  'eslint.config.js',
  'eslint.config.mjs',
  'npm-shrinkwrap.json',
  'nx.json',
  'package-lock.json',
  'package.json',
  'pre_loaders/angular-22/.npmrc',
  'pre_loaders/angular-22/nx.json',
  'pre_loaders/angular-22/package-lock.json',
  'pre_loaders/angular-22/package.json',
  'pre_loaders/angular-22/project.json',
  'pre_loaders/angular-22/tsconfig.app.json',
  'project.json',
  'rspack.angular-options.ts',
  'rspack.config.ts',
  'sonar-project.properties',
  'src/.editorconfig',
  'src/app/.prettierrc',
  'src/test-setup.ts',
  'stryker.conf.json',
  'stryker.config.mjs',
  'tools/fixtures/new-fixture.json',
  'tools/new-check.js',
  'tsconfig.app.json',
  'tsconfig.json',
  'tsconfig.spec.json',
  'vite.config.ts',
  'vitest.config.mts',
  'vitest.config.ts'
]

// a git hook sets GIT_* variables that would point git at the real repository
const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_')))

function readRules() {
  const lines = fs.readFileSync(path.join(ROOT, '.github', 'CODEOWNERS'), 'utf8').split('\n')
  return lines.filter((line) => line.trim() && !line.startsWith('#'))
}

// matches the paths against the patterns with git's own .gitignore matching, in an empty repo
function findOwned(files) {
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), 'codeowners-test-'))
  try {
    execFileSync('git', ['init', '-q'], { cwd: repo, env })
    const patterns = readRules().map((rule) => rule.split(/\s+/)[0])
    fs.writeFileSync(path.join(repo, '.gitignore'), patterns.join('\n'))
    const options = ['-c', 'core.excludesFile=/dev/null', '-c', 'core.ignoreCase=false']
    const result = spawnSync('git', [...options, 'check-ignore', '--no-index', '-z', '--stdin'], {
      cwd: repo,
      env,
      encoding: 'utf8',
      input: files.join('\0')
    })
    // 1: no path matches
    assert.ok([0, 1].includes(result.status), result.stderr)
    return result.stdout.split('\0').filter(Boolean)
  } finally {
    fs.rmSync(repo, { recursive: true, force: true })
  }
}

test('every rule names the owning team and a pattern that git and GitHub read the same way', () => {
  const invalid = readRules().filter((rule) => {
    const [pattern, ...owners] = rule.split(/\s+/)
    return !PORTABLE_PATTERN.test(pattern) || owners.join(' ') !== OWNER
  })

  assert.deepEqual(invalid, [])
})

test('files that decide whether a check passes have an owner', () => {
  const owned = findOwned(GATE_FILES)

  assert.deepEqual(
    GATE_FILES.filter((file) => !owned.includes(file)),
    []
  )
})

test('ordinary source files have no owner', () => {
  const tracked = execFileSync('git', ['ls-files', '-z', 'src'], { cwd: ROOT, env, encoding: 'utf8' })
  const sources = tracked.split('\0').filter((file) => file && file !== 'src/test-setup.ts')

  assert.ok(sources.includes('src/main.ts'))
  assert.deepEqual(findOwned([...sources, 'src/app/new.component.ts']), [])
})
