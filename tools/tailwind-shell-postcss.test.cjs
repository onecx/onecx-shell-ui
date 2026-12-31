const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { test } = require('node:test')
const postcss = require('postcss')

const shellTailwind = require('../scripts/tailwind-shell-postcss.js')

// processes a stylesheet that scans ./src with the given name through the wrapper
async function compile(name) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tailwind-shell-test-'))
  try {
    fs.mkdirSync(path.join(root, 'src'))
    fs.writeFileSync(path.join(root, 'src/app.html'), '<div class="underline"></div>')
    const css = '@tailwind utilities;\n@source "./src";\n'
    const result = await postcss([shellTailwind()]).process(css, { from: path.join(root, name), map: false })
    return { css: result.css, messages: result.messages, source: path.join(root, 'src') }
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
}

test('given the shell stylesheet with a source folder, when processed, then the folder is a watch dependency', async () => {
  const { css, messages, source } = await compile('shell-styles.css')
  const watched = messages.filter(({ type }) => type === 'dir-dependency')

  assert.ok(watched.some(({ dir, plugin }) => dir === source && plugin === 'onecx-shell-tailwind'))
  assert.match(css, /\.underline/)
})

test('given another stylesheet, when processed, then it is left alone without dependencies', async () => {
  const { css, messages } = await compile('global-styles.css')

  assert.deepEqual(messages, [])
  assert.match(css, /@tailwind utilities/)
})
