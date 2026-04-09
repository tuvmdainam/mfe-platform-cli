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

  if (!fs.existsSync(templateDir)) {
    throw new Error(`Không tìm thấy template directory: ${templateDir}`)
  }

  if (fs.existsSync(targetDir)) {
    throw new Error(`Thư mục đã tồn tại: ${targetDir}`)
  }

  ensureDir(baseDir)
  copyDirRecursive(templateDir, targetDir)

  const placeholders = {
    '__MODULE_NAME__': moduleName,
    '__MFE_SCOPE__': scope,
    '__MFE_PORT__': String(port),
    '__MODULE_TITLE__': toModuleTitle(moduleName),
  }

  walkFiles(targetDir, (filePath) => {
    replacePlaceholdersInFile(filePath, placeholders)
  })

  if (options.install) {
    console.log('[mfe-cli] Running npm install...')
    execSync('npm install', { cwd: targetDir, stdio: 'inherit' })
  }

  console.log(`[mfe-cli] Tạo module thành công: ${targetDir}`)
  console.log('[mfe-cli] Next steps:')
  console.log(`  1) cd ${targetDir}`)
  console.log('  2) npm install')
  console.log('  3) npm run start  (federated mode)')
  console.log('     hoặc npm run standalone')
}
