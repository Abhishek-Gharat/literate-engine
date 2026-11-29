function numberFromEnv(name, fallback) {
  const value = Number(process.env[name])
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : fallback
}

export const LIMITS = {
  maxProjectsPerUser: numberFromEnv('MAX_PROJECTS_PER_USER', 50),
  maxRunsPerProject: numberFromEnv('MAX_RUNS_PER_PROJECT', 100),
  maxSnapshotBytesPerUser: numberFromEnv('MAX_SNAPSHOT_BYTES_PER_USER', 50 * 1024 * 1024),
  maxSharesPerRun: numberFromEnv('MAX_SHARES_PER_RUN', 25),
  maxAnalysisConcurrencyPerUser: numberFromEnv('MAX_ANALYSIS_CONCURRENCY_PER_USER', 3),
  maxAnalysisFiles: numberFromEnv('MAX_ANALYSIS_FILES', 500),
  maxAnalysisBytes: numberFromEnv('MAX_ANALYSIS_BYTES', 1024 * 1024),
  maxFileBytes: numberFromEnv('MAX_FILE_BYTES', 512 * 1024),
  maxSnapshotBytes: numberFromEnv('MAX_SNAPSHOT_BYTES', 1024 * 1024),
}
