import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'
import { createAutoMount } from './auto-mount.js'
import { parseArgs, validateScope, validatePort } from './utils.js'

const templates = fileURLToPath(new URL('../templates/integrate/', import.meta.url))
const hash = bytes => crypto.createHash('sha256').update(bytes).digest('hex')
const readJson = file => JSON.parse(fs.readFileSync(file, 'utf8'))
export function inspectProject(directory) {
  const root = fs.realpathSync(directory)
  const pkg = readJson(path.join(root, 'package.json'))
  const deps = { ...pkg.devDependencies, ...pkg.dependencies }
  if (deps.next) throw new Error('Next.js cần adapter riêng; integrate hiện chỉ hỗ trợ React SPA.')
  if (!deps.react || !deps['react-dom']) throw new Error('Project phải có react và react-dom.')
  const bundler = deps.vite ? 'vite' : deps['react-scripts'] ? 'cra' : deps.webpack ? 'webpack' : 'custom'
  return { root, pkg, bundler, react: deps.react, router: deps['react-router-dom'] || deps['react-router'] || null }
}
export function inferPort(project) {
  const command = project.pkg.scripts?.['dev:original'] || project.pkg.scripts?.['start:original'] || project.pkg.scripts?.dev || project.pkg.scripts?.start || ''
  const explicit = /(?:--port(?:=|\s+)|PORT=)(\d+)/.exec(command)
  if (explicit) return validatePort(explicit[1])
  for (const name of ['vite.config.ts', 'vite.config.js', 'vite.config.mts', 'webpack.config.js', 'webpack.config.cjs']) {
    const file = path.join(project.root, name)
    if (!fs.existsSync(file)) continue
    const match = /\bport\s*:\s*(\d+)/.exec(fs.readFileSync(file, 'utf8'))
    if (match) return validatePort(match[1])
  }
  return project.bundler === 'vite' ? 5173 : project.bundler === 'cra' ? 3000 : project.bundler === 'webpack' ? 8080 : 9300
}
export async function integrate(argv) {
  const options = parseArgs(argv)
  const root = path.resolve(String(options.dir || process.cwd()))
  const statePath = path.join(root, '.mfe/integration-state.json')
  if (options.rollback) {
    if (options['dry-run']) throw new Error('Không kết hợp --rollback và --dry-run.')
    const state = readJson(statePath)
    // Check every file before restoring anything, including user changes after integration.
    for (const item of state.files) {
      const target = path.resolve(root, item.path)
      if (!target.startsWith(root + path.sep)) throw new Error('Đường dẫn backup không hợp lệ.')
      if (!fs.existsSync(target) || hash(fs.readFileSync(target)) !== item.after) throw new Error('File đã thay đổi, không tự ghi đè: ' + item.path)
    }
    for (const item of state.files) {
      const target = path.join(root, item.path)
      if (item.before === null) fs.unlinkSync(target)
      else fs.writeFileSync(target, Buffer.from(item.before, 'base64'))
    }
    fs.unlinkSync(statePath)
    console.log('[mfe-cli] Đã khôi phục các file tích hợp. Chạy package manager để đồng bộ lockfile/dependencies nếu đã cài.')
    return
  }
  const project = inspectProject(root)
  const previous = fs.existsSync(statePath) ? readJson(statePath) : null
  const scope = String(options.scope || previous?.scope || project.pkg.mfeName || project.pkg.name?.replace(/^@[^/]+\//, '').replace(/^mod-/, '') || '').trim()
  validateScope(scope)
  const port = validatePort(options.port || previous?.port || inferPort(project))
  const prefix = String(options.prefix || previous?.prefix || '/' + scope)
  if (!/^\/[a-zA-Z0-9/_-]+$/.test(prefix) || prefix.includes('//') || prefix.endsWith('/')) throw new Error('Prefix phải là đường dẫn tuyệt đối, không kết thúc bằng /.')
  let autoMount
  let entry = String(options.entry || (options['auto-entry'] ? '' : previous?.entry) || '')
  if (!entry || (options.upgrade && previous && readJson(path.join(root, '.mfe/config.json')).automaticEntry)) { autoMount = createAutoMount(project); entry = autoMount.file }
  const entryFile = path.resolve(root, entry)
  if (!entryFile.startsWith(root + path.sep) || (!autoMount && !fs.existsSync(entryFile))) throw new Error('--entry phải là file bên trong project.')
  if (previous && !options.upgrade) {
    const state = previous
    const savedConfig = readJson(path.join(root, '.mfe/config.json'))
    if (savedConfig.automaticEntryHash && hash(fs.readFileSync(path.join(root, savedConfig.automaticEntry))) !== savedConfig.automaticEntryHash) throw new Error('Bootstrap gốc đã thay đổi; chạy integrate --upgrade để tự sinh lại adapter.')
    if (state.scope !== scope || state.entry !== entry || state.prefix !== prefix || state.port !== port) throw new Error('Project đã tích hợp với cấu hình khác; hãy --rollback hoặc sửa cấu hình có chủ đích.')
    for (const item of state.files) if (!fs.existsSync(path.join(root, item.path)) || hash(fs.readFileSync(path.join(root, item.path))) !== item.after) throw new Error('File tích hợp đã thay đổi: ' + item.path)
    console.log('[mfe-cli] Project đã tích hợp; không ghi đè file.')
    return
  }
  if (options.upgrade && !previous) throw new Error('Project chưa có integration-state; chạy integrate lần đầu không cần --upgrade.')
  if (previous && options.upgrade) {
    if (previous.scope !== scope || (previous.entry !== entry && !autoMount) || previous.prefix !== prefix) throw new Error('Upgrade không được đổi scope, prefix hoặc mount entry.')
    for (const item of previous.files) if (!fs.existsSync(path.join(root, item.path)) || hash(fs.readFileSync(path.join(root, item.path))) !== item.after) throw new Error('File tích hợp đã thay đổi, không tự ghi đè: ' + item.path)
  }
  const pkg = structuredClone(project.pkg)
  pkg.scripts ||= {}
  for (const name of ['mfe:dev', 'mfe:build', 'mfe:inspect']) if (pkg.scripts[name] && !previous) throw new Error('Script đã tồn tại: ' + name)
  pkg.scripts['mfe:dev'] = 'webpack serve --config .mfe/webpack.config.cjs --mode development'
  pkg.scripts['mfe:build'] = 'webpack --config .mfe/webpack.config.cjs --mode production'
  pkg.scripts['mfe:inspect'] = 'node .mfe/inspect.cjs'
  // Keep legacy commands available, while the normal dev command starts one server.
  const devCommand = !pkg.scripts.dev && pkg.scripts.start ? 'start' : 'dev'
  if (pkg.scripts[devCommand] && !pkg.scripts[devCommand + ':original']) pkg.scripts[devCommand + ':original'] = pkg.scripts[devCommand]
  pkg.scripts[devCommand] = pkg.scripts['mfe:dev']
  pkg.devDependencies ||= {}
  const buildDeps = { webpack: '^5.97.1', 'webpack-cli': '^5.1.4', 'webpack-dev-server': '^5.2.0', 'babel-loader': '^9.2.1', '@babel/core': '^7.26.0', '@babel/preset-env': '^7.26.0', '@babel/preset-react': '^7.26.0', '@babel/preset-typescript': '^7.26.0', 'css-loader': '^7.1.2', 'postcss-loader': '^8.1.1', postcss: '^8.5.1', dotenv: '^16.4.7' }
  for (const [name, version] of Object.entries(buildDeps)) if (!pkg.dependencies?.[name] && !pkg.devDependencies[name]) pkg.devDependencies[name] = version
  if (String(pkg.devDependencies.tailwindcss || pkg.dependencies?.tailwindcss || '').match(/\b4\./) && !pkg.devDependencies['@tailwindcss/postcss'] && !pkg.dependencies?.['@tailwindcss/postcss']) pkg.devDependencies['@tailwindcss/postcss'] = pkg.devDependencies.tailwindcss || pkg.dependencies.tailwindcss
  const config = { scope, prefix, port, entry: './' + path.relative(root, entryFile).split(path.sep).join('/'), bundler: project.bundler, react: project.react, router: project.router, output: 'dist-mfe', envMode: String(options.mode || (previous ? readJson(path.join(root, '.mfe/config.json')).envMode : /--mode(?:=|\s+)([\w-]+)/.exec(project.pkg.scripts?.['dev:original'] || project.pkg.scripts?.dev || project.pkg.scripts?.start || '')?.[1]) || 'production'), automaticEntry: autoMount?.originalEntry || (previous ? readJson(path.join(root, '.mfe/config.json')).automaticEntry : undefined), rootId: autoMount?.rootId || (previous ? readJson(path.join(root, '.mfe/config.json')).rootId : undefined) || 'root', automaticEntryHash: autoMount?.originalEntryHash || (previous ? readJson(path.join(root, '.mfe/config.json')).automaticEntryHash : undefined) }
  const files = new Map([['package.json', JSON.stringify(pkg, null, 2) + '\n'], ['.mfe/config.json', JSON.stringify(config, null, 2) + '\n']])
  for (const name of ['webpack.config.cjs', 'exposed.jsx', 'standalone.js', 'mount-context.js', 'style-loader.cjs', 'react-adapter-plugin.cjs', 'shell-session.js', 'inspect.cjs', 'README.md']) files.set('.mfe/' + name, fs.readFileSync(path.join(templates, name)))
  if (autoMount) files.set(autoMount.file, autoMount.source)
  const ignore = path.join(root, '.gitignore')
  if (!previous) files.set('.gitignore', (fs.existsSync(ignore) ? fs.readFileSync(ignore, 'utf8').trimEnd() + '\n' : '') + '\n# MFE adapter build output\n/dist-mfe/\n/.mfe/integration-state.json\n')
  for (const file of files.keys()) if (file.startsWith('.mfe/') && fs.existsSync(path.join(root, file)) && !previous?.files.some(item => item.path === file)) throw new Error('File đã tồn tại: ' + file)
  console.log(JSON.stringify({ project: root, bundler: project.bundler, react: project.react, router: project.router, scope, prefix, port, files: [...files.keys()], legacyDevAlias: devCommand + ':original', sharedPort: true }, null, 2))
  if (options['dry-run']) return
  const currentBackup = [...files].map(([file]) => ({ path: file, bytes: fs.existsSync(path.join(root, file)) ? fs.readFileSync(path.join(root, file)) : null }))
  for (const [file] of files) fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true })
  const changes = [...files].map(([file, content]) => ({ path: file, before: previous?.files.find(item => item.path === file)?.before ?? (previous?.files.some(item => item.path === file) ? null : fs.existsSync(path.join(root, file)) ? fs.readFileSync(path.join(root, file)).toString('base64') : null), after: hash(content) }))
  fs.mkdirSync(path.join(root, '.mfe'), { recursive: true })
  try {
    for (const [file, content] of files) fs.writeFileSync(path.join(root, file), content)
    fs.writeFileSync(statePath, JSON.stringify({ version: 2, scope, prefix, port, entry, files: [...(previous?.files.filter(item => !files.has(item.path)) || []), ...changes] }, null, 2) + '\n', { mode: 0o600 })
  } catch (error) {
    for (const item of currentBackup) { const file = path.join(root, item.path); if (item.bytes === null) fs.rmSync(file, { force: true }); else fs.writeFileSync(file, item.bytes) }
    throw error
  }
  if (options.install) {
    const lock = fs.existsSync(path.join(root, 'pnpm-lock.yaml'))
    const result = spawnSync(lock ? 'pnpm' : 'npm', ['install'], { cwd: root, stdio: 'inherit', shell: process.platform === 'win32' })
    if (result.error || result.status !== 0) throw new Error('Tích hợp đã ghi, nhưng cài dependencies thất bại. Sửa lỗi cài đặt rồi chạy lại package manager.')
  }
  console.log('[mfe-cli] Tích hợp hoàn tất. Dev server chung port phục vụ standalone và remoteEntry.js. Lệnh build cũ được giữ; build MFE dùng mfe:build. Xem .mfe/README.md.')
}
