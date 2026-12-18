import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import multerPkg from 'multer';
import sharp from 'sharp';
import {
  ART_UPLOADS_DIR,
  AUDIO_UPLOADS_DIR,
  BACKS_UPLOADS_DIR,
  BORDERS_UPLOADS_DIR,
  MAPS_UPLOADS_DIR,
  factionStore,
} from '../data/FactionStore.js';
import { conquestSettingsStore } from '../data/ConquestSettingsStore.js';
import { audioSettingsStore } from '../data/AudioSettingsStore.js';
import { campaignStore } from '../data/CampaignStore.js';
import {
  findCardInFactions,
  validateVfxLibraryConfig,
} from '@aetherboard/shared';
import { uiSettingsStore } from '../data/UiSettingsStore.js';
import { vfxLibraryStore } from '../data/VfxLibraryStore.js';
import { telemetryStore } from '../data/TelemetryStore.js';
import { balanceHistoryStore } from '../data/BalanceHistoryStore.js';
import { patchNotesStore } from '../data/PatchNotesStore.js';
import { localhostGuard, pinGuard } from '../middleware/adminAuth.js';
import { env } from '../config/env.js';
import { createRateLimiter } from '../middleware/rateLimit.js';

const adminPinLimiter = createRateLimiter({
  windowMs: 5 * 60_000,
  max: 15,
  message: 'Terlalu banyak percobaan PIN Admin. Coba lagi beberapa menit.',
});

const uploadLimiter = createRateLimiter({
  windowMs: 60_000,
  max: 30,
  message: 'Terlalu banyak unggahan dalam 1 menit.',
});

const multer = multerPkg;

const ALLOWED_MIME = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
  'image/avif',
]);
const ALLOWED_IMAGE_EXT = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.avif']);

function resolveSafeImageExt(file: Express.Multer.File): string | null {
  const ext = path.extname(file.originalname).toLowerCase();
  if (ALLOWED_IMAGE_EXT.has(ext)) return ext;
  const mime = file.mimetype.toLowerCase();
  if (mime === 'image/png') return '.png';
  if (mime === 'image/jpeg' || mime === 'image/jpg') return '.jpg';
  if (mime === 'image/webp') return '.webp';
  if (mime === 'image/gif') return '.gif';
  if (mime === 'image/avif') return '.avif';
  return null;
}

function makeUploader(destDir: string, fileSize = 20 * 1024 * 1024) {
  return multer({
    storage: multer.diskStorage({
      destination: (_req, _file, cb) => cb(null, destDir),
      filename: (_req, file, cb) => {
        const safeExt = resolveSafeImageExt(file) ?? '.png';
        const rawExt = path.extname(file.originalname);
        const safeBase = path
          .basename(file.originalname, rawExt)
          .replace(/[^a-zA-Z0-9_-]/g, '_')
          .slice(0, 32);
        cb(null, `${Date.now()}_${safeBase}${safeExt}`);
      },
    }),
    limits: { fileSize },
    fileFilter: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      if (ALLOWED_MIME.has(file.mimetype.toLowerCase()) && (!ext || ALLOWED_IMAGE_EXT.has(ext))) {
        cb(null, true);
      } else {
        cb(new Error('Format gambar harus PNG, JPG, WebP, GIF, atau AVIF.'));
      }
    },
  });
}

const uploadArt = makeUploader(ART_UPLOADS_DIR);
const uploadBorder = makeUploader(BORDERS_UPLOADS_DIR);
const uploadBack = makeUploader(BACKS_UPLOADS_DIR);
const uploadMap = makeUploader(MAPS_UPLOADS_DIR, 25 * 1024 * 1024);

const ALLOWED_AUDIO_MIME = new Set([
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/x-wav',
  'audio/wave',
  'audio/ogg',
  'application/ogg',
  'audio/webm',
  'audio/mp4',
  'audio/x-m4a',
  'audio/aac',
]);
const ALLOWED_AUDIO_EXT = new Set(['.mp3', '.wav', '.ogg', '.m4a', '.webm']);

const uploadAudio = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, AUDIO_UPLOADS_DIR),
    filename: (_req, file, cb) => {
      const rawExt = path.extname(file.originalname);
      const ext = ALLOWED_AUDIO_EXT.has(rawExt.toLowerCase())
        ? rawExt.toLowerCase()
        : '.mp3';
      const safeBase = path
        .basename(file.originalname, rawExt)
        .replace(/[^a-zA-Z0-9_-]/g, '_')
        .slice(0, 32);
      cb(null, `${Date.now()}_${safeBase}${ext}`);
    },
  }),
  limits: { fileSize: 20 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const mimeOk = ALLOWED_AUDIO_MIME.has(file.mimetype.toLowerCase());
    const extOk = ALLOWED_AUDIO_EXT.has(ext);
    if ((mimeOk && (!ext || extOk)) || (extOk && file.mimetype === 'application/octet-stream')) {
      cb(null, true);
    } else {
      cb(new Error('Format audio harus MP3, WAV, OGG, M4A, atau WebM.'));
    }
  },
});

