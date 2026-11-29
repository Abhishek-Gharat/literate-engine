import express from 'express'
import helmet from 'helmet'
import cors from 'cors'
import { initializeDatabase, getDatabase } from './db/init.js'
import analysisRoutes from './routes/analysisRoutes.js'
import projectsRoutes from './routes/projectsRoutes.js'
import runsRoutes from './routes/runsRoutes.js'
import { notFoundHandler, errorHandler } from './middleware/errorHandler.js'
import { analysisRateLimit } from './middleware/analysisRateLimit.js'
import { requestContext, requestLogger } from './middleware/requestContext.js'
import authRoutes from './routes/authRoutes.js'
import { getAuthConfig, isAuthenticatedMode } from './auth/config.js'
import { requireAuth, requireCsrf } from './middleware/auth.js'
import { requireTenantSchema } from './middleware/authorization.js'
import sharesRoutes from './routes/sharesRoutes.js'
import publicShareRoutes from './routes/publicShareRoutes.js'
import { shareRateLimit } from './middleware/shareRateLimit.js'
import aiRoutes from './routes/aiRoutes.js'
import copilotRoutes from './routes/copilotRoutes.js'
import { globalRateLimit, authRateLimit } from './middleware/globalRateLimit.js'
import { LIMITS } from './config/limits.js'
import webhookRoutes from './routes/webhookRoutes.js'

export function createApp() {
  // Initialize database with error handling
  let dbInitialized = false
  let dbError = null
  
  console.log('[APP] Initializing database...')
  try {
    initializeDatabase()
    dbInitialized = true
    console.log('[APP] ✓ Database initialized successfully')
  } catch (error) {
    dbError = error
    console.error('[APP] ✗ Database initialization error (non-fatal):', error.message)
    // Continue anyway - we'll report the error in the health check
  }

  const app = express()
  const trustProxy = process.env.TRUST_PROXY || '1'
  if (trustProxy === 'true') throw new Error('TRUST_PROXY=true is not permitted')
  app.set('trust proxy', trustProxy)

  app.disable('x-powered-by')
  app.use(helmet({ referrerPolicy: { policy: 'no-referrer' } }))
  
  const authConfig = getAuthConfig()
  const corsOrigins = [
    'https://literate-engine-chi.vercel.app',
    'https://literate-engine-git-master-abhishek-gharats-projects.vercel.app',
    'http://localhost:5173', // Vite dev server
    'http://localhost:3000', // Alternative local dev
    ...(authConfig.allowedOrigin ? [authConfig.allowedOrigin] : []),
  ]
  const localhostOriginRe = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/
  app.use(cors({
    origin: (origin, callback) => {
      if (!origin) return callback(null, true)
      if (corsOrigins.includes(origin)) return callback(null, true)
      if (process.env.NODE_ENV !== 'production' && localhostOriginRe.test(origin)) {
        return callback(null, true)
      }
      return callback(null, false)
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-CSRF-Token'],
  }))
  
  app.use(requestContext)
  app.use(requestLogger)
  app.use('/api/webhooks/workos', express.raw({ type: 'application/json', limit: '256kb' }), webhookRoutes)
  app.use(express.json({ limit: '1mb', strict: true }))
  app.use(globalRateLimit)

  // Root endpoint
  app.get('/', (req, res) => {
    res.json({
      service: 'ReactViz API',
      status: dbInitialized ? 'ok' : 'degraded',
      version: '0.0.0',
      environment: process.env.NODE_ENV || 'development',
      authMode: authConfig.mode,
      authProvider: authConfig.mode === 'authenticated' ? authConfig.provider : null,
      database: dbInitialized ? 'connected' : 'error',
      endpoints: {
        health: '/health',
        root: '/',
        analysis: '/api/analysis',
        projects: '/api/projects',
        runs: '/api/runs',
        shares: '/api/shares',
        sharedRun: '/api/share/:token',
      },
    })
  })

  // Health endpoint - always responds
  app.get('/health', (req, res) => {
    if (dbInitialized) {
      try {
        const db = getDatabase()
        // Quick database connectivity check
        db.prepare('SELECT 1').get()
        res.status(200).json({
          status: 'healthy',
          database: 'connected',
          timestamp: new Date().toISOString(),
        })
      } catch {
        res.status(503).json({
          status: 'unhealthy',
          database: 'error',
          timestamp: new Date().toISOString(),
        })
      }
    } else {
      const status = dbError ? 503 : 200
      res.status(status).json({
        status: dbError ? 'unhealthy' : 'starting',
        database: 'not-initialized',

        timestamp: new Date().toISOString(),
      })
    }
  })

  const protectedMiddleware = isAuthenticatedMode() ? [requireAuth, requireTenantSchema, requireCsrf] : []

  app.use('/api/auth', authRateLimit, authRoutes)
  app.use('/api/analysis', ...protectedMiddleware, analysisRateLimit, analysisRoutes)
  app.use('/api/projects', ...protectedMiddleware, projectsRoutes)

  // Nested route: /api/projects/:projectId/runs
  app.use('/api/projects/:projectId/runs', ...protectedMiddleware, runsRoutes)

  // Direct runs routes: /api/runs/:id
  app.use('/api/runs', ...protectedMiddleware, runsRoutes)

  app.use('/api/shares', ...protectedMiddleware, sharesRoutes)
  app.use('/api/share', shareRateLimit, publicShareRoutes)
  app.use('/api/ai', ...protectedMiddleware, aiRoutes)

  app.use('/api/copilot', ...protectedMiddleware, copilotRoutes)

  app.use(notFoundHandler)
  app.use(errorHandler)

  return app
}
