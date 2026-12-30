import fs from 'node:fs'
import path from 'node:path'
import { execSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import {
  parseArgs,
  ensureDir,
  copyDirRecursive,
  walkFiles,
  replacePlaceholdersInFile,
  validateModuleName,
  validateScope,
  validatePort,
} from './utils.js'

function resolveReactVersion({ baseDir, workingDir }) {
  const candidates = [
    path.resolve(baseDir, 'shell-app/package.json'),
    path.resolve(workingDir, 'shell-app/package.json'),
  ]

  for (const candidate of candidates) {
    if (!fs.existsSync(candidate)) continue
    try {
      const pkg = JSON.parse(fs.readFileSync(candidate, 'utf8'))
      const reactVersion = pkg?.dependencies?.react
      const reactDomVersion = pkg?.dependencies?.['react-dom']
      if (
        typeof reactVersion === 'string' &&
        reactVersion.trim().length > 0 &&
        typeof reactDomVersion === 'string' &&
        reactDomVersion.trim().length > 0 &&
        reactVersion === reactDomVersion
      ) {
        return reactVersion
      }
    } catch {
      // fallback to default version below
    }
  }

  return '19.2.4'
}

function resolveTemplateDir() {
  const filename = fileURLToPath(import.meta.url)
  const srcDir = path.dirname(filename)
  return path.resolve(srcDir, '../templates/mfe-module-base')
}

function toModuleTitle(name) {
  return name
    .replace(/^mod-/, '')
    .replace(/-/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase())
}

function ensureTrailingSlash(value = '') {
  const normalized = String(value || '').trim()
  if (!normalized) return ''
  return normalized.endsWith('/') ? normalized : `${normalized}/`
}

function parseDotEnvFile(filePath) {
  const result = {}
  if (!fs.existsSync(filePath)) return result

  const raw = fs.readFileSync(filePath, 'utf8')
  raw.split(/\r?\n/).forEach((line) => {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) return

    const eqIndex = trimmed.indexOf('=')
    if (eqIndex <= 0) return

    const key = trimmed.slice(0, eqIndex).trim()
    const value = trimmed.slice(eqIndex + 1).trim().replace(/^['"]|['"]$/g, '')
    if (!key) return
    result[key] = value
  })

  return result
}

function normalizeBaseUrl(rawUrl) {
  const normalized = String(rawUrl || '').trim()
  if (!normalized) return ''

  try {
    const parsed = new URL(normalized)
    const pathName = parsed.pathname && parsed.pathname !== '/'
      ? parsed.pathname.replace(/\/+$/g, '')
      : ''
    return `${parsed.protocol}//${parsed.host}${pathName}`
  } catch {
    return normalized.replace(/\/+$/g, '')
  }
}

function normalizeProtocol(rawProtocol) {
  const normalized = String(rawProtocol || '').trim().toLowerCase()
  if (normalized === 'https' || normalized === 'https:') return 'https'
  return 'http'
}

function normalizePort(rawPort, fallback) {
  const parsed = Number(rawPort)
  if (Number.isInteger(parsed) && parsed > 0 && parsed <= 65535) {
    return String(parsed)
  }
  return String(fallback)
}

function extractHostname(rawHost) {
  const normalized = String(rawHost || '').trim()
  if (!normalized) return ''

  try {
    if (normalized.includes('://')) {
      return new URL(normalized).hostname
    }
    return new URL(`http://${normalized}`).hostname
  } catch {
    throw new Error('Giá trị --host không hợp lệ')
  }
}

function parseUrlDetails(rawUrl) {
  const normalized = String(rawUrl || '').trim()
  if (!normalized) return null

  try {
    const parsed = new URL(normalized)
    return {
      protocol: parsed.protocol === 'https:' ? 'https' : 'http',
      host: parsed.hostname || '',
      port: parsed.port || (parsed.protocol === 'https:' ? '443' : '80'),
    }
  } catch {
    return null
  }
}

function buildShellEnvCandidates(baseDir, workingDir) {
  const candidates = []
  const seen = new Set()

  const appendFrom = (startDir) => {
    let current = path.resolve(startDir)

    while (true) {
      const candidate = path.resolve(current, 'shell-app/.env')
      if (!seen.has(candidate)) {
        seen.add(candidate)
        candidates.push(candidate)
      }

      const parent = path.dirname(current)
      if (parent === current) break
      current = parent
    }
  }

  appendFrom(baseDir)
  appendFrom(workingDir)

  return candidates
}

function resolveNetworkConfig({ baseDir, workingDir, options, port }) {
  const shellEnvCandidates = buildShellEnvCandidates(baseDir, workingDir)

  let shellEnv = {}
  for (const candidate of shellEnvCandidates) {
    if (!fs.existsSync(candidate)) continue
    shellEnv = parseDotEnvFile(candidate)
    if (Object.keys(shellEnv).length > 0) break
  }

  const optionHost = extractHostname(options.host)
  const optionShellUrl = String(options['shell-url'] || options.shellUrl || '').trim()
  const optionBackendUrl = String(options['backend-url'] || options.backendUrl || '').trim()
  const optionPublicUrl = String(options['public-url'] || options.publicUrl || '').trim()

  const envShellUrl = String(shellEnv.REACT_APP_SHELL_URL || shellEnv.SHELL_URL || '').trim()
  const envBackendUrl = String(shellEnv.REACT_APP_BACKEND_URL || shellEnv.BACKEND_URL || '').trim()
  const envPublicUrl = String(shellEnv.PUBLIC_URL || '').trim()

  const shellFromUrl = parseUrlDetails(envShellUrl)
  const backendFromUrl = parseUrlDetails(envBackendUrl)
  const publicFromUrl = parseUrlDetails(envPublicUrl)
  const optionShellFromUrl = parseUrlDetails(optionShellUrl)
  const optionBackendFromUrl = parseUrlDetails(optionBackendUrl)
  const optionPublicFromUrl = parseUrlDetails(optionPublicUrl)

  const protocol = normalizeProtocol(
    shellEnv.APP_PROTOCOL ||
      optionPublicFromUrl?.protocol ||
      optionShellFromUrl?.protocol ||
      publicFromUrl?.protocol ||
      shellFromUrl?.protocol,
  )

  const host = optionHost || String(
    shellEnv.APP_HOST || publicFromUrl?.host || shellFromUrl?.host || 'localhost',
  ).trim() || 'localhost'

  const shellPort = normalizePort(
    shellEnv.SHELL_PORT || optionShellFromUrl?.port || shellFromUrl?.port,
    6978,
  )
  const backendPort = normalizePort(
    shellEnv.BACKEND_PORT || optionBackendFromUrl?.port || backendFromUrl?.port,
    6976,
  )
  const mfePort = normalizePort(port, port)

  return {
    protocol,
    host,
    shellPort,
    backendPort,
    mfePort,
    overrideShellUrl: normalizeBaseUrl(optionShellUrl),
    overrideBackendUrl: normalizeBaseUrl(optionBackendUrl),
    overridePublicUrl: ensureTrailingSlash(optionPublicUrl),
  }
}

export async function createModule(argv) {
  const options = parseArgs(argv)
  const moduleName = String(options.name || '').trim()
  const scope = String(options.scope || '').trim()
  const port = validatePort(options.port)

  validateModuleName(moduleName)
  validateScope(scope)

  const workingDir = process.cwd()
  const baseDir = options.dir
    ? path.resolve(workingDir, String(options.dir))
    : workingDir

  const templateDir = resolveTemplateDir()
  const targetDir = path.join(baseDir, moduleName)
  const reactVersion = resolveReactVersion({ baseDir, workingDir })

  if (!fs.existsSync(templateDir)) {
    throw new Error(`Không tìm thấy template directory: ${templateDir}`)
  }

  if (fs.existsSync(targetDir)) {
    throw new Error(`Thư mục đã tồn tại: ${targetDir}`)
  }

  ensureDir(baseDir)
  copyDirRecursive(templateDir, targetDir)
  // npm omits .gitignore files from published packages. Store the template without
  // the leading dot, then restore its name in the generated project.
  fs.renameSync(path.join(targetDir, 'gitignore'), path.join(targetDir, '.gitignore'))

  const placeholders = {
    '__MODULE_NAME__': moduleName,
    '__MFE_SCOPE__': scope,
    '__MFE_PORT__': String(port),
    '__MODULE_TITLE__': toModuleTitle(moduleName),
    '__REACT_VERSION__': reactVersion,
  }

  walkFiles(targetDir, (filePath) => {
    replacePlaceholdersInFile(filePath, placeholders)
  })

  const networkConfig = resolveNetworkConfig({
    baseDir,
    workingDir,
    options,
    port,
  })

  const defaultEnvContent = [
    `APP_PROTOCOL=${networkConfig.protocol}`,
    `APP_HOST=${networkConfig.host}`,
    `SHELL_PORT=${networkConfig.shellPort}`,
    `BACKEND_PORT=${networkConfig.backendPort}`,
    `MFE_PORT=${networkConfig.mfePort}`,
    '',
    '# Optional absolute overrides (leave empty for host-agnostic mode)',
    `REACT_APP_SHELL_URL=${networkConfig.overrideShellUrl}`,
    `REACT_APP_BACKEND_URL=${networkConfig.overrideBackendUrl}`,
    'REACT_APP_TENANT_DOMAIN=',
    'REACT_APP_MFE_AUTH_ENV=production',
    'REACT_APP_OPENAPI_URL=',
    `PUBLIC_URL=${networkConfig.overridePublicUrl}`,
    '',
  ].join('\n')

  fs.writeFileSync(path.join(targetDir, '.env'), defaultEnvContent, 'utf8')

  if (options.install) {
    console.log('[mfe-cli] Running npm install...')
    execSync('npm install', { cwd: targetDir, stdio: 'inherit' })
  }

  console.log(`[mfe-cli] Tạo module thành công: ${targetDir}`)
  console.log('[mfe-cli] Next steps:')
  console.log(`  1) cd ${targetDir}`)
  console.log('  2) npm install')
  console.log('  3) npm run start        (standalone + shared Shell layout)')
  console.log('  4) npm run start:plain  (standalone only)')
  console.log('  5) npm run start:federated  (run with shell share scope)')
}
