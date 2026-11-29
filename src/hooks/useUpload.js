import { useState, useCallback, useRef } from 'react'
import { prepareLocalFiles, prepareAnalysisFiles } from '../utils/filePaths.js'
import { ingestGithubRepository } from '../utils/githubIngest.js'

export function useUpload({ onFilesReady, onSuccess } = {}) {
  const [mode, setMode] = useState('local')
  const [githubUrl, setGithubUrl] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [fileCount, setFileCount] = useState(0)
  const [lastAnalyzedFiles, setLastAnalyzedFiles] = useState(null)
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

  const handleLocalFiles = useCallback(async (fileList, selectedProject) => {
    if (!selectedProject) {
      throw new Error('Please select a project before analyzing files')
    }
    const { prepared, errors } = prepareLocalFiles(fileList)
    if (prepared.length === 0) {
      throw new Error(errors[0]?.reason || 'No .js / .jsx / .ts / .tsx files selected')
    }
    setError(errors.length ? `Skipped ${errors.length} file(s): ${errors[0].reason}` : '')

    setLoading(true)
    try {
      const fileData = await prepareAnalysisFiles(prepared)
      setFileCount(fileData.length)
      setLastAnalyzedFiles(fileData)
      await onFilesReady(fileData, selectedProject.id)
      if (onSuccess) onSuccess()
      return fileData.length
    } finally {
      setLoading(false)
    }
  }, [onFilesReady, onSuccess])

  const handleGithubFetch = useCallback(async (url, selectedProject, options = {}) => {
    if (!selectedProject) {
      throw new Error('Please select a project before analyzing')
    }
    const target = String(url || githubUrl).trim()
    if (!target) throw new Error('Please enter a GitHub repository URL')

    const controller = new AbortController()
    abortRef.current = controller
    setLoading(true)
    setGithubProgress({ phase: 'tree', done: 0, total: 0 })
    setGithubReport(null)
    try {
      const { fileData, report } = await ingestGithubRepository({
        url: target,
        directory: options.directory ?? githubSelection.directory,
        maxFiles: options.maxFiles ?? githubSelection.maxFiles,
        signal: controller.signal,
        onProgress: setGithubProgress,
      })
      setGithubReport(report)
      setFileCount(fileData.length)
      setLastAnalyzedFiles(fileData)
      await onFilesReady(fileData, selectedProject.id)
      if (onSuccess) onSuccess()
      return fileData.length
    } finally {
      abortRef.current = null
      setLoading(false)
    }
  }, [githubUrl, githubSelection, onFilesReady, onSuccess])

  const handleReanalyze = useCallback(async (selectedProject) => {
    if (!selectedProject) throw new Error('Please select a project before re-analyzing')
    if (!lastAnalyzedFiles?.length) throw new Error('No previous analysis found. Please upload files or analyze from GitHub first.')
    setLoading(true)
    try {
      await onFilesReady(lastAnalyzedFiles, selectedProject.id)
      if (onSuccess) onSuccess()
      return lastAnalyzedFiles.length
    } finally {
      setLoading(false)
    }
  }, [lastAnalyzedFiles, onFilesReady, onSuccess])

  return {
    mode,
    setMode,
    githubUrl,
    setGithubUrl,
    loading,
    error,
    setError,
    fileCount,
    lastAnalyzedFiles,
    githubProgress,
    githubReport,
    githubSelection,
    setGithubSelection,
    cancelGithubFetch,
    handleLocalFiles,
    handleGithubFetch,
    handleReanalyze,
  }
}
