import 'dotenv/config';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type Request, type Response } from 'express';
import {
  handleBotInfo,
  handleDetectTelegram,
  handlePublicConfig,
  handleSealToken,
  handleShopSend,
  handleTestTelegram,
} from './lib/shopCore.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  app.set('trust proxy', 1);

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.get('/api/public-config', (req: Request, res: Response) => {
    void handlePublicConfig(req, res);
  });

  app.get('/api/shop/bot-info', (req: Request, res: Response) => {
    void handleBotInfo(req, res);
  });

  app.post('/api/shop/detect-telegram', (req: Request, res: Response) => {
    void handleDetectTelegram(req, res);
  });

  app.post('/api/shop/test-telegram', (req: Request, res: Response) => {
    void handleTestTelegram(req, res);
  });

  app.post('/api/shop/seal-token', (req: Request, res: Response) => {
    void handleSealToken(req, res);
  });

  app.post('/api/shop/send', (req: Request, res: Response) => {
    void handleShopSend(req, res);
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server: httpServer },
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir, { maxAge: '1d' }));
    app.get('*', (req: Request, res: Response, next) => {
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build not found');
      }
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Kaajer Tools server running on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
