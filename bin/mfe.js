#!/usr/bin/env node
import { integrate } from '../src/integrate.js'
import { createModule } from '../src/create-module.js'

function printHelp() {
  console.log(`\nMFE Platform CLI\n\nUsage:\n  mfe integrate [--dir <project>] [--scope <scope>] [--dry-run] [--upgrade]\n  mfe create --name <module-name> --scope <scope> --port <port> [--dir <path>] [--host <ip-or-domain>] [--shell-url <url>] [--backend-url <url>] [--public-url <url>] [--install]\n\nExamples:\n  mfe create --name mod-payments --scope payments --port 3004\n  mfe create --name mod-billing --scope billing --port 3010 --host 192.168.101.15\n  mfe create --name mod-orders --scope orders --port 3005 --shell-url http://192.168.101.15:6978 --public-url http://localhost:3005/\n`)
}

async function main() {
  const args = process.argv.slice(2)
  const command = args[0]

  if (!command || command === '--help' || command === '-h' || command === 'help') {
    printHelp()
    process.exit(0)
  }

  if (command === 'integrate') {
    if (args.includes('--help')) { console.log('mfe integrate --dir <project> [--scope <scope>] [--entry <custom-mount.tsx>] [--prefix /scope] [--port 9300] [--mode api] [--dry-run] [--install] [--upgrade] [--auto-entry]\nmfe integrate --dir <project> --rollback'); return }
    try { await integrate(args.slice(1)) } catch (error) { console.error('[mfe-cli] ' + error.message); process.exitCode = 1 }
    return
  }

  if (command !== 'create') {
    console.error(`[mfe-cli] Unknown command: ${command}`)
    printHelp()
    process.exit(1)
  }

  try {
    await createModule(args.slice(1))
  } catch (error) {
    console.error(`[mfe-cli] ${error.message}`)
    process.exit(1)
  }
}

main()
