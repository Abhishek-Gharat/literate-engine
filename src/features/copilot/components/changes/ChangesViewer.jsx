import { useState } from 'react'
import { Download, Copy, Check, FileCode2, FilePlus2, FileMinus2 } from 'lucide-react'
import { Button, EmptyState } from '../../../../components/ui'
import { downloadText, generatePatch } from '../../state/changeProposals.js'

export default function ChangesViewer({ proposals = [], onDiscard, onBackToChat, onNotify }) {
  const [selectedProposalId, setSelectedProposalId] = useState(null)
  const [selectedFileIndex, setSelectedFileIndex] = useState(0)
  const [copiedCode, setCopiedCode] = useState(false)
  const [states, setStates] = useState({})

  const proposal = proposals.find((item) => item.id === selectedProposalId) || proposals[0] || null

  if (!proposal || !proposal.files?.length) {
    return (
      <div className="rc-changes-empty">
        <h1>No code proposals yet</h1>
        <EmptyState
          description="Ask Copilot to generate a component, improve a hook, or plan a refactor grounded in available repository source files. Candidate diffs appear here for review and patch export."
          action={onBackToChat ? (
            <Button variant="primary" onClick={onBackToChat}>
              Back to conversation
            </Button>
          ) : null}
        />
      </div>
    )
  }

  const activeFile = proposal.files[selectedFileIndex] || proposal.files[0]
  const updateStatus = (status) => {
    setStates((prev) => ({ ...prev, [proposal.id]: status }))
    onNotify?.(`Proposal marked ${status}. No source files were written.`)
  }

  const handleCopySource = async () => {
    const codeText = activeFile?.proposedCode || activeFile?.content || (activeFile?.diff?.lines || [])
      .filter((l) => l.type !== 'removed')
      .map((l) => l.text)
      .join('\n')
    try {
      await navigator.clipboard.writeText(codeText || '')
      setCopiedCode(true)
      setTimeout(() => setCopiedCode(false), 1400)
    } catch {
      setCopiedCode(false)
    }
  }

  return (
    <div className="rc-changes">
      <div className="rc-changes-list">
        <div className="rc-subhead-label">Candidate changes · {proposal.files.length}</div>
        {proposals.length > 1 && (
          <select
            className="rc-changes-proposal-select"
            aria-label="Select change proposal"
            value={proposal.id}
            onChange={(event) => { setSelectedProposalId(event.target.value); setSelectedFileIndex(0) }}
          >
            {proposals.map((item, index) => (
              <option key={item.id} value={item.id}>Proposal {index + 1}</option>
            ))}
          </select>
        )}
        <ul className="rc-change-files">
          {proposal.files.map((file, index) => {
            const Icon = file.operation === 'add' ? FilePlus2 : file.operation === 'delete' ? FileMinus2 : FileCode2
            return (
              <li key={file.path} data-operation={file.operation}>
                <button
                  type="button"
                  className={index === selectedFileIndex ? 'is-active' : ''}
                  onClick={() => setSelectedFileIndex(index)}
                >
                  <span className="rc-change-file-row">
                    <Icon size={14} />
                    <code>{file.path}</code>
                  </span>
                  <small>+{file.diff?.added || 0} −{file.diff?.removed || 0} lines</small>
                </button>
              </li>
            )
          })}
        </ul>
        <p className="rc-write-boundary">Review only. Direct disk writes disabled.</p>
      </div>

      <div className="rc-diff-main">
        <div className="rc-diff-header">
          <div className="rc-diff-eyebrow">
            PROPOSED SOURCE · {(activeFile?.operation || 'modify').toUpperCase()}
          </div>
          <h2>{activeFile?.path || proposal.explanation?.split('\n')[0] || 'Proposed changes'}</h2>
          {proposal.explanation && <p className="rc-diff-summary">{proposal.explanation}</p>}
        </div>

        <div className="rc-export-notice" role="note">
          Export-only preview. The original repository is unchanged. Sample diffs should be reviewed before applying locally.
        </div>

        <div className="rc-diffcode">
          <div className="rc-diffcode-meta">
            <span>{activeFile?.operation === 'add' ? '--- /dev/null' : `--- a/${activeFile?.path}`}</span>
            <span>{activeFile?.operation === 'delete' ? '+++ /dev/null' : `+++ b/${activeFile?.path}`}</span>
          </div>
          <div className="rc-diff-lines">
            {(activeFile?.diff?.lines || []).slice(0, 800).map((line, index) => (
              <div key={index} className={`rc-diffline is-${line.type}`}>
                <span>{line.type === 'added' ? '+' : line.type === 'removed' ? '−' : ' '}</span>
                <code>{line.text}</code>
              </div>
            ))}
          </div>
        </div>

        {(proposal.risks?.length > 0 || proposal.requiredImports?.length > 0 || proposal.assumptions?.length > 0) && (
          <div className="rc-change-risks" role="note">
            {proposal.risks?.map((risk, index) => <span key={index}>Risk: {risk}</span>)}
            {proposal.requiredImports?.length > 0 && <span>Imports: {proposal.requiredImports.slice(0, 8).join(', ')}</span>}
            {proposal.assumptions?.map((assumption, index) => <span key={`a-${index}`}>{assumption}</span>)}
          </div>
        )}

        <div className="rc-changes-actions">
          <button type="button" className="rc-primary-cta" onClick={() => downloadText('reactviz-proposal.patch', generatePatch(proposal))}>
            <Download size={14} /> Download patch
          </button>
          <button type="button" onClick={handleCopySource}>
            {copiedCode ? <Check size={14} /> : <Copy size={14} />}
            <span>{copiedCode ? 'Copied source' : 'Copy proposed source'}</span>
          </button>
          <button type="button" onClick={() => updateStatus('approved_for_export')}>Approve draft</button>
          <button type="button" onClick={() => updateStatus('rejected')}>Reject</button>
          <button type="button" onClick={() => onDiscard?.(proposal.id)}>Discard</button>
        </div>

        {states[proposal.id] && <p className="rc-notice">Review state: {states[proposal.id]}</p>}
        <p className="rc-write-boundary">Apply, commit, push, and deploy remain manual actions outside ReactViz.</p>
      </div>
    </div>
  )
}
