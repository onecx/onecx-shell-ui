import { buildConfig, patched } from './build.harness'

type Listener = () => void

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
  const listeners = new Map<string, Listener[]>()
  return {
    listeners,
    on(event: string, fn: Listener) {
      const list = listeners.get(event) ?? []
      list.push(fn)
      listeners.set(event, list)
    },
    off(event: string, fn: Listener) {
      const list = listeners.get(event)
      if (!list) return
      const index = list.indexOf(fn)
      if (index !== -1) list.splice(index, 1)
    },
    emit(event: string) {
      for (const fn of [...(listeners.get(event) ?? [])]) fn()
    }
  }
}

async function buildPatchedClass(ThemeService: ReturnType<typeof createFakeThemeService>) {
  const Base = { clearLoadedStyleNames: () => undefined }
  const file = '/node_modules/primeng/fesm2022/primeng-basecomponent.mjs'
  const source = patched(await buildConfig('angular-20'), file, PRIMENG_20_4_0_BASE_COMPONENT_SNIPPET)
  return new Function('ThemeService', 'Base', source)(ThemeService, Base)
}

it('given a patched BaseComponent, when destroyed, then all theme:change listeners are removed', async () => {
  const themeService = createFakeThemeService()
  const BaseComponent = await buildPatchedClass(themeService)
  const component = new BaseComponent()
  component.runUnstyledEffect()
  component.runScopedEffect()
  component._loadStyles()

  themeService.emit('theme:change')
  expect(component.coreCalls).toBe(1)
  expect(component.scopedCalls).toBe(1)
  expect(component.loadCalls).toBe(2)
  expect(themeService.listeners.get('theme:change')).toHaveLength(3)

  component.ngOnDestroy()

  expect(themeService.listeners.get('theme:change')).toHaveLength(0)
})

it('given a patched BaseComponent, when effect cleanup runs, then its bound listener is removed', async () => {
  const themeService = createFakeThemeService()
  const BaseComponent = await buildPatchedClass(themeService)
  const component = new BaseComponent()
  const cleanupUnstyled = component.runUnstyledEffect()
  const cleanupScoped = component.runScopedEffect()
  expect(themeService.listeners.get('theme:change')).toHaveLength(2)

  cleanupUnstyled()
  cleanupScoped()

  expect(themeService.listeners.get('theme:change')).toHaveLength(0)
})

it('given a patched BaseComponent, when the same listener is registered twice, then no duplicate listener remains', async () => {
  const themeService = createFakeThemeService()
  const BaseComponent = await buildPatchedClass(themeService)
  const component = new BaseComponent()

  component._themeChangeListener(component._loadCoreStyles)
  component._themeChangeListener(component._loadCoreStyles)

  expect(themeService.listeners.get('theme:change')).toHaveLength(1)
})
