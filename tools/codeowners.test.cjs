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

const SOURCE_FILE = /\.(ts|html|css|scss)$/

const GATE_FILES = [
  '.build.production.env',
  '.claude/skills/verification/SKILL.md',
  '.claude/skills/verification/shell-mock/smoke.mjs',
  '.commitlintrc.json',
  '.config/config.json',
  '.env',
  '.env.lint',
  '.eslintcache',
  '.gitattributes',
  '.github/CODEOWNERS',
  '.github/copilot-instructions.md',
  '.github/scripts/new-script.mjs',
  '.github/workflows/new-check.yml',
  '.gitignore',
  '.guardrail-baseline.json',
  '.guardrailrc.json',
  '.husky/pre-commit',
  '.lint.env',
  '.local.env',
  '.npmrc',
  '.nx/workspace-data/project-graph.json',
  '.nxignore',
  '.postcssrc.json',
  '.prettierignore',
  '.prettierrc.json',
  '.sonarcloud.properties',
  '.stryker.conf.json',
  '.stryker.config.mjs',
  'AGENTS.md',
  'CLAUDE.md',
  'angular.json',
  'babel.config.json',
  'build-preloaders-parallel.sh',
  'build-preloaders.sh',
  'commitlint.config.js',
  'copy-preloaders.sh',
  'create-dummies.js',
  'eslint.config.js',
  'eslint.config.mjs',
  'lerna.json',
  'module-federation.config.ts',
  'npm-shrinkwrap.json',
  'nx.json',
  'pnpm-workspace.yaml',
  'postcss.config.json',
  'pre_loaders/angular-22/src/main.ts',
  'pre_loaders/angular-22/webpack.config.ts',
  'pre_loaders/angular-preloader-webpack.config.ts',
  'project.json',
  'rspack.angular-options.ts',
  'rspack.config.ts',
  'rspack.plugins.ts',
  'scripts/tailwind-shell-postcss.js',
  'sonar-project.properties',
  'source-patch.loader.js',
  'source-patch.loader.spec.js',
  'src/.babelrc.json',
  'src/.editorconfig',
  'src/app/.prettierrc',
  'src/package.yaml',
  'src/prettier.config.mjs',
  'src/test-setup.ts',
  'src/tsconfig.json',
  'stryker.conf.json',
  'stryker.config.mjs',
  'tailwind.config.js',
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

const hasOwner = (rule) => rule.split(/\s+/).length > 1

// matches the paths against the patterns with git's own .gitignore matching, in an empty repo
function findMatches(files, rules) {
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), 'codeowners-test-'))
  try {
    execFileSync('git', ['init', '-q'], { cwd: repo, env })
    const patterns = rules.map((rule) => rule.split(/\s+/)[0])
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

// the rules without an owner come last, so they win
function findOwned(files) {
  const rules = readRules()
  const released = findMatches(
    files,
    rules.filter((rule) => !hasOwner(rule))
  )
  return findMatches(files, rules.filter(hasOwner)).filter((file) => !released.includes(file))
}

test('every rule names the owning team or nobody, and a pattern that git and GitHub read the same way', () => {
  const invalid = readRules().filter((rule) => {
    const [pattern, ...owners] = rule.split(/\s+/)
    return !PORTABLE_PATTERN.test(pattern) || (owners.length > 0 && owners.join(' ') !== OWNER)
  })

  assert.deepEqual(invalid, [])
})

test('only package.json and package-lock.json are released from an owner, by the last rules', () => {
  assert.deepEqual(readRules().slice(-2), ['package.json', 'package-lock.json'])
  assert.deepEqual(
    readRules().filter((rule) => !hasOwner(rule)),
    ['package.json', 'package-lock.json']
  )
})

test('package.json and package-lock.json have no owner, also in pre_loaders/', () => {
  const files = ['package.json', 'package-lock.json']

  assert.deepEqual(findOwned([...files, ...files.map((file) => `pre_loaders/angular-22/${file}`)]), [])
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
  const sources = tracked.split('\0').filter((file) => SOURCE_FILE.test(file) && file !== 'src/test-setup.ts')

  assert.ok(sources.includes('src/main.ts'))
  assert.deepEqual(findOwned([...sources, 'src/app/new.component.ts']), [])
})
