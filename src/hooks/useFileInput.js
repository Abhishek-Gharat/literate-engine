import { useState, useEffect, useCallback, useRef } from 'react'
import { listProjects, createProject } from '../services/projectsApi'
import { listRuns, getRun } from '../services/runsApi'
import { prepareLocalFiles, prepareAnalysisFiles } from '../utils/filePaths.js'
import { ingestGithubRepository, parseGithubUrl } from '../utils/githubIngest.js'

const TOAST_TIMEOUT = 5000

/**
 * useFileInput - Hook for managing FileInput component state and logic
 * 
 * @param {Object} options
 * @param {Function} options.onFilesReady - Callback when files are ready
 * @param {Function} options.onSelectProject - Callback when project is selected
 * @param {Function} options.onLoadRun - Callback when run is loaded
 * @param {Function} options.onSelectRun - Callback when run is selected
 * @param {Function} options.onRunsChange - Callback when runs change
 * @param {boolean} options.analyzing - External analyzing state
 * @returns {Object} FileInput state and handlers
 */
export function useFileInput({
  onFilesReady,
  onSelectProject,
  onLoadRun,
  onSelectRun,
  onRunsChange,
  analyzing = false,
  selectedProject = null
}) {
  const [mode, setMode] = useState('local')
  const [githubUrl, setGithubUrl] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [analysisSuccess, setAnalysisSuccess] = useState('')
  const [githubSelection, setGithubSelectionState] = useState({ directory: '', maxFiles: 500 })
  const [githubProgress, setGithubProgress] = useState(null)
  const [githubReport, setGithubReport] = useState(null)
  const abortRef = useRef(null)

  const setGithubSelection = useCallback((next) => {
    setGithubSelectionState((current) => ({ ...current, ...(next || {}) }))
  }, [])

  const cancelGithubFetch = useCallback(() => {
    abortRef.current?.abort()
  }, [])

  // Projects state
  const [projects, setProjects] = useState([])
  const [projectsLoading, setProjectsLoading] = useState(false)
  const [projectsError, setProjectsError] = useState(null)

  // Runs state
  const [runs, setRuns] = useState([])
  const [runsLoading, setRunsLoading] = useState(false)
  const [runsError, setRunsError] = useState(null)

  // Create project modal state
  const [showCreateForm, setShowCreateForm] = useState(false)
  const [newProjectName, setNewProjectName] = useState('')
  const [newProjectDesc, setNewProjectDesc] = useState('')
  const [createError, setCreateError] = useState('')
  const [createSuccess, setCreateSuccess] = useState('')
  const [creatingProject, setCreatingProject] = useState(false)

  const loadProjects = useCallback(async () => {
    setProjectsLoading(true)
    setProjectsError(null)
    try {
      const data = await listProjects()
      setProjects(data)
      if (data && data.length > 0 && !selectedProject && onSelectProject) {
        onSelectProject(data[0])
      }
    } catch (err) {
      setProjectsError(err.message || 'Failed to connect to server')
    } finally {
      setProjectsLoading(false)
    }
  }, [selectedProject, onSelectProject])

  const loadRuns = useCallback(async (projectId) => {
    setRunsLoading(true)
    setRunsError(null)
    try {
      const data = await listRuns(projectId)
      const hydrated = await Promise.all((data || []).map(async (run) => {
        if (run?.snapshot) return run
        try {
          const full = await getRun(run.id)
          return full?.snapshot ? { ...run, ...full } : run
        } catch {
          return run
        }
      }))
      setRuns(hydrated)
      if (onRunsChange) onRunsChange(hydrated)
    } catch (err) {
      setRunsError(err.message || 'Failed to load runs')
      setRuns([])
      if (onRunsChange) onRunsChange([])
    } finally {
      setRunsLoading(false)
    }
  }, [onRunsChange])

  const openCreateForm = useCallback(() => {
    setShowCreateForm(true)
    setCreateError('')
    setCreateSuccess('')
  }, [])

  const closeCreateForm = useCallback(() => {
    if (!creatingProject) {
      setShowCreateForm(false)
      setNewProjectName('')
      setNewProjectDesc('')
      setCreateError('')
      setCreateSuccess('')
    }
  }, [creatingProject])

  const createProjectHandler = useCallback(async () => {
    if (!newProjectName.trim()) {
      setCreateError('Project name is required')
      return
    }
    if (newProjectName.trim().length > 255) {
      setCreateError('Project name must be 255 characters or fewer')
      return
    }
    if (newProjectDesc.trim().length > 500) {
      setCreateError('Description must be 500 characters or fewer')
      return
    }

    setCreateError('')
    setCreatingProject(true)

    try {
      const project = await createProject(newProjectName.trim(), newProjectDesc.trim())
      setProjects(prev => [project, ...prev])
      if (onSelectProject) onSelectProject(project)
      setCreateSuccess(`Project "${newProjectName.trim()}" created successfully`)
      // Close modal and clear form immediately
      setShowCreateForm(false)
      setNewProjectName('')
      setNewProjectDesc('')
      // Clear success message after timeout
      setTimeout(() => {
        setCreateSuccess('')
      }, TOAST_TIMEOUT)
    } catch (err) {
      setCreateError(err.message || 'Failed to create project')
    } finally {
      setCreatingProject(false)
    }
  }, [newProjectName, newProjectDesc, onSelectProject])

  const handleLocalFiles = useCallback(async (fileList, targetProject) => {
    let activeProject = targetProject || selectedProject
    if (!activeProject) {
      if (projects.length > 0) {
        activeProject = projects[0]
        if (onSelectProject) onSelectProject(activeProject)
      } else {
        try {
          activeProject = await createProject('Workspace Project', 'Auto-created workspace')
          setProjects([activeProject])
          if (onSelectProject) onSelectProject(activeProject)
        } catch {
          setError('Please select or create a project before analyzing files')
          return
        }
      }
    }

    const { prepared, errors } = prepareLocalFiles(fileList)
    if (prepared.length === 0) {
      setError(errors[0]?.reason || 'No .js / .jsx / .ts / .tsx files selected')
      return
    }

    setError(errors.length ? `Skipped ${errors.length} file(s): ${errors[0].reason}` : '')
    setLoading(true)

    try {
      const fileData = await prepareAnalysisFiles(prepared)

      await onFilesReady(fileData, activeProject.id)
      setAnalysisSuccess(`Analysis complete! ${fileData.length} files analyzed and saved.`)
      setTimeout(() => setAnalysisSuccess(''), TOAST_TIMEOUT)
      await loadRuns(activeProject.id)
    } catch (err) {
      setError(err.message || 'Analysis failed')
    } finally {
      setLoading(false)
    }
  }, [selectedProject, projects, onSelectProject, onFilesReady, loadRuns])

  const handleGithubFetch = useCallback(async (targetProject, options = {}) => {
    const url = String(githubUrl || '').trim()
    if (!url) {
      setError('Please enter a GitHub repository URL')
      return
    }
    const { repo } = parseGithubUrl(url)

    let activeProject = targetProject || selectedProject
    if (!activeProject) {
      if (projects.length > 0) {
        activeProject = projects[0]
        if (onSelectProject) onSelectProject(activeProject)
      } else {
        try {
          activeProject = await createProject(repo || 'GitHub Project', `Imported from ${githubUrl}`)
          setProjects([activeProject])
          if (onSelectProject) onSelectProject(activeProject)
        } catch {
          setError('Please select or create a project before analyzing')
          return
        }
      }
    }

    setError('')
    setLoading(true)
    setGithubProgress({ phase: 'tree', done: 0, total: 0 })
    setGithubReport(null)
    const controller = new AbortController()
    abortRef.current = controller

    try {
      const { fileData, report } = await ingestGithubRepository({
        url,
        directory: options.directory ?? githubSelection.directory,
        maxFiles: options.maxFiles ?? githubSelection.maxFiles,
        signal: controller.signal,
        onProgress: setGithubProgress,
      })
      setGithubReport(report)
      await onFilesReady(fileData, activeProject.id)
      setAnalysisSuccess(report.partial
        ? `Partial analysis: ${fileData.length} of ${report.discovered} source files analyzed.`
        : `Analysis complete! ${fileData.length} files from GitHub analyzed.`)
      setTimeout(() => setAnalysisSuccess(''), TOAST_TIMEOUT)
      await loadRuns(activeProject.id)
      return fileData.length
    } catch (err) {
      setError(err.message || 'Failed to analyze GitHub repository')
    } finally {
      abortRef.current = null
      setLoading(false)
    }
  }, [githubUrl, githubSelection, selectedProject, projects, onSelectProject, onFilesReady, loadRuns])

  const handleLoadRun = useCallback(async (runOrId) => {
    try {
      // Handle both run object and run ID string
      const runId = typeof runOrId === 'object' ? runOrId?.id : runOrId
      if (!runId) {
        setError('Invalid run identifier')
        return
      }
      const run = await getRun(runId)
      if (run?.snapshot) {
        onLoadRun(run.snapshot, run)
        if (onSelectRun) onSelectRun(run)
      }
    } catch {
      setError('Failed to load saved analysis')
    }
  }, [onLoadRun, onSelectRun])

  // Load projects on mount
  useEffect(() => {
    loadProjects()
  }, [loadProjects])

  // Clear messages when analysis starts
  useEffect(() => {
    if (analyzing) {
      setAnalysisSuccess('')
      setError('')
    }
  }, [analyzing])

  const isAnalyzing = loading || analyzing

  return {
    // Upload state
    mode,
    setMode,
    githubUrl,
    setGithubUrl,
    error,
    setError,
    analysisSuccess,
    setAnalysisSuccess,
    isAnalyzing,
    loading,
    githubProgress,
    githubReport,
    githubSelection,
    setGithubSelection,
    cancelGithubFetch,

    // Projects state
    projects,
    projectsLoading,
    projectsError,
    loadProjects,
    
    // Runs state
    runs,
    runsLoading,
    runsError,
    loadRuns,
    
    // Create project modal state
    showCreateForm,
    newProjectName,
    newProjectDesc,
    createError,
    createSuccess,
    creatingProject,
    setNewProjectName,
    setNewProjectDesc,
    openCreateForm,
    closeCreateForm,
    createProjectHandler,
    
    // Handlers
    handleLocalFiles,
    handleGithubFetch,
    handleLoadRun
  }
}
