import fs from 'node:fs'
import crypto from 'node:crypto'
import path from 'node:path'
import { parse } from '@babel/parser'
import traverseModule from '@babel/traverse'
import generateModule from '@babel/generator'
import * as t from '@babel/types'
const traverse = traverseModule.default || traverseModule
const generate = generateModule.default || generateModule
const extensions = ['', '.tsx', '.jsx', '.ts', '.js', '/index.tsx', '/index.jsx', '/index.ts', '/index.js']
function resolveSource(root, filename) {
  for (const ext of extensions) {
    const candidate = path.resolve(root, filename + ext)
    if (candidate.startsWith(root + path.sep) && fs.existsSync(candidate) && fs.statSync(candidate).isFile()) return candidate
  }
  return null
}
function syntax(source, file) {
  try { return parse(source, { sourceType: 'module', plugins: ['jsx', 'typescript'], sourceFilename: file }) }
  catch { throw new Error('Không phân tích được React entry: ' + file) }
}
export function createAutoMount(project) {
  const root = project.root
  let filename
  const html = path.join(root, 'index.html')
  if (fs.existsSync(html)) {
    const source = fs.readFileSync(html, 'utf8')
    const entry = /<script\b[^>]*\bsrc=["']([^"']+\.[jt]sx?)["'][^>]*>/i.exec(source)?.[1]
    if (entry && !entry.includes('://')) filename = resolveSource(root, entry.replace(/^\//, ''))
  }
  if (!filename) for (const entry of ['src/main.tsx', 'src/main.jsx', 'src/main.ts', 'src/main.js', 'src/index.tsx', 'src/index.jsx', 'src/index.ts', 'src/index.js']) {
    filename = resolveSource(root, entry)
    if (filename) break
  }
  if (!filename) throw new Error('Không tìm thấy entry React trong index.html hoặc src/main.*, src/index.*. Chưa ghi file nào.')
  const visited = new Set()
  let ast
  let rootCalls
  let legacyCalls
  while (filename && !visited.has(filename)) {
    visited.add(filename)
    ast = syntax(fs.readFileSync(filename, 'utf8'), filename)
    const createRoots = new Set(), domNamespaces = new Set(), renderImports = new Set()
    for (const node of ast.program.body) if (t.isImportDeclaration(node) && ['react-dom', 'react-dom/client'].includes(node.source.value)) {
      for (const item of node.specifiers) {
        if (t.isImportSpecifier(item) && item.imported.name === 'createRoot') createRoots.add(item.local.name)
        else if (t.isImportSpecifier(item) && item.imported.name === 'render') renderImports.add(item.local.name)
        else if (t.isImportDefaultSpecifier(item) || t.isImportNamespaceSpecifier(item)) domNamespaces.add(item.local.name)
      }
    }
    rootCalls = []; legacyCalls = []
    traverse(ast, { CallExpression(p) {
      const c = p.node.callee
      if (t.isIdentifier(c) && createRoots.has(c.name) || t.isMemberExpression(c) && t.isIdentifier(c.object) && domNamespaces.has(c.object.name) && t.isIdentifier(c.property, { name: 'createRoot' })) rootCalls.push(p)
      if (t.isIdentifier(c) && renderImports.has(c.name) || t.isMemberExpression(c) && t.isIdentifier(c.object) && domNamespaces.has(c.object.name) && t.isIdentifier(c.property, { name: 'render' })) legacyCalls.push(p)
    } })
    if (rootCalls.length + legacyCalls.length) break
    // Follow the common index.ts -> import('./bootstrap') side-effect-free entry.
    const forwards = []
    for (const node of ast.program.body) {
      if (t.isImportDeclaration(node) && !node.specifiers.length && node.source.value.startsWith('.') && !/\.(css|s[ac]ss|less)$/.test(node.source.value)) forwards.push(node.source.value)
      if (t.isExpressionStatement(node) && t.isCallExpression(node.expression) && node.expression.callee.type === 'Import' && t.isStringLiteral(node.expression.arguments[0])) forwards.push(node.expression.arguments[0].value)
    }
    if (forwards.length !== 1) break
    filename = resolveSource(root, path.relative(root, path.resolve(path.dirname(filename), forwards[0])))
  }
  if (!rootCalls || rootCalls.length + legacyCalls.length !== 1) throw new Error('Entry cần đúng một React root để tự chuyển đổi an toàn. CLI chưa ghi file; có thể dùng --entry adapter tùy chỉnh cho cấu trúc đặc biệt.')
  const rootPath = rootCalls[0] || legacyCalls[0]
  let target = rootPath.node.arguments[rootCalls.length ? 0 : 1]
  const untyped = node => { while (t.isTSNonNullExpression(node) || t.isTSAsExpression(node) || t.isTSTypeAssertion(node)) node = node.expression; return node }
  target = untyped(target)
  let rootBinding
  if (t.isIdentifier(target)) { rootBinding = rootPath.scope.getBinding(target.name)?.path; if (rootBinding?.isVariableDeclarator()) target = untyped(rootBinding.node.init) }
  let rootId = 'root'
  if (t.isCallExpression(target) && t.isMemberExpression(target.callee) && t.isIdentifier(target.callee.object,{name:'document'}) && t.isStringLiteral(target.arguments[0])) {
    if (t.isIdentifier(target.callee.property,{name:'getElementById'})) rootId = target.arguments[0].value
    if (t.isIdentifier(target.callee.property,{name:'querySelector'}) && /^#[\w:-]+$/.test(target.arguments[0].value)) rootId = target.arguments[0].value.slice(1)
    if (rootBinding?.isVariableDeclarator()) rootBinding.node.init = t.identifier('__mfeTarget')
  }
  if (!/^[\w:-]+$/.test(rootId)) throw new Error('Root id không hỗ trợ; CLI chưa ghi file.')
  const rootVariables = new Set()
  for (const root of rootCalls) if (t.isVariableDeclarator(root.parentPath.node) && t.isIdentifier(root.parentPath.node.id)) rootVariables.add(root.parentPath.node.id.name)
  const bootstrapFunctions = new Set()
  const call = rootCalls[0] || legacyCalls[0]
  const parentFunction = call.getFunctionParent()
  if (parentFunction) {
    if (!t.isFunctionDeclaration(parentFunction.node) || !parentFunction.node.id || parentFunction.getFunctionParent()) throw new Error('React root nằm trong closure chưa hỗ trợ tự động; CLI chưa ghi file.')
    bootstrapFunctions.add(parentFunction.node.id.name)
  }
  if (rootCalls.length) {
    const original = rootCalls[0].node
    original.arguments[0] = t.identifier('__mfeTarget')
    rootCalls[0].replaceWith(t.assignmentExpression('=', t.identifier('__mfeRoot'), original))
  } else {
    const legacy = legacyCalls[0].node
    legacy.arguments[1] = t.identifier('__mfeTarget')
    const dom = t.isMemberExpression(legacy.callee) ? legacy.callee.object : null
    if (!dom) throw new Error('Legacy ReactDOM.render cần namespace import để tự cleanup; CLI chưa ghi file.')
    legacyCalls[0].replaceWith(t.sequenceExpression([
      t.assignmentExpression('=', t.identifier('__mfeCleanup'), t.arrowFunctionExpression([], t.callExpression(t.memberExpression(t.cloneNode(dom), t.identifier('unmountComponentAtNode')), [t.identifier('__mfeTarget')]))), legacy,
    ]))
  }
  const rewriteSource = value => {
    if (!value.startsWith('.')) return value
    const absolute = path.resolve(path.dirname(filename), value)
    return './' + path.relative(path.join(root, '.mfe'), absolute).split(path.sep).join('/')
  }
  traverse(ast, {
    ImportDeclaration(p) { p.node.source.value = rewriteSource(p.node.source.value) },
    CallExpression(p) {
      const c = p.node.callee
      if (t.isMemberExpression(c) && t.isIdentifier(c.object) && ['window','document'].includes(c.object.name) && !p.scope.hasBinding(c.object.name) && t.isIdentifier(c.property,{name:'addEventListener'})) {
        p.replaceWith(t.callExpression(t.identifier('__mfeListen'),[t.cloneNode(c.object),...p.node.arguments])); return
      }
      if (p.node.callee.type === 'Import' && t.isStringLiteral(p.node.arguments[0])) p.node.arguments[0].value = rewriteSource(p.node.arguments[0].value)
    },
  })
  // Reuse an existing integration context if the project already has one.
  const portalModule = ['src/mfe-portal.tsx','src/mfe-portal.jsx'].map(file=>path.join(root,file)).find(file=>fs.existsSync(file))
  const contextSource = portalModule ? fs.readFileSync(portalModule,'utf8') : ''
  const hasContexts = /export const MfeHostedContext\b/.test(contextSource) && /export const MfePortalContext\b/.test(contextSource)
  if (hasContexts) {
    traverse(ast,{CallExpression(p){
      const c=p.node.callee
      if (!t.isMemberExpression(c) || !t.isIdentifier(c.property,{name:'render'}) || !t.isIdentifier(c.object) || !rootVariables.has(c.object.name)) return
      const child=p.node.arguments[0]
      if (!child || t.isSpreadElement(child)) return
      const inner=t.jsxElement(t.jsxOpeningElement(t.jsxMemberExpression(t.jsxIdentifier('__MfePortal'),t.jsxIdentifier('Provider')),[t.jsxAttribute(t.jsxIdentifier('value'),t.jsxExpressionContainer(t.identifier('__mfeTarget')))]),t.jsxClosingElement(t.jsxMemberExpression(t.jsxIdentifier('__MfePortal'),t.jsxIdentifier('Provider'))),[t.jsxExpressionContainer(child)],false)
      p.node.arguments[0]=t.jsxElement(t.jsxOpeningElement(t.jsxMemberExpression(t.jsxIdentifier('__MfeHosted'),t.jsxIdentifier('Provider')),[t.jsxAttribute(t.jsxIdentifier('value'),t.jsxExpressionContainer(t.unaryExpression('!',t.unaryExpression('!',t.optionalMemberExpression(t.identifier('__mfeContext'),t.identifier('hostedByShell'),false,true)))))]),t.jsxClosingElement(t.jsxMemberExpression(t.jsxIdentifier('__MfeHosted'),t.jsxIdentifier('Provider'))),[inner],false)
    }})
  }
  const imports = [], statements = []
  let calledBootstrap = !bootstrapFunctions.size
  for (const statement of ast.program.body) {
    if (t.isImportDeclaration(statement)) imports.push(statement)
    else if (t.isExportNamedDeclaration(statement) && !statement.declaration && !statement.specifiers.length) continue
    else {
      if (t.isExportDeclaration(statement)) throw new Error('Entry có export bootstrap tùy biến, cần adapter riêng. CLI chưa ghi file.')
      let node = statement
      if (t.isExpressionStatement(node)) {
        const expr = t.isUnaryExpression(node.expression, { operator: 'void' }) ? node.expression.argument : node.expression
        let startsRoot = false
        t.traverseFast(expr, inner => { if (t.isCallExpression(inner) && t.isIdentifier(inner.callee) && bootstrapFunctions.has(inner.callee.name)) startsRoot = true })
        if (startsRoot) { node = t.expressionStatement(t.awaitExpression(expr)); calledBootstrap = true }
      }
      statements.push(node)
    }
  }
  if (!calledBootstrap) throw new Error('Bootstrap React không được gọi trực tiếp tại entry; CLI chưa ghi file.')
  if (hasContexts) imports.push(t.importDeclaration([t.importSpecifier(t.identifier('__MfeHosted'),t.identifier('MfeHostedContext')),t.importSpecifier(t.identifier('__MfePortal'),t.identifier('MfePortalContext'))],t.stringLiteral('./'+path.relative(path.join(root,'.mfe'),portalModule).split(path.sep).join('/'))))
  const source = imports.map(node => generate(node).code).join('\n') + '\n\nexport async function mount(__mfeTarget, __mfeContext) {\n  let __mfeRoot;\n  let __mfeCleanup;\n  const __mfeListeners = [];\n  const __mfeListen = (target, ...args) => { target.addEventListener(...args); __mfeListeners.push(() => target.removeEventListener(...args)); };\n  const __mfeDispose = () => { __mfeRoot?.unmount(); __mfeCleanup?.(); for (const stop of __mfeListeners) stop(); };\n  try {\n' + statements.map(node => generate(node).code).join('\n') + '\n  } catch (error) {\n    __mfeDispose(); throw error;\n  }\n  return __mfeDispose;\n}\n'
  syntax(source, '.mfe/auto-mount.tsx')
  return { file: '.mfe/auto-mount.tsx', source, rootId, originalEntry: path.relative(root, filename).split(path.sep).join('/'), originalEntryHash: crypto.createHash('sha256').update(fs.readFileSync(filename)).digest('hex'), rootMode: rootCalls.length ? 'createRoot' : 'legacy-render' }
}
