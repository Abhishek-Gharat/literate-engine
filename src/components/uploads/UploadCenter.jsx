import React, { useEffect, useRef, useState } from 'react'
import { computeHealthScore, getHealthColor } from '../../utils/healthScore'
import { AnimateTabs } from '../ui/animate'
import { collectDroppedFiles } from '../../utils/filePaths.js'

const GITHUB_PHASE_LABELS = {
  tree: 'Discovering files',
  download: 'Downloading files',
  done: 'Finalizing'
}

function getPartialReason(report) {
  if (report.truncated) return 'tree truncated'
  const limit = report.limits?.maxFiles
  if (
    typeof limit === 'number' &&
    typeof report.discovered === 'number' &&
    typeof report.selected === 'number' &&
    report.discovered > limit &&
    report.selected >= limit
  ) {
    return `file limit (${limit})`
  }
  return 'selection'
}

function getRunHealth(run) {
  const stats = run?.stats || {}
  const snapshot = run?.snapshot || {}
  const nodes = snapshot.nodes || []

  if (nodes.length > 0 || typeof stats.healthScore !== 'number') {
    const result = computeHealthScore({
      nodes,
      cyclicEdges: snapshot.cyclicEdges || [],
      unresolvedImports: (run?.unresolvedImports || []).length
    })
    if (result.score !== null) {
      return { score: result.score, grade: result.grade, ...result.metrics }
    }
  }

  return {
    score: typeof stats.healthScore === 'number' ? stats.healthScore : null,
    grade: stats.healthGrade || null,
    cycles: stats.cyclesFound ?? 0,
    orphans: 0,
    godComponents: 0
  }
}

/**
 * UploadCenter - Center panel with upload controls
 */
