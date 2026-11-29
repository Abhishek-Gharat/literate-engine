import React from 'react'
import { describe, it, expect } from 'vitest'
import { analyzeProject } from '../analysis/engine.js'
import { createEvaluationDataset } from './dataset.js'
import { evaluateDataset, evaluateValidationGuardrails, evaluateProviderFailures } from './evaluate.js'

const fixture = [
  {
    name: 'src/App.jsx',
    content: "import Header from './components/Header.jsx'; import { useCart } from './hooks/useCart.js'; export default function App() { return null }",
  },
  {
    name: 'src/components/Header.jsx',
    content: "import { useCart } from '../hooks/useCart.js'; export function Header() { return null }; export function unusedThing() {}",
  },
  {
    name: 'src/hooks/useCart.js',
    content: "import { calculateTotal } from '../utils/pricing.js'; export function useCart() { return null }",
  },
  {
    name: 'src/utils/pricing.js',
    content: "import config from './config.js'; export function calculateTotal() { return 1 }",
  },
  { name: 'src/utils/config.js', content: 'export default {}' },
  { name: 'src/main.jsx', content: "import App from './App.jsx'; export default App" },
]

const analysis = analyzeProject(fixture)
const dataset = createEvaluationDataset(analysis)

describe('AI intelligence evaluation', () => {
  it('contains 34 deterministic questions across required categories', () => {
    expect(dataset).toHaveLength(34)
    const categories = new Set(dataset.map(entry => entry.category))
    expect(categories.size).toBeGreaterThanOrEqual(10)
    expect(dataset.every(entry => entry.id && entry.question && Array.isArray(entry.facts))).toBe(true)
  })

  it('validates mocked grounded answers without hallucinated references', () => {
    const report = evaluateDataset(analysis, dataset)
    expect(report.questions).toBe(34)
    expect(report.hallucinatedReferences).toBe(0)
    expect(report.validFileReferenceRate).toBe(1)
    expect(report.forbiddenClaimsLeaked).toBe(0)
    expect(report.appropriateUncertainty).toBeGreaterThanOrEqual(0.9)
    expect(report.evidenceCoverage).toBeGreaterThan(0.6)
  })

  it('catches hallucinated paths, runtime claims and partial disclosure omissions', () => {
    const guard = evaluateValidationGuardrails(analysis)
    expect(guard.caught).toBe(true)
    expect(guard.groundedWarnings).toHaveLength(0)
  })

  it('classifies provider failures deterministically with a mocked fetch', async () => {
    const results = await evaluateProviderFailures()
    expect(results['invalid-key'].kind).toBe('invalid-key')
    expect(results['rate-limit'].kind).toBe('rate-limit')
    expect(results['empty-response'].kind).toBe('empty-response')
    expect(results['truncated-response'].kind).toBe('truncated-response')
    expect(results['reasoning-only'].kind).toBe('reasoning-only')
    expect(results.ok.status).toBe('ok')
    expect(results.cancelled.kind).toBe('cancelled')
  })
})
