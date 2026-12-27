type ClassChangeListener = (element: Node) => void

/**
 * Overrides className and the classList methods of all HTMLElements so the listener is told about every class change.
 */
export function overrideHtmlElementClassChanges(onClassChange: ClassChangeListener) {
  overrideClassNameSetter(onClassChange)
  overrideClassListGetter()
  overrideTokenListAddAndRemove(onClassChange)
  overrideTokenListReplaceAndToggle(onClassChange)
}

function overrideClassNameSetter(onClassChange: ClassChangeListener) {
  const originalClassNameSetter = (HTMLElement.prototype as any).__lookupSetter__('className')

  const originalClassNameGetter = (HTMLElement.prototype as any).__lookupGetter__('className')

  // The getter has to be defined too: an own property with only a setter hides the inherited getter.
  Object.defineProperty(HTMLElement.prototype, 'className', {
    get: function () {
      return originalClassNameGetter.call(this)
    },
    set: function (val) {
      let result
      if (originalClassNameSetter) {
        result = originalClassNameSetter.call(this, val)
      }
      onClassChange(this)
      return result
    },
    // allows the overrides to be installed more than once
    configurable: true
  })
}

/** Remembers the element on each token list handed out, so token list changes can be attributed to it. */
function overrideClassListGetter() {
  const originalClassListGetter = (HTMLElement.prototype as any).__lookupGetter__('classList')

  Object.defineProperty(HTMLElement.prototype, 'classList', {
    get: function () {
      const classList = originalClassListGetter.call(this)
      classList.ocxHtmlElement = this
      return classList
    },
    configurable: true
  })
}

function notifyOwner(tokenList: DOMTokenList, onClassChange: ClassChangeListener) {
  const element = (tokenList as any).ocxHtmlElement
  if (element) onClassChange(element)
}

function overrideTokenListAddAndRemove(onClassChange: ClassChangeListener) {
  const domTokenListOriginalAdd = DOMTokenList.prototype.add

  DOMTokenList.prototype.add = function (...tokens: string[]) {
    const result = domTokenListOriginalAdd.call(this, ...tokens)
    notifyOwner(this, onClassChange)
    return result
  }

  const domTokenListOriginalRemove = DOMTokenList.prototype.remove

  DOMTokenList.prototype.remove = function (...tokens: string[]) {
    const result = domTokenListOriginalRemove.call(this, ...tokens)
    notifyOwner(this, onClassChange)
    return result
  }
}

function overrideTokenListReplaceAndToggle(onClassChange: ClassChangeListener) {
  const domTokenListOriginalReplace = DOMTokenList.prototype.replace

  DOMTokenList.prototype.replace = function (token: string, newToken: string) {
    const result = domTokenListOriginalReplace.call(this, token, newToken)
    notifyOwner(this, onClassChange)
    return result
  }

  const domTokenListOriginalToggle = DOMTokenList.prototype.toggle

  DOMTokenList.prototype.toggle = function (token: string, force: boolean | undefined) {
    const result = domTokenListOriginalToggle.call(this, token, force)
    notifyOwner(this, onClassChange)
    return result
  }
}
