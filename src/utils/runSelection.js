export function findRunByUrlId(runs, urlRunId) {
  if (!urlRunId || !Array.isArray(runs)) return null
  return runs.find(run => run?.id === urlRunId) || null
}
