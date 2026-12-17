const test = require('node:test')
const assert = require('node:assert/strict')
const { patchPrimeNgBaseComponentSource } = require('../pre_loaders/angular-20/primeng-theme-listener-patch.js')

const PRIMENG_20_4_0_BASE_COMPONENT_SNIPPET = `
class BaseComponent {
  constructor() {
    this.coreCalls = 0
    this.loadCalls = 0
    this.scopedCalls = 0
  }
  runUnstyledEffect() {
    ThemeService.off('theme:change', this._loadCoreStyles);
    this._themeChangeListener(this._loadCoreStyles);
    return () => {
      ThemeService.off('theme:change', this._loadCoreStyles);
    }
  }
  runScopedEffect() {
    ThemeService.off('theme:change', this._themeScopedListener);
    this._themeScopedListener = () => { this.scopedCalls += 1 };
    this._themeChangeListener(this._themeScopedListener);
    return () => {
      ThemeService.off('theme:change', this._themeScopedListener);
    }
  }
  _load() {
    this.loadCalls += 1
  }
  _loadCoreStyles() {
    this.coreCalls += 1
  }
  _loadStyles() {
    this._load();
    this._themeChangeListener(() => this._load());
  }
  _themeChangeListener(callback = () => { }) {
    Base.clearLoadedStyleNames();
    ThemeService.on('theme:change', callback.bind(this));
  }
  _removeThemeListeners() {
    ThemeService.off('theme:change', this._loadCoreStyles);
    ThemeService.off('theme:change', this._load);
    ThemeService.off('theme:change', this._themeScopedListener);
  }
  ngOnDestroy() {
    this._removeThemeListeners();
  }
}
return BaseComponent
`

function createFakeThemeService() {
  const listeners = new Map()
  return {
    listeners,
    on(event, fn) {
      const list = listeners.get(event) ?? []
      list.push(fn)
      listeners.set(event, list)
    },
    off(event, fn) {
      const list = listeners.get(event)
      if (!list) return
      const index = list.indexOf(fn)
      if (index !== -1) list.splice(index, 1)
    },
    emit(event) {
      for (const fn of [...(listeners.get(event) ?? [])]) fn()
    }
  }
}

function buildPatchedClass(ThemeService) {
  const Base = { clearLoadedStyleNames() {} }
  const patched = patchPrimeNgBaseComponentSource(PRIMENG_20_4_0_BASE_COMPONENT_SNIPPET)
  return new Function('ThemeService', 'Base', patched)(ThemeService, Base)
}

test('given a patched BaseComponent, when destroyed, then all theme:change listeners are removed', () => {
  const themeService = createFakeThemeService()
  const BaseComponent = buildPatchedClass(themeService)
  const component = new BaseComponent()
  component.runUnstyledEffect()
  component.runScopedEffect()
  component._loadStyles()

  themeService.emit('theme:change')
  assert.equal(component.coreCalls, 1)
  assert.equal(component.scopedCalls, 1)
  assert.equal(component.loadCalls, 2)
  assert.equal(themeService.listeners.get('theme:change').length, 3)

  component.ngOnDestroy()

  assert.equal(themeService.listeners.get('theme:change').length, 0)
})

test('given a patched BaseComponent, when effect cleanup runs, then its bound listener is removed', () => {
  const themeService = createFakeThemeService()
  const BaseComponent = buildPatchedClass(themeService)
  const component = new BaseComponent()
  const cleanupUnstyled = component.runUnstyledEffect()
  const cleanupScoped = component.runScopedEffect()
  assert.equal(themeService.listeners.get('theme:change').length, 2)

  cleanupUnstyled()
  cleanupScoped()

  assert.equal(themeService.listeners.get('theme:change').length, 0)
})

test('given a patched BaseComponent, when the same listener is registered twice, then no duplicate listener remains', () => {
  const themeService = createFakeThemeService()
  const BaseComponent = buildPatchedClass(themeService)
  const component = new BaseComponent()

  component._themeChangeListener(component._loadCoreStyles)
  component._themeChangeListener(component._loadCoreStyles)

  assert.equal(themeService.listeners.get('theme:change').length, 1)
  component.ngOnDestroy()
  assert.equal(themeService.listeners.get('theme:change').length, 0)
})