export default function UploadCenter({
  mode,
  setMode,
  githubUrl,
  setGithubUrl,
  runs = [],
  selectedProject,
  isAnalyzing: isAnalyzingProp,
  hasAnalysisError,
  analysisError,
  analysisSuccess,
  onLocalFiles,
  onGithubFetch,
  onTryDemo,
  loading,
  error,
  handleLocalFiles,
  handleGithubFetch,
  githubProgress,
  githubReport,
  setGithubSelection,
  cancelGithubFetch
}) {
  const inputRef = useRef()
  const directoryInputRef = useRef()
  const [directory, setDirectory] = useState('')
  const [maxFiles, setMaxFiles] = useState('500')
  const isAnalyzing = Boolean(isAnalyzingProp || loading)
  const submitLocalFiles = onLocalFiles || handleLocalFiles
  const submitGithubFetch = onGithubFetch || handleGithubFetch
  const displayError = hasAnalysisError || analysisError || error
  useEffect(() => {
    if (typeof setGithubSelection === 'function') {
      const parsedLimit = Math.min(5000, Math.max(1, parseInt(maxFiles, 10) || 500))
      setGithubSelection({ directory: directory.trim(), maxFiles: parsedLimit })
    }
  }, [directory, maxFiles, setGithubSelection])

  const hasProject = Boolean(selectedProject)
  const latestRun = runs?.[0] || null
  const latestStats = latestRun?.stats || {}
  const filesAnalyzed = latestStats.totalFiles || 0
  const componentsFound = latestStats.totalComponents || 0
  const statusColor = isAnalyzing ? 'var(--status-warning)' : 'var(--status-success)'
  const statusBg = isAnalyzing ? 'rgba(180, 83, 9, 0.07)' : 'rgba(4, 120, 87, 0.07)'
  const statusBorder = isAnalyzing ? 'rgba(180, 83, 9, 0.22)' : 'rgba(4, 120, 87, 0.22)'

  const latestHealth = latestRun ? getRunHealth(latestRun) : null
  const healthTrend = (runs || [])
    .slice(0, 10)
    .reverse()
    .map(run => getRunHealth(run).score)
    .filter(score => typeof score === 'number')

  const handleFileChange = async (e) => {
    try {
      await submitLocalFiles(e.target.files, selectedProject)
    } catch (err) {
      console.warn('Upload failed:', err?.message || err)
    }
  }

  const handleDirectoryChange = async (e) => {
    try {
      await submitLocalFiles(e.target.files, selectedProject)
    } catch (err) {
      console.warn('Upload failed:', err?.message || err)
    }
  }

  const handleDrop = async (e) => {
    e.preventDefault()
    if (isAnalyzing) return
    try {
      const files = await collectDroppedFiles(e.dataTransfer)
      if (files.length) await submitLocalFiles(files, selectedProject)
    } catch (err) {
      console.warn('Upload failed:', err?.message || err)
    }
  }

  const runGithubFetch = () => {
    if (typeof submitGithubFetch === 'function') {
      submitGithubFetch(githubUrl, selectedProject)
    }
  }

  return (
    <div style={{
      flex: 1,
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'flex-start',
      padding: '24px 24px 40px',
      overflowY: 'auto',
      background: 'var(--bg-main)',
      minWidth: 0,
      width: '100%',
      boxSizing: 'border-box'
    }}>
      <div style={{
        maxWidth: '1040px',
        width: '100%',
        margin: '0 auto',
        display: 'flex',
        flexDirection: 'column',
        gap: '18px'
      }}>
        <div style={{ textAlign: 'center', paddingTop: '4px' }}>
          <div style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            margin: '0 auto 10px',
            padding: '4px 12px',
            borderRadius: '6px',
            background: 'var(--color-primary-muted)',
            border: '1px solid var(--color-primary-border)',
            color: 'var(--color-primary)',
            fontSize: '10.5px',
            letterSpacing: '0.06em',
            fontWeight: '700',
            textTransform: 'uppercase'
          }}>
            AST Static Analysis · Zero Config
          </div>

          <h1 style={{
            fontSize: '24px',
            lineHeight: '1.3',
            fontWeight: 650,
            margin: '0 0 8px',
            color: 'var(--text-primary)',
            letterSpacing: '-0.3px'
          }}>
            {selectedProject ? `Architecture Analysis for ${selectedProject.name}` : 'Map your React architecture before it tangles.'}
          </h1>

          <p style={{
            margin: '0 auto',
            fontSize: '12.5px',
            lineHeight: 1.6,
            color: 'var(--text-secondary)',
            maxWidth: '680px'
          }}>
            {selectedProject
              ? `Drop component folders or analyze a repository to generate AST dependency graphs, blast radius, and cycle warnings for ${selectedProject.name}.`
              : 'Instant AST dependency visualizer. Detect circular imports, measure blast radius before refactoring, and catch re-render cascades across JSX and TypeScript.'}
          </p>

          <div style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            margin: '12px auto 0',
            padding: '4px 12px',
            borderRadius: '6px',
            background: 'var(--bg-card)',
            border: '1px solid var(--border-default)',
            color: 'var(--text-secondary)',
            fontSize: '11.5px'
          }}>
            {selectedProject ? `Project: ${selectedProject.name}` : 'No project selected'}
          </div>
        </div>

        {!hasProject && (
          <div
            data-testid="no-project-warning"
            style={{
              width: 1,
              height: 1,
              overflow: 'hidden',
              position: 'absolute',
              clip: 'rect(0 0 0 0)'
            }}
          >
            No Project Selected
          </div>
        )}

        <div style={{ width: '100%' }}>
          <AnimateTabs
            tabs={[
              { id: 'local', label: 'Local Files' },
              { id: 'github', label: 'GitHub Repository' },
              { id: 'demo', label: 'Demo Sandbox' },
            ]}
            activeTab={mode}
            onChange={(newMode) => !isAnalyzing && setMode(newMode)}
            layoutId="upload-mode-active-capsule"
            containerStyle={{
              width: '100%',
              display: 'flex',
              padding: '3px',
              borderRadius: '8px',
              background: 'var(--bg-input)',
              border: '1px solid var(--border-default)',
            }}
            tabStyle={{
              flex: 1,
              height: '36px',
              justifyContent: 'center',
              fontSize: '12px',
              fontWeight: '600',
            }}
          />
        </div>

        {!hasProject && (
          <div style={{
            padding: '10px 14px',
            borderRadius: '8px',
            background: 'var(--bg-card)',
            border: '1px solid var(--border-default)',
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            fontSize: '12px',
            color: 'var(--text-secondary)'
          }}>
            Select or create a project from the top bar to associate snapshots with a workspace.
          </div>
        )}

        <div style={{
          background: 'var(--bg-card)',
          borderRadius: '10px',
          width: '100%',
          border: '1px solid var(--border-default)',
          boxSizing: 'border-box'
        }}>
          {mode === 'local' ? (
            <div style={{ textAlign: 'center', padding: '10px' }}>
              <input
                ref={inputRef}
                type="file"
                multiple
                accept=".js,.jsx,.ts,.tsx"
                onChange={handleFileChange}
                disabled={isAnalyzing}
                data-testid="file-input"
                style={{ display: 'none' }}
              />
              <input
                ref={directoryInputRef}
                type="file"
                multiple
                {...{ webkitdirectory: '', directory: '' }}
                onChange={handleDirectoryChange}
                disabled={isAnalyzing}
                data-testid="directory-input"
                style={{ display: 'none' }}
              />
              <div
                data-testid="file-dropzone"
                onClick={() => !isAnalyzing && inputRef.current.click()}
                onDragOver={(e) => e.preventDefault()}
                onDrop={handleDrop}
                style={{
                  border: '1px dashed var(--border-light)',
                  borderRadius: '8px',
                  minHeight: '200px',
                  padding: '28px 20px',
                  cursor: isAnalyzing ? 'not-allowed' : 'pointer',
                  opacity: isAnalyzing ? 0.5 : 1,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  boxSizing: 'border-box',
                  background: 'var(--bg-surface)'
                }}
                onMouseEnter={e => {
                  if (!isAnalyzing) e.currentTarget.style.borderColor = 'var(--color-primary)'
                }}
                onMouseLeave={e => {
                  if (!isAnalyzing) e.currentTarget.style.borderColor = 'var(--border-light)'
                }}
              >
                <div style={{
                  width: '44px',
                  height: '44px',
                  borderRadius: '8px',
                  background: 'var(--color-primary-muted)',
                  border: '1px solid var(--color-primary-border)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: 'var(--color-primary)',
                  fontSize: '18px',
                  fontWeight: 600,
                  lineHeight: 1
                }}>⇪</div>
                <p style={{ margin: '14px 0 8px', fontWeight: 600, fontSize: '15px', color: 'var(--text-primary)' }}>
                  {isAnalyzing ? 'Analyzing...' : 'Drop component folder or browse files'}
                </p>

                <div style={{ display: 'flex', gap: '6px', margin: '4px 0 14px' }}>
                  {['.jsx', '.tsx', '.js', '.ts'].map(ext => (
                    <span key={ext} style={{
                      fontSize: '10.5px',
                      fontFamily: "'JetBrains Mono', 'Fira Code', monospace",
                      padding: '2px 8px',
                      borderRadius: '4px',
                      background: 'var(--bg-input)',
                      border: '1px solid var(--border-muted)',
                      color: 'var(--text-secondary)'
                    }}>{ext}</span>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    if (!isAnalyzing && inputRef.current) inputRef.current.click()
                  }}
                  disabled={isAnalyzing}
                  style={{
                    padding: '8px 20px',
                    borderRadius: '7px',
                    background: isAnalyzing ? 'var(--bg-hover)' : 'var(--color-primary)',
                    border: 'none',
                    color: isAnalyzing ? 'var(--text-muted)' : '#ffffff',
                    fontSize: '12px',
                    fontWeight: '600',
                    cursor: isAnalyzing ? 'not-allowed' : 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '8px',
                    transition: 'background-color 0.18s ease'
                  }}
                  onMouseEnter={e => {
                    if (!isAnalyzing) e.currentTarget.style.background = 'var(--color-primary-dark)'
                  }}
                  onMouseLeave={e => {
                    if (!isAnalyzing) e.currentTarget.style.background = 'var(--color-primary)'
                  }}
                >
                  Browse Files
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    if (!isAnalyzing && directoryInputRef.current) directoryInputRef.current.click()
                  }}
                  disabled={isAnalyzing}
                  data-testid="directory-input-button"
                  style={{
                    padding: '8px 20px',
                    borderRadius: '7px',
                    background: 'var(--bg-input)',
                    border: '1px solid var(--border-default)',
                    color: 'var(--text-secondary)',
                    fontSize: '12px',
                    fontWeight: '600',
                    cursor: isAnalyzing ? 'not-allowed' : 'pointer'
                  }}
                >
                  Browse folder
                </button>

                <p style={{
                  color: 'var(--text-muted)',
                  fontFamily: "'JetBrains Mono', 'Fira Code', monospace",
                  fontSize: '11px',
                  letterSpacing: '0.4px',
                  marginTop: '14px',
                  marginBottom: 0
                }}>
                  Parses imports, hooks, contexts, and dynamic routes locally via AST. Nothing leaves your browser.
                </p>
              </div>
            </div>
          ) : mode === 'demo' ? (
            <div style={{
              minHeight: '200px',
              borderRadius: '8px',
              padding: '24px',
              boxSizing: 'border-box',
              margin: '10px',
              background: 'var(--bg-surface)',
              border: '1px solid var(--border-muted)',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              textAlign: 'center',
              gap: '14px'
            }}>
              <div>
                <h3 style={{ margin: '0 0 6px', fontSize: '16px', fontWeight: 600, color: 'var(--text-primary)' }}>
                  Explore ShopApp Demo Sandbox
                </h3>
                <p style={{ margin: 0, fontSize: '12.5px', color: 'var(--text-secondary)', maxWidth: '540px', lineHeight: '1.6' }}>
                  Pre-configured e-commerce architecture with 16 modules (React 18 root, cart context, custom hooks, and pages).
                  Instantly inspect dependency chains, calculate blast radius, and test 1-click refactoring.
                </p>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', justifyContent: 'center' }}>
                <span style={{
                  fontSize: '11px',
                  padding: '3px 10px',
                  borderRadius: '4px',
                  background: 'var(--color-primary-muted)',
                  border: '1px solid var(--color-primary-border)',
                  color: 'var(--color-primary)'
                }}>15 Components</span>
                <span style={{
                  fontSize: '11px',
                  padding: '3px 10px',
                  borderRadius: '4px',
                  background: 'var(--bg-input)',
                  border: '1px solid var(--border-default)',
                  color: 'var(--text-secondary)'
                }}>CartContext.jsx</span>
                <span style={{
                  fontSize: '11px',
                  padding: '3px 10px',
                  borderRadius: '4px',
                  background: 'rgba(190, 18, 60, 0.07)',
                  border: '1px solid rgba(190, 18, 60, 0.22)',
                  color: 'var(--status-error)'
                }}>Cycle warning</span>
                <span style={{
                  fontSize: '11px',
                  padding: '3px 10px',
                  borderRadius: '4px',
                  background: 'rgba(180, 83, 9, 0.07)',
                  border: '1px solid rgba(180, 83, 9, 0.22)',
                  color: 'var(--status-warning)'
                }}>Blast Radius: 85%</span>
              </div>

              <button
                type="button"
                onClick={onTryDemo}
                disabled={isAnalyzing}
                style={{
                  marginTop: '4px',
                  padding: '8px 20px',
                  borderRadius: '7px',
                  background: isAnalyzing ? 'var(--bg-hover)' : 'var(--color-primary)',
                  border: 'none',
                  color: isAnalyzing ? 'var(--text-muted)' : '#ffffff',
                  fontSize: '12px',
                  fontWeight: '600',
                  cursor: isAnalyzing ? 'not-allowed' : 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px',
                  transition: 'background-color 0.18s ease'
                }}
                onMouseEnter={e => {
                  if (!isAnalyzing) e.currentTarget.style.background = 'var(--color-primary-dark)'
                }}
                onMouseLeave={e => {
                  if (!isAnalyzing) e.currentTarget.style.background = 'var(--color-primary)'
                }}
              >
                Launch ShopApp Demo Workspace →
              </button>
            </div>
          ) : (
            <div style={{
              minHeight: '200px',
              border: '1px dashed var(--border-light)',
              borderRadius: '8px',
              padding: '24px',
              boxSizing: 'border-box',
              margin: '10px',
              background: 'var(--bg-surface)'
            }}>
              <label style={{
                fontSize: '12px',
                fontWeight: '600',
                color: 'var(--text-secondary)',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                marginBottom: '12px'
              }}>
                Public GitHub Repository URL or Owner/Repo
              </label>
              <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                <input
                  type="text"
                  value={githubUrl}
                  onChange={e => setGithubUrl(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && !isAnalyzing && runGithubFetch()}
                  disabled={isAnalyzing}
                  placeholder="https://github.com/pmndrs/zustand"
                  style={{
                    flex: 1,
                    minWidth: '220px',
                    padding: '10px 12px',
                    borderRadius: '7px',
                    border: '1px solid var(--border-default)',
                    background: 'var(--bg-input)',
                    color: 'var(--text-primary)',
                    fontSize: '12px',
                    boxSizing: 'border-box',
                    outline: 'none',
                    opacity: isAnalyzing ? 0.5 : 1,
                    transition: 'border-color 0.2s ease'
                  }}
                  onFocus={e => {
                    e.currentTarget.style.borderColor = 'var(--color-primary)'
                  }}
                  onBlur={e => {
                    e.currentTarget.style.borderColor = 'var(--border-default)'
                  }}
                />
                <button
                  onClick={runGithubFetch}
                  disabled={isAnalyzing || !githubUrl.trim()}
                  style={{
                    padding: '0 20px',
                    borderRadius: '7px',
                    border: 'none',
                    background: (isAnalyzing || !githubUrl.trim())
                      ? 'var(--bg-hover)'
                      : 'var(--color-primary)',
                    color: (isAnalyzing || !githubUrl.trim()) ? 'var(--text-muted)' : '#ffffff',
                    fontWeight: '600',
                    fontSize: '12px',
                    cursor: (isAnalyzing || !githubUrl.trim()) ? 'not-allowed' : 'pointer',
                    transition: 'background-color 0.18s ease',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px'
                  }}
                >
                  <span>{isAnalyzing ? 'Analyzing...' : 'Analyze Repository'}</span>
                  {!isAnalyzing && <span>→</span>}
                </button>
                {isAnalyzing && (
                  <button
                    type="button"
                    data-testid="github-cancel-button"
                    onClick={() => { if (typeof cancelGithubFetch === 'function') cancelGithubFetch() }}
                    style={{
                      padding: '0 16px',
                      borderRadius: '7px',
                      border: '1px solid var(--border-default)',
                      background: 'var(--bg-card)',
                      color: 'var(--text-secondary)',
                      fontWeight: '600',
                      fontSize: '12px',
                      cursor: 'pointer',
                      transition: 'background-color 0.18s ease'
                    }}
                    onMouseEnter={e => { e.currentTarget.style.background = 'var(--bg-hover)' }}
                    onMouseLeave={e => { e.currentTarget.style.background = 'var(--bg-card)' }}
                  >
                    Cancel
                  </button>
                )}
              </div>

              <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginTop: '12px' }}>
                <label style={{ display: 'flex', flexDirection: 'column', gap: '5px', flex: '1 1 200px', minWidth: '180px' }}>
                  <span style={{ fontSize: '11px', fontWeight: '600', color: 'var(--text-secondary)' }}>
                    Directory (optional)
                  </span>
                  <input
                    type="text"
                    data-testid="github-directory-input"
                    value={directory}
                    onChange={e => setDirectory(e.target.value)}
                    disabled={isAnalyzing}
                    placeholder="src/"
                    style={{
                      padding: '8px 10px',
                      borderRadius: '7px',
                      border: '1px solid var(--border-default)',
                      background: 'var(--bg-input)',
                      color: 'var(--text-primary)',
                      fontSize: '12px',
                      boxSizing: 'border-box',
                      outline: 'none'
                    }}
                    onFocus={e => { e.currentTarget.style.borderColor = 'var(--color-primary)' }}
                    onBlur={e => { e.currentTarget.style.borderColor = 'var(--border-default)' }}
                  />
                </label>
                <label style={{ display: 'flex', flexDirection: 'column', gap: '5px', flex: '0 1 140px', minWidth: '120px' }}>
                  <span style={{ fontSize: '11px', fontWeight: '600', color: 'var(--text-secondary)' }}>
                    File limit
                  </span>
                  <input
                    type="number"
                    data-testid="github-file-limit-input"
                    value={maxFiles}
                    onChange={e => setMaxFiles(e.target.value)}
                    disabled={isAnalyzing}
                    min={1}
                    max={5000}
                    style={{
                      padding: '8px 10px',
                      borderRadius: '7px',
                      border: '1px solid var(--border-default)',
                      background: 'var(--bg-input)',
                      color: 'var(--text-primary)',
                      fontSize: '12px',
                      boxSizing: 'border-box',
                      outline: 'none'
                    }}
                    onFocus={e => { e.currentTarget.style.borderColor = 'var(--color-primary)' }}
                    onBlur={e => { e.currentTarget.style.borderColor = 'var(--border-default)' }}
                  />
                </label>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', margin: '14px 0 6px', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: '600' }}>Quick samples:</span>
                {[
                  { name: 'pmndrs/zustand', url: 'https://github.com/pmndrs/zustand' },
                  { name: 'facebook/react', url: 'https://github.com/facebook/react' },
                  { name: 'reduxjs/redux-toolkit', url: 'https://github.com/reduxjs/redux-toolkit' }
                ].map(repo => (
                  <button
                    key={repo.name}
                    type="button"
                    onClick={() => setGithubUrl(repo.url)}
                    disabled={isAnalyzing}
                    style={{
                      background: 'var(--bg-input)',
                      border: '1px solid var(--border-default)',
                      borderRadius: '6px',
                      padding: '3px 8px',
                      color: 'var(--text-secondary)',
                      fontSize: '11px',
                      fontFamily: "'JetBrains Mono', monospace",
                      cursor: 'pointer'
                    }}
                  >
                    {repo.name}
                  </button>
                ))}
              </div>

              <p style={{
                color: 'var(--text-muted)',
                fontFamily: "'JetBrains Mono', 'Fira Code', monospace",
                fontSize: '11px',
                margin: '10px 0 0'
              }}>
                Supports default branch auto-detection (main/master), subtrees, and deep component import analysis.
              </p>

              {githubProgress && (
                <div data-testid="github-progress" style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px',
                  margin: '14px 0 0',
                  padding: '8px 12px',
                  borderRadius: '6px',
                  background: 'var(--bg-input)',
                  border: '1px solid var(--border-default)',
                  color: 'var(--text-secondary)',
                  fontSize: '11.5px',
                  fontWeight: '600'
                }}>
                  <span>{GITHUB_PHASE_LABELS[githubProgress.phase] || githubProgress.phase || 'Working'}</span>
                  {Number.isFinite(githubProgress.done) && Number.isFinite(githubProgress.total) && (
                    <span style={{
                      fontFamily: "'JetBrains Mono', monospace",
                      color: 'var(--text-muted)',
                      fontSize: '11px'
                    }}>
                      {githubProgress.done}/{githubProgress.total}
                    </span>
                  )}
                </div>
              )}

              {githubReport && !isAnalyzing && (
                <div data-testid="github-report" style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: '6px 16px',
                  margin: '14px 0 0',
                  padding: '10px 12px',
                  borderRadius: '6px',
                  background: 'var(--bg-input)',
                  border: '1px solid var(--border-default)'
                }}>
                  {[
                    ['Discovered', githubReport.discovered],
                    ['Selected', githubReport.selected],
                    ['Downloaded', githubReport.downloaded],
                    ['Failed', githubReport.failed],
                    ['Analyzed', githubReport.analyzed]
                  ].map(([label, value]) => (
                    <span key={label} style={{ display: 'inline-flex', alignItems: 'baseline', gap: '5px' }}>
                      <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{label}</span>
                      <strong style={{ fontSize: '12px', color: 'var(--text-primary)' }}>
                        {typeof value === 'number' ? value : '—'}
                      </strong>
                    </span>
                  ))}
                </div>
              )}

              {githubReport && (githubReport.partial || githubReport.truncated) && !isAnalyzing && (
                <div data-testid="github-partial-notice" style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '8px',
                  margin: '10px 0 0',
                  padding: '10px 12px',
                  borderRadius: '6px',
                  background: 'rgba(180, 83, 9, 0.07)',
                  border: '1px solid rgba(180, 83, 9, 0.22)',
                  color: 'var(--status-warning)',
                  fontSize: '12px',
                  lineHeight: 1.5
                }}>
                  <span aria-hidden="true">!</span>
                  <span>
                    Partial analysis — only {githubReport.analyzed ?? 0} of {githubReport.discovered ?? 0} source files were analyzed ({getPartialReason(githubReport)}).
                  </span>
                </div>
              )}

              {githubReport?.failures?.length > 0 && !isAnalyzing && (
                <div data-testid="github-failures" style={{
                  margin: '10px 0 0',
                  padding: '10px 12px',
                  borderRadius: '6px',
                  background: 'var(--bg-input)',
                  border: '1px solid var(--border-default)'
                }}>
                  <div style={{ fontSize: '11px', fontWeight: '600', color: 'var(--text-secondary)', marginBottom: '6px' }}>
                    Failed files ({githubReport.failures.length})
                  </div>
                  {githubReport.failures.slice(0, 5).map((failure, index) => (
                    <div key={`${failure.path}-${index}`} style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      gap: '12px',
                      fontSize: '11px',
                      lineHeight: 1.6
                    }}>
                      <span style={{
                        fontFamily: "'JetBrains Mono', monospace",
                        color: 'var(--text-primary)',
                        overflowWrap: 'anywhere'
                      }}>{failure.path}</span>
                      <span style={{ color: 'var(--text-muted)', flexShrink: 0 }}>{failure.reason}</span>
                    </div>
                  ))}
                  {githubReport.failures.length > 5 && (
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '4px' }}>
                      + {githubReport.failures.length - 5} more
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        <div style={{
          width: '100%',
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
          gap: '12px'
        }}>
          <MetricCard title="Files Analyzed" value={filesAnalyzed} suffix="files" icon="▤" />
          <MetricCard title="Components Found" value={componentsFound} suffix="components" icon="□" />
          <HealthCard health={latestHealth} trend={healthTrend} />

          <div style={{
            minHeight: '76px',
            background: 'var(--bg-card)',
            border: '1px solid var(--border-default)',
            borderRadius: '8px',
            padding: '14px 16px',
            boxSizing: 'border-box',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center'
          }}>
            <div style={{
              color: 'var(--text-muted)',
              fontFamily: "'JetBrains Mono', 'Fira Code', monospace",
              fontSize: '10.5px',
              fontWeight: '700',
              letterSpacing: '0.06em',
              textTransform: 'uppercase',
              marginBottom: '8px'
            }}>Snapshot Status</div>
            <div style={{
              height: '32px',
              borderRadius: '6px',
              border: `1px solid ${statusBorder}`,
              background: statusBg,
              color: statusColor,
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              padding: '0 12px',
              fontFamily: "'JetBrains Mono', 'Fira Code', monospace",
              fontSize: '11.5px',
              fontWeight: '600',
              letterSpacing: '0.4px'
            }}>
              <span style={{
                width: '6px', height: '6px', borderRadius: '50%',
                background: statusColor,
                animation: isAnalyzing ? 'pulseGlow 1.5s infinite' : 'none'
              }} />
              <span>{
                isAnalyzing
                  ? 'Analyzing project...'
                  : filesAnalyzed === 0
                    ? 'No snapshot available'
                    : 'Ready to visualize'
              }</span>
            </div>
          </div>
        </div>

        {isAnalyzing && (
          <div data-testid="analyzing-indicator" style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '10px',
            background: 'rgba(180, 83, 9, 0.07)',
            border: '1px solid rgba(180, 83, 9, 0.22)',
            borderRadius: '7px',
            padding: '10px 14px',
            color: 'var(--status-warning)',
            fontWeight: '600',
            fontSize: '12px'
          }}>
            <span style={{ animation: 'spin 1s linear infinite' }}>⟳</span>
            <span>Analyzing components and imports...</span>
          </div>
        )}

        {analysisSuccess && !(githubReport && (githubReport.partial || githubReport.truncated)) && (
          <div data-testid="success-message" style={{
            background: 'rgba(4, 120, 87, 0.07)',
            border: '1px solid rgba(4, 120, 87, 0.22)',
            borderRadius: '7px',
            padding: '10px 14px',
            color: 'var(--status-success)',
            fontSize: '12px',
            display: 'flex',
            alignItems: 'center',
            gap: '10px'
          }}>
            <span>✓</span><span>{analysisSuccess}</span>
          </div>
        )}

        {displayError && (
          <div data-testid="error-message" style={{
            background: 'rgba(190, 18, 60, 0.07)',
            border: '1px solid rgba(190, 18, 60, 0.22)',
            borderRadius: '7px',
            padding: '10px 14px',
            color: 'var(--status-error)',
            fontSize: '12px',
            display: 'flex',
            alignItems: 'center',
            gap: '10px'
          }}>
            <span>!</span><span>{displayError}</span>
          </div>
        )}
      </div>
    </div>
  )
}

