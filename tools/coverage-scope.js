// Finds code that the coverage threshold would silently not count. `npm run test:ci` runs it on this repository
// through coverage-scope.test.cjs, see docs/testing/vitest.md.
const { execFileSync } = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')

const GENERATED = 'src/app/shared/generated/'
const RESOURCE = /(\.(css|gif|html|ico|jpg|json|md|png|scss|svg|webp|woff2|yaml)|\/\.gitkeep)$/
const IGNORE_COMMENT = /(istanbul|[cv]8|node:coverage)\s+(ignore|disable|enable)/i

const matchesAny = (file, patterns) => patterns.some((pattern) => path.matchesGlob(file, pattern))

/** The repository path of an import, or undefined for a package. */
function importedPath(file, specifier, topLevel) {
  const name = specifier.replace(/\?.*$/, '')
  if (name.startsWith('.')) return path.posix.join(path.posix.dirname(file), name)
  return topLevel.has(name.split('/')[0]) ? path.posix.normalize(name) : undefined
}

function localImports(file, { files, read }) {
  const topLevel = new Set(files.filter((name) => name.includes('/')).map((name) => name.split('/')[0]))
  return ts
    .preProcessFile(read(file), true, true)
    .importedFiles.map(({ fileName }) => importedPath(file, fileName, topLevel))
    .filter(Boolean)
}

function resolveSource(imported, files) {
  const candidates = [imported, `${imported}.ts`, `${imported}/index.ts`, imported.replace(/\.[cm]?js$/, '.ts')]
  return candidates.find((candidate) => files.includes(candidate)) ?? imported
}

function importProblems(file, scope) {
  return localImports(file, scope)
    .map((imported) => resolveSource(imported, scope.files))
    .flatMap((imported) => {
      if (!imported.startsWith('src/')) return [`${file}: imports ${imported}, which is outside src/ and not measured`]
      if (imported.startsWith(GENERATED) || !matchesAny(imported, scope.notMeasured)) return []
      return [`${file}: imports ${imported}, which is test support and not measured`]
    })
}

function generatedProblems(file, { generated }) {
  return generated.includes(file)
    ? []
    : [`${file}: not listed in ${GENERATED}.openapi-generator/FILES, so it is not generated`]
}

function measuredProblems(file, { compiled, read }) {
  return [
    ...(file.endsWith('.ts') && !compiled.includes(file) ? [`${file}: not included by tsconfig.spec.json`] : []),
    ...(IGNORE_COMMENT.test(read(file)) ? [`${file}: contains a coverage ignore comment`] : [])
  ]
}

function sourceProblems(file, scope) {
  if (file.startsWith(GENERATED)) return generatedProblems(file, scope)
  if (RESOURCE.test(file)) return []
  if (matchesAny(file, scope.notMeasured)) return []
  if (!matchesAny(file, scope.measured)) return [`${file}: not measured, code in src/ has to be a .ts file`]
  return [...measuredProblems(file, scope), ...importProblems(file, scope)]
}

/** One message for each way in which code escapes the coverage threshold. */
function coverageScopeProblems(scope) {
  const sources = scope.files.filter((file) => file.startsWith('src/') || matchesAny(file, scope.measured))
  if (!sources.some((file) => matchesAny(file, scope.measured))) return ['no measured file found']
  return sources.flatMap((file) => sourceProblems(file, scope))
}

function failOnConfig(message) {
  throw new Error(`tsconfig.spec.json: ${JSON.stringify(message)}`)
}

function compiledFiles(root) {
  const host = { ...ts.sys, onUnRecoverableConfigFileDiagnostic: ({ messageText }) => failOnConfig(messageText) }
  const { fileNames } = ts.getParsedCommandLineOfConfigFile(path.join(root, 'tsconfig.spec.json'), {}, host)
  return fileNames.map((file) => path.relative(root, file))
}

/** Reads what `coverageScopeProblems` needs from the repository. `coverage` is the one of vitest.config.mts. */
function readScope(root, coverage) {
  const read = (file) => fs.readFileSync(path.join(root, file), 'utf8')
  const listed = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], {
    cwd: root,
    encoding: 'utf8'
  })
  return {
    files: listed.split('\0').filter((file) => file && fs.existsSync(path.join(root, file))),
    read,
    measured: coverage.include,
    notMeasured: coverage.exclude,
    compiled: compiledFiles(root),
    generated: ['.openapi-generator/FILES', '.openapi-generator/VERSION']
      .concat(read(`${GENERATED}.openapi-generator/FILES`).split('\n').filter(Boolean))
      .map((file) => GENERATED + file)
  }
}

/** The entries of a comma separated list in sonar-project.properties. */
function sonarList(properties, name) {
  const line = properties.split('\n').find((candidate) => candidate.startsWith(`${name}=`))
  if (!line) throw new Error(`${name} is missing in sonar-project.properties`)
  return line.slice(name.length + 1).split(',')
}

module.exports = { coverageScopeProblems, readScope, sonarList, GENERATED }
