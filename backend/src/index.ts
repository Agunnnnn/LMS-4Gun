import './lib/env.js'
import express from 'express'
import cors from 'cors'
import { HttpError } from './utils/http.js'
import { requireAuth } from './middleware/auth.js'
import meRouter from './routes/me.js'
import adminRouter from './routes/admin.js'
import classesRouter from './routes/classes.js'
import modulesRouter from './routes/modules.js'
import assignmentsRouter from './routes/assignments.js'
import quizzesRouter from './routes/quizzes.js'
import attendanceRouter from './routes/attendance.js'
import progressRouter from './routes/progress.js'
import dashboardRouter from './routes/dashboard.js'
import overviewRouter from './routes/overview.js'
import devRouter from './routes/dev.js'

const app = express()
const port = Number(process.env.PORT ?? 3000)

app.use(cors({ origin: process.env.FRONTEND_ORIGIN ?? 'http://localhost:5173' }))
app.use(express.json())

app.use('/dev', devRouter)

app.use('/api', requireAuth)

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'nextlearn-backend' })
})

app.use('/api/me', meRouter)
app.use('/api/admin', adminRouter)
app.use('/api', modulesRouter)
app.use('/api', assignmentsRouter)
app.use('/api', quizzesRouter)
app.use('/api', attendanceRouter)
app.use('/api', progressRouter)
app.use('/api', dashboardRouter)
app.use('/api', overviewRouter)
app.use('/api/classes', classesRouter)

app.use((_req, res) => {
  res.status(404).json({ error: 'Endpoint tidak ditemukan' })
})

app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  if (err instanceof HttpError) {
    return res.status(err.status).json({ error: err.message })
  }
  console.error(err)
  return res.status(500).json({ error: 'Terjadi kesalahan server' })
})

if (!process.env.VERCEL) {
  app.listen(port, () => {
    console.log(`NextLearn backend listening on http://localhost:${port}`)
  })
}

export default app
