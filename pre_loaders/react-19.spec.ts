import { ModuleFederationPlugin } from './build-packages.fake'
import { buildConfig, moduleFederationOptions } from './build.harness'

it('given the shell loads modules, when built, then the remote entry is a module', async () => {
  const other = { _options: { filename: 'other.js' } }

  const config = await buildConfig('react-19', { plugins: [other], experiments: { topLevelAwait: true } })

  expect(moduleFederationOptions(config)).toMatchObject({ filename: 'remoteEntry.mjs', library: { type: 'module' } })
  expect(config['experiments']).toEqual({ topLevelAwait: true, outputModule: true })
  expect(other).toEqual({ _options: { filename: 'other.js' } })
})

it('given the Nx setup, when built, then it runs before module federation', async () => {
  const { plugins } = await buildConfig('react-19', { plugins: ['base-plugin'] })

  expect(plugins).toEqual(['base-plugin', 'nx-plugin', expect.any(ModuleFederationPlugin)])
})

it('given packages for Node, when built for the browser, then their built-ins are left out', async () => {
  const resolve = { extensions: ['.ts'], fallback: { buffer: 'buffer', fs: 'fs' }, alias: { src: './src' } }

  const config = await buildConfig('react-19', { resolve })

  const builtIns = 'path os fs tty crypto stream zlib http https net tls child_process url util module'.split(' ')
  expect(config['resolve']).toEqual({
    extensions: ['.ts'],
    fallback: { buffer: 'buffer', ...Object.fromEntries(builtIns.map((name) => [name, false])) },
    alias: { src: './src', quill: false }
  })
})
