import { backupDatabase, defaultDatabasePath, getMigrationStatus, restoreDatabase, runMigrations, verifyDatabase } from '../server/db/migrations.js'

const [command, ...args] = process.argv.slice(2)
const dbPath = process.env.DATA_DIR ? defaultDatabasePath() : args.find((arg) => arg.startsWith('--db='))?.slice(5) || defaultDatabasePath()

async function main() {
  if (command === 'status') {
    console.log(JSON.stringify({ status: getMigrationStatus(dbPath), verification: verifyDatabase(dbPath) }, null, 2))
    return
  }
  if (command === 'up') {
    console.log(JSON.stringify(runMigrations(dbPath), null, 2))
    return
  }
  if (command === 'backup') {
    const destination = args.find((arg) => arg.startsWith('--to='))?.slice(5)
    console.log(JSON.stringify(await backupDatabase(dbPath, destination), null, 2))
    return
  }
  if (command === 'restore') {
    const backupPath = args.find((arg) => arg.startsWith('--from='))?.slice(7)
    const target = args.find((arg) => arg.startsWith('--target='))?.slice(9)
    if (!backupPath || !target) {
      throw new Error('restore requires --from=<backup> and --target=<database>')
    }
    console.log(JSON.stringify(await restoreDatabase(backupPath, target), null, 2))
    return
  }
  throw new Error('usage: reactviz-migrate <status|up|backup|restore> [options]')
}

main().catch((error) => {
  console.error(JSON.stringify({ error: error.message }))
  process.exitCode = 1
})
