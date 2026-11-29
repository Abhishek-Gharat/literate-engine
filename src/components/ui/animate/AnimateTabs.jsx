import React from 'react'
import { motion as Motion } from 'motion/react'

/**
 * AnimateTabs - Spring-animated segmented tab control.
 * Uses layoutId to smoothly slide the surface beneath the active tab.
 */
export function AnimateTabs({
  tabs,
  activeTab,
  onChange,
  layoutId = 'animate-tab-pill',
  containerStyle = {},
  tabStyle = {},
  activeStyle = {},
}) {
  return (
    <div
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        background: 'var(--bg-input)',
        padding: '3px',
        borderRadius: '8px',
        border: '1px solid var(--border-default)',
        position: 'relative',
        ...containerStyle,
      }}
    >
      {tabs.map((tab) => {
        const isActive = activeTab === tab.id
        return (
          <button
            key={tab.id}
            onClick={() => onChange(tab.id)}
            style={{
              position: 'relative',
              padding: '6px 14px',
              fontSize: '12px',
              fontWeight: isActive ? '600' : '500',
              color: isActive ? 'var(--text-primary)' : 'var(--text-secondary)',
              background: 'transparent',
              border: 'none',
              borderRadius: '6px',
              cursor: 'pointer',
              zIndex: 1,
              transition: 'color 0.18s ease',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              outline: 'none',
              ...tabStyle,
              ...(isActive ? activeStyle : {}),
            }}
          >
            {isActive && (
              <Motion.div
                layoutId={layoutId}
                transition={{
                  type: 'spring',
                  stiffness: 450,
                  damping: 32,
                }}
                style={{
                  position: 'absolute',
                  inset: 0,
                  background: 'var(--bg-surface)',
                  borderRadius: '6px',
                  border: '1px solid var(--border-default)',
                  boxShadow: '0 1px 2px rgba(27, 32, 40, 0.06)',
                  zIndex: -1,
                }}
              />
            )}
            {tab.icon && <span>{tab.icon}</span>}
            <span>{tab.label}</span>
            {tab.badge !== undefined && (
              <span
                style={{
                  fontSize: '10px',
                  padding: '1px 6px',
                  borderRadius: '999px',
                  background: isActive ? 'var(--primary-muted)' : 'var(--bg-hover)',
                  color: isActive ? 'var(--accent-default)' : 'var(--text-muted)',
                }}
              >
                {tab.badge}
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}
