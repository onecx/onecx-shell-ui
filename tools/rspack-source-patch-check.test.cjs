const assert = require('node:assert/strict')
const { test } = require('node:test')

const { CheckSourcePatchPlugin } = require('../rspack.source-patch-check.js')

const asset = (name, code) => ({ name, source: { source: () => code } })

/** The errors the plugin reports for a build which emits these assets. */
function errorsFor(assets) {
  const compilation = { errors: [], getAssets: () => assets }
  compilation.hooks = { processAssets: { tap: (_, check) => (compilation.check = check) } }
  const compiler = {
    webpack: { Compilation: { PROCESS_ASSETS_STAGE_REPORT: 5000 }, WebpackError: Error },
    hooks: { thisCompilation: { tap: (_, start) => start(compilation) } }
  }
  new CheckSourcePatchPlugin().apply(compiler)
  compilation.check()
  return compilation.errors.map((error) => error.message)
}

const minified =
  'e.createElementFromSharedStylesHost?e.createElementFromSharedStylesHost({this:this,arguments:[t]},"style")'
const readable = "doc.createElementFromSharedStylesHost({'this': this, 'arguments': [style]}, 'style')"
const registration = 'document.createElementFromSharedStylesHost=createElementFromSharedStylesHost'

test('given both places patched, when building, then there is no error', () => {
  assert.deepEqual(errorsFor([asset('a.js', minified), asset('b.js', readable)]), [])
})

test('given only the hook registration, when building, then the build fails', () => {
  const [error] = errorsFor([asset('a.js', registration)])

  assert.match(error, /at 0 of 2 places/)
})

test('given only the copied pre-loaders are patched, when building, then the build fails', () => {
  const [error] = errorsFor([asset('/pre_loaders/onecx-angular-22-loader/1.js', minified + readable)])

  assert.match(error, /at 0 of 2 places/)
})

test('given one patched place and a source map, when building, then the build fails', () => {
  const [error] = errorsFor([asset('a.js', minified), asset('a.js.map', readable)])

  assert.match(error, /at 1 of 2 places/)
})