export const factionsRouter = Router();

// Public read-only endpoints for Lobby & Board
factionsRouter.get('/api/factions', (_req, res) => {
  res.json({ factions: factionStore.getFactions() });
});

factionsRouter.get('/api/balance-status', (_req, res) => {
  res.json({ balanceStatuses: balanceHistoryStore.getFactionStatuses() });
});

factionsRouter.get('/api/factions/:factionId/buffs', (req, res) => {
  res.json({ entries: balanceHistoryStore.getFactionBuffs(req.params.factionId) });
});

factionsRouter.get('/api/conquest-settings', (_req, res) => {
  res.json({ settings: conquestSettingsStore.getSettings() });
});

factionsRouter.get('/api/audio-settings', (_req, res) => {
  res.json({ settings: audioSettingsStore.getSettings() });
});

factionsRouter.get('/api/ui-settings', (_req, res) => {
  res.json({ settings: uiSettingsStore.getSettings() });
});

factionsRouter.get('/api/vfx-library', (_req, res) => {
  res.json({ config: vfxLibraryStore.getConfig() });
});

factionsRouter.get('/api/campaign', (_req, res) => {
  res.json({ campaign: campaignStore.getConfig() });
});

factionsRouter.get('/api/telemetry', (_req, res) => {
  res.json({ telemetry: telemetryStore.getTelemetry() });
});

factionsRouter.get('/api/meta-stats', (_req, res) => {
  const t = telemetryStore.getTelemetry();
  const topBanned = Object.entries(t.bannedCards ?? {})
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([cardId, count]) => ({ cardId, count }));
  res.json({
    totalMatches: t.totalMatches,
    factions: t.factions ?? {},
    topBanned,
  });
});

factionsRouter.get('/api/patch-notes', (_req, res) => {
  res.json({ patchNotes: patchNotesStore.getPatchNotes() });
});

// Protected Admin endpoints
factionsRouter.post('/api/admin/verify', localhostGuard, adminPinLimiter, pinGuard, (_req, res) => {
  res.json({ ok: true });
});

factionsRouter.use('/api/admin', localhostGuard, (req, res, next) => {
  const pin = (req.header('x-admin-pin') ?? '').trim();
  if (pin === env.ADMIN_PIN) {
    pinGuard(req, res, next);
    return;
  }
  adminPinLimiter(req, res, () => pinGuard(req, res, next));
});

factionsRouter.get('/api/admin/telemetry', (_req, res) => {
  res.json({ telemetry: telemetryStore.getTelemetry() });
});

factionsRouter.get('/api/admin/balance-history', (_req, res) => {
  res.json({ entries: balanceHistoryStore.getEntries() });
});

factionsRouter.post('/api/admin/patch-notes', (req, res) => {
  try {
    const created = patchNotesStore.addPatchNote(req.body ?? {});
    res.status(201).json({ patchNote: created, patchNotes: patchNotesStore.getPatchNotes() });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal menerbitkan patch note.' });
  }
});

factionsRouter.delete('/api/admin/patch-notes/:id', (req, res) => {
  const deleted = patchNotesStore.deletePatchNote(req.params.id);
  if (!deleted) {
    res.status(404).json({ error: 'Patch note tidak ditemukan.' });
    return;
  }
  res.json({ ok: true, patchNotes: patchNotesStore.getPatchNotes() });
});

factionsRouter.post('/api/admin/telemetry/reset', (_req, res) => {
  const telemetry = telemetryStore.resetTelemetry();
  res.json({ telemetry });
});

factionsRouter.get('/api/admin/audio-settings', (_req, res) => {
  res.json({ settings: audioSettingsStore.getSettings() });
});

factionsRouter.put('/api/admin/audio-settings', (req, res) => {
  const settings = audioSettingsStore.saveSettings(req.body);
  res.json({ settings });
});

factionsRouter.post('/api/admin/audio-settings/reset', (_req, res) => {
  const settings = audioSettingsStore.resetToDefault();
  res.json({ settings });
});

factionsRouter.get('/api/admin/ui-settings', (_req, res) => {
  res.json({ settings: uiSettingsStore.getSettings() });
});

factionsRouter.put('/api/admin/ui-settings', (req, res) => {
  const settings = uiSettingsStore.saveSettings(req.body);
  res.json({ settings });
});

factionsRouter.post('/api/admin/ui-settings/reset', (_req, res) => {
  const settings = uiSettingsStore.resetToDefault();
  res.json({ settings });
});

factionsRouter.get('/api/admin/vfx-library', (_req, res) => {
  res.json({ config: vfxLibraryStore.getConfig() });
});

factionsRouter.put('/api/admin/vfx-library', (req, res) => {
  const validation = validateVfxLibraryConfig(req.body);
  if (!validation.valid) {
    res.status(400).json({
      error: validation.errors[0] ?? 'Konfigurasi VFX tidak valid.',
      errors: validation.errors,
    });
    return;
  }
  const config = vfxLibraryStore.saveConfig(req.body);
  res.json({ config });
});

