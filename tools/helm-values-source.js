// Reads TypeScript and JavaScript files without running them, for `helm-values-expected.js`.
// Everything it cannot read is an error, so the check never passes on a guess.
const fs = require('node:fs')
const ts = require('typescript')

const parseFile = (file) => ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true)

function findAll(node, matches) {
  const found = matches(node) ? [node] : []
  ts.forEachChild(node, (child) => {
    found.push(...findAll(child, matches))
  })
  return found
}

function findOne(node, matches, description) {
  const found = findAll(node, matches)
  if (found.length !== 1) {
    throw new Error(`${node.fileName}: expected exactly one ${description}, found ${found.length}`)
  }
  return found[0]
}

/** The properties of an object literal as a map from name to value node. */
function propertiesOf(node) {
  const file = node.getSourceFile().fileName
  if (!ts.isObjectLiteralExpression(node)) {
    throw new Error(`${file}: cannot read \`${node.getText()}\`, it is not an object literal`)
  }
  return new Map(
    node.properties.map((property) => {
      if (ts.isShorthandPropertyAssignment(property)) return [property.name.text, property.name]
      if (ts.isPropertyAssignment(property) && 'text' in property.name)
        return [property.name.text, property.initializer]
      throw new Error(`${file}: cannot read \`${property.getText()}\` in an object literal`)
    })
  )
}

/** The value of a string, boolean or object literal. */
function literalValue(node) {
  if (ts.isStringLiteralLike(node)) return node.text
  if (node.kind === ts.SyntaxKind.TrueKeyword) return true
  if (node.kind === ts.SyntaxKind.FalseKeyword) return false
  if (ts.isObjectLiteralExpression(node)) {
    return Object.fromEntries([...propertiesOf(node)].map(([name, value]) => [name, literalValue(value)]))
  }
  throw new Error(`${node.getSourceFile().fileName}: cannot read \`${node.getText()}\`, it is not a literal`)
}

/** The value of a variable declared at the top level of a file. */
function variableValue(source, name) {
  const declarations = source.statements
    .filter(ts.isVariableStatement)
    .flatMap((node) => node.declarationList.declarations)
  const value = declarations.find((declaration) => declaration.name.getText() === name)?.initializer
  if (!value) throw new Error(`${source.fileName}: found no variable ${name}`)
  return value
}

/** The string a class gives to one of its properties, `this.name = 'x'` or `name = 'x'`. */
function classPropertyValue(source, name) {
  const values = findAll(source, ts.isStringLiteralLike)
    .filter(({ parent }) => {
      if (ts.isPropertyDeclaration(parent)) return parent.name.getText() === name
      return ts.isBinaryExpression(parent) && parent.left.getText() === `this.${name}`
    })
    .map((node) => node.text)
  if (new Set(values).size !== 1) {
    throw new Error(`${source.fileName}: cannot determine the value of the property ${name}`)
  }
  return values[0]
}

const calls = (name) => (node) => ts.isCallExpression(node) && node.expression.getText() === name
const constructs = (name) => (node) => ts.isNewExpression(node) && node.expression.getText() === name
const isDynamicImport = (node) => ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword

const stringLiterals = (source) => findAll(source, ts.isStringLiteralLike).map((node) => node.text)

module.exports = {
  calls,
  classPropertyValue,
  constructs,
  findOne,
  isDynamicImport,
  literalValue,
  parseFile,
  propertiesOf,
  stringLiterals,
  variableValue
}
