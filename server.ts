import dotenv from 'dotenv';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

dotenv.config({ path: '.env' });
if (fs.existsSync('.env.local')) {
  dotenv.config({ path: '.env.local', override: true });
}
import {
  handleCampaignAuth,
  handleCampaignDm,
  handleCampaignIndex,
  handleCampaignPlayer,
  handleHealth,
  handleWorkspaceSession,
} from './server/campaignsApi.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function createServer() {
  const app = express();
  const port = Number(process.env.PORT || 3000);

  app.use(express.json({ limit: '4mb' }));

  app.get('/api/health', async (req, res) => {
    try {
      await handleHealth(req, res);
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  app.all('/api/workspace/session', async (req, res) => {
    try {
      await handleWorkspaceSession(req, res);
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  app.all('/api/campaigns', async (req, res) => {
    try {
      await handleCampaignIndex(req, res);
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  app.all('/api/campaigns/:id/dm', async (req, res) => {
    try {
      await handleCampaignDm(req, res);
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  app.all('/api/campaigns/:id/player', async (req, res) => {
    try {
      await handleCampaignPlayer(req, res);
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  app.all('/api/campaigns/:id/auth', async (req, res) => {
    try {
      await handleCampaignAuth(req, res);
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Bastion Grid server listening on http://0.0.0.0:${port}`);
  });
}

createServer();
