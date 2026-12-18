import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import multer from 'multer';
import {
  validateRuleset,
  type AstraCampaignMode,
  type AstraContentCatalog,
  type AstraRuleset,
} from '@aetherboard/shared';
import { UPLOADS_DIR } from '../data/FactionStore.js';
import { localhostGuard, pinGuard } from '../middleware/adminAuth.js';
import { astraCatalogStore } from './AstraCatalogStore.js';
import { astraStore, isGmRole, toClientCampaignState } from './AstraStore.js';

export const astraRouter = express.Router();

const MAP_UPLOADS_DIR = path.join(UPLOADS_DIR, 'maps');
const ART_UPLOADS_DIR = path.join(UPLOADS_DIR, 'art');
if (!fs.existsSync(MAP_UPLOADS_DIR)) {
  fs.mkdirSync(MAP_UPLOADS_DIR, { recursive: true });
}
if (!fs.existsSync(ART_UPLOADS_DIR)) {
  fs.mkdirSync(ART_UPLOADS_DIR, { recursive: true });
}

const IMAGE_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.avif', '.gif']);

const artStorage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    if (!fs.existsSync(ART_UPLOADS_DIR)) {
      fs.mkdirSync(ART_UPLOADS_DIR, { recursive: true });
    }
    cb(null, ART_UPLOADS_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase() || '.webp';
    const base = path
      .basename(file.originalname, ext)
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .slice(0, 48);
    cb(null, `astra_art_${Date.now()}_${base || 'token'}${ext}`);
  },
});

const uploadArtMulter = multer({
  storage: artStorage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!IMAGE_EXTS.has(ext)) {
      cb(new Error('Format gambar harus berupa PNG, JPG, WebP, AVIF, atau GIF.'));
      return;
    }
    cb(null, true);
  },
});

const mapStorage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    if (!fs.existsSync(MAP_UPLOADS_DIR)) {
      fs.mkdirSync(MAP_UPLOADS_DIR, { recursive: true });
    }
    cb(null, MAP_UPLOADS_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase() || '.webp';
    const base = path
      .basename(file.originalname, ext)
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .slice(0, 48);
    cb(null, `astra_${Date.now()}_${base || 'map'}${ext}`);
  },
});

const uploadMapMulter = multer({
  storage: mapStorage,
  limits: { fileSize: 15 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const allowed = new Set(['.png', '.jpg', '.jpeg', '.webp', '.avif', '.gif']);
    if (!allowed.has(ext)) {
      cb(new Error('Format peta harus berupa gambar PNG, JPG, WebP, AVIF, atau GIF.'));
      return;
    }
    cb(null, true);
  },
});

astraRouter.get('/api/astra/campaigns', (req, res) => {
  const playerId = String(req.query.playerId ?? '').trim();
  if (!playerId) {
    res.status(400).json({ error: 'playerId wajib disertakan.' });
    return;
  }
  res.json({ campaigns: astraStore.listCampaignsForPlayer(playerId) });
});

astraRouter.post('/api/astra/campaigns', (req, res) => {
  const body = (req.body ?? {}) as {
    ownerId?: string;
    ownerName?: string;
    title?: string;
    description?: string;
    mode?: AstraCampaignMode;
    rulesetPresetId?: string;
    useViliaMap?: boolean;
  };
  const ownerId = String(body.ownerId ?? '').trim();
  const title = String(body.title ?? '').trim();
  if (!ownerId) {
    res.status(400).json({ error: 'ownerId wajib disertakan.' });
    return;
  }
  if (!title) {
    res.status(400).json({ error: 'Judul campaign wajib diisi.' });
    return;
  }

  const campaign = astraStore.createCampaign({
    ownerId,
    ownerName: String(body.ownerName ?? 'Game Master').trim() || 'Game Master',
    title,
    description: body.description,
    mode: body.mode,
    rulesetPresetId: body.rulesetPresetId,
    useViliaMap: body.useViliaMap,
  });
  res.status(201).json({ campaign: toClientCampaignState(campaign, ownerId) });
});

astraRouter.post('/api/astra/campaigns/join', (req, res) => {
  const body = (req.body ?? {}) as {
    inviteCode?: string;
    playerId?: string;
    playerName?: string;
    asSpectator?: boolean;
  };
  const inviteCode = String(body.inviteCode ?? '').trim();
  const playerId = String(body.playerId ?? '').trim();
  if (!inviteCode || !playerId) {
    res.status(400).json({ error: 'inviteCode dan playerId wajib diisi.' });
    return;
  }

  const result = astraStore.joinCampaignByInvite({
    inviteCode,
    playerId,
    playerName: String(body.playerName ?? 'Petualang').trim() || 'Petualang',
    asSpectator: Boolean(body.asSpectator),
  });
  if (!result.ok) {
    res.status(404).json({ error: result.error });
    return;
  }
  res.json({ campaign: toClientCampaignState(result.campaign, playerId) });
});

astraRouter.get('/api/astra/campaigns/:id', (req, res) => {
  const campaign = astraStore.getCampaign(req.params.id);
  if (!campaign) {
    res.status(404).json({ error: 'Campaign tidak ditemukan.' });
    return;
  }
  const playerId = String(req.query.playerId ?? '').trim();
  res.json({ campaign: toClientCampaignState(campaign, playerId) });
});

