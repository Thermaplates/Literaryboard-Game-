import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ASTRA_DEFAULT_VILIA_MAP_URL,
  ASTRA_RULESET_PRESETS,
  type AstraCampaign,
  type AstraCampaignMode,
  type AstraCampaignRole,
  type AstraCampaignSummary,
  type AstraCheckpoint,
  type AstraClientCampaignState,
  type AstraContentCatalog,
  type AstraRulesetPresetId,
} from '@aetherboard/shared';
import { astraCatalogStore } from './AstraCatalogStore.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.resolve(__dirname, '../../data');
const ASTRA_FILE = path.join(DATA_DIR, 'astra_campaigns.json');

interface AstraStoreFile {
  campaigns: Record<string, AstraCampaign>;
}

export function isGmRole(role: AstraCampaignRole): boolean {
  return role === 'owner' || role === 'gm' || role === 'co_gm';
}

function generateId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
}

function generateInviteCode(existing: Record<string, AstraCampaign>): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const existingCodes = new Set(Object.values(existing).map((c) => c.inviteCode));
  for (let attempt = 0; attempt < 25; attempt++) {
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += alphabet[crypto.randomInt(0, alphabet.length)];
    }
    if (!existingCodes.has(code)) return code;
  }
  return crypto.randomBytes(3).toString('hex').toUpperCase();
}

function ensureStoreDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function readStore(): AstraStoreFile {
  ensureStoreDir();
  if (!fs.existsSync(ASTRA_FILE)) {
    return { campaigns: {} };
  }
  try {
    const raw = fs.readFileSync(ASTRA_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<AstraStoreFile>;
    return {
      campaigns: parsed.campaigns && typeof parsed.campaigns === 'object' ? parsed.campaigns : {},
    };
  } catch (err) {
    console.error('[AstraStore] Failed to parse astra_campaigns.json:', err);
    return { campaigns: {} };
  }
}

function writeStore(data: AstraStoreFile): void {
  ensureStoreDir();
  const tmpPath = `${ASTRA_FILE}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmpPath, ASTRA_FILE);
}

export function toClientCampaignState(
  campaign: AstraCampaign,
  viewerId: string
): AstraClientCampaignState {
  const member = campaign.members.find((m) => m.playerId === viewerId);
  const viewerRole: AstraCampaignRole =
    member?.role ?? (campaign.ownerId === viewerId ? 'owner' : 'spectator');
  const gmAccess = isGmRole(viewerRole);

  const visibleTokens = gmAccess
    ? campaign.map.tokens
    : campaign.map.tokens.filter((t) => t.visibility === 'public');

  const visibleFeed = gmAccess
    ? campaign.feed
    : campaign.feed.filter((entry) => entry.visibility !== 'gm_only');

  const visibleRolls = gmAccess
    ? campaign.rollHistory
    : campaign.rollHistory.filter((roll) => roll.visibility !== 'gm_only');

  return {
    id: campaign.id,
    title: campaign.title,
    description: campaign.description,
    inviteCode: campaign.inviteCode,
    mode: campaign.mode,
    ownerId: campaign.ownerId,
    viewerId,
    viewerRole,
    ruleset: campaign.ruleset,
    members: campaign.members,
    characters: campaign.characters,
    world: campaign.world,
    quests: campaign.quests,
    map: {
      ...campaign.map,
      tokens: visibleTokens,
    },
    combat: campaign.combat,
    feed: visibleFeed.slice(-120),
    rollHistory: visibleRolls.slice(-60),
    // Rulebook 14.4 & 33.4: Never expose hidden GM notes or checkpoints to non-GM clients.
    ...(gmAccess
      ? {
          gmNotes: campaign.gmNotes,
          checkpoints: campaign.checkpoints.map((cp) => ({
            id: cp.id,
            label: cp.label,
            createdBy: cp.createdBy,
            createdAt: cp.createdAt,
          })),
        }
      : {}),
    createdAt: campaign.createdAt,
    updatedAt: campaign.updatedAt,
  };
}

export class AstraStore {
  listCampaignsForPlayer(playerId: string): AstraCampaignSummary[] {
    const store = readStore();
    return Object.values(store.campaigns)
      .filter(
        (c) =>
          c.ownerId === playerId ||
          c.members.some((m) => m.playerId === playerId)
      )
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .map((c) => {
        const member = c.members.find((m) => m.playerId === playerId);
        return {
          id: c.id,
          title: c.title,
          description: c.description,
          inviteCode: c.inviteCode,
          mode: c.mode,
          viewerRole: member?.role ?? (c.ownerId === playerId ? 'owner' : 'player'),
          memberCount: c.members.length,
          characterCount: c.characters.length,
          combatActive: c.combat.phase === 'ACTIVE',
          rulesetName: c.ruleset.name,
          updatedAt: c.updatedAt,
        };
      });
  }

  getCampaign(campaignId: string): AstraCampaign | null {
    const store = readStore();
    return store.campaigns[campaignId] ?? null;
  }

  findByInviteCode(inviteCode: string): AstraCampaign | null {
    const code = inviteCode.trim().toUpperCase();
    if (!code) return null;
    const store = readStore();
    return Object.values(store.campaigns).find((c) => c.inviteCode === code) ?? null;
  }

  createCampaign(input: {
    ownerId: string;
    ownerName: string;
    title: string;
    description?: string;
    mode?: AstraCampaignMode;
    rulesetPresetId?: string;
    useViliaMap?: boolean;
    catalog?: AstraContentCatalog;
  }): AstraCampaign {
    const store = readStore();
    const now = Date.now();
    const id = generateId('astra');
    const inviteCode = generateInviteCode(store.campaigns);
    const catalog = input.catalog ?? astraCatalogStore.getCatalog();
    const preset =
      catalog.rulesets.find((r) => r.id === input.rulesetPresetId) ??
      ASTRA_RULESET_PRESETS[(input.rulesetPresetId ?? 'astra_core') as AstraRulesetPresetId] ??
      catalog.rulesets[0] ??
      ASTRA_RULESET_PRESETS.astra_core;

    const useVilia = input.useViliaMap !== false;
    const baseWorld = structuredClone(catalog.defaultWorld);

    const campaign: AstraCampaign = {
      id,
      title: input.title.trim() || 'Kronik Baru ASTRA',
      description:
        input.description?.trim() ||
        'Petualangan tabletop RPG di dunia Benua Vilia & Project ASTRA.',
      inviteCode,
      mode: input.mode ?? 'traditional',
      ownerId: input.ownerId,
      ruleset: structuredClone(preset),
      members: [
        {
          playerId: input.ownerId,
          name: input.ownerName.trim() || 'Game Master',
          role: 'owner',
          online: false,
          joinedAt: now,
        },
      ],
      characters: [],
      world: useVilia
        ? baseWorld
        : {
            ...baseWorld,
            worldName: 'Dunia Sandbox ASTRA',
            currentRegion: 'Wilayah Awal',
            locationName: 'Alun-Alun Awal',
            politicalState: 'Damai sementara sebelum konflik dimulai.',
          },
      quests: [
        {
          id: generateId('quest'),
          title: 'Jejak di Benua Vilia',
          type: 'main',
          description:
            'Kumpulkan rombongan, buat lembar karakter, dan selidiki bisikan anomali di perbatasan.',
          status: 'active',
          rewardSummary: '150 XP • Relik Perintis',
          objectives: [
            { id: 'obj_1', description: 'Buat karakter ASTRA & tempatkan token di peta', completed: false },
            { id: 'obj_2', description: 'Lakukan Skill Check pertama di hadapan GM', completed: false },
          ],
          updatedAt: now,
        },
      ],
      map: {
        id: generateId('map'),
        name: useVilia ? `Peta ${baseWorld.worldName}` : 'Peta Grid Taktis',
        imageUrl: useVilia ? catalog.defaultMapUrl || ASTRA_DEFAULT_VILIA_MAP_URL : '',
        width: 1200,
        height: 800,
        movementMode: 'grid',
        gridType: 'square',
        gridCols: 20,
        gridRows: 12,
        fogCells: [],
        tokens: [],
      },
      combat: {
        phase: 'IDLE',
        round: 0,
        activeIndex: 0,
        participants: [],
        startedAt: null,
      },
      feed: [
        {
          id: generateId('log'),
          kind: 'system',
          actorId: input.ownerId,
          actorName: input.ownerName.trim() || 'Game Master',
          content: `Kronik "${input.title.trim() || 'Kronik Baru ASTRA'}" resmi dibuka. Kode Undangan: ${inviteCode}.`,
          visibility: 'public',
          timestamp: now,
        },
      ],
      rollHistory: [],
      gmNotes: '',
      checkpoints: [],
      createdAt: now,
      updatedAt: now,
    };

    store.campaigns[id] = campaign;
    writeStore(store);
    return campaign;
  }

  joinCampaignByInvite(input: {
    inviteCode: string;
    playerId: string;
    playerName: string;
    asSpectator?: boolean;
  }): { ok: true; campaign: AstraCampaign } | { ok: false; error: string } {
    const store = readStore();
    const code = input.inviteCode.trim().toUpperCase();
    const campaign = Object.values(store.campaigns).find((c) => c.inviteCode === code);
    if (!campaign) {
      return { ok: false, error: 'Kode undangan campaign ASTRA tidak ditemukan.' };
    }

    const existing = campaign.members.find((m) => m.playerId === input.playerId);
    const now = Date.now();
    if (existing) {
      if (input.playerName.trim()) {
        existing.name = input.playerName.trim();
      }
    } else {
      campaign.members.push({
        playerId: input.playerId,
        name: input.playerName.trim() || 'Petualang',
        role: input.asSpectator ? 'spectator' : 'player',
        online: false,
        joinedAt: now,
      });
      campaign.feed.push({
        id: generateId('log'),
        kind: 'system',
        actorId: input.playerId,
        actorName: input.playerName.trim() || 'Petualang',
        content: `${input.playerName.trim() || 'Petualang'} bergabung ke campaign.`,
        visibility: 'public',
        timestamp: now,
      });
    }

    campaign.updatedAt = now;
    writeStore(store);
    return { ok: true, campaign };
  }

  mutateCampaign(
    campaignId: string,
    mutator: (campaign: AstraCampaign) => void | { error: string }
  ): { ok: true; campaign: AstraCampaign } | { ok: false; error: string } {
    const store = readStore();
    const campaign = store.campaigns[campaignId];
    if (!campaign) {
      return { ok: false, error: 'Campaign tidak ditemukan.' };
    }
    const result = mutator(campaign);
    if (result && 'error' in result && result.error) {
      return { ok: false, error: result.error };
    }
    campaign.updatedAt = Date.now();
    if (campaign.feed.length > 240) {
      campaign.feed = campaign.feed.slice(-240);
    }
    if (campaign.rollHistory.length > 150) {
      campaign.rollHistory = campaign.rollHistory.slice(-150);
    }
    writeStore(store);
    return { ok: true, campaign };
  }

  deleteCampaign(campaignId: string, actorId: string): { ok: boolean; error?: string } {
    const store = readStore();
    const campaign = store.campaigns[campaignId];
    if (!campaign) {
      return { ok: false, error: 'Campaign tidak ditemukan.' };
    }
    if (campaign.ownerId !== actorId) {
      return { ok: false, error: 'Hanya pemilik campaign yang dapat menghapusnya.' };
    }
    delete store.campaigns[campaignId];
    writeStore(store);
    return { ok: true };
  }

  listAllCampaignsForAdmin(): AstraCampaignSummary[] {
    const store = readStore();
    return Object.values(store.campaigns)
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .map((c) => ({
        id: c.id,
        title: c.title,
        description: c.description,
        inviteCode: c.inviteCode,
        mode: c.mode,
        viewerRole: 'owner',
        memberCount: c.members.length,
        characterCount: c.characters.length,
        combatActive: c.combat.phase === 'ACTIVE',
        rulesetName: c.ruleset.name,
        updatedAt: c.updatedAt,
      }));
  }

  adminDeleteCampaign(campaignId: string): boolean {
    const store = readStore();
    if (!store.campaigns[campaignId]) return false;
    delete store.campaigns[campaignId];
    writeStore(store);
    return true;
  }

  saveCheckpoint(
    campaignId: string,
    label: string,
    actorId: string,
    actorName: string
  ): { ok: true; campaign: AstraCampaign; checkpoint: AstraCheckpoint } | { ok: false; error: string } {
    let createdCheckpoint: AstraCheckpoint | null = null;
    const res = this.mutateCampaign(campaignId, (campaign) => {
      const member = campaign.members.find((m) => m.playerId === actorId);
      const role: AstraCampaignRole =
        member?.role ?? (campaign.ownerId === actorId ? 'owner' : 'player');
      if (!isGmRole(role)) {
        return { error: 'Hanya GM yang dapat menyimpan checkpoint campaign.' };
      }
      const now = Date.now();
      const cp: AstraCheckpoint = {
        id: generateId('cp'),
        label: label.trim() || `Checkpoint ${new Date(now).toLocaleTimeString('id-ID')}`,
        createdBy: actorName,
        createdAt: now,
        characters: structuredClone(campaign.characters),
        world: structuredClone(campaign.world),
        quests: structuredClone(campaign.quests),
        map: structuredClone(campaign.map),
        combat: structuredClone(campaign.combat),
        ruleset: structuredClone(campaign.ruleset),
      };
      campaign.checkpoints.push(cp);
      if (campaign.checkpoints.length > 12) {
        campaign.checkpoints = campaign.checkpoints.slice(-12);
      }
      campaign.feed.push({
        id: generateId('log'),
        kind: 'system',
        actorId,
        actorName,
        content: `Checkpoint disimpan: "${cp.label}".`,
        visibility: 'public',
        timestamp: now,
      });
      createdCheckpoint = cp;
    });

    if (!res.ok || !createdCheckpoint) {
      return { ok: false, error: !res.ok ? res.error : 'Gagal menyimpan checkpoint.' };
    }
    return { ok: true, campaign: res.campaign, checkpoint: createdCheckpoint };
  }

  restoreCheckpoint(
    campaignId: string,
    checkpointId: string,
    actorId: string,
    actorName: string
  ): { ok: true; campaign: AstraCampaign } | { ok: false; error: string } {
    return this.mutateCampaign(campaignId, (campaign) => {
      const member = campaign.members.find((m) => m.playerId === actorId);
      const role: AstraCampaignRole =
        member?.role ?? (campaign.ownerId === actorId ? 'owner' : 'player');
      if (!isGmRole(role)) {
        return { error: 'Hanya GM yang dapat memulihkan checkpoint campaign.' };
      }
      const cp = campaign.checkpoints.find((item) => item.id === checkpointId);
      if (!cp) {
        return { error: 'Checkpoint tidak ditemukan.' };
      }
      campaign.characters = structuredClone(cp.characters);
      campaign.world = structuredClone(cp.world);
      campaign.quests = structuredClone(cp.quests);
      campaign.map = structuredClone(cp.map);
      campaign.combat = structuredClone(cp.combat);
      campaign.ruleset = structuredClone(cp.ruleset);
      campaign.feed.push({
        id: generateId('log'),
        kind: 'gm_announcement',
        actorId,
        actorName,
        content: `Campaign dipulihkan ke checkpoint "${cp.label}".`,
        visibility: 'public',
        timestamp: Date.now(),
      });
    });
  }
}

export const astraStore = new AstraStore();
