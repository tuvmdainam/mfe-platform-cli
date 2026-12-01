const path = require('node:path')
module.exports = function ({ types: t }) {
  return { visitor: { Program(program, state) {
    if (state.filename.includes(path.sep + '.mfe' + path.sep) && !state.filename.endsWith('auto-mount.tsx') || state.filename.includes(path.sep + 'node_modules' + path.sep)) return
    const browserRouters = new Set(), routerFactories = new Set(), portals = new Set(), portalNamespaces = new Set()
    for (const node of program.node.body) {
      if (!t.isImportDeclaration(node)) continue
      const source = node.source.value
      for (const spec of node.specifiers) {
        if (['react-router', 'react-router-dom'].includes(source) && t.isImportSpecifier(spec)) {
          if (spec.imported.name === 'BrowserRouter') browserRouters.add(spec.local.name)
          if (spec.imported.name === 'createBrowserRouter') routerFactories.add(spec.local.name)
        }
        if (source === 'radix-ui') portalNamespaces.add(spec.local.name)
        if (/^@radix-ui\/react-/.test(source)) {
          if (t.isImportNamespaceSpecifier(spec)) portalNamespaces.add(spec.local.name)
          if (t.isImportSpecifier(spec) && spec.imported.name === 'Portal') portals.add(spec.local.name)
        }
      }
    }
    const basename = program.scope.generateUidIdentifier('mfeBasename')
    const portal = program.scope.generateUidIdentifier('mfePortal')
    const managed = program.scope.generateUidIdentifier('mfeRouter')
    let used = false
    program.traverse({
      JSXOpeningElement(p) {
        const name = p.node.name
        if (t.isJSXIdentifier(name) && browserRouters.has(name.name)) {
          const existing = p.node.attributes.find(a => t.isJSXAttribute(a) && t.isJSXIdentifier(a.name, {name:'basename'}))
          const value = existing?.value
          const original = t.isJSXExpressionContainer(value) ? value.expression : t.isStringLiteral(value) ? value : t.identifier('undefined')
          const attr = t.jsxAttribute(t.jsxIdentifier('basename'), t.jsxExpressionContainer(t.callExpression(basename,[original])))
          if (existing) p.node.attributes[p.node.attributes.indexOf(existing)] = attr; else p.node.attributes.push(attr)
          used = true
        }
        const isPortal = t.isJSXIdentifier(name) && portals.has(name.name) || t.isJSXMemberExpression(name) && t.isJSXIdentifier(name.object) && portalNamespaces.has(name.object.name) && t.isJSXIdentifier(name.property,{name:'Portal'})
        if (isPortal && !p.node.attributes.some(a=>t.isJSXAttribute(a)&&t.isJSXIdentifier(a.name,{name:'container'}))) {
          p.node.attributes.push(t.jsxAttribute(t.jsxIdentifier('container'),t.jsxExpressionContainer(t.callExpression(portal,[])))); used=true
        }
      },
      CallExpression(p) {
        if (!t.isIdentifier(p.node.callee) || !routerFactories.has(p.node.callee.name)) return
        const original = p.node.arguments[1] || t.objectExpression([])
        // Evaluate existing options once and preserve data-router settings.
        const opts = program.scope.generateUidIdentifier('options')
        p.node.arguments[1] = t.callExpression(t.arrowFunctionExpression([opts],t.objectExpression([t.spreadElement(opts),t.objectProperty(t.identifier('basename'),t.callExpression(basename,[t.optionalMemberExpression(opts,t.identifier('basename'),false,true)]))])),[original])
        const originalCall = p.node
        p.replaceWith(t.callExpression(managed,[t.arrowFunctionExpression([],originalCall)]))
        p.skip()
        used=true
      },
    })
    if (used) program.node.body.unshift(t.importDeclaration([t.importSpecifier(basename,t.identifier('routerBasename')),t.importSpecifier(portal,t.identifier('portalContainer')),t.importSpecifier(managed,t.identifier('managedRouter'))],t.stringLiteral(path.join(__dirname,'mount-context.js'))))
  } } }
}
