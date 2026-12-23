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
import { astraRouter } from './astra/AstraRoutes.js';
import { AstraRoom } from './astra/AstraRoom.js';
import { championsRouter } from './champions/ChampionsRoutes.js';
import { ChampionsRoom } from './champions/ChampionsRoom.js';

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
app.use('/api/champions/rooms', roomListLimiter);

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

const UPLOAD_MIME_BY_EXT: Record<string, string> = {
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.avif': 'image/avif',
  '.svg': 'image/svg+xml',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.m4a': 'audio/mp4',
  '.wav': 'audio/wav',
};

const RESOLVED_UPLOADS_ROOT = path.resolve(UPLOADS_DIR);

app.get('/uploads/*', (req, res) => {
  const rawSubPath = req.path.replace(/^\/uploads\/?/, '');
  let decoded = '';
  try {
    decoded = decodeURIComponent(rawSubPath);
  } catch {
    res.status(400).send('Invalid path');
    return;
  }

  const targetPath = path.resolve(RESOLVED_UPLOADS_ROOT, decoded);
  if (
    targetPath !== RESOLVED_UPLOADS_ROOT &&
    !targetPath.startsWith(RESOLVED_UPLOADS_ROOT + path.sep)
  ) {
    res.status(403).send('Forbidden');
    return;
  }

  fs.stat(targetPath, (err, stat) => {
    if (err || !stat.isFile()) {
      console.error(
        `[Uploads 404] url=${req.originalUrl} target=${targetPath} code=${err?.code ?? 'not_file'}`
      );
      res.setHeader('Cache-Control', 'no-store');
      res.status(404).send(`Cannot GET ${req.originalUrl}`);
      return;
    }

    const ext = path.extname(targetPath).toLowerCase();
    const mime = UPLOAD_MIME_BY_EXT[ext] ?? 'application/octet-stream';
    res.setHeader('Content-Type', mime);
    res.setHeader('Content-Length', String(stat.size));
    res.setHeader('Cache-Control', 'public, max-age=604800, immutable');
    res.setHeader('X-Content-Type-Options', 'nosniff');

    const stream = fs.createReadStream(targetPath);
    stream.on('error', (streamErr) => {
      console.error(`[Uploads stream error] target=${targetPath}`, streamErr);
      if (!res.headersSent) {
        res.status(500).send('Failed to read upload file');
      } else {
        res.destroy();
      }
    });
    stream.pipe(res);
  });
});
app.use(factionsRouter);
app.use(astraRouter);
app.use(championsRouter);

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
          res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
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
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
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
gameServer.define('astra_campaign', AstraRoom);
gameServer.define('champions_raid', ChampionsRoom);

function auditStartupUploads(): void {
  const dataDir = path.dirname(RESOLVED_UPLOADS_ROOT);
  const files = [
    'vfx_library.json',
    'champions_config.json',
    'factions.json',
    'conquest_settings.json',
    'campaign_config.json',
  ];
  const refRegex = /\/uploads\/[^\s"'`\\<>?]+/g;
  const missing: string[] = [];
  let checked = 0;

  for (const name of files) {
    const filePath = path.join(dataDir, name);
    if (!fs.existsSync(filePath)) continue;
    try {
      const raw = fs.readFileSync(filePath, 'utf8');
      const refs = new Set(raw.match(refRegex) ?? []);
      checked += refs.size;
      for (const ref of refs) {
        const rel = decodeURIComponent(ref.slice('/uploads/'.length));
        const target = path.resolve(RESOLVED_UPLOADS_ROOT, rel);
        if (
          target !== RESOLVED_UPLOADS_ROOT &&
          target.startsWith(RESOLVED_UPLOADS_ROOT + path.sep) &&
          !fs.existsSync(target)
        ) {
          missing.push(`${name} -> ${ref}`);
        }
      }
    } catch {
      // Ignore malformed JSON here; individual stores log their own errors.
    }
  }

  if (missing.length > 0) {
    console.warn(
      `[Uploads Audit] WARNING: ${missing.length}/${checked} referenced upload(s) missing under ${RESOLVED_UPLOADS_ROOT}:\n` +
        missing.slice(0, 15).map((m) => `  - ${m}`).join('\n') +
        (missing.length > 15 ? `\n  ... (+${missing.length - 15} more)` : '')
    );
  } else {
    console.log(`[Uploads Audit] OK (${checked} referenced upload asset(s) verified).`);
  }
}

async function start(): Promise<void> {
  auditStartupUploads();
  await gameServer.listen(env.PORT);
  console.log(`Literary Board server listening on http://localhost:${env.PORT}`);
}

start().catch((err) => {
  console.error('Failed to start Literary Board server:', err);
  process.exit(1);
});
