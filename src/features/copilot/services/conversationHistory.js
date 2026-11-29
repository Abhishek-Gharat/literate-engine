import { collectEvidenceFacts } from '../schemas/evidence.js'

function compact(value, max = 1200) {
  return String(value || '').replace(/\s+/g, ' ').slice(0, max)
}

export function buildHistoryContext(messages = [], { maxMessages = 8, maxChars = 6000 } = {}) {
  const selected = (Array.isArray(messages) ? messages : []).filter((message) => message?.content).slice(-maxMessages)
  const entries = selected.map((message) => ({
    id: message.id || null,
    role: message.role === 'assistant' ? 'assistant' : 'user',
    content: compact(message.content, 1600),
    actualModel: message.actualModel || message.model || null,
  }))
  const refs = [...new Set(entries.flatMap((entry) => [...String(entry.content).matchAll(/`([^`\n]+)`/g)].map((match) => match[1])))].slice(0, 40)
  let text = entries.map((entry) => `${entry.role === 'user' ? 'User' : 'Assistant'}: ${entry.content}`).join('\n')
  let truncated = false
  if (text.length > maxChars) {
    text = text.slice(text.length - maxChars)
    truncated = true
  }
  return { entries, text, refs, truncated }
}

export function historyToApiMessages(history, maxMessages = 8) {
  if (!Array.isArray(history?.entries)) return []
  return history.entries.slice(-maxMessages).map((entry) => ({
    role: entry.role === 'assistant' ? 'assistant' : 'user',
    content: entry.content,
  }))
}

export function historyEvidenceRefs(history, evidenceRecords = []) {
  const fromHistory = Array.isArray(history?.refs) ? history.refs : []
  const fromEvidence = collectEvidenceFacts(evidenceRecords)
  return [...new Set([...fromHistory, ...fromEvidence.direct, ...fromEvidence.transitive])].slice(0, 60)
}
