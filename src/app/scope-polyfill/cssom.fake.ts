import { rememberProperties } from './restore.fixtures'

/**
 * Minimal CSSOM stand-in for browsers' constructable rules. jsdom neither exposes the grouping rule classes
 * nor parses nested style rules, both of which the scope polyfill relies on.
 */
interface Block {
  prelude: string
  body: string
  rest: string
}

class FakeGroupingRule {
  constructor(
    readonly prelude: string,
    public cssRules: FakeRule[]
  ) {}

  get cssText(): string {
    return `${this.prelude} {${this.cssRules.map((rule) => rule.cssText).join(' ')}}`
  }

  get conditionText() {
    return this.prelude.slice(this.prelude.indexOf(' ') + 1)
  }
}

class FakeSupportsRule extends FakeGroupingRule {}
class FakeMediaRule extends FakeGroupingRule {}
class FakeLayerRule extends FakeGroupingRule {
  get name() {
    return this.conditionText
  }
}

class FakeRawRule {
  constructor(
    readonly prelude: string,
    readonly body: string
  ) {}

  get cssText() {
    return `${this.prelude} {${this.body.trim()}}`
  }
}

class FakeKeyframesRule extends FakeRawRule {
  get name() {
    return this.prelude.split(' ')[1]
  }
}
class FakeFontFaceRule extends FakeRawRule {}

class FakeStyleRule {
  constructor(
    public selectorText: string,
    readonly style: { cssText: string },
    public cssRules: FakeRule[]
  ) {}

  get cssText(): string {
    const children = this.cssRules.map((rule) => ` ${rule.cssText}`).join('')
    return `${this.selectorText} {${this.style.cssText}${children}}`
  }
}

type FakeRule = FakeStyleRule | FakeGroupingRule | FakeRawRule

function readBlock(text: string): Block {
  const open = text.indexOf('{')
  let depth = 1
  let end = open
  while (depth > 0 && ++end < text.length) {
    depth += Number(text[end] === '{') - Number(text[end] === '}')
  }
  return { prelude: text.slice(0, open).trim(), body: text.slice(open + 1, end), rest: text.slice(end + 1) }
}

function createStyleRule({ prelude, body }: Block) {
  const open = body.indexOf('{')
  const cut = open === -1 ? body.length : body.lastIndexOf(';', open) + 1
  const declarations = body
    .slice(0, cut)
    .split(';')
    .map((declaration) => declaration.trim())
    .filter(Boolean)
  const cssText = declarations.map((declaration) => `${declaration};`).join(' ')
  return new FakeStyleRule(prelude, { cssText }, parseRules(body.slice(cut)))
}

const ruleFactories: Record<string, (block: Block) => FakeRule> = {
  '@supports': (block) => new FakeSupportsRule(block.prelude, parseRules(block.body)),
  '@media': (block) => new FakeMediaRule(block.prelude, parseRules(block.body)),
  '@layer': (block) => new FakeLayerRule(block.prelude, parseRules(block.body)),
  '@keyframes': (block) => new FakeKeyframesRule(block.prelude, block.body),
  '@font-face': (block) => new FakeFontFaceRule(block.prelude, block.body)
}

function parseRules(css: string): FakeRule[] {
  const rules: FakeRule[] = []
  let rest = css
  while (rest.trim()) {
    const block = readBlock(rest)
    const factory = ruleFactories[block.prelude.split(' ')[0]] ?? createStyleRule
    rules.push(factory(block))
    rest = block.rest
  }
  return rules
}

export class FakeStyleSheet {
  readonly ownerNode = document.createElement('style')
  readonly cssRules: FakeRule[]

  constructor(css: string) {
    this.cssRules = parseRules(css)
  }

  insertRule(text: string, index: number) {
    this.cssRules.splice(index, 0, ...parseRules(text))
    return index
  }

  deleteRule(index: number) {
    this.cssRules.splice(index, 1)
  }

  texts() {
    return this.cssRules.map((rule) => rule.cssText)
  }
}

/** Installs the fake rule classes. Returns a function that puts back what was there before. */
export function installFakeCssRuleClasses() {
  const fakes = {
    CSSSupportsRule: FakeSupportsRule,
    CSSMediaRule: FakeMediaRule,
    CSSLayerBlockRule: FakeLayerRule,
    CSSKeyframesRule: FakeKeyframesRule,
    CSSFontFaceRule: FakeFontFaceRule,
    CSSStyleRule: FakeStyleRule
  }
  const restore = rememberProperties(globalThis, Object.keys(fakes))
  Object.assign(globalThis, fakes)
  return restore
}
