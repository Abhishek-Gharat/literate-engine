import { useCallback, useEffect, useState } from 'react'
import {
  OPENROUTER_MODELS,
  getAvailableModels,
  getModelCapabilities,
  isModelAvailable,
  isValidModel,
  refreshAvailableModels,
} from '../utils/aiProvider.js'
import { isAuthMode } from '../services/runtimeConfig.js'

const STORAGE_KEY = 'reactviz_selected_model'

function isTestEnvironment() {
  return typeof process !== 'undefined' && Boolean(process.env?.VITEST || process.env?.NODE_ENV === 'test')
}

function readStoredModel() {
  if (typeof window === 'undefined' || isAuthMode()) return OPENROUTER_MODELS[0]
  try {
    const value = window.localStorage.getItem(STORAGE_KEY)
    return isValidModel(value) && isModelAvailable(value) ? value : OPENROUTER_MODELS[0]
  } catch {
    return OPENROUTER_MODELS[0]
  }
}

export function useModelSelection() {
  const [model, setModel] = useState(readStoredModel)
  const [models, setModels] = useState(() => getAvailableModels())

  useEffect(() => {
    if (isTestEnvironment() || typeof window === 'undefined') return undefined
    let cancelled = false
    refreshAvailableModels()
      .then((result) => {
        if (cancelled) return
        const nextModels = Array.isArray(result?.models) && result.models.length ? result.models : getAvailableModels()
        setModels(nextModels)
        setModel((current) => (isValidModel(current) && isModelAvailable(current) ? current : (nextModels[0] || OPENROUTER_MODELS[0])))
      })
      .catch(() => {})
    return () => { cancelled = true }
  }, [])

  useEffect(() => {
    if (isAuthMode() || typeof window === 'undefined') return
    try {
      window.localStorage.setItem(STORAGE_KEY, model)
    } catch {
      return
    }
  }, [model])

  const handleModelChange = useCallback((value) => {
    if (isValidModel(value)) setModel(value)
  }, [])

  return { model, handleModelChange, models, capabilities: getModelCapabilities(model) }
}
