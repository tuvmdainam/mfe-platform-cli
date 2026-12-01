import fs from 'node:fs'
import path from 'node:path'

export function parseArgs(argv) {
  const result = {}

  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index]
    if (!token.startsWith('--')) continue

    const key = token.slice(2)
    const nextToken = argv[index + 1]

    if (!nextToken || nextToken.startsWith('--')) {
      result[key] = true
      continue
    }

    result[key] = nextToken
    index += 1
  }

  return result
}

export function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true })
}

export function copyDirRecursive(sourceDir, targetDir) {
  ensureDir(targetDir)
  const entries = fs.readdirSync(sourceDir, { withFileTypes: true })

  for (const entry of entries) {
    const sourcePath = path.join(sourceDir, entry.name)
    const targetPath = path.join(targetDir, entry.name)

    if (entry.isDirectory()) {
      copyDirRecursive(sourcePath, targetPath)
      continue
    }

    fs.copyFileSync(sourcePath, targetPath)
  }
}

export function walkFiles(dirPath, callback) {
  const entries = fs.readdirSync(dirPath, { withFileTypes: true })

  for (const entry of entries) {
    const filePath = path.join(dirPath, entry.name)

    if (entry.isDirectory()) {
      walkFiles(filePath, callback)
      continue
    }

    callback(filePath)
  }
}

export function replacePlaceholdersInFile(filePath, placeholders) {
  const textExtensions = new Set([
    '.js',
    '.jsx',
    '.json',
    '.md',
    '.html',
    '.css',
    '.ts',
    '.tsx',
    '.yml',
    '.yaml',
    '.env',
  ])

  const extension = path.extname(filePath)
  const fileName = path.basename(filePath)
  const isDotEnvFile = fileName === '.env' || fileName === '.env.example'
  if (!textExtensions.has(extension) && !isDotEnvFile) {
    return
  }

  let content = fs.readFileSync(filePath, 'utf8')
  Object.entries(placeholders).forEach(([key, value]) => {
    content = content.replaceAll(key, String(value))
  })
  fs.writeFileSync(filePath, content, 'utf8')
}

export function validateModuleName(name) {
  if (!name) throw new Error('Thiếu --name')
  if (!/^mod-[a-z0-9-]+$/.test(name)) {
    throw new Error('Tên module phải đúng format: mod-xxx (lowercase + hyphen)')
  }
}

export function validateScope(scope) {
  if (!scope) throw new Error('Thiếu --scope')
  if (!/^[a-z0-9-]+$/.test(scope)) {
    throw new Error('Scope chỉ được chứa lowercase, số, dấu gạch ngang')
  }
}

export function validatePort(rawPort) {
  if (!rawPort) throw new Error('Thiếu --port')

  const port = Number(rawPort)
  if (!Number.isInteger(port) || port < 1024 || port > 65535) {
    throw new Error('Port phải là số nguyên trong khoảng 1024-65535')
  }

  return port
}
