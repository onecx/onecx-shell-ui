const fs = require('fs').promises
const path = require('path')

const EXPORTS_BLACKLIST = ['.', './package.json']

const DEPENDENCY_BLACKLIST = [
  '@nx/angular',
  '@nx/react',
  '@nx/webpack',
  '@nx/module-federation',
  '@module-federation/enhanced',
  '@module-federation/runtime-core',
  '@module-federation/dts-plugin'
]

const FULL_PACKAGE_BLACKLIST = [
  '@angular/common/locales/global/*',
  '@angular/common/locales/*',
  '@angular/common/upgrade',
  '@angular/core/schematics/*',
  '@angular/core/event-dispatch-contract.min.js',
  '@angular/service-worker/ngsw-worker.js',
  '@angular/service-worker/safety-worker.js',
  '@angular/service-worker/config/schema.json',
  '@angular/router/upgrade',
  '@angular/localize/tools',
  'rxjs/internal/*',
  'primeng/resources/',
  'primeng/editor',
  '@openng/optimus-ui/editor',
  '@openng/optimus-ui-themes/types',
  '@openng/optimus-ui-themes/types/*',
  '@openng/optimus-ui-themes/*',
  '@onecx/angular-accelerator/testing',
  '@onecx/angular-accelerator/migrations.json',
  'react/jsx-dev-runtime',
  'react/compiler-runtime',
  'react-dom/server',
  'react-dom/server.browser',
  'react-dom/server.bun',
  'react-dom/server.edge',
  'react-dom/server.node',
  'react-dom/static',
  'react-dom/static.browser',
  'react-dom/static.edge',
  'react-dom/static.node',
  'react-dom/profiling',
  'react-dom/test-utils',
  'react-router/internal',
  'react-router/internal/react-server-client',
  '@onecx/react-utils/prime-base-theme',
  '@onecx/react-utils/prime-base-theme.css',
  '@onecx/react-integration-interface/mocks'
]

async function main() {
  try {
    const folders = await fs.readdir('./pre_loaders')

    for (const folder of folders) {
      await writeDummyFile(folder)
    }
  } catch (err) {
    console.error('Error:', err)
    process.exit(1)
  }
}

async function writeDummyFile(folder) {
  const folderPath = path.join('./pre_loaders', folder)
  const folderStat = await fs.stat(folderPath)
  if (!folderStat.isDirectory()) return

  const packagePath = path.join('./pre_loaders', folder, 'package.json')
  const packageFile = await fs.readFile(packagePath, 'utf-8')
  const packageContent = JSON.parse(packageFile)

  const output = await generateImports(Object.keys(packageContent.dependencies), folder)

  const dummyPath = path.join('./pre_loaders', folder, 'src/dummy.ts')
  await fs.writeFile(dummyPath, output)
}

async function generateImports(dependencies, folder) {
  let output = ''

  for (const dependency of dependencies) {
    if (DEPENDENCY_BLACKLIST.includes(dependency)) continue
    output += `import("${dependency}");\n`
    const subImports = await generateImportsForSubpackages(dependency, folder)
    output += subImports
  }

  output += 'export default {};\n'
  return output
}

async function generateImportsForSubpackages(dependency, folder) {
  const dependencyPackagePath = path.join('./pre_loaders', folder, 'node_modules', dependency, 'package.json')
  try {
    const dependencyPackage = await fs.readFile(dependencyPackagePath, 'utf-8')
    const packageContent = JSON.parse(dependencyPackage)

    // only an exports map has subpaths: a string or a fallback array stands for the package itself
    const { exports } = packageContent
    if (!exports || typeof exports !== 'object' || Array.isArray(exports)) return ''
    return generateImportsForExports(dependency, Object.keys(exports))
  } catch (err) {
    console.error(`Could not find package.json for dependency ${dependency}`, err)
    return ''
  }
}

function generateImportsForExports(dependency, exportKeys) {
  let output = ''
  for (const exportKey of exportKeys) {
    if (EXPORTS_BLACKLIST.includes(exportKey)) continue
    const fullPackage = `${dependency}/${removeExportPrefix(exportKey)}`
    if (FULL_PACKAGE_BLACKLIST.includes(fullPackage)) continue
    output += `import("${fullPackage}");\n`
  }
  return output
}

function removeExportPrefix(str) {
  return str.replace('./', '')
}

main()
