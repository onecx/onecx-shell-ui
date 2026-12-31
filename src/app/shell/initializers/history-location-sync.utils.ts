import { getLocation } from '@onecx/accelerator'
import type { CurrentLocationTopic } from '@onecx/integration-interface'

/**
 * Constructs the current URL relative to the deployment path
 * @returns the current URL
 */
export function constructCurrentUrl() {
  return `${location.pathname.substring(getLocation().deploymentPath.length)}${location.search}${location.hash}`
}

function takeRouterSyncFlag(data: any) {
  const isRouterSync = data?.isRouterSync
  if (data && 'isRouterSync' in data) {
    delete data.isRouterSync
  }
  return isRouterSync
}

function isInvalidNavigation(navigationId: unknown) {
  if (navigationId !== -1) return false
  console.warn('Navigation ID is -1, indicating a potential invalid microfrontend initialization.')
  return true
}

/** Edge case: React Router initializes itself with a replaceState call without a URL. */
function isReactRouterInitialization(data: any, url?: string) {
  return !!data && 'idx' in data && data.idx === 0 && url === undefined
}

function publishLocation(topic: CurrentLocationTopic, url?: string) {
  topic.publish({ url, isFirst: false })
}

function patchPushState(topic: CurrentLocationTopic) {
  const pushState = globalThis.history.pushState
  globalThis.history.pushState = (data: any, unused: string, url?: string) => {
    const isRouterSync = takeRouterSyncFlag(data)
    if (isInvalidNavigation(data?.navigationId)) return
    pushState.bind(globalThis.history)(data, unused, url)
    if (!isRouterSync) publishLocation(topic, url)
  }
}

function patchReplaceState(topic: CurrentLocationTopic) {
  const replaceState = globalThis.history.replaceState
  globalThis.history.replaceState = (data: any, unused: string, url?: string) => {
    const isRouterSync = takeRouterSyncFlag(data)
    if (isInvalidNavigation(data?.navigationId)) return
    if (isReactRouterInitialization(data, url)) {
      // Use current URL (instead of undefined) but keep data from react-router
      replaceState.bind(globalThis.history)(data, '', constructCurrentUrl())
      return
    }
    replaceState.bind(globalThis.history)(data, unused, url)
    if (!isRouterSync) publishLocation(topic, url)
  }
}

/** Publishes history changes of the shell and the microfrontends on the current location topic. */
export function syncHistoryWithLocationTopic(topic: CurrentLocationTopic) {
  patchPushState(topic)
  patchReplaceState(topic)
}
