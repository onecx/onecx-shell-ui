declare global {
  interface Window {
    onecxWebpackContainer: any
  }
}

export function shareMfContainer() {
  // @deprecated Use __FEDERATION__ instead of globalThis.onecxWebpackContainer
  window.onecxWebpackContainer = __FEDERATION__ // NOSONAR
}
