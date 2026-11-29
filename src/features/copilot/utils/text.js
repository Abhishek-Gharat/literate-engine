export function truncate(value = '', max = 200) {
  const text = String(value || '')
  return text.length <= max ? text : `${text.slice(0, max - 1)}…`
}

export function formatCount(value) {
  const number = Number(value)
  if (!Number.isFinite(number)) return '0'
  return new Intl.NumberFormat(undefined).format(number)
}

export function classifyOperation(text = '') {
  const value = String(text || '').toLowerCase()
  if (/\b(canonical paths only|direct imports?|imported by|dependents? of|what does .* import)\b/.test(value)) return 'factual'
  if (/\b(propose|design|generate|redesign).*\b(architecture|folder structure|module|layered|feature-based)\b/.test(value)) return 'architecture'
  if (/\b(multi-file|multiple files|refactor plan|reorganize|restructure)\b/.test(value)) return 'multi_file'
  if (/\b(generate|create|write|improve).*\b(code|component|hook|util|service|test|function|module)\b/.test(value)) return 'code'
  return 'conversational'
}

export function safeTitle(value = '', fallback = 'Untitled') {
  const text = String(value || '').trim().replace(/\s+/g, ' ')
  return truncate(text || fallback, 200)
}
