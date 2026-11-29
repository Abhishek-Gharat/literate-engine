const PATTERNS = [
  /\bsk-or-[A-Za-z0-9_-]{8,}\b/g,
  /\b(?:api[_-]?key|secret|token|password)\s*[:=]\s*["']?[^\s"',]{8,}/gi,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g,
  /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}\b/g,
]

export function redactSecrets(value) {
  let text = typeof value === 'string' ? value : JSON.stringify(value ?? '')
  for (const pattern of PATTERNS) text = text.replace(pattern, '[REDACTED]')
  return text.slice(0, 20000)
}

export function isSensitivePath(path) {
  const normalized = String(path || '').toLowerCase()
  return /(^|\/)\.env(\.|$)/.test(normalized)
    || /secret|credential|private[_-]?key|\.pem$|\.key$/.test(normalized)
}
