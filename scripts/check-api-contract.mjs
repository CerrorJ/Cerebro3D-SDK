import { createRequire } from 'node:module'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const core = join(root, 'packages/core')
const require = createRequire(join(core, 'package.json'))
const ts = require('typescript')
const baselinePath = join(root, 'docs/api/public-api.baseline.json')
const flags = process.argv.slice(2)
if (flags.some((flag) => flag !== '--write')) {
  throw new Error('Usage: node scripts/check-api-contract.mjs [--write]')
}

// Read emitted declarations, so inferred return values are checked as well as
// explicitly annotated signatures. There is no dependency on a stale dist/.
const config = ts.readConfigFile(join(core, 'tsconfig.build.json'), ts.sys.readFile)
if (config.error) throw new Error(ts.flattenDiagnosticMessageText(config.error.messageText, '\n'))
const parsed = ts.parseJsonConfigFileContent(config.config, ts.sys, core)
const outDir = join(core, '.api-contract-virtual')
const options = { ...parsed.options, noEmit: false, declaration: true, emitDeclarationOnly: true, declarationMap: false, outDir }
const emitted = new Map()
const compiler = ts.createProgram(parsed.fileNames, options)
const diagnostics = [...ts.getPreEmitDiagnostics(compiler), ...compiler.emit(undefined, (path, text) => {
  emitted.set(resolve(path), text)
}).diagnostics]
if (diagnostics.some((item) => item.category === ts.DiagnosticCategory.Error)) {
  throw new Error(ts.formatDiagnosticsWithColorAndContext(diagnostics, {
    getCanonicalFileName: (path) => path,
    getCurrentDirectory: () => root,
    getNewLine: () => '\n',
  }))
}

const host = ts.createCompilerHost(options)
const originalRead = host.readFile.bind(host)
const originalExists = host.fileExists.bind(host)
const originalDirectoryExists = host.directoryExists.bind(host)
host.readFile = (path) => emitted.get(resolve(path)) ?? originalRead(path)
host.fileExists = (path) => emitted.has(resolve(path)) || originalExists(path)
host.directoryExists = (path) => [...emitted.keys()].some((file) => file.startsWith(resolve(path) + '/'))
  || [...emitted.keys()].some((file) => file.startsWith(resolve(path) + '\\'))
  || originalDirectoryExists(path)
const entryPath = join(outDir, 'index.d.ts')
const declarations = ts.createProgram([entryPath], { ...options, noEmit: true }, host)
const checker = declarations.getTypeChecker()
const entry = declarations.getSourceFile(entryPath)
if (!entry) throw new Error('Failed to emit public declaration entry point')
const resolveAlias = (symbol) => symbol?.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol
const exports = checker.getExportsOfModule(checker.getSymbolAtLocation(entry))
const publicSymbols = new Set(exports.map(resolveAlias))
const printer = ts.createPrinter({ removeComments: true, newLine: ts.NewLineKind.LineFeed })
const privateMember = (node) => node.modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.PrivateKeyword)
const publicDeclaration = (node) => {
  if (!ts.isClassDeclaration(node)) return node
  return ts.factory.updateClassDeclaration(node, node.modifiers, node.name, node.typeParameters, node.heritageClauses,
    node.members.filter((member) => !privateMember(member)))
}

const missing = new Map()
const records = exports.map((exported) => {
  const symbol = resolveAlias(exported)
  const nodes = symbol.getDeclarations() ?? []
  if (!nodes.length) throw new Error(`Cannot resolve public declaration: ${exported.name}`)
  const signatures = nodes.map((node) => {
    const declaration = publicDeclaration(node)
    const visit = (child) => {
      if (privateMember(child)) return
      if (ts.isTypeReferenceNode(child) || ts.isExpressionWithTypeArguments(child) || ts.isTypeQueryNode(child)) {
        const name = child.typeName ?? child.expression ?? child.exprName
        const referenced = resolveAlias(checker.getSymbolAtLocation(name))
        const local = referenced?.getDeclarations()?.find((candidate) => emitted.has(resolve(candidate.getSourceFile().fileName)))
        if (local && !publicSymbols.has(referenced) && (ts.isInterfaceDeclaration(local) || ts.isTypeAliasDeclaration(local) || ts.isClassDeclaration(local) || ts.isEnumDeclaration(local))) {
          missing.set(referenced.name, relative(outDir, local.getSourceFile().fileName).replaceAll('\\', '/'))
        }
      }
      ts.forEachChild(child, visit)
    }
    visit(declaration)
    return printer.printNode(ts.EmitHint.Unspecified, declaration, node.getSourceFile()).trim()
  })
  return {
    name: exported.name,
    source: relative(outDir, nodes[0].getSourceFile().fileName).replaceAll('\\', '/'),
    declaration: signatures.join('\n'),
  }
}).sort((a, b) => a.name.localeCompare(b.name, 'en'))

if (missing.size) {
  throw new Error(`Public signatures refer to types unavailable from @cerebro3d/core:\n${[...missing].map(([name, path]) => `  ${name} (${path})`).join('\n')}`)
}

const contract = { formatVersion: 1, exports: records }
const serialized = JSON.stringify(contract, null, 2) + '\n'
if (flags.includes('--write')) {
  await mkdir(dirname(baselinePath), { recursive: true })
  await writeFile(baselinePath, serialized)
  console.log(`Recorded ${records.length} public API declarations in docs/api/public-api.baseline.json`)
} else {
  const baseline = JSON.parse(await readFile(baselinePath, 'utf8'))
  if (JSON.stringify(baseline) !== JSON.stringify(contract)) {
    const previous = new Map(baseline.exports.map((record) => [record.name, record]))
    const current = new Map(records.map((record) => [record.name, record]))
    const added = records.filter((record) => !previous.has(record.name)).map((record) => record.name)
    const removed = baseline.exports.filter((record) => !current.has(record.name)).map((record) => record.name)
    const changed = records.filter((record) => previous.has(record.name) && JSON.stringify(previous.get(record.name)) !== JSON.stringify(record)).map((record) => record.name)
    throw new Error(`Public API changed. Review compatibility and update the baseline deliberately with --write.\nAdded: ${added.join(', ') || '(none)'}\nRemoved: ${removed.join(', ') || '(none)'}\nChanged: ${changed.join(', ') || '(none)'}`)
  }
  console.log(`Public API contract passed: ${records.length} declarations; all referenced SDK types are exported.`)
}
