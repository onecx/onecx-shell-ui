/** Stands in for the Nx and module federation packages that configure the webpack build of a pre-loader. */
type Config = Record<string, any>
type ConfigPlugin = (config: Config) => Config

export class ModuleFederationPlugin {
  constructor(public _options: Config) {}
}

/** Like the real one, it adds a plugin that writes a global script. */
export function withModuleFederation(config: Config, options: Config): ConfigPlugin {
  const plugin = new ModuleFederationPlugin({ ...config, ...options, filename: 'remoteEntry.js' })
  return (base) => ({ ...base, plugins: [...(base['plugins'] ?? []), plugin] })
}

export function withNx(): ConfigPlugin {
  return (base) => ({ ...base, plugins: [...(base['plugins'] ?? []), 'nx-plugin'] })
}

export function composePlugins(...plugins: ConfigPlugin[]): ConfigPlugin {
  return (base) => plugins.reduce((config, plugin) => plugin(config), base)
}
