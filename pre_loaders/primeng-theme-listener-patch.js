const PRIMENG_THEME_LISTENER_REPLACEMENTS = [
  {
    search: "ThemeService\\.off\\('theme:change',\\s*this\\._themeScopedListener\\)",
    replace: 'this._offThemeChangeListener?.(this._themeScopedListener)'
  },
  {
    search: "ThemeService\\.off\\('theme:change',\\s*this\\._loadCoreStyles\\)",
    replace: 'this._offThemeChangeListener?.(this._loadCoreStyles)'
  },
  {
    search: "ThemeService\\.on\\('theme:change',\\s*callback\\.bind\\(this\\)\\);",
    replace:
      'this._offThemeChangeListener(callback);' +
      'const _ocxBound = callback.bind(this);' +
      '(this._onecxThemeListeners ??= new Map()).set(callback, _ocxBound);' +
      "ThemeService.on('theme:change', _ocxBound);"
  },
  {
    search: '_removeThemeListeners\\(\\)\\s*\\{[^}]*\\}',
    replace:
      '_offThemeChangeListener(callback) {' +
      'const bound = this._onecxThemeListeners?.get(callback);' +
      'if (bound) {' +
      "ThemeService.off('theme:change', bound);" +
      'this._onecxThemeListeners.delete(callback);' +
      '}' +
      '}' +
      '_removeThemeListeners() {' +
      "this._onecxThemeListeners?.forEach((listener) => ThemeService.off('theme:change', listener));" +
      'this._onecxThemeListeners?.clear();' +
      '}'
  }
]

function patchPrimeNgBaseComponentSource(source) {
  return PRIMENG_THEME_LISTENER_REPLACEMENTS.reduce(
    (current, { search, replace }) => current.replace(new RegExp(search, 'g'), replace),
    source
  )
}

module.exports = {
  PRIMENG_THEME_LISTENER_REPLACEMENTS,
  patchPrimeNgBaseComponentSource
}
