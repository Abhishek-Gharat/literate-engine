import { closeDatabase, initializeDatabase } from '../server/db/init.js'
import { assignLegacyProjectOwner, listLegacyProjects } from '../server/db/ownerQueries.js'

function option(name) {
  return process.argv.find((arg) => arg.startsWith(`--${name}=`))?.slice(name.length + 3)
}

function main() {
  initializeDatabase()
  const command = process.argv[2]
  if (command === 'list-legacy') {
    console.log(JSON.stringify(listLegacyProjects(), null, 2))
    return
  }
  if (command === 'assign') {
    const projectId = option('project')
    const userId = option('user')
    const actorUserId = option('actor')
    const reason = option('reason')
    if (!projectId || !userId || !actorUserId || !reason) {
      throw new Error('assign requires --project, --user, --actor and --reason')
    }
    console.log(JSON.stringify(assignLegacyProjectOwner({ projectId, userId, actorUserId, reason }), null, 2))
    return
  }
  throw new Error('usage: reactviz-owner <list-legacy|assign> [options]')
}

try {
  main()
} catch (error) {
  console.error(JSON.stringify({ error: error.message }))
  process.exitCode = 1
} finally {
  closeDatabase()
}
