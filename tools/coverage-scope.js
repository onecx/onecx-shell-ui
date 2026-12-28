// Finds code that the coverage threshold would silently not count. `npm run test:ci` runs it on this repository after
// the specs, because it also reads their coverage report. See docs/testing/vitest.md.
const { execFileSync } = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')

const GENERATED = 'src/app/shared/generated/'
const REPORT = 'reports/coverage/coverage-final.json'
const RESOURCE = /(\.(css|gif|html|ico|jpg|json|md|npmrc|png|scss|svg|webp|woff2|yaml)|\/\.gitkeep)$/
const IGNORE_COMMENT = /(istanbul|[cv]8|node:coverage)\s+(ignore|disable|enable)/i

const matchesAny = (file, patterns) => patterns.some((pattern) => path.matchesGlob(file, pattern))
const isInScope = (file, { measured }) => /^(src|pre_loaders)\//.test(file) || matchesAny(file, measured)
const isCounted = (file, { measured, notMeasured }) => matchesAny(file, measured) && !matchesAny(file, notMeasured)

/** The code files of the repository that a file imports, resolved with its tsconfig.json. */
function localImports(file, { root, files, read, compilerOptions }) {
  const inRepository = (name) => path.relative(root, name)
  const host = {
    fileExists: (name) => files.includes(inRepository(name)),
    readFile: (name) => read(inRepository(name))
  }
  const options = { ...compilerOptions(file), allowJs: true }
  return ts
    .preProcessFile(read(file), true, true)
    .importedFiles.map(({ fileName }) => fileName.replace(/\?.*$/, ''))
    .map((name) => ts.resolveModuleName(name, path.join(root, file), options, host).resolvedModule)
    .filter(Boolean)
    .map(({ resolvedFileName }) => inRepository(resolvedFileName))
}

function importProblems(file, scope) {
  return localImports(file, scope)
    .filter((imported) => !RESOURCE.test(imported) && !imported.startsWith(GENERATED) && !isCounted(imported, scope))
    .map((imported) => `${file}: imports ${imported}, which is not measured`)
}

function measuredProblems(file, scope) {
  return [
    ...(scope.reported.includes(file) ? [] : [`${file}: missing in the coverage report, Vitest did not count it`]),
    ...(IGNORE_COMMENT.test(scope.read(file)) ? [`${file}: contains a coverage ignore comment`] : []),
    ...importProblems(file, scope)
  ]
}

function notMatchedProblem(file) {
  return file.endsWith('.ts')
    ? `${file}: not matched by measured in vitest.config.mts`
    : `${file}: not measured, code has to be a .ts file`
}

function sourceProblems(file, scope) {
  if (file.startsWith(GENERATED)) {
    return scope.generated.includes(file) ? [] : [`${file}: not listed in ${GENERATED}.openapi-generator/FILES`]
  }
  if (RESOURCE.test(file) || matchesAny(file, scope.notMeasured)) return []
  return matchesAny(file, scope.measured) ? measuredProblems(file, scope) : [notMatchedProblem(file)]
}

/** One message for each way in which code escapes the coverage threshold. */
function coverageScopeProblems(scope) {
  if (!scope.files.some((file) => isCounted(file, scope))) return ['no measured file found']
  return scope.files.filter((file) => isInScope(file, scope)).flatMap((file) => sourceProblems(file, scope))
}

/** The options of the nearest tsconfig.json, which are the ones the build of the file uses. */
function readCompilerOptions(file) {
  const config = ts.findConfigFile(path.dirname(file), ts.sys.fileExists)
  const fail = ({ messageText }) => {
    throw new Error(`${config}: ${ts.flattenDiagnosticMessageText(messageText, '\n')}`)
  }
  return ts.getParsedCommandLineOfConfigFile(config, {}, { ...ts.sys, onUnRecoverableConfigFileDiagnostic: fail })
    .options
}

/** The files that Vitest counted. */
function readReport(root) {
  const file = path.join(root, REPORT)
  if (!fs.existsSync(file)) throw new Error(`${REPORT} is missing: run \`npm run test:ci\``)
  return Object.keys(JSON.parse(fs.readFileSync(file, 'utf8'))).map((source) => path.relative(root, source))
}

/** Reads what `coverageScopeProblems` needs from the repository. `coverage` is the one of vitest.config.mts. */
function readScope(root, coverage) {
  const read = (file) => fs.readFileSync(path.join(root, file), 'utf8')
  const listed = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], {
    cwd: root,
    encoding: 'utf8'
  })
  return {
    root,
    files: listed.split('\0').filter((file) => file && fs.existsSync(path.join(root, file))),
    read,
    compilerOptions: (file) => readCompilerOptions(path.join(root, file)),
    measured: coverage.include,
    notMeasured: coverage.exclude,
    reported: readReport(root),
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

async function main() {
  const root = path.join(__dirname, '..')
  const { coverage } = (await import('../vitest.config.mts')).default.test
  const problems = coverageScopeProblems(readScope(root, coverage))
  if (problems.length === 0) return console.log('coverage-scope: all code is counted')
  console.error(['ERROR: code is not counted', ...problems].join('\n'))
  console.error('What to do: docs/testing/vitest.md, "Code that would not be counted"')
  process.exitCode = 1
}

if (require.main === module) {
  main().catch((error) => {
    console.error(`ERROR: coverage-scope could not run: ${error.message}`)
    process.exitCode = 1
  })
}

module.exports = { coverageScopeProblems, readReport, sonarList, GENERATED }
