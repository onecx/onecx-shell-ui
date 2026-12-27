// Mock of the shell BFF (src/assets/api/openapi-bff.yaml). Only what the shell needs to start and to load apps.

export const BFF_PREFIX = '/shell-bff'

const userProfile = {
  userId: 'verification-user',
  organization: 'verification',
  person: { firstName: 'Vera', lastName: 'Verify', displayName: 'Vera Verify', email: 'verify@example.org' },
  accountSettings: {},
  settings: { locales: ['en'] }
}

const themeColors = {
  'primary-color': '#274b5f',
  'secondary-color': '#1c4257',
  'text-color': '#262626',
  'body-bg-color': '#f7f7f7',
  'content-bg-color': '#ffffff'
}

function toRoute(app, origin) {
  const url = `${origin}/apps/${app.id}/`
  return {
    url,
    baseUrl: `/${app.id}`,
    remoteEntryUrl: `${url}remoteEntry.js`,
    appId: app.appId,
    productName: app.productName,
    productVersion: '0.0.0',
    technology: 'WebComponentModule',
    exposedModule: app.exposedModule,
    remoteName: app.remoteName,
    elementName: app.elementName,
    shareScope: app.shareScope,
    pathMatch: 'prefix',
    displayName: app.framework
  }
}

function workspaceConfig(apps, origin) {
  return {
    workspace: { name: 'verification', displayName: 'Verification', baseUrl: '/' },
    theme: { name: 'mock', displayName: 'Mock', properties: JSON.stringify({ general: themeColors }) },
    routes: apps.map((app) => toRoute(app, origin)),
    components: [],
    slots: []
  }
}

function permissionsFor(apps, body) {
  const app = apps.find((candidate) => candidate.appId === body.appId)
  return { permissions: app?.permissions ?? [] }
}

const handlers = [
  [/^\/workspaceConfig$/, ({ apps, origin }) => workspaceConfig(apps, origin)],
  [/^\/userProfile$/, () => ({ userProfile })],
  [/^\/permissions$/, ({ apps, body }) => permissionsFor(apps, body)],
  [/^\/parameters$/, () => ({ products: {} })],
  [/^\/translations$/, () => ({ translations: [] })],
  [/^\/icons\//, () => ({ icons: [] })],
  [/\/images\/availableTypes$/, () => ({ types: [] })]
]

/** Returns the JSON response for a BFF path, or undefined if the mock does not cover it. */
export function answerBff(path, context) {
  const handler = handlers.find(([pattern]) => pattern.test(path))
  return handler?.[1](context)
}
