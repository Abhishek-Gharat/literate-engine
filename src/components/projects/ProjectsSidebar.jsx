import React, { useState } from 'react'

const PAGE_SIZE = 12

/**
 * ProjectsSidebar - Left sidebar with project list and creation
 */
export default function ProjectsSidebar({
  projects,
  projectsLoading,
  projectsError,
  selectedProject,
  isAnalyzing,
  onSelectProject,
  onCreateClick,
  onRetry,
  onOpenComponents,
  onOpenGraphs,
  onOpenSettings
}) {
  const [search, setSearch] = useState('')
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE)

  const query = search.trim().toLowerCase()
  const filteredProjects = query
    ? projects.filter(p =>
        p.name?.toLowerCase().includes(query) ||
        p.description?.toLowerCase().includes(query)
      )
    : projects
  const visibleProjects = filteredProjects.slice(0, visibleCount)

  const handleSearchChange = (event) => {
    setSearch(event.target.value)
    setVisibleCount(PAGE_SIZE)
  }

  return (
    <aside style={{
      width: '280px',
      flexShrink: 0,
      background: 'var(--glass-bg)',
      borderRight: '1px solid var(--border-default)',
      display: 'flex',
      flexDirection: 'column',
      color: 'var(--text-primary)',
      zIndex: 10
    }}>
      {/* Brand Header */}
      <div style={{
        padding: '22px 20px 18px',
        display: 'flex',
        alignItems: 'center',
        gap: '12px',
        borderBottom: '1px solid var(--border-muted)'
      }}>
        <div style={{
          width: '38px',
          height: '38px',
          background: 'var(--accent-default)',
          borderRadius: '10px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: '#ffffff',
          fontSize: '20px',
          fontWeight: '900',
          lineHeight: 1,
          boxShadow: 'none',
          flexShrink: 0
        }}>↯</div>
        <div style={{ minWidth: 0 }}>
          <div style={{
            fontSize: '18px',
            lineHeight: '1.2',
            fontWeight: '800',
            color: 'var(--text-primary)',
            letterSpacing: '-0.3px',
            display: 'flex',
            alignItems: 'center',
            gap: '8px'
          }}>
            <span>ReactViz</span>
            <span style={{
              fontSize: '10px',
              fontWeight: '600',
              padding: '1px 6px',
              borderRadius: '999px',
              background: 'var(--color-primary-muted)',
              color: 'var(--color-primary)',
              border: '1px solid var(--color-primary-border)'
            }}>v1.0</span>
          </div>
          <div style={{
            marginTop: '3px',
            color: 'var(--text-muted)',
            fontFamily: "'JetBrains Mono', 'Fira Code', monospace",
            fontSize: '11px',
            lineHeight: '14px',
            letterSpacing: '0.5px'
          }}>
            Architecture Engine
          </div>
        </div>
      </div>

      {/* New Project CTA */}
      <div style={{ padding: '16px 20px' }}>
        <button
          onClick={onCreateClick}
          disabled={isAnalyzing}
          data-testid="new-project-button"
          style={{
            width: '100%',
            height: '42px',
            background: isAnalyzing
              ? 'var(--bg-hover)'
              : 'var(--accent-default)',
            border: 'none',
            borderRadius: '10px',
            color: isAnalyzing ? 'var(--text-muted)' : '#ffffff',
            cursor: isAnalyzing ? 'not-allowed' : 'pointer',
            fontSize: '14px',
            fontWeight: '700',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '8px',
            boxShadow: 'none',
            transition: 'all 0.18s ease'
          }}
          onMouseEnter={e => {
            if (!isAnalyzing) {
              e.currentTarget.style.transform = 'translateY(-1px)'
            }
          }}
          onMouseLeave={e => {
            if (!isAnalyzing) {
              e.currentTarget.style.transform = 'translateY(0)'
            }
          }}
        >
          <span style={{ fontSize: '16px' }}>+</span>
          <span>New Project</span>
        </button>
      </div>

      {/* Section Header */}
      <div style={{
        padding: '0 20px 8px',
        color: 'var(--text-muted)',
        fontFamily: "'JetBrains Mono', 'Fira Code', monospace",
        fontSize: '11px',
        fontWeight: '700',
        letterSpacing: '1.2px',
        textTransform: 'uppercase',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center'
      }}>
        <span>Projects</span>
        {projects && projects.length > 0 && (
          <span style={{
            fontSize: '10px',
            background: 'var(--bg-hover)',
            padding: '1px 6px',
            borderRadius: '4px',
            color: 'var(--text-muted)'
          }}>{projects.length}</span>
        )}
      </div>

      {projects.length > 8 && !projectsLoading && (
        <div style={{ padding: '0 20px 8px' }}>
          <input
            type="text"
            value={search}
            onChange={handleSearchChange}
            placeholder="Search projects..."
            data-testid="project-search"
            style={{
              width: '100%',
              boxSizing: 'border-box',
              padding: '7px 10px',
              background: 'var(--bg-input)',
              border: '1px solid var(--border-default)',
              borderRadius: '8px',
              color: 'var(--text-primary)',
              fontSize: '12px',
              outline: 'none'
            }}
          />
        </div>
      )}

      {/* Projects List */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '0 12px 16px' }}>
        {projectsLoading ? (
          <div style={{
            padding: '40px 16px',
            textAlign: 'center',
            color: 'var(--text-muted)',
            fontSize: '13px',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '8px'
          }}>
            <span style={{ animation: 'spin 1s linear infinite' }}>⟳</span>
            Loading projects...
          </div>
        ) : projectsError ? (
          <div data-testid="projects-error" style={{
            padding: '24px 16px',
            textAlign: 'center',
            background: 'var(--bg-surface)',
            border: '1px solid var(--border-default)',
            borderRadius: '8px',
            margin: '8px'
          }}>
            <div style={{ color: 'var(--status-error)', fontSize: '13px', marginBottom: '12px' }}>
              {projectsError}
            </div>
            <button
              onClick={onRetry}
              disabled={projectsLoading}
              data-testid="retry-projects-button"
              style={{
                padding: '6px 14px',
                background: 'var(--bg-hover)',
                border: '1px solid var(--status-error)',
                borderRadius: '6px',
                color: 'var(--status-error)',
                cursor: 'pointer',
                fontSize: '12px',
                fontWeight: '600'
              }}
            >Retry</button>
          </div>
        ) : projects.length === 0 ? (
          <div data-testid="empty-projects" style={{
            padding: '40px 16px',
            textAlign: 'center',
            background: 'var(--bg-surface)',
            borderRadius: '10px',
            border: '1px dashed var(--border-default)',
            margin: '8px 4px'
          }}>
            <div style={{ fontSize: '24px', marginBottom: '8px', opacity: 0.6 }}>📂</div>
            <div style={{ color: 'var(--text-primary)', fontSize: '13px', fontWeight: '600', marginBottom: '4px' }}>
              No projects yet
            </div>
            <div style={{ color: 'var(--text-muted)', fontSize: '11px', lineHeight: '1.4' }}>
              Create your first project to get started
            </div>
          </div>
        ) : filteredProjects.length === 0 ? (
          <div data-testid="no-search-results" style={{ padding: '32px 0', textAlign: 'center', color: 'var(--text-muted)', fontSize: '12px' }}>
            No projects match "{search}"
          </div>
        ) : (
          <>
          {visibleProjects.map(project => {
            const isSelected = selectedProject?.id === project.id
            return (
              <div
                key={project.id}
                onClick={() => !isAnalyzing && onSelectProject(project)}
                data-testid={`project-item-${project.id}`}
                role="button"
                style={{
                  minHeight: '44px',
                  padding: '8px 12px',
                  borderRadius: '8px',
                  cursor: isAnalyzing ? 'not-allowed' : 'pointer',
                  marginBottom: '4px',
                  background: isSelected
                    ? 'var(--color-primary-muted)'
                    : 'transparent',
                  border: isSelected
                    ? '1px solid var(--color-primary-border)'
                    : '1px solid transparent',
                  borderLeft: isSelected
                    ? '3px solid var(--accent-default)'
                    : '3px solid transparent',
                  opacity: isAnalyzing ? 0.5 : 1,
                  transition: 'all 0.15s ease',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px',
                  boxShadow: 'none'
                }}
                onMouseEnter={e => {
                  if (!isAnalyzing && !isSelected) {
                    e.currentTarget.style.background = 'var(--bg-hover)'
                    e.currentTarget.style.borderColor = 'var(--border-light)'
                  }
                }}
                onMouseLeave={e => {
                  if (!isSelected) {
                    e.currentTarget.style.background = 'transparent'
                    e.currentTarget.style.borderColor = 'transparent'
                  }
                }}
              >
                <span style={{
                  fontSize: '16px',
                  color: isSelected ? 'var(--accent-default)' : 'var(--text-muted)',
                  flexShrink: 0
                }}>
                  {isSelected ? '📂' : '📁'}
                </span>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{
                    fontFamily: "'JetBrains Mono', 'Fira Code', monospace",
                    fontSize: '13px',
                    fontWeight: isSelected ? '700' : '500',
                    color: isSelected ? 'var(--text-primary)' : 'var(--text-secondary)',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis'
                  }}>
                    {project.name}
                  </div>
                  {project.description && (
                    <div style={{
                      fontSize: '11px',
                      color: 'var(--text-muted)',
                      marginTop: '2px',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis'
                    }}>{project.description}</div>
                  )}
                </div>
              </div>
            )
          })}
          {filteredProjects.length > visibleProjects.length && (
            <button
              type="button"
              onClick={() => setVisibleCount(count => count + PAGE_SIZE)}
              data-testid="show-more-projects"
              style={{
                width: '100%',
                marginTop: '6px',
                padding: '8px 0',
                background: 'transparent',
                border: '1px dashed var(--border-light)',
                borderRadius: '8px',
                color: 'var(--text-muted)',
                fontSize: '11px',
                fontWeight: '600',
                cursor: 'pointer'
              }}
            >
              Show more ({filteredProjects.length - visibleProjects.length} remaining)
            </button>
          )}
          </>
        )}

        <div style={{
          marginTop: '20px',
          padding: '0 8px',
          color: 'var(--text-muted)',
          fontFamily: "'JetBrains Mono', 'Fira Code', monospace",
          fontSize: '11px',
          fontWeight: '700',
          letterSpacing: '1.2px',
          textTransform: 'uppercase'
        }}>System</div>

        {[
          { key: 'components', icon: '▣', label: 'Components', onClick: onOpenComponents },
          { key: 'graphs', icon: '▦', label: 'Graphs', onClick: onOpenGraphs },
          { key: 'settings', icon: '⚙', label: 'Settings', onClick: onOpenSettings },
        ].map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={item.onClick}
            data-testid={`system-${item.key}`}
            style={{
              height: '40px',
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              color: 'var(--text-muted)',
              fontFamily: "'JetBrains Mono', 'Fira Code', monospace",
              fontSize: '13px',
              letterSpacing: '0.5px',
              background: 'transparent',
              border: 'none',
              borderRadius: '8px',
              cursor: 'pointer',
              textAlign: 'left',
              padding: '0 8px',
              transition: 'all 0.15s ease'
            }}
            onMouseEnter={e => {
              e.currentTarget.style.color = 'var(--text-primary)'
              e.currentTarget.style.background = 'var(--bg-hover)'
            }}
            onMouseLeave={e => {
              e.currentTarget.style.color = 'var(--text-muted)'
              e.currentTarget.style.background = 'transparent'
            }}
          >
            <span style={{ width: '20px', textAlign: 'center' }}>{item.icon}</span>
            {item.label}
          </button>
        ))}
      </div>

      {/* Footer */}
      <div style={{
        padding: '16px 20px',
        borderTop: '1px solid var(--border-default)',
        background: 'var(--bg-surface)',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center'
      }}>
        <button
          onClick={onRetry}
          disabled={projectsLoading || isAnalyzing}
          style={{
            padding: '6px 10px',
            background: 'var(--bg-input)',
            border: '1px solid var(--border-default)',
            borderRadius: '6px',
            color: (projectsLoading || isAnalyzing) ? 'var(--text-muted)' : 'var(--text-secondary)',
            cursor: (projectsLoading || isAnalyzing) ? 'not-allowed' : 'pointer',
            fontFamily: "'JetBrains Mono', 'Fira Code', monospace",
            fontSize: '11px',
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            transition: 'all 0.15s ease'
          }}
          onMouseEnter={e => {
            if (!projectsLoading && !isAnalyzing) {
              e.currentTarget.style.background = 'var(--bg-hover)'
              e.currentTarget.style.color = 'var(--text-primary)'
            }
          }}
          onMouseLeave={e => {
            e.currentTarget.style.background = 'var(--bg-input)'
            e.currentTarget.style.color = (projectsLoading || isAnalyzing) ? 'var(--text-muted)' : 'var(--text-secondary)'
          }}
        >
          <span>↻</span> {projectsLoading ? 'Loading...' : 'Refresh'}
        </button>

        <a
          href="https://github.com/Abhishek-Gharat/literate-engine#readme"
          target="_blank"
          rel="noreferrer"
          data-testid="documentation-link"
          style={{
            color: 'var(--text-muted)',
            fontFamily: "'JetBrains Mono', 'Fira Code', monospace",
            fontSize: '11px',
            textDecoration: 'none',
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            transition: 'color 0.15s ease'
          }}
          onMouseEnter={e => e.currentTarget.style.color = 'var(--accent-default)'}
          onMouseLeave={e => e.currentTarget.style.color = 'var(--text-muted)'}
        >
          <span>▤</span> Docs
        </a>
      </div>
    </aside>
  )
}
