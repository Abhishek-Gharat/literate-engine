import { useState, useCallback } from 'react'
import { analyzeFilesWithApi } from '../services/analysisApi'
import { analyzeFilesLocally, localFallbackEnabled } from '../services/localAnalysisFallback'
import { adaptAnalysisToGraph } from '../utils/graphAdapter'

export function useGraphBuilder() {
  const [nodes, setNodes] = useState([])
  const [edges, setEdges] = useState([])
  const [depMap, setDepMap] = useState({})
  const [cyclicEdges, setCyclicEdges] = useState([])
  const [stats, setStats] = useState(null)
  const [analysisErrors, setAnalysisErrors] = useState([])
  const [unresolvedImports, setUnresolvedImports] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [runId, setRunId] = useState(null)

  const applyAnalysis = useCallback((analysis) => {
    const { nodes: graphNodes, edges: graphEdges } = adaptAnalysisToGraph(analysis, 'TB')

    setDepMap(analysis.depMap)
    setCyclicEdges(analysis.cyclicEdges)
    setStats(analysis.stats)
    setAnalysisErrors(analysis.analysisErrors)
    setUnresolvedImports(analysis.unresolvedImports)
    setNodes(graphNodes)
    setEdges(graphEdges)
    // runId is set when building graph with a project
    if (analysis.runId) {
      setRunId(analysis.runId)
    }
  }, [])

  const buildGraph = useCallback(async (files, projectId = null) => {
    setLoading(true)
    setError('')
    setRunId(null)

    try {
      // The demo project is synthetic and has no backend record; never send it
      // to the API (it would return 400 before falling back anyway).
      const isDemoProject = projectId === 'demo-project'
      let analysis
      try {
        if (isDemoProject) throw new Error('Demo project uses local analysis')
        analysis = await analyzeFilesWithApi(files, projectId)
      } catch (apiError) {
        if (!isDemoProject) {
          console.warn('API analysis failed or unavailable, falling back to local analysis:', apiError.message)
        }
        if (!localFallbackEnabled()) {
          throw apiError
        }
        analysis = await analyzeFilesLocally(files)
        // If projectId is present and local fallback was used, create a local run
        if (projectId && !analysis.runId) {
          try {
            const { createLocalRun } = await import('../services/runsApi')
            const localRun = createLocalRun(
              projectId,
              analysis,
              analysis.stats,
              analysis.unresolvedImports,
              analysis.analysisErrors
            )
            analysis.runId = localRun.id
          } catch (e) {
            console.warn('Failed to save local run:', e)
          }
        }
      }

      applyAnalysis(analysis)
      return analysis
    } catch (buildError) {
      setNodes([])
      setEdges([])
      setError(buildError.message)
      throw buildError
    } finally {
      setLoading(false)
    }
  }, [applyAnalysis])

  const loadSnapshot = useCallback((snapshot) => {
    const adapted = adaptAnalysisToGraph(snapshot, 'TB')
    setDepMap(snapshot.depMap || {})
    setCyclicEdges(snapshot.cyclicEdges || [])
    setStats(snapshot.stats || null)
    setAnalysisErrors(snapshot.analysisErrors || [])
    setUnresolvedImports(snapshot.unresolvedImports || [])
    setNodes(adapted.nodes)
    setEdges(adapted.edges)
    setRunId(snapshot.runId || null)
  }, [])

  const resetGraph = useCallback(() => {
    setNodes([])
    setEdges([])
    setDepMap({})
    setCyclicEdges([])
    setStats(null)
    setAnalysisErrors([])
    setUnresolvedImports([])
    setRunId(null)
    setError('')
  }, [])

  return {
    nodes,
    edges,
    depMap,
    cyclicEdges,
    stats,
    analysisErrors,
    unresolvedImports,
    loading,
    error,
    runId,
    buildGraph,
    loadSnapshot,
    resetGraph,
  }
}
