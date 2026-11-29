import React from 'react'

/**
 * StatRow - A labeled stat display
 * 
 * @param {Object} props
 * @param {string} props.label - Stat label
 * @param {string|number} props.value - Stat value
 * @param {string} props.testId - Test ID for the component
 */
export default function StatRow({ label, value, testId }) {
  return (
    <div
      data-testid={testId}
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: '14px 16px',
        background: 'var(--bg-input)',
        borderRadius: '8px',
        marginBottom: '10px',
        border: '1px solid var(--border-default)',
        transition: 'all 0.2s'
      }}
    >
      <span style={{ fontSize: '13px', color: 'var(--text-secondary)', fontWeight: '500' }}>{label}</span>
      <span style={{ fontSize: '16px', color: 'var(--text-primary)', fontWeight: '600' }}>{value}</span>
    </div>
  )
}
