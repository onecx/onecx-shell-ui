import { CurrentLocationTopic } from '@onecx/integration-interface'

import { bootShell, settle } from '../services/shell-boot.harness'
import { provideWorkspace } from './workspace.providers'

const response = {
  workspace: { name: 'test', baseUrl: '/' },
  theme: { name: 'dark', properties: '{"general":{"primary-color":"#000"}}' },
  routes: [],
  components: [],
  slots: []
}

beforeEach(() => vi.spyOn(console, 'log').mockImplementation(() => undefined))

afterEach(() => {
  document.documentElement.removeAttribute('style')
  vi.restoreAllMocks()
})

it('given a workspace, when started, then it is applied and the current location is published', async () => {
  const publish = vi.fn()
  const shell = bootShell({ providers: [provideWorkspace({ publish } as unknown as CurrentLocationTopic)] })
  const workspaces = vi.fn()
  shell.appState.currentWorkspace$.subscribe(workspaces)
  await settle()

  shell.requests('workspaceConfig')[0].flush(response)
  await shell.done

  expect(workspaces).toHaveBeenCalledWith(expect.objectContaining({ workspaceName: 'test' }))
  expect(document.documentElement.style.getPropertyValue('--primary-color')).toBe('#000')
  expect(publish).toHaveBeenCalledWith({ url: '', isFirst: true })
})