factionsRouter.post('/api/admin/vfx-library/reset', (_req, res) => {
  const config = vfxLibraryStore.resetToDefault();
  res.json({ config });
});

factionsRouter.get('/api/admin/campaign', (_req, res) => {
  res.json({ campaign: campaignStore.getConfig() });
});

factionsRouter.put('/api/admin/campaign', (req, res) => {
  const campaign = campaignStore.saveConfig(req.body);
  res.json({ campaign });
});

factionsRouter.post('/api/admin/campaign/reset', (_req, res) => {
  const campaign = campaignStore.resetToDefault();
  res.json({ campaign });
});

factionsRouter.get('/api/admin/conquest-settings', (_req, res) => {
  res.json({ settings: conquestSettingsStore.getSettings() });
});

factionsRouter.put('/api/admin/conquest-settings', (req, res) => {
  const settings = conquestSettingsStore.saveSettings(req.body);
  res.json({ settings });
});

factionsRouter.post('/api/admin/conquest-settings/reset', (_req, res) => {
  const settings = conquestSettingsStore.resetToDefault();
  res.json({ settings });
});

factionsRouter.get('/api/admin/factions', (_req, res) => {
  res.json({ factions: factionStore.getFactions() });
});

factionsRouter.post('/api/admin/factions', (req, res) => {
  const result = factionStore.upsertFaction(req.body);
  if (!result.ok) {
    res.status(400).json({ error: result.error });
    return;
  }
  res.json({ factions: result.factions });
});

factionsRouter.put('/api/admin/factions/:id', (req, res) => {
  const body = { ...req.body, id: req.params.id };
  const result = factionStore.upsertFaction(body);
  if (!result.ok) {
    res.status(400).json({ error: result.error });
    return;
  }
  res.json({ factions: result.factions });
});

factionsRouter.delete('/api/admin/factions/:id', (req, res) => {
  const result = factionStore.deleteFaction(req.params.id);
  if (!result.ok) {
    res.status(400).json({ error: result.error });
    return;
  }
  res.json({ factions: result.factions });
});

factionsRouter.get('/api/admin/export', (_req, res) => {
  res.json(factionStore.getFactions());
});

factionsRouter.post('/api/admin/import', (req, res) => {
  const result = factionStore.importFactions(req.body);
  if (!result.ok) {
    res.status(400).json({ error: result.error });
    return;
  }
  res.json({ factions: result.factions });
});

factionsRouter.post('/api/admin/reset-seed', (_req, res) => {
  const factions = factionStore.resetToStarterSeed();
  res.json({ factions });
});

factionsRouter.post('/api/admin/upload/:kind', uploadLimiter, (req, res) => {
  const kind = req.params.kind;
  if (
    kind !== 'art' &&
    kind !== 'borders' &&
    kind !== 'backs' &&
    kind !== 'audio' &&
    kind !== 'maps'
  ) {
    res.status(400).json({ error: 'Jenis upload harus art, borders, backs, audio, atau maps.' });
    return;
  }
  const handler =
    kind === 'art'
      ? uploadArt.single('file')
      : kind === 'borders'
        ? uploadBorder.single('file')
        : kind === 'backs'
          ? uploadBack.single('file')
          : kind === 'audio'
            ? uploadAudio.single('file')
            : uploadMap.single('file');

  handler(req, res, async (err) => {
    if (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Gagal mengunggah file.',
      });
      return;
    }
    if (!req.file) {
      res.status(400).json({ error: 'Tidak ada file yang dikirim.' });
      return;
    }
    let finalFilename = req.file.filename;
    const ext = path.extname(finalFilename).toLowerCase();
    if (
      kind !== 'audio' &&
      (ext === '.png' || ext === '.jpg' || ext === '.jpeg')
    ) {
      const origPath = req.file.path;
      const webpFilename = `${finalFilename.slice(0, -ext.length)}.webp`;
      const webpPath = path.join(path.dirname(origPath), webpFilename);
      const maxDim = kind === 'maps' ? 2048 : 1600;
      try {
        await sharp(origPath)
          .rotate()
          .resize({
            width: maxDim,
            height: maxDim,
            fit: 'inside',
            withoutEnlargement: true,
          })
          .webp({ quality: 84, effort: 4 })
          .toFile(webpPath);
        const origStat = fs.statSync(origPath);
        const webpStat = fs.statSync(webpPath);
        if (webpStat.size > 0 && (webpStat.size < origStat.size || origStat.size > 250 * 1024)) {
          fs.unlinkSync(origPath);
          finalFilename = webpFilename;
        } else {
          fs.unlinkSync(webpPath);
        }
      } catch {
        // Fallback cleanly to original file if conversion fails
        try {
          if (fs.existsSync(webpPath)) fs.unlinkSync(webpPath);
        } catch {
          // ignore cleanup error
        }
      }
    }
    res.json({ url: `/uploads/${kind}/${finalFilename}` });
  });
});
