import React, { useState } from 'react'
import { motion as Motion, AnimatePresence } from 'motion/react'

/**
 * AnimateCopyButton - Morphing spring animated copy button from Animate UI registry pattern.
 */
export function AnimateCopyButton({
  textToCopy,
  label = 'Copy',
  copiedLabel = 'Copied!',
  showLabel = true,
  onCopy,
  style = {},
}) {
  const [copied, setCopied] = useState(false)

  const handleCopy = async (e) => {
    e.stopPropagation()
    try {
      if (textToCopy) {
        await navigator.clipboard.writeText(textToCopy)
      }
      setCopied(true)
      onCopy?.(textToCopy)
      setTimeout(() => setCopied(false), 2200)
    } catch (err) {
      console.error('Failed to copy', err)
    }
  }

  return (
    <Motion.button
      whileHover={{ scale: 1.02 }}
      whileTap={{ scale: 0.96 }}
      onClick={handleCopy}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '6px',
        padding: '6px 12px',
        background: copied
          ? 'var(--primary-muted)'
          : 'var(--bg-hover)',
        border: copied
          ? '1px solid var(--color-primary-border)'
          : '1px solid var(--border-default)',
        borderRadius: '7px',
        color: copied ? 'var(--status-success)' : 'var(--text-secondary)',
        fontSize: '12px',
        fontWeight: '600',
        cursor: 'pointer',
        transition: 'background 0.2s, border-color 0.2s, color 0.2s',
        outline: 'none',
        ...style,
      }}
    >
      <AnimatePresence mode="wait" initial={false}>
        {copied ? (
          <Motion.span
            key="check"
            initial={{ scale: 0.4, opacity: 0, rotate: -20 }}
            animate={{ scale: 1, opacity: 1, rotate: 0 }}
            exit={{ scale: 0.4, opacity: 0, rotate: 20 }}
            transition={{ type: 'spring', stiffness: 500, damping: 25 }}
            style={{ display: 'inline-flex', alignItems: 'center' }}
          >
            âœ“
          </Motion.span>
        ) : (
          <Motion.span
            key="copy"
            initial={{ scale: 0.4, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.4, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 500, damping: 25 }}
            style={{ display: 'inline-flex', alignItems: 'center' }}
          >
            ðŸ“‹
          </Motion.span>
        )}
      </AnimatePresence>
      {showLabel && (
        <span style={{ fontFamily: "'JetBrains Mono', 'Fira Code', monospace" }}>
          {copied ? copiedLabel : label}
        </span>
      )}
    </Motion.button>
  )
}