astraRouter.delete('/api/astra/campaigns/:id', (req, res) => {
  const playerId = String(req.query.playerId ?? req.body?.playerId ?? '').trim();
  if (!playerId) {
    res.status(400).json({ error: 'playerId wajib disertakan.' });
    return;
  }
  const result = astraStore.deleteCampaign(req.params.id, playerId);
  if (!result.ok) {
    res.status(403).json({ error: result.error ?? 'Gagal menghapus campaign.' });
    return;
  }
  res.json({ ok: true });
});

astraRouter.post('/api/astra/rulesets/validate', (req, res) => {
  const ruleset = req.body as AstraRuleset;
  if (!ruleset || typeof ruleset !== 'object') {
    res.status(400).json({ valid: false, errors: ['Payload ruleset tidak valid.'] });
    return;
  }
  const check = validateRuleset(ruleset);
  res.json(check);
});

astraRouter.post(
  '/api/astra/campaigns/:id/map-upload',
  uploadMapMulter.single('map'),
  (req, res) => {
    const campaignId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const campaign = astraStore.getCampaign(campaignId);
    if (!campaign) {
      res.status(404).json({ error: 'Campaign tidak ditemukan.' });
      return;
    }
    const playerId = String(req.query.playerId ?? req.body?.playerId ?? '').trim();
    const member = campaign.members.find((m) => m.playerId === playerId);
    const role = member?.role ?? (campaign.ownerId === playerId ? 'owner' : 'spectator');
    if (!isGmRole(role)) {
      res.status(403).json({ error: 'Hanya GM yang boleh mengunggah peta campaign.' });
      return;
    }
    if (!req.file) {
      res.status(400).json({ error: 'File peta tidak ditemukan.' });
      return;
    }
    const url = `/uploads/maps/${req.file.filename}`;
    astraStore.mutateCampaign(campaign.id, (c) => {
      c.map.imageUrl = url;
    });
    res.json({ url });
  }
);

// Public read of ASTRA Dynamic Catalog
astraRouter.get('/api/astra/catalog', (_req, res) => {
  res.json({ catalog: astraCatalogStore.getCatalog() });
});

// Art gallery browser (reuses Literary Board uploaded artworks)
astraRouter.get('/api/astra/art-library', (req, res) => {
  const q = String(req.query.q ?? '').trim().toLowerCase();
  if (!fs.existsSync(ART_UPLOADS_DIR)) {
    res.json({ items: [] });
    return;
  }
  const files = fs
    .readdirSync(ART_UPLOADS_DIR)
    .filter((f) => IMAGE_EXTS.has(path.extname(f).toLowerCase()))
    .filter((f) => !q || f.toLowerCase().includes(q))
    .sort((a, b) => b.localeCompare(a))
    .slice(0, 200)
    .map((name) => ({
      name,
      url: `/uploads/art/${encodeURIComponent(name)}`,
    }));
  res.json({ items: files });
});

// Player/GM portrait & token artwork upload inside a campaign
astraRouter.post(
  '/api/astra/campaigns/:id/art-upload',
  uploadArtMulter.single('art'),
  (req, res) => {
    const campaignId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const campaign = astraStore.getCampaign(campaignId);
    if (!campaign) {
      res.status(404).json({ error: 'Campaign tidak ditemukan.' });
      return;
    }
    const playerId = String(req.query.playerId ?? req.body?.playerId ?? '').trim();
    const isMember =
      campaign.ownerId === playerId ||
      campaign.members.some((m) => m.playerId === playerId && m.role !== 'spectator');
    if (!isMember) {
      res.status(403).json({ error: 'Hanya anggota campaign yang dapat mengunggah gambar.' });
      return;
    }
    if (!req.file) {
      res.status(400).json({ error: 'File gambar tidak ditemukan.' });
      return;
    }
    res.json({ url: `/uploads/art/${req.file.filename}` });
  }
);

// Admin Studio ASTRA endpoints (protected by localhostGuard + pinGuard)
astraRouter.get('/api/admin/astra/catalog', localhostGuard, pinGuard, (_req, res) => {
  res.json({ catalog: astraCatalogStore.getCatalog() });
});

astraRouter.put('/api/admin/astra/catalog', localhostGuard, pinGuard, (req, res) => {
  const result = astraCatalogStore.saveCatalog(req.body as AstraContentCatalog);
  if (!result.ok) {
    res.status(400).json({ error: result.errors.join(' | '), errors: result.errors });
    return;
  }
  res.json({ catalog: result.catalog });
});

astraRouter.post('/api/admin/astra/catalog/reset', localhostGuard, pinGuard, (_req, res) => {
  res.json({ catalog: astraCatalogStore.resetCatalog() });
});

astraRouter.get('/api/admin/astra/campaigns', localhostGuard, pinGuard, (_req, res) => {
  res.json({ campaigns: astraStore.listAllCampaignsForAdmin() });
});

astraRouter.delete('/api/admin/astra/campaigns/:id', localhostGuard, pinGuard, (req, res) => {
  const campaignId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const ok = astraStore.adminDeleteCampaign(campaignId);
  if (!ok) {
    res.status(404).json({ error: 'Campaign tidak ditemukan.' });
    return;
  }
  res.json({ ok: true });
});