function HealthCard({ health, trend = [] }) {
  const score = health?.score ?? null
  const hasScore = typeof score === 'number'
  const color = getHealthColor(score)

  return (
    <div style={{
      minHeight: '76px',
      background: 'var(--bg-card)',
      border: '1px solid var(--border-default)',
      borderRadius: '8px',
      padding: '14px 16px',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      boxSizing: 'border-box'
    }}>
      <div>
        <div style={{
          color: 'var(--text-muted)',
          fontFamily: "'JetBrains Mono', 'Fira Code', monospace",
          fontSize: '10.5px',
          fontWeight: '700',
          letterSpacing: '0.06em',
          textTransform: 'uppercase',
          marginBottom: '6px'
        }}>Architecture Health</div>
        {hasScore ? (
          <>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px' }}>
              <strong style={{
                color,
                fontSize: '22px',
                lineHeight: 1,
                fontWeight: 650
              }}>{score}</strong>
              <span style={{ color: 'var(--text-muted)', fontSize: '12px' }}>/ 100</span>
              {health?.grade && (
                <span style={{
                  fontSize: '10.5px',
                  fontWeight: '700',
                  padding: '2px 8px',
                  borderRadius: '5px',
                  color,
                  border: '1px solid var(--border-default)',
                  background: 'var(--bg-input)',
                  marginLeft: '4px'
                }}>{health.grade}</span>
              )}
            </div>
            <div style={{
              fontSize: '11px',
              color: 'var(--text-muted)',
              fontFamily: "'JetBrains Mono', 'Fira Code', monospace",
              marginTop: '5px'
            }}>
              {health.cycles || 0} cycles · {health.orphans || 0} orphans · {health.godComponents || 0} god
            </div>
          </>
        ) : (
          <div style={{ color: 'var(--text-muted)', fontSize: '12px' }}>Run an analysis to score</div>
        )}
      </div>
      <Sparkline scores={trend} color={color} />
    </div>
  )
}

