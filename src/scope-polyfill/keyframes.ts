// A value token; the arguments of a function like steps(4, end) belong to it and are never taken for a name
const animationValueTokenRegex = /[^\s,!(]+(?:\([^)]*\))?/g
// The value of an animation or animation-name declaration. No lookbehind: Safari before 16.4 cannot parse it
const animationDeclarationRegex = /(^|[{;\s])(animation(?:-name)?:\s*)([^;{}]*)/g

/**
 * Returns the names of all keyframes rules, also of those nested in media and layer rules.
 */
export function collectKeyframesNames(rules: CSSRuleList): string[] {
  return Array.from(rules).flatMap((rule) => {
    if (rule instanceof CSSKeyframesRule) return [rule.name]
    if (rule instanceof CSSLayerBlockRule || rule instanceof CSSMediaRule) return collectKeyframesNames(rule.cssRules)
    return []
  })
}

/**
 * Renames every reference to one of the keyframes names in the animation declarations of a css text.
 */
export function renameAnimationReferences(cssText: string, names: string[], rename: (name: string) => string) {
  return cssText.replace(animationDeclarationRegex, (_match, before, property, value: string) => {
    const renamedValue = value.replace(animationValueTokenRegex, (token) =>
      names.includes(token) ? rename(token) : token
    )
    return `${before}${property}${renamedValue}`
  })
}
