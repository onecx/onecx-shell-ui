import { readdirSync } from 'node:fs'

import { Operation } from 'modify-source-webpack-plugin'
import type { Preloader } from 'src/app/shell/utils/preloader.utils'
import * as shell from 'src/app/shell/utils/preloader.utils'

type Config = Record<string, any>

/** The folder of every pre-loader, so that a new one is tested without a change here. */
export const preLoaders = readdirSync('pre_loaders', { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)

/** What the shell expects of the pre-loader in this folder. */
export function expectedByShell(name: string): Preloader {
  const known = Object.values(shell).filter((value): value is any => typeof value === 'object')
  const preLoader = known.find(({ windowKey }) => windowKey === name)
  if (!preLoader) throw new Error(`The shell does not load the pre-loader ${name}`)
  return preLoader
}

export const startPreLoader = (name: string) => import(`./${name}/src/main.ts`)

export async function moduleFederationOf(name: string): Promise<Config> {
  return (await import(`./${name}/module-federation.config.ts`)).default
}

/** The webpack config of a pre-loader. Nx always passes a `module.parser` to extend. */
export async function buildConfig(name: string, base: Config = {}): Promise<Config> {
  return (await import(`./${name}/webpack.config.ts`)).default({ module: { parser: {} }, ...base })
}

export const moduleFederationOptions = (config: Config): Config =>
  config['plugins'].find((plugin: Config) => plugin.constructor.name === 'ModuleFederationPlugin')['_options']

/** Applies a source patch the way the webpack loader of the plugin does. */
const applyOperation = (source: string, operation: any) =>
  Operation.apply(source, Operation.fromSerializable(Operation.makeSerializable(operation)))

/** The source of a bundled file after the source patches of the build. */
export function patched(config: Config, resource: string | undefined, source: string): string {
  return config['plugins']
    .flatMap((plugin: Config) => plugin['options']?.rules ?? [])
    .filter((rule: Config) => rule['test']({ resource }))
    .flatMap((rule: Config) => rule['operations'])
    .reduce(applyOperation, source)
}
