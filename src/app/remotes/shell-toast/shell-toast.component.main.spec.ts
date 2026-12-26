jest.mock('./shell-toast.component.bootstrap', () => {
  throw new Error('remote bootstrap failed')
})

describe('shell toast main entry point', () => {
  it('given a failing remote bootstrap, when the entry point is loaded, then the error is logged', async () => {
    const error = jest.spyOn(console, 'error').mockImplementation(() => undefined)

    // the entry point exports nothing: the widened specifier keeps TypeScript from requiring a module
    await import('./shell-toast.component.main' as string)
    await new Promise((resolve) => setTimeout(resolve, 0))

    // Vitest wraps an error thrown by a mock factory and keeps the original as its cause
    const [logged] = error.mock.calls[0]
    expect([logged.message, logged.cause?.message]).toContain('remote bootstrap failed')
    error.mockRestore()
  })
})
