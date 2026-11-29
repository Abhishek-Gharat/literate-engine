import React, { useRef } from 'react'
import { useModalA11y } from '../../hooks/useModalA11y.js'

/**
 * CreateProjectModal - Modal dialog for creating new projects
 * 
 * @param {Object} props
 * @param {boolean} props.isOpen - Whether modal is visible
 * @param {string} props.name - Project name value
 * @param {string} props.description - Project description value
 * @param {string} props.error - Error message to display
 * @param {string} props.success - Success message to display
 * @param {boolean} props.isCreating - Whether creation is in progress
 * @param {Function} props.onNameChange - Callback when name changes
 * @param {Function} props.onDescriptionChange - Callback when description changes
 * @param {Function} props.onClose - Callback to close modal
 * @param {Function} props.onSubmit - Callback to submit form
 */
export default function CreateProjectModal({
  isOpen,
  name,
  description,
  error,
  success,
  isCreating,
  onNameChange,
  onDescriptionChange,
  onClose,
  onSubmit
}) {
  const dialogRef = useRef(null)
  useModalA11y(onClose, dialogRef)
  if (!isOpen) return null

  return (
    <div style={{
      position: 'fixed',
      inset: 0,
      background: 'rgba(19, 36, 46, 0.26)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '16px',
      zIndex: 100
    }}>
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label="Create new project"
        style={{
          background: 'var(--bg-surface)',
          border: '1px solid var(--border-default)',
          borderRadius: '10px',
          boxShadow: '0 18px 40px rgba(27, 32, 40, 0.14)',
          padding: '22px',
          width: '100%',
          maxWidth: '400px'
        }}>
        <h3 style={{ margin: '0 0 16px 0', fontSize: '16px' }}>
          Create New Project
        </h3>

        <div style={{ marginBottom: '12px' }}>
          <label htmlFor="project-name" style={{
            display: 'block',
            fontSize: '12px',
            color: 'var(--text-muted)',
            marginBottom: '4px'
          }}>
            Project Name *
          </label>
          <input
            id="project-name"
            type="text"
            value={name}
            onChange={e => onNameChange(e.target.value)}
            disabled={isCreating}
            placeholder="My React App"
            maxLength={255}
            data-testid="project-name-input"
            style={{
              width: '100%',
              padding: '10px',
              borderRadius: '6px',
              border: '1px solid var(--border-default)',
              background: 'var(--bg-input)',
              color: 'var(--text-primary)',
              fontSize: '14px',
              boxSizing: 'border-box',
              outline: 'none',
              opacity: isCreating ? 0.5 : 1
            }}
          />
          <div style={{
            fontSize: '11px',
            color: name.length > 200 ? 'var(--status-warning)' : 'var(--text-muted)',
            marginTop: '4px',
            textAlign: 'right'
          }}>
            {name.length}/255
          </div>
        </div>

        <div style={{ marginBottom: '16px' }}>
          <label htmlFor="project-description" style={{
            display: 'block',
            fontSize: '12px',
            color: 'var(--text-muted)',
            marginBottom: '4px'
          }}>
            Description (optional)
          </label>
          <textarea
            id="project-description"
            value={description}
            onChange={e => onDescriptionChange(e.target.value)}
            disabled={isCreating}
            placeholder="A brief description..."
            rows={2}
            maxLength={500}
            style={{
              width: '100%',
              padding: '10px',
              borderRadius: '6px',
              border: '1px solid var(--border-default)',
              background: 'var(--bg-input)',
              color: 'var(--text-primary)',
              fontSize: '14px',
              boxSizing: 'border-box',
              outline: 'none',
              resize: 'vertical',
              fontFamily: 'inherit',
              opacity: isCreating ? 0.5 : 1
            }}
          />
          <div style={{
            fontSize: '11px',
            color: description.length > 450 ? 'var(--status-warning)' : 'var(--text-muted)',
            marginTop: '4px',
            textAlign: 'right'
          }}>
            {description.length}/500
          </div>
        </div>

        {error && (
          <div role="alert" style={{
            color: 'var(--status-error)',
            fontSize: '13px',
            marginBottom: '12px',
            padding: '8px',
            background: 'var(--bg-hover)',
            borderRadius: '6px'
          }}>
            ⚠️ {error}
          </div>
        )}

        {success && (
          <div role="status" style={{
            color: 'var(--status-success)',
            fontSize: '13px',
            marginBottom: '12px',
            padding: '8px',
            background: 'var(--primary-muted)',
            borderRadius: '6px'
          }}>
            ✓ {success}
          </div>
        )}

        <div style={{ display: 'flex', gap: '8px' }}>
          <button
            onClick={onClose}
            disabled={isCreating}
            style={{
              flex: 1,
              padding: '10px',
              background: 'transparent',
              border: '1px solid var(--border-default)',
              borderRadius: '6px',
              color: 'var(--text-muted)',
              cursor: isCreating ? 'not-allowed' : 'pointer',
              fontSize: '14px'
            }}
          >
            Cancel
          </button>
          <button
            onClick={onSubmit}
            disabled={isCreating || !name.trim()}
            data-testid="create-project-submit"
            style={{
              flex: 1,
              padding: '10px',
              background: (isCreating || !name.trim()) ? 'var(--bg-hover)' : 'var(--accent-default)',
              border: 'none',
              borderRadius: '6px',
              color: (isCreating || !name.trim()) ? 'var(--text-muted)' : 'var(--bg-surface)',
              cursor: (isCreating || !name.trim()) ? 'not-allowed' : 'pointer',
              fontSize: '14px',
              fontWeight: '600'
            }}
          >
            {isCreating ? 'Creating...' : 'Create'}
          </button>
        </div>
      </div>
    </div>
  )
}
