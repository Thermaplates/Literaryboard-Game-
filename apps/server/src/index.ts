import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import compression from 'compression';
import cors from 'cors';
import express from 'express';
import colyseusPkg from 'colyseus';
import wsTransportPkg from '@colyseus/ws-transport';
import { env } from './config/env.js';
import { UPLOADS_DIR, factionStore } from './data/FactionStore.js';
import { audioSettingsStore } from './data/AudioSettingsStore.js';
import { localhostGuard } from './middleware/adminAuth.js';
import { createRateLimiter } from './middleware/rateLimit.js';
import { requestLogger } from './middleware/requestLogger.js';
import { factionsRouter } from './routes/factionsRoutes.js';
import { MatchRoom } from './rooms/MatchRoom.js';
import { toPublicRoomListings } from './rooms/roomListing.js';

const { matchMaker, Server } = colyseusPkg;
const { WebSocketTransport } = wsTransportPkg;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const CLIENT_DIST = path.resolve(__dirname, '../../client/dist');

// Ensure starter factions.json, audio_settings.json and upload folders exist on boot
factionStore.getFactions();
audioSettingsStore.getSettings();

const allowedOrigins = (process.env.ALLOWED_ORIGINS ?? '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

const matchmakeLimiter = createRateLimiter({
  windowMs: 60_000,
  max: 45,
  message: 'Terlalu banyak permintaan room dalam 1 menit.',
});
const roomListLimiter = createRateLimiter({
  windowMs: 60_000,
  max: 30,
  message: 'Terlalu banyak permintaan daftar room.',
});

const app = express();
app.disable('x-powered-by');
if (env.TRUST_PROXY) {
  app.set('trust proxy', 1);
}
app.use(requestLogger);
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});
app.use(
  cors(
    allowedOrigins.length > 0
      ? { origin: allowedOrigins, credentials: true }
      : undefined
  )
);
app.use(compression() as unknown as express.RequestHandler);
app.use(express.json({ limit: '4mb' }));
app.use('/matchmake', matchmakeLimiter);
app.use('/api/rooms', roomListLimiter);

app.get('/api/rooms', async (_req, res) => {
  try {
    const listings = await matchMaker.query({ name: 'match' });
    res.json({ rooms: toPublicRoomListings(listings) });
  } catch (error) {
    console.error('Failed to load public room listings:', error);
    res.status(503).json({ error: 'Daftar room sedang tidak tersedia.' });
  }
});

app.get('/api/health', async (_req, res) => {
  const artDir = path.join(UPLOADS_DIR, 'art');
  const uploadsArtCount = fs.existsSync(artDir)
    ? fs.readdirSync(artDir).length
    : 0;
  try {
    const rooms = await matchMaker.query({});
    res.json({
      status: 'ok',
      activeRooms: rooms.length,
      uptime: Math.floor(process.uptime()),
      uploadsDir: UPLOADS_DIR,
      uploadsArtCount,
    });
  } catch {
    res.json({
      status: 'ok',
      activeRooms: 0,
      uptime: Math.floor(process.uptime()),
      uploadsDir: UPLOADS_DIR,
      uploadsArtCount,
    });
  }
});

app.use(
  '/uploads',
  express.static(UPLOADS_DIR, {
    maxAge: '7d',
    immutable: true,
    setHeaders: (res, filePath) => {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      const lower = filePath.toLowerCase();
      if (lower.endsWith('.webp')) {
        res.setHeader('Content-Type', 'image/webp');
      } else if (lower.endsWith('.ogg')) {
        res.setHeader('Content-Type', 'audio/ogg');
      } else if (lower.endsWith('.m4a')) {
        res.setHeader('Content-Type', 'audio/mp4');
      } else if (lower.endsWith('.mp3')) {
        res.setHeader('Content-Type', 'audio/mpeg');
      } else if (lower.endsWith('.wav')) {
        res.setHeader('Content-Type', 'audio/wav');
      }
    },
  })
);
app.use(factionsRouter);

// Guard Creator Studio UI route before static SPA fallback
app.get(['/admin', '/admin/*'], localhostGuard, (_req, res, next) => {
  next();
});

if (fs.existsSync(CLIENT_DIST)) {
  const assetsDir = path.join(CLIENT_DIST, 'assets');
  if (fs.existsSync(assetsDir)) {
    app.use(
      '/assets',
      express.static(assetsDir, {
        maxAge: '1y',
        immutable: true,
      })
    );
  }

  app.use(
    express.static(CLIENT_DIST, {
      setHeaders: (res, filePath) => {
        if (filePath.endsWith('index.html')) {
          res.setHeader('Cache-Control', 'no-cache');
        }
      },
    })
  );

  app.get('*', (req, res, next) => {
    if (
      req.path.startsWith('/api') ||
      req.path.startsWith('/matchmake') ||
      req.path.startsWith('/uploads')
    ) {
      next();
      return;
    }
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(path.join(CLIENT_DIST, 'index.html'));
  });
}

const httpServer = http.createServer(app);
const gameServer = new Server({
  transport: new WebSocketTransport({
    server: httpServer,
    pingInterval: 15000,
    pingMaxRetries: 6,
  }),
});

gameServer.define('match', MatchRoom);

async function start(): Promise<void> {
  await gameServer.listen(env.PORT);
  console.log(`Literary Board server listening on http://localhost:${env.PORT}`);
}

start().catch((err) => {
  console.error('Failed to start Literary Board server:', err);
  process.exit(1);
});
