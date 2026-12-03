import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { initDatabase } from './server/db';
import authRoutes from './server/routes/auth';
import engagementRoutes from './server/routes/engagement';
import ownerRoutes from './server/routes/owner';
import publicRoutes from './server/routes/public';
import tasksRoutes from './server/routes/tasks';
import walletRoutes from './server/routes/wallet';

const PORT = Number(process.env.PORT) || 3000;

async function startServer() {
  initDatabase();

  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '8mb' }));

  // Basic security headers (preserving iframe embedding inside AI Studio preview)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'TaskEarn API', timestamp: new Date().toISOString() });
  });

  app.use('/api/public', publicRoutes);
  app.use('/api/auth', authRoutes);
  app.use('/api', tasksRoutes);
  app.use('/api', walletRoutes);
  app.use('/api', engagementRoutes);
  app.use('/api/owner', ownerRoutes);

  app.use('/api/*', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`TaskEarn server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start TaskEarn server:', err);
  process.exit(1);
});
