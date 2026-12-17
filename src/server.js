import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import mongoose from 'mongoose';
import { env } from './config/env.js';
import { logger } from './utils/logger.js';
import { flowEmitter, getRecentFlowEvents } from './utils/flowEmitter.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export function createExpressApp() {
  const app = express();
  app.use(express.json());

  // Serve static assets for the visualizer
  const visualizerDir = path.join(__dirname, 'public', 'visualizer');
  app.use('/visualizer', express.static(visualizerDir));

  app.get('/visualizer', (req, res) => {
    res.sendFile(path.join(visualizerDir, 'index.html'));
  });

  // Server-Sent Events endpoint for real-time workflow visualization
  app.get('/api/events', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    // Send initial connection confirmation + recent history
    res.write(
      `event: init\ndata: ${JSON.stringify({
        connected: true,
        recentEvents: getRecentFlowEvents(),
        timestamp: new Date().toISOString(),
      })}\n\n`
    );

    const onFlow = (event) => {
      res.write(`event: flow\ndata: ${JSON.stringify(event)}\n\n`);
    };

    flowEmitter.on('flow', onFlow);

    // Keep-alive heartbeat every 25 seconds
    const heartbeat = setInterval(() => {
      res.write(`: heartbeat\n\n`);
    }, 25000);

    req.on('close', () => {
      clearInterval(heartbeat);
      flowEmitter.off('flow', onFlow);
    });
  });

  app.get('/health', (req, res) => {
    const dbReady = mongoose.connection.readyState === 1;
    const statusCode = dbReady ? 200 : 503;

    res.status(statusCode).json({
      status: dbReady ? 'ok' : 'degraded',
      service: 'jewellery-sales-automation',
      mongodb: dbReady ? 'connected' : 'disconnected',
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
    });
  });

  return app;
}

export function startHttpServer(app) {
  return new Promise((resolve) => {
    const server = app.listen(env.PORT, () => {
      logger.info(`Express health server listening on http://localhost:${env.PORT}/health`);
      resolve(server);
    });
  });
}