function Sparkline({ scores = [], color }) {
  if (scores.length < 2) {
    return (
      <div style={{
        width: '40px',
        height: '40px',
        borderRadius: '6px',
        background: 'var(--bg-input)',
        border: '1px solid var(--border-muted)',
        color: 'var(--text-muted)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontSize: '16px'
      }}>—</div>
    )
  }

  const w = 88
  const h = 40
  const pad = 4
  const min = Math.min(...scores)
  const max = Math.max(...scores)
  const range = max - min || 1
  const step = scores.length > 1 ? (w - pad * 2) / (scores.length - 1) : 0
  const points = scores.map((s, i) => [
    pad + i * step,
    h - pad - ((s - min) / range) * (h - pad * 2)
  ])
  const path = points.map(p => p.join(',')).join(' ')
  const [lastX, lastY] = points[points.length - 1]

  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      <polyline
        points={path}
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx={lastX} cy={lastY} r="3.5" fill={color} />
    </svg>
  )
}

function MetricCard({ title, value, suffix, icon }) {
  return (
    <div style={{
      minHeight: '76px',
      background: 'var(--bg-card)',
      border: '1px solid var(--border-default)',
      borderRadius: '8px',
      padding: '14px 16px',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      boxSizing: 'border-box'
    }}>
      <div>
        <div style={{
          color: 'var(--text-muted)',
          fontFamily: "'JetBrains Mono', 'Fira Code', monospace",
          fontSize: '10.5px',
          fontWeight: '700',
          letterSpacing: '0.06em',
          textTransform: 'uppercase',
          marginBottom: '6px'
        }}>{title}</div>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px' }}>
          <strong style={{ color: 'var(--text-primary)', fontSize: '22px', lineHeight: 1, fontWeight: 650 }}>{value}</strong>
          <span style={{ color: 'var(--text-muted)', fontSize: '12px' }}>{suffix}</span>
        </div>
      </div>
      <div style={{
        width: '40px',
        height: '40px',
        borderRadius: '6px',
        background: 'var(--bg-input)',
        border: '1px solid var(--border-muted)',
        color: 'var(--text-muted)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontSize: '16px'
      }}>{icon}</div>
    </div>
  )
}
