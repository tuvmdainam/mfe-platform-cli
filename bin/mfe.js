#!/usr/bin/env node
import { createModule } from '../src/create-module.js'

function printHelp() {
  console.log(`\nMFE Platform CLI\n\nUsage:\n  mfe create --name <module-name> --scope <scope> --port <port> [--dir <path>] [--install]\n\nExamples:\n  mfe create --name mod-payments --scope payments --port 3004\n  mfe create --name mod-billing --scope billing --port 3010 --dir ./modules\n`) 
}

async function main() {
  const args = process.argv.slice(2)
  const command = args[0]

  if (!command || command === '--help' || command === '-h' || command === 'help') {
    printHelp()
    process.exit(0)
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
