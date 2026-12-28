import { shareMfContainer } from './mf-container.initializer'

it('given a federation runtime, when shared, then it is exposed as the deprecated webpack container', () => {
  shareMfContainer()

  expect(window.onecxWebpackContainer).toBe(__FEDERATION__)
})
