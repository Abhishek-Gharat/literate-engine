import { isAuthMode } from './runtimeConfig.js'

export function localFallbackEnabled() {
  if (isAuthMode()) return false
  const envEnabled = import.meta.env.VITE_ENABLE_LOCAL_ANALYSIS_FALLBACK
  if (envEnabled === undefined) {
    return true // Default to local analysis for Vercel static hosting
  }
  return envEnabled === 'true' ||
    localStorage.getItem('reactviz_enable_local_fallback') === 'true'
}

export async function analyzeFilesLocally(files) {
  const { analyzeProject } = await import('../analysis/engine.js')
  return analyzeProject(files)
}
