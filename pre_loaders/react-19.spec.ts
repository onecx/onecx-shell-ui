import { buildConfig, moduleFederationOptions } from './build.harness'

it('given the shell loads modules, when built, then the remote entry is a module', async () => {
  const config = await buildConfig('react-19', { experiments: { topLevelAwait: true } })

  expect(moduleFederationOptions(config)).toMatchObject({ filename: 'remoteEntry.mjs', library: { type: 'module' } })
  expect(config['experiments']).toEqual({ topLevelAwait: true, outputModule: true })
  expect(config['output'].module).toBe(true)
})

it('given packages for Node, when built for the browser, then their built-ins are left out', async () => {
  const resolve = { extensions: ['.ts'], fallback: { buffer: 'buffer', fs: 'fs' }, alias: { src: './src' } }

  const config = await buildConfig('react-19', { resolve })

  expect(config['resolve']).toMatchObject({
    extensions: ['.ts'],
    fallback: { buffer: 'buffer', fs: false, path: false },
    alias: { src: './src', quill: false }
  })
})
