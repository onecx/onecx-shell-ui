declare global {
  var onecxWebpackContainer: any
}

export function shareMfContainer() {
  // @deprecated Use __FEDERATION__ instead of globalThis.onecxWebpackContainer
  globalThis.onecxWebpackContainer = __FEDERATION__
}
