import crypto from 'node:crypto';
import colyseusPkg, { type Client } from 'colyseus';
import {
  ASTRA_CREATURE_TEMPLATES,
  ASTRA_RULESET_PRESETS,
  ASTRA_SKILLS,
  ASTRA_STATUS_EFFECTS,
  buildAttributeVariables,
  buildDefaultDeckForClass,
  calculateDamage,
  calculateDerivedStats,
  createCharacterFromDraft,
  generateEnemyIntent,
  resolveDeathSave,
  resolveDiceRoll,
  resolveInitiative,
  resolveSkillCheck,
  validateRuleset,
  validateTokenMovement,
  type AstraAttributeKey,
  type AstraBattleCardInstance,
  type AstraBattleEffectPopup,
  type AstraCampaign,
  type AstraCampaignRole,
  type AstraCharacter,
  type AstraCharacterDraft,
  type AstraCombatActionType,
  type AstraCombatParticipant,
  type AstraContentCatalog,
  type AstraGridType,
  type AstraMovementMode,
  type AstraQuest,
  type AstraRollMode,
  type AstraRollVisibility,
  type AstraRuleset,
  type AstraToken,
  type AstraTokenVisibility,
  type AstraWorldState,
  type RandomIntFn,
} from '@aetherboard/shared';
import { astraCatalogStore } from './AstraCatalogStore.js';
import { astraStore, isGmRole, toClientCampaignState } from './AstraStore.js';

const { Room } = colyseusPkg;

const serverCryptoRng: RandomIntFn = (min: number, max: number): number => {
  if (max <= min) return min;
  return crypto.randomInt(min, max + 1);
};

interface AstraClientMeta {
  sessionId: string;
  playerId: string;
  playerName: string;
}

function nextId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
}

function shuffleInstances(list: AstraBattleCardInstance[]): AstraBattleCardInstance[] {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

function drawHeroCards(part: AstraCombatParticipant, count: number): void {
  part.drawPile ??= [];
  part.hand ??= [];
  part.discardPile ??= [];
  for (let i = 0; i < count; i++) {
    if (part.hand.length >= 10) break;
    if (part.drawPile.length === 0) {
      if (part.discardPile.length === 0) break;
      part.drawPile = shuffleInstances(part.discardPile);
      part.discardPile = [];
    }
    const nextCard = part.drawPile.pop();
    if (nextCard) part.hand.push(nextCard);
  }
}

function buildHeroDeckInstances(
  char: AstraCharacter | undefined,
  catalog: AstraContentCatalog
): AstraBattleCardInstance[] {
  const cardIds =
    char?.battleDeckIds && char.battleDeckIds.length >= 6
      ? char.battleDeckIds
      : buildDefaultDeckForClass(char?.classId ?? 'warrior', catalog.battleCards);
  return shuffleInstances(
    cardIds.map((cardId) => ({
      uid: nextId('card'),
      cardId,
    }))
  );
}

function pushPopup(
  campaign: AstraCampaign,
  targetTokenId: string,
  text: string,
  kind: AstraBattleEffectPopup['kind']
): void {
  campaign.combat.lastEffects ??= [];
  campaign.combat.lastEffects.push({
    id: nextId('fx'),
    targetTokenId,
    text,
    kind,
    timestamp: Date.now(),
  });
  if (campaign.combat.lastEffects.length > 16) {
    campaign.combat.lastEffects = campaign.combat.lastEffects.slice(-16);
  }
}

export class AstraRoom extends Room {
  private campaignId = '';
  private clientMetas = new Map<string, AstraClientMeta>();

  override onCreate(options: { campaignId?: string }): void {
    this.campaignId = String(options?.campaignId ?? '').trim();
    this.autoDispose = true;
    this.maxClients = 32;
    this.registerMessageHandlers();
  }

  override onJoin(
    client: Client,
    options: { campaignId?: string; playerId?: string; playerName?: string }
  ): void {
    if (!this.campaignId && options?.campaignId) {
      this.campaignId = String(options.campaignId).trim();
    }
    const playerId = String(options?.playerId ?? client.sessionId).trim();
    const playerName = String(options?.playerName ?? 'Petualang').trim() || 'Petualang';

    this.clientMetas.set(client.sessionId, {
      sessionId: client.sessionId,
      playerId,
      playerName,
    });

    astraStore.mutateCampaign(this.campaignId, (campaign) => {
      const existing = campaign.members.find((m) => m.playerId === playerId);
      if (existing) {
        existing.online = true;
        existing.name = playerName;
      } else {
        campaign.members.push({
          playerId,
          name: playerName,
          role: 'player',
          online: true,
          joinedAt: Date.now(),
        });
      }
    });

    this.broadcastSanitizedState();
  }

  override onLeave(client: Client): void {
    const meta = this.clientMetas.get(client.sessionId);
    this.clientMetas.delete(client.sessionId);
    if (!meta) return;

    const stillConnected = Array.from(this.clientMetas.values()).some(
      (m) => m.playerId === meta.playerId
    );
    if (!stillConnected) {
      astraStore.mutateCampaign(this.campaignId, (campaign) => {
        const member = campaign.members.find((m) => m.playerId === meta.playerId);
        if (member) member.online = false;
      });
      this.broadcastSanitizedState();
    }
  }

  private getViewerRole(campaign: AstraCampaign, playerId: string): AstraCampaignRole {
    const member = campaign.members.find((m) => m.playerId === playerId);
    return member?.role ?? (campaign.ownerId === playerId ? 'owner' : 'spectator');
  }

  private sendActionError(client: Client, error: string): void {
    client.send('astra:error', { error });
  }

  private broadcastSanitizedState(): void {
    const campaign = astraStore.getCampaign(this.campaignId);
    if (!campaign) return;
    for (const client of this.clients) {
      const meta = this.clientMetas.get(client.sessionId);
      const viewerId = meta?.playerId ?? '';
      client.send('astra:state', toClientCampaignState(campaign, viewerId));
    }
  }

  private withCampaignMutation(
    client: Client,
    handler: (
      campaign: AstraCampaign,
      meta: AstraClientMeta,
      role: AstraCampaignRole
    ) => void | { error: string }
  ): void {
    const meta = this.clientMetas.get(client.sessionId);
    if (!meta) {
      this.sendActionError(client, 'Sesi pengguna tidak dikenali.');
      return;
    }
    const res = astraStore.mutateCampaign(this.campaignId, (campaign) => {
      const role = this.getViewerRole(campaign, meta.playerId);
      return handler(campaign, meta, role);
    });
    if (!res.ok) {
      this.sendActionError(client, res.error);
      return;
    }
    this.broadcastSanitizedState();
  }

  private registerMessageHandlers(): void {
    this.onMessage('astra:create_character', (client, payload: AstraCharacterDraft) => {
      this.withCampaignMutation(client, (campaign, meta, role) => {
        if (role === 'spectator') {
          return { error: 'Spectator tidak dapat membuat karakter.' };
        }
        const catalog = astraCatalogStore.getCatalog();
        const created = createCharacterFromDraft(
          payload,
          meta.playerId,
          meta.playerName,
          campaign.ruleset,
          nextId('char'),
          Date.now(),
          catalog
        );
        if (!created.ok) {
          return { error: created.error };
        }
        campaign.characters.push(created.character);
        campaign.feed.push({
          id: nextId('log'),
          kind: 'system',
          actorId: meta.playerId,
          actorName: meta.playerName,
          content: `${meta.playerName} menciptakan karakter baru: ${created.character.name} (${created.character.raceId} / ${created.character.classId}).`,
          visibility: 'public',
          timestamp: Date.now(),
        });
      });
    });

    this.onMessage('astra:delete_character', (client, payload: { characterId: string }) => {
      this.withCampaignMutation(client, (campaign, meta, role) => {
        const idx = campaign.characters.findIndex((c) => c.id === payload?.characterId);
        if (idx === -1) return { error: 'Karakter tidak ditemukan.' };
        const char = campaign.characters[idx];
        if (!isGmRole(role) && char.ownerId !== meta.playerId) {
          return { error: 'Anda tidak berhak menghapus karakter ini.' };
        }
        campaign.characters.splice(idx, 1);
        campaign.map.tokens = campaign.map.tokens.filter((t) => t.characterId !== char.id);
      });
    });

    this.onMessage(
      'astra:roll_dice',
      (
        client,
        payload: {
          formula: string;
          characterId?: string;
          dc?: number;
          label?: string;
          visibility?: AstraRollVisibility;
        }
      ) => {
        this.withCampaignMutation(client, (campaign, meta, role) => {
          const char = payload?.characterId
            ? campaign.characters.find((c) => c.id === payload.characterId)
            : undefined;
          const vars = char
            ? buildAttributeVariables(char.attributes, char.level)
            : {};
          const vis: AstraRollVisibility =
            payload?.visibility === 'gm_only' && isGmRole(role) ? 'gm_only' : 'public';

          let record;
          try {
            record = resolveDiceRoll(
              {
                rollId: nextId('roll'),
                campaignId: campaign.id,
                characterId: char?.id,
                actorId: meta.playerId,
                actorName: char?.name ?? meta.playerName,
                formula: String(payload?.formula ?? '1d20'),
                variables: vars,
                dc: typeof payload?.dc === 'number' ? payload.dc : undefined,
                label: payload?.label,
                visibility: vis,
                rulesetVersion: campaign.ruleset.version,
              },
              serverCryptoRng
            );
          } catch (err) {
            return { error: err instanceof Error ? err.message : 'Formula dadu tidak valid.' };
          }

          campaign.rollHistory.push(record);
          campaign.feed.push({
            id: nextId('log'),
            kind: 'dice_roll',
            actorId: meta.playerId,
            actorName: char?.name ?? meta.playerName,
            content: record.label
              ? `${record.label}: ${record.formula} = ${record.total}`
              : `Melempar ${record.formula} -> Total ${record.total}`,
            roll: record,
            visibility: vis,
            timestamp: record.timestamp,
          });
        });
      }
    );

    this.onMessage(
      'astra:skill_check',
      (
        client,
        payload: {
          characterId: string;
          attribute: AstraAttributeKey;
          skillId: string;
          dc: number;
          modifier?: number;
          rollMode?: AstraRollMode;
          visibility?: AstraRollVisibility;
        }
      ) => {
        this.withCampaignMutation(client, (campaign, meta, role) => {
          const char = campaign.characters.find((c) => c.id === payload?.characterId);
          if (!char) return { error: 'Pilih karakter untuk melakukan Skill Check.' };
          if (!isGmRole(role) && char.ownerId !== meta.playerId) {
            return { error: 'Anda tidak mengendalikan karakter ini.' };
          }
          const catalog = astraCatalogStore.getCatalog();
          const skillDef =
            catalog.skills.find((s) => s.id === payload.skillId) ??
            ASTRA_SKILLS.find((s) => s.id === payload.skillId);
          if (!skillDef) return { error: 'Skill tidak dikenali.' };

          const attrKey = payload.attribute || skillDef.primaryAttribute;
          const attrRank = char.attributes[attrKey] ?? 0;
          const skillRank = char.skills[skillDef.id] ?? 'untrained';
          const dc = Math.max(1, Math.min(60, Math.round(Number(payload.dc) || 15)));
          const modifier = Math.max(-20, Math.min(20, Math.round(Number(payload.modifier) || 0)));
          const rollMode: AstraRollMode =
            payload.rollMode === 'advantage' || payload.rollMode === 'disadvantage'
              ? payload.rollMode
              : 'normal';
          const vis: AstraRollVisibility =
            payload.visibility === 'gm_only' && isGmRole(role) ? 'gm_only' : 'public';

          const checkResult = resolveSkillCheck(
            {
              rollId: nextId('check'),
              campaignId: campaign.id,
              characterId: char.id,
              actorId: meta.playerId,
              actorName: char.name,
              attribute: attrKey,
              attributeRank: attrRank,
              skillId: skillDef.id,
              skillName: skillDef.name,
              skillRank,
              dc,
              modifier,
              rollMode,
              visibility: vis,
              rulesetVersion: campaign.ruleset.version,
            },
            serverCryptoRng
          );

          campaign.rollHistory.push(checkResult.record);
          campaign.feed.push({
            id: nextId('log'),
            kind: 'dice_roll',
            actorId: meta.playerId,
            actorName: char.name,
            content: `${char.name} menguji ${skillDef.name} (${attrKey}) vs DC ${dc} -> ${checkResult.total} (${checkResult.outcome.replace('_', ' ').toUpperCase()})`,
            roll: checkResult.record,
            skillCheck: checkResult,
            visibility: vis,
            timestamp: checkResult.record.timestamp,
          });
        });
      }
    );

    this.onMessage(
      'astra:spawn_token',
      (
        client,
        payload: {
          characterId?: string;
          templateId?: string;
          x?: number;
          y?: number;
          visibility?: AstraTokenVisibility;
        }
      ) => {
        this.withCampaignMutation(client, (campaign, meta, role) => {
          const gm = isGmRole(role);
          const defaultX = campaign.map.movementMode === 'grid' ? 3 : 20;
          const defaultY = campaign.map.movementMode === 'grid' ? 3 : 30;

          if (payload?.characterId) {
            const char = campaign.characters.find((c) => c.id === payload.characterId);
            if (!char) return { error: 'Karakter tidak ditemukan.' };
            if (!gm && char.ownerId !== meta.playerId) {
              return { error: 'Hanya pemilik atau GM yang dapat menempatkan token karakter ini.' };
            }
            const existing = campaign.map.tokens.find((t) => t.characterId === char.id);
            if (existing) {
              return { error: `Token ${char.name} sudah ada di peta.` };
            }
            const weapon = char.inventory.find((i) => i.equipped && i.damageFormula);
            const token: AstraToken = {
              id: nextId('tok'),
              kind: 'character',
              characterId: char.id,
              ownerId: char.ownerId,
              name: char.name,
              color: char.portraitColor,
              portraitUrl: char.portraitUrl,
              title: char.background,
              species: char.raceId,
              x: payload.x ?? defaultX,
              y: payload.y ?? defaultY,
              hp: char.hp,
              maxHp: char.derived.maxHp,
              armorRating: char.derived.armorRating,
              movementSpeed: char.derived.movementSpeed,
              agiModifier: char.attributes.AGI,
              attackFormula: weapon?.damageFormula ?? '1d6+STR',
              visibility: 'public',
              conditions: [...char.conditions],
            };
            campaign.map.tokens.push(token);
            return;
          }

          if (!gm) {
            return { error: 'Hanya GM yang dapat memunculkan NPC atau Creature di peta.' };
          }
          const catalog = astraCatalogStore.getCatalog();
          const tpl =
            catalog.creatures.find((t) => t.id === payload?.templateId) ??
            ASTRA_CREATURE_TEMPLATES.find((t) => t.id === payload?.templateId);
          if (!tpl) return { error: 'Template makhluk tidak ditemukan.' };

          const token: AstraToken = {
            id: nextId('tok'),
            kind: 'creature',
            templateId: tpl.id,
            ownerId: campaign.ownerId,
            name: tpl.name,
            color: tpl.color,
            portraitUrl: tpl.artUrl ?? '',
            title: tpl.title,
            species: tpl.species,
            x: payload.x ?? Math.min(campaign.map.gridCols - 2, 10),
            y: payload.y ?? 5,
            hp: tpl.maxHp,
            maxHp: tpl.maxHp,
            armorRating: tpl.armorRating,
            movementSpeed: tpl.movementSpeed,
            agiModifier: tpl.agiModifier,
            attackFormula: tpl.attackFormula,
            visibility: payload.visibility ?? 'public',
            conditions: [],
          };
          campaign.map.tokens.push(token);
        });
      }
    );

    this.onMessage(
      'astra:move_token',
      (client, payload: { tokenId: string; x: number; y: number }) => {
        this.withCampaignMutation(client, (campaign, meta, role) => {
          const gm = isGmRole(role);
          const token = campaign.map.tokens.find((t) => t.id === payload?.tokenId);
          if (!token) return { error: 'Token tidak ditemukan di peta.' };
          if (!gm && token.ownerId !== meta.playerId) {
            return { error: 'Anda tidak berhak memindahkan token ini.' };
          }
          const combatActive = campaign.combat.phase === 'ACTIVE';
          const check = validateTokenMovement(
            campaign.map,
            token,
            payload.x,
            payload.y,
            gm,
            combatActive
          );
          if (!check.ok) {
            return { error: check.error ?? 'Gerakan token tidak valid.' };
          }
          token.x = check.snappedX;
          token.y = check.snappedY;
        });
      }
    );

    this.onMessage(
      'astra:remove_token',
      (client, payload: { tokenId: string }) => {
        this.withCampaignMutation(client, (campaign, meta, role) => {
          const idx = campaign.map.tokens.findIndex((t) => t.id === payload?.tokenId);
          if (idx === -1) return { error: 'Token tidak ditemukan.' };
          const token = campaign.map.tokens[idx];
          if (!isGmRole(role) && token.ownerId !== meta.playerId) {
            return { error: 'Hanya pemilik atau GM yang dapat menghapus token.' };
          }
          campaign.map.tokens.splice(idx, 1);
          campaign.combat.participants = campaign.combat.participants.filter(
            (p) => p.tokenId !== token.id
          );
        });
      }
    );

    this.onMessage(
      'astra:toggle_token_visibility',
      (client, payload: { tokenId: string; visibility: AstraTokenVisibility }) => {
        this.withCampaignMutation(client, (_campaign, _meta, role) => {
          if (!isGmRole(role)) return { error: 'Hanya GM yang dapat mengatur visibilitas token.' };
          const token = _campaign.map.tokens.find((t) => t.id === payload?.tokenId);
          if (!token) return { error: 'Token tidak ditemukan.' };
          token.visibility = payload.visibility;
        });
      }
    );

    this.onMessage(
      'astra:update_map',
      (
        client,
        payload: {
          name?: string;
          imageUrl?: string;
          movementMode?: AstraMovementMode;
          gridType?: AstraGridType;
          gridCols?: number;
          gridRows?: number;
        }
      ) => {
        this.withCampaignMutation(client, (campaign, _meta, role) => {
          if (!isGmRole(role)) {
            return { error: 'Hanya GM yang dapat mengubah konfigurasi peta.' };
          }
          if (payload.name !== undefined) campaign.map.name = payload.name.trim() || campaign.map.name;
          if (payload.imageUrl !== undefined) campaign.map.imageUrl = payload.imageUrl;
          if (payload.movementMode === 'grid' || payload.movementMode === 'free') {
            campaign.map.movementMode = payload.movementMode;
          }
          if (payload.gridType === 'square' || payload.gridType === 'hex') {
            campaign.map.gridType = payload.gridType;
          }
          if (typeof payload.gridCols === 'number') {
            campaign.map.gridCols = Math.max(8, Math.min(40, Math.round(payload.gridCols)));
          }
          if (typeof payload.gridRows === 'number') {
            campaign.map.gridRows = Math.max(6, Math.min(30, Math.round(payload.gridRows)));
          }
        });
      }
    );

    this.onMessage('astra:toggle_fog', (client, payload: { cellKey: string; clearAll?: boolean }) => {
      this.withCampaignMutation(client, (campaign, _meta, role) => {
        if (!isGmRole(role)) {
          return { error: 'Hanya GM yang dapat mengatur Fog of War.' };
        }
        if (payload?.clearAll) {
          campaign.map.fogCells = [];
          return;
        }
        const key = String(payload?.cellKey ?? '').trim();
        if (!key) return;
        const idx = campaign.map.fogCells.indexOf(key);
        if (idx === -1) campaign.map.fogCells.push(key);
        else campaign.map.fogCells.splice(idx, 1);
      });
    });

    this.onMessage('astra:combat_start', (client, payload?: { battleBgUrl?: string }) => {
      this.withCampaignMutation(client, (campaign, meta, role) => {
        if (!isGmRole(role) && campaign.mode !== 'solo') {
          return { error: 'Hanya GM yang dapat memulai pertempuran taktis.' };
        }
        const catalog = astraCatalogStore.getCatalog();
        const tokens = campaign.map.tokens;
        const heroTokens = tokens.filter((t) => t.kind === 'character' && t.hp > 0);
        const enemyTokens = tokens.filter((t) => t.kind !== 'character' && t.hp > 0);
        if (heroTokens.length === 0 || enemyTokens.length === 0) {
          return {
            error:
              'Perlu minimal 1 Hero dan 1 Musuh di peta (atau gunakan Luncurkan Pertempuran Cepat).',
          };
        }

        const ordered = [...heroTokens, ...enemyTokens];
        const participants: AstraCombatParticipant[] = ordered.map((tok) => {
          const isHero = tok.kind === 'character';
          const char = tok.characterId
            ? campaign.characters.find((c) => c.id === tok.characterId)
            : undefined;
          const init = resolveInitiative(tok.agiModifier, serverCryptoRng);
          const part: AstraCombatParticipant = {
            tokenId: tok.id,
            name: tok.name,
            kind: tok.kind,
            side: isHero ? 'hero' : 'enemy',
            characterId: tok.characterId,
            ownerId: tok.ownerId,
            portraitUrl: tok.portraitUrl,
            color: tok.color,
            hp: tok.hp,
            maxHp: tok.maxHp,
            armorRating: tok.armorRating,
            block: 0,
            energy: isHero ? 3 : 0,
            maxEnergy: isHero ? 3 : 0,
            drawPile: isHero ? buildHeroDeckInstances(char, catalog) : [],
            hand: [],
            discardPile: [],
            intent: isHero ? null : generateEnemyIntent(tok, 1, serverCryptoRng),
            conditions: [...tok.conditions],
            initiative: init.total,
            apRemaining: campaign.ruleset.actionPointsPerTurn,
            maxAp: campaign.ruleset.actionPointsPerTurn,
            movementUsedThisTurn: 0,
            defending: false,
            dodging: false,
            downed: tok.hp <= 0,
            dead: false,
            deathSaveSuccesses: 0,
            deathSaveFailures: 0,
          };
          if (isHero) {
            drawHeroCards(part, 5);
          }
          return part;
        });

        campaign.combat = {
          phase: 'ACTIVE',
          round: 1,
          activeIndex: 0,
          battleBgUrl: payload?.battleBgUrl || catalog.defaultBattleBgUrl || '',
          outcome: 'ongoing',
          lastEffects: [],
          participants,
          startedAt: Date.now(),
        };

        campaign.feed.push({
          id: nextId('log'),
          kind: 'combat',
          actorId: meta.playerId,
          actorName: meta.playerName,
          content: `Pertempuran Deckbuilder dimulai! ${heroTokens.length} Hero menghadapi ${enemyTokens.length} Musuh.`,
          visibility: 'public',
          timestamp: Date.now(),
        });
      });
    });

    this.onMessage(
      'astra:quick_encounter',
      (client, payload: { templateIds: string[]; battleBgUrl?: string }) => {
        this.withCampaignMutation(client, (campaign, meta, role) => {
          if (!isGmRole(role) && campaign.mode !== 'solo') {
            return { error: 'Hanya GM (atau mode Solo) yang dapat memicu pertempuran cepat.' };
          }
          if (campaign.characters.length === 0) {
            return { error: 'Buat minimal 1 karakter sebelum memulai pertempuran!' };
          }
          const catalog = astraCatalogStore.getCatalog();

          // Ensure all living player characters have tokens on the map
          campaign.characters.forEach((char, idx) => {
            if (char.hp <= 0) return;
            const exists = campaign.map.tokens.some((t) => t.characterId === char.id);
            if (!exists) {
              const weapon = char.inventory.find((i) => i.equipped && i.damageFormula);
              campaign.map.tokens.push({
                id: nextId('tok'),
                kind: 'character',
                characterId: char.id,
                ownerId: char.ownerId,
                name: char.name,
                color: char.portraitColor,
                portraitUrl: char.portraitUrl,
                title: char.background,
                species: char.raceId,
                x: 2,
                y: 2 + idx,
                hp: char.hp,
                maxHp: char.derived.maxHp,
                armorRating: char.derived.armorRating,
                movementSpeed: char.derived.movementSpeed,
                agiModifier: char.attributes.AGI,
                attackFormula: weapon?.damageFormula ?? '1d6+STR',
                visibility: 'public',
                conditions: [...char.conditions],
              });
            }
          });

          const templateIds = Array.isArray(payload?.templateIds)
            ? payload.templateIds.slice(0, 4)
            : [];
          if (templateIds.length === 0 && catalog.creatures[0]) {
            templateIds.push(catalog.creatures[0].id);
          }

          // Replace previous defeated enemy tokens, spawn new wave
          campaign.map.tokens = campaign.map.tokens.filter(
            (t) => t.kind === 'character' || t.hp > 0
          );
          templateIds.forEach((tplId, idx) => {
            const tpl =
              catalog.creatures.find((c) => c.id === tplId) ??
              ASTRA_CREATURE_TEMPLATES.find((c) => c.id === tplId);
            if (!tpl) return;
            campaign.map.tokens.push({
              id: nextId('tok'),
              kind: 'creature',
              templateId: tpl.id,
              ownerId: campaign.ownerId,
              name: tpl.name,
              color: tpl.color,
              portraitUrl: tpl.artUrl ?? '',
              title: tpl.title,
              species: tpl.species,
              x: Math.min(campaign.map.gridCols - 3, 12),
              y: 2 + idx * 2,
              hp: tpl.maxHp,
              maxHp: tpl.maxHp,
              armorRating: tpl.armorRating,
              movementSpeed: tpl.movementSpeed,
              agiModifier: tpl.agiModifier,
              attackFormula: tpl.attackFormula,
              visibility: 'public',
              conditions: [],
            });
          });

          const heroTokens = campaign.map.tokens.filter((t) => t.kind === 'character' && t.hp > 0);
          const enemyTokens = campaign.map.tokens.filter((t) => t.kind !== 'character' && t.hp > 0);
          if (heroTokens.length === 0 || enemyTokens.length === 0) {
            return { error: 'Gagal menyiapkan hero atau musuh untuk pertempuran.' };
          }

          const participants: AstraCombatParticipant[] = [...heroTokens, ...enemyTokens].map((tok) => {
            const isHero = tok.kind === 'character';
            const char = tok.characterId
              ? campaign.characters.find((c) => c.id === tok.characterId)
              : undefined;
            const part: AstraCombatParticipant = {
              tokenId: tok.id,
              name: tok.name,
              kind: tok.kind,
              side: isHero ? 'hero' : 'enemy',
              characterId: tok.characterId,
              ownerId: tok.ownerId,
              portraitUrl: tok.portraitUrl,
              color: tok.color,
              hp: tok.hp,
              maxHp: tok.maxHp,
              armorRating: tok.armorRating,
              block: 0,
              energy: isHero ? 3 : 0,
              maxEnergy: isHero ? 3 : 0,
              drawPile: isHero ? buildHeroDeckInstances(char, catalog) : [],
              hand: [],
              discardPile: [],
              intent: isHero ? null : generateEnemyIntent(tok, 1, serverCryptoRng),
              conditions: [...tok.conditions],
              initiative: resolveInitiative(tok.agiModifier, serverCryptoRng).total,
              apRemaining: campaign.ruleset.actionPointsPerTurn,
              maxAp: campaign.ruleset.actionPointsPerTurn,
              movementUsedThisTurn: 0,
              defending: false,
              dodging: false,
              downed: false,
              dead: false,
              deathSaveSuccesses: 0,
              deathSaveFailures: 0,
            };
            if (isHero) drawHeroCards(part, 5);
            return part;
          });

          campaign.combat = {
            phase: 'ACTIVE',
            round: 1,
            activeIndex: 0,
            battleBgUrl: payload?.battleBgUrl || catalog.defaultBattleBgUrl || '',
            outcome: 'ongoing',
            lastEffects: [],
            participants,
            startedAt: Date.now(),
          };

          campaign.feed.push({
            id: nextId('log'),
            kind: 'combat',
            actorId: meta.playerId,
            actorName: meta.playerName,
            content: `Pertempuran Deckbuilder dimulai melawan ${enemyTokens.map((e) => e.name).join(', ')}!`,
            visibility: 'public',
            timestamp: Date.now(),
          });
        });
      }
    );

    this.onMessage(
      'astra:update_character_deck',
      (client, payload: { characterId: string; battleDeckIds: string[] }) => {
        this.withCampaignMutation(client, (campaign, meta, role) => {
          if (campaign.combat.phase === 'ACTIVE') {
            return { error: 'Tidak dapat mengubah deck saat pertempuran berlangsung.' };
          }
          const char = campaign.characters.find((c) => c.id === payload?.characterId);
          if (!char) return { error: 'Karakter tidak ditemukan.' };
          if (!isGmRole(role) && char.ownerId !== meta.playerId) {
            return { error: 'Anda tidak berhak mengatur deck karakter ini.' };
          }
          const catalog = astraCatalogStore.getCatalog();
          const validIds = new Set(catalog.battleCards.map((c) => c.id));
          const cleaned = (Array.isArray(payload?.battleDeckIds) ? payload.battleDeckIds : []).filter((id) =>
            validIds.has(id)
          );
          if (cleaned.length < 6 || cleaned.length > 18) {
            return { error: 'Deck pertempuran harus berisi antara 6 sampai 18 kartu.' };
          }
          char.battleDeckIds = cleaned;
          char.updatedAt = Date.now();
        });
      }
    );

    this.onMessage(
      'astra:play_battle_card',
      (
        client,
        payload: { participantTokenId: string; cardUid: string; targetTokenId?: string }
      ) => {
        this.withCampaignMutation(client, (campaign, meta, role) => {
          if (campaign.combat.phase !== 'ACTIVE' || campaign.combat.outcome === 'victory' || campaign.combat.outcome === 'defeat') {
            return { error: 'Pertempuran sudah selesai atau belum dimulai.' };
          }
          const gm = isGmRole(role);
          const actorPart = campaign.combat.participants.find(
            (p) => p.tokenId === payload?.participantTokenId
          );
          if (!actorPart || actorPart.side !== 'hero') {
            return { error: 'Hanya kartu Hero yang dapat dimainkan.' };
          }
          if (!gm && actorPart.ownerId !== meta.playerId) {
            return { error: `Anda tidak mengendalikan ${actorPart.name}.` };
          }
          if (actorPart.downed || (actorPart.hp ?? 0) <= 0) {
            return { error: `${actorPart.name} sedang tumbang dan tidak bisa memainkan kartu.` };
          }
          const hand = actorPart.hand ?? [];
          const cardIdx = hand.findIndex((c) => c.uid === payload?.cardUid);
          if (cardIdx === -1) {
            return { error: 'Kartu tidak ada di tangan Anda.' };
          }
          const cardInst = hand[cardIdx];
          const catalog = astraCatalogStore.getCatalog();
          const cardDef = catalog.battleCards.find((c) => c.id === cardInst.cardId);
          if (!cardDef) return { error: 'Definisi kartu tidak ditemukan.' };

          const energy = actorPart.energy ?? 0;
          if (energy < cardDef.energyCost) {
            return { error: `Energy tidak cukup (butuh ${cardDef.energyCost} Energy).` };
          }

          const actorChar = actorPart.characterId
            ? campaign.characters.find((c) => c.id === actorPart.characterId)
            : undefined;
          const vars = actorChar
            ? buildAttributeVariables(actorChar.attributes, actorChar.level)
            : { STR: 2, AGI: 2, VIT: 2, INT: 2, WIS: 2, CHA: 2, LCK: 2, LEVEL: 1 };

          const livingEnemies = campaign.combat.participants.filter(
            (p) => p.side === 'enemy' && (p.hp ?? 0) > 0
          );
          const livingHeroes = campaign.combat.participants.filter(
            (p) => p.side === 'hero' && (p.hp ?? 0) > 0
          );

          let enemyTargets: AstraCombatParticipant[] = [];
          if (cardDef.target === 'single_enemy') {
            const picked =
              livingEnemies.find((e) => e.tokenId === payload.targetTokenId) ??
              livingEnemies[0];
            if (!picked) return { error: 'Tidak ada musuh tersisa.' };
            enemyTargets = [picked];
          } else if (cardDef.target === 'all_enemies') {
            enemyTargets = livingEnemies;
          }

          let allyTargets: AstraCombatParticipant[] = [];
          if (cardDef.target === 'self') allyTargets = [actorPart];
          else if (cardDef.target === 'single_ally') {
            const picked =
              livingHeroes.find((h) => h.tokenId === payload.targetTokenId) ?? actorPart;
            allyTargets = [picked];
          } else if (cardDef.target === 'all_allies') {
            allyTargets = livingHeroes;
          }

          // Deduct energy & discard played card
          actorPart.energy = energy - cardDef.energyCost;
          hand.splice(cardIdx, 1);
          actorPart.discardPile ??= [];
          actorPart.discardPile.push(cardInst);

          const logBits: string[] = [];

          // 1. Block
          if (cardDef.blockFormula) {
            const blkRoll = resolveDiceRoll(
              {
                rollId: nextId('blk'),
                campaignId: campaign.id,
                actorId: meta.playerId,
                actorName: actorPart.name,
                formula: cardDef.blockFormula,
                variables: vars,
                rulesetVersion: campaign.ruleset.version,
              },
              serverCryptoRng
            );
            const blkAmt = Math.max(1, blkRoll.total);
            const recipients = allyTargets.length > 0 ? allyTargets : [actorPart];
            for (const r of recipients) {
              r.block = (r.block ?? 0) + blkAmt;
              pushPopup(campaign, r.tokenId, `+${blkAmt} Block`, 'block');
            }
            logBits.push(`+${blkAmt} Block`);
          }

          // 2. Heal
          if (cardDef.healFormula) {
            const healRoll = resolveDiceRoll(
              {
                rollId: nextId('hl'),
                campaignId: campaign.id,
                actorId: meta.playerId,
                actorName: actorPart.name,
                formula: cardDef.healFormula,
                variables: vars,
                rulesetVersion: campaign.ruleset.version,
              },
              serverCryptoRng
            );
            const healAmt = Math.max(1, healRoll.total);
            const recipients = allyTargets.length > 0 ? allyTargets : [actorPart];
            for (const r of recipients) {
              const cur = r.hp ?? 0;
              const mx = r.maxHp ?? 20;
              r.hp = Math.min(mx, cur + healAmt);
              r.downed = false;
              const tok = campaign.map.tokens.find((t) => t.id === r.tokenId);
              if (tok) tok.hp = r.hp;
              if (r.characterId) {
                const ch = campaign.characters.find((c) => c.id === r.characterId);
                if (ch) ch.hp = r.hp;
              }
              pushPopup(campaign, r.tokenId, `+${healAmt} HP`, 'heal');
            }
            logBits.push(`+${healAmt} HP`);
          }

          // 3. Damage
          if (cardDef.damageFormula && enemyTargets.length > 0) {
            for (const target of enemyTargets) {
              const dmg = calculateDamage(
                cardDef.damageFormula,
                vars,
                target.armorRating ?? 0,
                false,
                serverCryptoRng
              );
              let rem = dmg.finalDamage;
              const blk = target.block ?? 0;
              if (blk > 0) {
                const absorbed = Math.min(blk, rem);
                target.block = blk - absorbed;
                rem -= absorbed;
              }
              target.hp = Math.max(0, (target.hp ?? 0) - rem);
              if (target.hp <= 0) target.downed = true;
              const tok = campaign.map.tokens.find((t) => t.id === target.tokenId);
              if (tok) tok.hp = target.hp;
              pushPopup(campaign, target.tokenId, `-${dmg.finalDamage}`, 'damage');

              if (cardDef.applyStatus) {
                const sDef = catalog.statusEffects.find((s) => s.id === cardDef.applyStatus);
                if (sDef) {
                  target.conditions ??= [];
                  target.conditions.push({
                    id: sDef.id,
                    remainingRounds: sDef.defaultDuration,
                    source: cardDef.name,
                  });
                  if (tok) tok.conditions = [...target.conditions];
                  pushPopup(campaign, target.tokenId, sDef.name, 'status');
                }
              }
              logBits.push(`${dmg.finalDamage} dmg ke ${target.name}`);
            }
          }

          // 4. Ally Status
          if (cardDef.applyStatus && enemyTargets.length === 0 && allyTargets.length > 0) {
            const sDef = catalog.statusEffects.find((s) => s.id === cardDef.applyStatus);
            if (sDef) {
              for (const r of allyTargets) {
                r.conditions ??= [];
                r.conditions.push({
                  id: sDef.id,
                  remainingRounds: sDef.defaultDuration,
                  source: cardDef.name,
                });
                pushPopup(campaign, r.tokenId, sDef.name, 'status');
              }
              logBits.push(sDef.name);
            }
          }

          // 5. Gain Energy & Draw Cards
          if (cardDef.gainEnergy && cardDef.gainEnergy > 0) {
            actorPart.energy = (actorPart.energy ?? 0) + cardDef.gainEnergy;
            logBits.push(`+${cardDef.gainEnergy} Energy`);
          }
          if (cardDef.drawCards && cardDef.drawCards > 0) {
            drawHeroCards(actorPart, cardDef.drawCards);
            logBits.push(`Tarik ${cardDef.drawCards} kartu`);
          }

          campaign.feed.push({
            id: nextId('log'),
            kind: 'combat',
            actorId: meta.playerId,
            actorName: actorPart.name,
            content: `${actorPart.name} memainkan [${cardDef.name}] (${logBits.join(' • ') || cardDef.description}).`,
            visibility: 'public',
            timestamp: Date.now(),
          });

          // Check automatic Victory
          const anyEnemyAlive = campaign.combat.participants.some(
            (p) => p.side === 'enemy' && (p.hp ?? 0) > 0
          );
          if (!anyEnemyAlive) {
            campaign.combat.outcome = 'victory';
            const xpReward = livingEnemies.length * 50;
            for (const h of campaign.combat.participants.filter((p) => p.side === 'hero' && p.characterId)) {
              const ch = campaign.characters.find((c) => c.id === h.characterId);
              if (ch) ch.experience += xpReward;
            }
            campaign.feed.push({
              id: nextId('log'),
              kind: 'gm_announcement',
              actorId: meta.playerId,
              actorName: 'ASTRA Combat',
              content: `KEMENANGAN! Seluruh musuh telah ditumbangkan! (+${xpReward} XP)`,
              visibility: 'public',
              timestamp: Date.now(),
            });
          }
        });
      }
    );

    this.onMessage(
      'astra:combat_action',
      (
        client,
        payload: {
          action: AstraCombatActionType;
          targetTokenId?: string;
          spellId?: string;
          statusId?: string;
          customFormula?: string;
        }
      ) => {
        this.withCampaignMutation(client, (campaign, meta, role) => {
          if (campaign.combat.phase !== 'ACTIVE') {
            return { error: 'Tidak ada pertempuran aktif saat ini.' };
          }
          const actorPart = campaign.combat.participants[campaign.combat.activeIndex];
          if (!actorPart) return { error: 'Peserta giliran aktif tidak ditemukan.' };
          const gm = isGmRole(role);
          if (!gm && actorPart.ownerId !== meta.playerId) {
            return { error: `Sekarang giliran ${actorPart.name}.` };
          }
          if (actorPart.downed || actorPart.dead) {
            return { error: `${actorPart.name} sedang Downed/Dead — lakukan Death Save atau akhiri giliran.` };
          }

          const actorToken = campaign.map.tokens.find((t) => t.id === actorPart.tokenId);
          if (!actorToken) return { error: 'Token penyerang tidak ada di peta.' };
          const actorChar = actorToken.characterId
            ? campaign.characters.find((c) => c.id === actorToken.characterId)
            : undefined;

          if (actorToken.conditions.some((c) => c.id === 'frozen' || c.id === 'stunned')) {
            return { error: `${actorPart.name} terkena status Frozen/Stunned dan tidak dapat beraksi.` };
          }

          const action = payload.action;
          const apCost = 1;
          if (actorPart.apRemaining < apCost) {
            return { error: 'Action Points (AP) habis untuk giliran ini.' };
          }

          if (action === 'defend') {
            actorPart.apRemaining -= apCost;
            actorPart.defending = true;
            campaign.feed.push({
              id: nextId('log'),
              kind: 'combat',
              actorId: meta.playerId,
              actorName: actorPart.name,
              content: `${actorPart.name} mengambil kuda-kuda Bertahan (+2 Armor hingga giliran berikutnya).`,
              visibility: 'public',
              timestamp: Date.now(),
            });
            return;
          }

          if (action === 'dodge') {
            actorPart.apRemaining -= apCost;
            actorPart.dodging = true;
            campaign.feed.push({
              id: nextId('log'),
              kind: 'combat',
              actorId: meta.playerId,
              actorName: actorPart.name,
              content: `${actorPart.name} bersiap Menghindar (Dodge).`,
              visibility: 'public',
              timestamp: Date.now(),
            });
            return;
          }

          const targetToken = campaign.map.tokens.find((t) => t.id === payload.targetTokenId);
          if (!targetToken) {
            return { error: 'Pilih token target di peta terlebih dahulu.' };
          }
          const targetPart = campaign.combat.participants.find(
            (p) => p.tokenId === targetToken.id
          );
          const targetChar = targetToken.characterId
            ? campaign.characters.find((c) => c.id === targetToken.characterId)
            : undefined;

          if (action === 'apply_status' && payload.statusId) {
            if (!gm) return { error: 'Hanya GM yang dapat menempelkan status langsung.' };
            const catalog = astraCatalogStore.getCatalog();
            const def =
              catalog.statusEffects.find((s) => s.id === payload.statusId) ??
              ASTRA_STATUS_EFFECTS[payload.statusId as keyof typeof ASTRA_STATUS_EFFECTS];
            if (!def) return { error: 'Status effect tidak dikenali.' };
            actorPart.apRemaining -= apCost;
            targetToken.conditions.push({
              id: def.id,
              remainingRounds: def.defaultDuration,
              source: actorPart.name,
            });
            if (targetChar) {
              targetChar.conditions = [...targetToken.conditions];
            }
            campaign.feed.push({
              id: nextId('log'),
              kind: 'combat',
              actorId: meta.playerId,
              actorName: actorPart.name,
              content: `${actorPart.name} memberi status ${def.name} kepada ${targetToken.name}.`,
              visibility: 'public',
              timestamp: Date.now(),
            });
            return;
          }

          if (action === 'heal' || action === 'spell') {
            const spell = actorChar?.spells.find((s) => s.id === payload.spellId);
            if (action === 'spell') {
              if (actorToken.conditions.some((c) => c.id === 'silenced')) {
                return { error: `${actorPart.name} terkena Silenced dan tidak dapat merapal mantra.` };
              }
              if (spell && actorChar) {
                if (actorChar.mp < spell.manaCost) {
                  return { error: `MP tidak cukup untuk ${spell.name} (butuh ${spell.manaCost} MP).` };
                }
                actorChar.mp -= spell.manaCost;
              }
            }

            if (spell?.healFormula || action === 'heal') {
              const healFormula = spell?.healFormula || '1d8+2';
              const vars = actorChar
                ? buildAttributeVariables(actorChar.attributes, actorChar.level)
                : { WIS: 2 };
              const rollRec = resolveDiceRoll(
                {
                  rollId: nextId('heal'),
                  campaignId: campaign.id,
                  characterId: actorChar?.id,
                  actorId: meta.playerId,
                  actorName: actorPart.name,
                  formula: healFormula,
                  variables: vars,
                  label: `Pemulihan ke ${targetToken.name}`,
                  rulesetVersion: campaign.ruleset.version,
                },
                serverCryptoRng
              );
              const healed = Math.max(1, rollRec.total);
              targetToken.hp = Math.min(targetToken.maxHp, targetToken.hp + healed);
              if (targetChar) targetChar.hp = targetToken.hp;
              if (targetPart && targetToken.hp > 0) {
                targetPart.downed = false;
                targetPart.deathSaveSuccesses = 0;
                targetPart.deathSaveFailures = 0;
              }
              actorPart.apRemaining -= apCost;
              campaign.rollHistory.push(rollRec);
              campaign.feed.push({
                id: nextId('log'),
                kind: 'combat',
                actorId: meta.playerId,
                actorName: actorPart.name,
                content: `${actorPart.name} memulihkan ${targetToken.name} +${healed} HP (HP: ${targetToken.hp}/${targetToken.maxHp}).`,
                roll: rollRec,
                visibility: 'public',
                timestamp: Date.now(),
              });
              return;
            }

            const spellFormula = spell?.damageFormula ?? payload.customFormula ?? '1d8+2';
            const vars = actorChar
              ? buildAttributeVariables(actorChar.attributes, actorChar.level)
              : { INT: 2 };
            const dmg = calculateDamage(
              spellFormula,
              vars,
              targetToken.armorRating,
              Boolean(targetPart?.defending),
              serverCryptoRng
            );
            actorPart.apRemaining -= apCost;
            targetToken.hp = Math.max(0, targetToken.hp - dmg.finalDamage);
            if (targetChar) targetChar.hp = targetToken.hp;
            if (targetToken.hp <= 0 && targetPart) {
              targetPart.downed = true;
            }
            if (spell?.applyStatus) {
              const catalog = astraCatalogStore.getCatalog();
              const sDef =
                catalog.statusEffects.find((s) => s.id === spell.applyStatus) ??
                ASTRA_STATUS_EFFECTS[spell.applyStatus as keyof typeof ASTRA_STATUS_EFFECTS];
              if (sDef) {
                targetToken.conditions.push({
                  id: sDef.id,
                  remainingRounds: sDef.defaultDuration,
                  source: spell.name,
                });
                if (targetChar) targetChar.conditions = [...targetToken.conditions];
              }
            }
            campaign.feed.push({
              id: nextId('log'),
              kind: 'combat',
              actorId: meta.playerId,
              actorName: actorPart.name,
              content: `${actorPart.name} merapal ${spell?.name ?? 'Sihir'} ke ${targetToken.name}: ${dmg.finalDamage} damage (terserap armor ${dmg.mitigated}). HP target: ${targetToken.hp}/${targetToken.maxHp}${targetToken.hp <= 0 ? ' [DOWNED]' : ''}.`,
              visibility: 'public',
              timestamp: Date.now(),
            });
            return;
          }

          // Basic Attack or Skill
          const formula =
            payload.customFormula ||
            actorToken.attackFormula ||
            '1d8+2';
          const vars = actorChar
            ? buildAttributeVariables(actorChar.attributes, actorChar.level)
            : { STR: 2, AGI: actorToken.agiModifier };
          const dmg = calculateDamage(
            formula,
            vars,
            targetToken.armorRating,
            Boolean(targetPart?.defending),
            serverCryptoRng
          );

          actorPart.apRemaining -= apCost;
          targetToken.hp = Math.max(0, targetToken.hp - dmg.finalDamage);
          if (targetChar) targetChar.hp = targetToken.hp;
          if (targetToken.hp <= 0 && targetPart) {
            targetPart.downed = true;
          }

          campaign.feed.push({
            id: nextId('log'),
            kind: 'combat',
            actorId: meta.playerId,
            actorName: actorPart.name,
            content: `${actorPart.name} menyerang ${targetToken.name} (${formula}): ${dmg.finalDamage} damage (mitigasi ${dmg.mitigated}). HP: ${targetToken.hp}/${targetToken.maxHp}${targetToken.hp <= 0 ? ' [DOWNED]' : ''}.`,
            visibility: 'public',
            timestamp: Date.now(),
          });
        });
      }
    );

    this.onMessage('astra:death_save', (client, payload: { tokenId?: string }) => {
      this.withCampaignMutation(client, (campaign, meta, role) => {
        if (campaign.combat.phase !== 'ACTIVE') {
          return { error: 'Death Save hanya tersedia selama pertempuran.' };
        }
        const part = payload?.tokenId
          ? campaign.combat.participants.find((p) => p.tokenId === payload.tokenId)
          : campaign.combat.participants[campaign.combat.activeIndex];
        if (!part || !part.downed || part.dead) {
          return { error: 'Peserta tidak dalam kondisi Downed.' };
        }
        if (!isGmRole(role) && part.ownerId !== meta.playerId) {
          return { error: 'Anda tidak mengendalikan karakter ini.' };
        }
        const res = resolveDeathSave(part, campaign.ruleset, serverCryptoRng);
        part.deathSaveSuccesses = res.successes;
        part.deathSaveFailures = res.failures;

        const tok = campaign.map.tokens.find((t) => t.id === part.tokenId);
        const char = tok?.characterId
          ? campaign.characters.find((c) => c.id === tok.characterId)
          : undefined;

        if (res.stabilized) {
          part.downed = false;
          part.deathSaveSuccesses = 0;
          part.deathSaveFailures = 0;
          if (tok) tok.hp = 1;
          if (char) char.hp = 1;
        } else if (res.died) {
          part.dead = true;
        }

        campaign.feed.push({
          id: nextId('log'),
          kind: 'combat',
          actorId: meta.playerId,
          actorName: part.name,
          content: res.stabilized
            ? `Death Save ${part.name} (D20=${res.roll}): BERHASIL STABIL (1 HP)!`
            : res.died
              ? `Death Save ${part.name} (D20=${res.roll}): GUGUR PERMANEN.`
              : `Death Save ${part.name} (D20=${res.roll}): Sukses ${res.successes}/3 • Gagal ${res.failures}/${campaign.ruleset.deathSaveFailureLimit}.`,
          visibility: 'public',
          timestamp: Date.now(),
        });
      });
    });

    this.onMessage('astra:combat_end_turn', (client) => {
      this.withCampaignMutation(client, (campaign, meta, role) => {
        if (campaign.combat.phase !== 'ACTIVE' || campaign.combat.outcome === 'victory' || campaign.combat.outcome === 'defeat') {
          return { error: 'Tidak ada pertempuran aktif.' };
        }
        const catalog = astraCatalogStore.getCatalog();
        const heroes = campaign.combat.participants.filter((p) => p.side === 'hero');
        const enemies = campaign.combat.participants.filter((p) => p.side === 'enemy');

        if (!isGmRole(role) && !heroes.some((h) => h.ownerId === meta.playerId)) {
          return { error: 'Anda tidak mengendalikan hero di pertempuran ini.' };
        }

        // Discard remaining cards in hero hands & reset enemy block before enemy turn
        for (const h of heroes) {
          h.discardPile ??= [];
          h.hand ??= [];
          h.discardPile.push(...h.hand);
          h.hand = [];
        }
        for (const en of enemies) {
          en.block = 0;
        }

        // AUTOMATIC ENEMY AI TURN EXECUTION
        const enemyLogs: string[] = [];
        for (const en of enemies) {
          if ((en.hp ?? 0) <= 0) continue;

          // Tick enemy conditions
          const enTok = campaign.map.tokens.find((t) => t.id === en.tokenId);
          if (en.conditions && en.conditions.length > 0) {
            let tickDmg = 0;
            const remConds = [];
            for (const cond of en.conditions) {
              const sDef = catalog.statusEffects.find((s) => s.id === cond.id);
              if (sDef?.tickDamage) tickDmg += sDef.tickDamage;
              if (cond.remainingRounds - 1 > 0) {
                remConds.push({ ...cond, remainingRounds: cond.remainingRounds - 1 });
              }
            }
            en.conditions = remConds;
            if (enTok) enTok.conditions = [...remConds];
            if (tickDmg > 0) {
              en.hp = Math.max(0, (en.hp ?? 0) - tickDmg);
              if (enTok) enTok.hp = en.hp;
              pushPopup(campaign, en.tokenId, `-${tickDmg} Status`, 'damage');
              if (en.hp <= 0) {
                en.downed = true;
                continue;
              }
            }
          }

          const stunned = en.conditions?.some((c) => {
            const sDef = catalog.statusEffects.find((s) => s.id === c.id);
            return sDef?.blocksActions;
          });
          if (stunned) {
            enemyLogs.push(`${en.name} tidak dapat bergerak karena status.`);
            en.intent = enTok ? generateEnemyIntent(enTok, campaign.combat.round + 1, serverCryptoRng) : en.intent;
            continue;
          }

          const intent = en.intent ?? (enTok ? generateEnemyIntent(enTok, campaign.combat.round, serverCryptoRng) : null);
          const livingHeroes = heroes.filter((h) => (h.hp ?? 0) > 0);
          if (livingHeroes.length === 0) break;

          if (intent?.type === 'defend') {
            const blk = intent.blockAmount ?? 6;
            en.block = (en.block ?? 0) + blk;
            pushPopup(campaign, en.tokenId, `+${blk} Block`, 'block');
            enemyLogs.push(`${en.name} bertahan (+${blk} Block)`);
          } else if (intent?.type === 'aoe_attack') {
            const dmgRoll = resolveDiceRoll(
              {
                rollId: nextId('ai'),
                campaignId: campaign.id,
                actorId: en.tokenId,
                actorName: en.name,
                formula: intent.formula || '1d6+2',
                variables: { STR: 1, AGI: 1 },
                rulesetVersion: campaign.ruleset.version,
              },
              serverCryptoRng
            );
            const raw = Math.max(2, Math.round(dmgRoll.total * 0.75));
            for (const targetHero of livingHeroes) {
              let rem = Math.max(1, raw - Math.floor((targetHero.armorRating ?? 0) / 2));
              const blk = targetHero.block ?? 0;
              if (blk > 0) {
                const abs = Math.min(blk, rem);
                targetHero.block = blk - abs;
                rem -= abs;
              }
              targetHero.hp = Math.max(0, (targetHero.hp ?? 0) - rem);
              if (targetHero.hp <= 0) targetHero.downed = true;
              const hTok = campaign.map.tokens.find((t) => t.id === targetHero.tokenId);
              if (hTok) hTok.hp = targetHero.hp;
              if (targetHero.characterId) {
                const ch = campaign.characters.find((c) => c.id === targetHero.characterId);
                if (ch) ch.hp = targetHero.hp;
              }
              pushPopup(campaign, targetHero.tokenId, `-${rem}`, 'damage');
            }
            enemyLogs.push(`${en.name} melepas Serangan Area (~${raw} dmg) ke seluruh party!`);
          } else {
            const targetHero = livingHeroes[crypto.randomInt(0, livingHeroes.length)];
            const dmg = calculateDamage(
              intent?.formula || '1d8+2',
              { STR: 2, AGI: 2 },
              targetHero.armorRating ?? 0,
              false,
              serverCryptoRng
            );
            let rem = dmg.finalDamage;
            const blk = targetHero.block ?? 0;
            if (blk > 0) {
              const abs = Math.min(blk, rem);
              targetHero.block = blk - abs;
              rem -= abs;
            }
            targetHero.hp = Math.max(0, (targetHero.hp ?? 0) - rem);
            if (targetHero.hp <= 0) targetHero.downed = true;
            const hTok = campaign.map.tokens.find((t) => t.id === targetHero.tokenId);
            if (hTok) hTok.hp = targetHero.hp;
            if (targetHero.characterId) {
              const ch = campaign.characters.find((c) => c.id === targetHero.characterId);
              if (ch) ch.hp = targetHero.hp;
            }
            pushPopup(campaign, targetHero.tokenId, rem > 0 ? `-${rem}` : 'BLOCKED!', rem > 0 ? 'damage' : 'block');
            enemyLogs.push(`${en.name} menyerang ${targetHero.name} (${rem} dmg menembus Block)`);
          }

          // Generate next round intent
          if (enTok) {
            en.intent = generateEnemyIntent(enTok, campaign.combat.round + 1, serverCryptoRng);
          }
        }

        if (enemyLogs.length > 0) {
          campaign.feed.push({
            id: nextId('log'),
            kind: 'combat',
            actorId: 'enemy_ai',
            actorName: 'Giliran Musuh',
            content: enemyLogs.join(' • '),
            visibility: 'public',
            timestamp: Date.now(),
          });
        }

        const anyEnemyAlive = enemies.some((e) => (e.hp ?? 0) > 0);
        const anyHeroAlive = heroes.some((h) => (h.hp ?? 0) > 0);
        if (!anyEnemyAlive) {
          campaign.combat.outcome = 'victory';
          return;
        }
        if (!anyHeroAlive) {
          campaign.combat.outcome = 'defeat';
          campaign.feed.push({
            id: nextId('log'),
            kind: 'gm_announcement',
            actorId: 'enemy_ai',
            actorName: 'ASTRA Combat',
            content: 'Seluruh Hero telah tumbang! Pertempuran berakhir dengan kekalahan.',
            visibility: 'public',
            timestamp: Date.now(),
          });
          return;
        }

        // Start next Hero round: increment round, reset block, refill energy, draw 5 cards
        campaign.combat.round += 1;
        for (const h of heroes) {
          if ((h.hp ?? 0) <= 0) continue;
          h.block = 0;
          h.energy = h.maxEnergy ?? 3;
          h.defending = false;
          h.dodging = false;

          if (h.conditions && h.conditions.length > 0) {
            let tick = 0;
            const remConds = [];
            for (const c of h.conditions) {
              const sDef = catalog.statusEffects.find((s) => s.id === c.id);
              if (sDef?.tickDamage) tick += sDef.tickDamage;
              if (c.remainingRounds - 1 > 0) {
                remConds.push({ ...c, remainingRounds: c.remainingRounds - 1 });
              }
            }
            h.conditions = remConds;
            if (tick > 0) {
              h.hp = Math.max(0, (h.hp ?? 0) - tick);
              const hTok = campaign.map.tokens.find((t) => t.id === h.tokenId);
              if (hTok) hTok.hp = h.hp;
              if (h.characterId) {
                const ch = campaign.characters.find((c) => c.id === h.characterId);
                if (ch) {
                  ch.hp = h.hp;
                  ch.conditions = [...remConds];
                }
              }
            }
          }
          drawHeroCards(h, 5);
        }

        campaign.feed.push({
          id: nextId('log'),
          kind: 'combat',
          actorId: meta.playerId,
          actorName: 'ASTRA Combat',
          content: `Ronde ${campaign.combat.round} — Giliran Hero! Energy pulih (3/3) & 5 kartu ditarik.`,
          visibility: 'public',
          timestamp: Date.now(),
        });
      });
    });

    this.onMessage('astra:combat_end', (client) => {
      this.withCampaignMutation(client, (campaign, meta, role) => {
        if (!isGmRole(role) && campaign.combat.outcome !== 'victory' && campaign.combat.outcome !== 'defeat') {
          return { error: 'Hanya GM yang dapat mengakhiri pertempuran yang masih berjalan.' };
        }
        campaign.combat = {
          phase: 'COMPLETED',
          round: campaign.combat.round,
          activeIndex: 0,
          outcome: campaign.combat.outcome,
          participants: [],
          startedAt: null,
        };
        campaign.feed.push({
          id: nextId('log'),
          kind: 'combat',
          actorId: meta.playerId,
          actorName: meta.playerName,
          content: 'Pertempuran selesai. Kembali ke Peta Dunia & Kronik.',
          visibility: 'public',
          timestamp: Date.now(),
        });
      });
    });

    this.onMessage(
      'astra:narrative_message',
      (client, payload: { content: string; speaker?: string; kind?: 'narrative' | 'ooc' | 'gm_announcement' }) => {
        this.withCampaignMutation(client, (campaign, meta, role) => {
          const content = String(payload?.content ?? '').trim();
          if (!content) return;
          if (payload?.kind === 'gm_announcement' && !isGmRole(role)) {
            return { error: 'Hanya GM yang dapat membuat pengumuman resmi.' };
          }
          campaign.feed.push({
            id: nextId('log'),
            kind: payload?.kind ?? 'narrative',
            actorId: meta.playerId,
            actorName: meta.playerName,
            speaker: payload?.speaker?.trim() || undefined,
            content: content.slice(0, 1200),
            visibility: 'public',
            timestamp: Date.now(),
          });
        });
      }
    );

    this.onMessage('astra:quest_upsert', (client, payload: Partial<AstraQuest>) => {
      this.withCampaignMutation(client, (campaign, _meta, role) => {
        if (!isGmRole(role)) return { error: 'Hanya GM yang dapat mengubah quest.' };
        const title = String(payload?.title ?? '').trim();
        if (!title) return { error: 'Judul quest wajib diisi.' };
        const existingIdx = payload?.id
          ? campaign.quests.findIndex((q) => q.id === payload.id)
          : -1;
        const quest: AstraQuest = {
          id: payload.id || nextId('quest'),
          title,
          type: payload.type ?? 'side',
          description: String(payload.description ?? '').trim(),
          status: payload.status ?? 'active',
          rewardSummary: String(payload.rewardSummary ?? 'XP & Loot').trim(),
          objectives: Array.isArray(payload.objectives) ? payload.objectives : [],
          updatedAt: Date.now(),
        };
        if (existingIdx >= 0) campaign.quests[existingIdx] = quest;
        else campaign.quests.unshift(quest);
      });
    });

    this.onMessage('astra:world_update', (client, payload: Partial<AstraWorldState>) => {
      this.withCampaignMutation(client, (campaign, _meta, role) => {
        if (!isGmRole(role)) return { error: 'Hanya GM yang dapat mengubah kondisi dunia.' };
        campaign.world = {
          ...campaign.world,
          ...payload,
        };
      });
    });

    this.onMessage(
      'astra:ruleset_update',
      (client, payload: { presetId?: string; ruleset?: AstraRuleset }) => {
        this.withCampaignMutation(client, (campaign, meta, role) => {
          if (!isGmRole(role)) return { error: 'Hanya GM yang dapat mengubah ruleset.' };
          const catalog = astraCatalogStore.getCatalog();
          const presetMatch = payload.presetId
            ? catalog.rulesets.find((r) => r.id === payload.presetId) ??
              ASTRA_RULESET_PRESETS[payload.presetId as keyof typeof ASTRA_RULESET_PRESETS]
            : undefined;
          const candidate: AstraRuleset = presetMatch
            ? structuredClone(presetMatch)
            : payload.ruleset
              ? payload.ruleset
              : campaign.ruleset;
          const validation = validateRuleset(candidate);
          if (!validation.valid) {
            return { error: `Ruleset ditolak: ${validation.errors.join(' | ')}` };
          }
          campaign.ruleset = candidate;
          for (const char of campaign.characters) {
            char.derived = calculateDerivedStats(
              char.attributes,
              char.level,
              char.raceId,
              char.classId,
              char.inventory,
              char.conditions,
              campaign.ruleset,
              catalog
            );
          }
          campaign.feed.push({
            id: nextId('log'),
            kind: 'gm_announcement',
            actorId: meta.playerId,
            actorName: meta.playerName,
            content: `Ruleset campaign diperbarui ke "${candidate.name}" (v${candidate.version}).`,
            visibility: 'public',
            timestamp: Date.now(),
          });
        });
      }
    );

    this.onMessage('astra:gm_notes_update', (client, payload: { notes: string }) => {
      this.withCampaignMutation(client, (campaign, _meta, role) => {
        if (!isGmRole(role)) return { error: 'Catatan GM hanya dapat diakses oleh GM.' };
        campaign.gmNotes = String(payload?.notes ?? '');
      });
    });

    this.onMessage('astra:checkpoint_save', (client, payload: { label?: string }) => {
      const meta = this.clientMetas.get(client.sessionId);
      if (!meta) return;
      const res = astraStore.saveCheckpoint(
        this.campaignId,
        String(payload?.label ?? ''),
        meta.playerId,
        meta.playerName
      );
      if (!res.ok) {
        this.sendActionError(client, res.error);
        return;
      }
      this.broadcastSanitizedState();
    });

    this.onMessage('astra:checkpoint_restore', (client, payload: { checkpointId: string }) => {
      const meta = this.clientMetas.get(client.sessionId);
      if (!meta) return;
      const res = astraStore.restoreCheckpoint(
        this.campaignId,
        String(payload?.checkpointId ?? ''),
        meta.playerId,
        meta.playerName
      );
      if (!res.ok) {
        this.sendActionError(client, res.error);
        return;
      }
      this.broadcastSanitizedState();
    });

    this.onMessage(
      'astra:use_item',
      (client, payload: { characterId: string; itemId: string; targetTokenId?: string }) => {
        this.withCampaignMutation(client, (campaign, meta, role) => {
          const char = campaign.characters.find((c) => c.id === payload?.characterId);
          if (!char) return { error: 'Karakter tidak ditemukan.' };
          if (!isGmRole(role) && char.ownerId !== meta.playerId) {
            return { error: 'Anda tidak mengendalikan karakter ini.' };
          }
          const itemIdx = char.inventory.findIndex((i) => i.id === payload?.itemId);
          if (itemIdx === -1 || char.inventory[itemIdx].quantity <= 0) {
            return { error: 'Item tidak ditemukan di inventaris.' };
          }
          const item = char.inventory[itemIdx];

          let activePart = null;
          if (campaign.combat.phase === 'ACTIVE') {
            activePart = campaign.combat.participants[campaign.combat.activeIndex] ?? null;
            if (!isGmRole(role) && activePart?.ownerId !== meta.playerId) {
              return { error: `Sekarang giliran ${activePart?.name ?? 'peserta lain'}.` };
            }
            if (activePart && activePart.apRemaining < 1) {
              return { error: 'Action Points (AP) habis untuk giliran ini.' };
            }
            if (activePart) activePart.apRemaining -= 1;
          }

          const targetToken = payload?.targetTokenId
            ? campaign.map.tokens.find((t) => t.id === payload.targetTokenId)
            : campaign.map.tokens.find((t) => t.characterId === char.id);
          const targetChar = targetToken?.characterId
            ? campaign.characters.find((c) => c.id === targetToken.characterId)
            : char;

          const effectsApplied: string[] = [];
          if (item.healFormula) {
            const rollRec = resolveDiceRoll(
              {
                rollId: nextId('item'),
                campaignId: campaign.id,
                characterId: char.id,
                actorId: meta.playerId,
                actorName: char.name,
                formula: item.healFormula,
                variables: buildAttributeVariables(char.attributes, char.level),
                label: `Pakai ${item.name}`,
                rulesetVersion: campaign.ruleset.version,
              },
              serverCryptoRng
            );
            const healed = Math.max(1, rollRec.total);
            if (targetChar) {
              targetChar.hp = Math.min(targetChar.derived.maxHp, targetChar.hp + healed);
            }
            if (targetToken) {
              targetToken.hp = Math.min(targetToken.maxHp, targetToken.hp + healed);
              const tPart = campaign.combat.participants.find((p) => p.tokenId === targetToken.id);
              if (tPart && targetToken.hp > 0) {
                tPart.downed = false;
                tPart.deathSaveSuccesses = 0;
                tPart.deathSaveFailures = 0;
              }
            }
            campaign.rollHistory.push(rollRec);
            effectsApplied.push(`+${healed} HP`);
          }

          if (item.manaRestore && item.manaRestore > 0) {
            const recTarget = targetChar ?? char;
            recTarget.mp = Math.min(recTarget.derived.maxMp, recTarget.mp + item.manaRestore);
            effectsApplied.push(`+${item.manaRestore} MP`);
          }

          item.quantity -= 1;
          if (item.quantity <= 0) {
            char.inventory.splice(itemIdx, 1);
          }

          campaign.feed.push({
            id: nextId('log'),
            kind: 'combat',
            actorId: meta.playerId,
            actorName: char.name,
            content: `${char.name} menggunakan ${item.name}${effectsApplied.length ? ` (${effectsApplied.join(', ')})` : ''}.`,
            visibility: 'public',
            timestamp: Date.now(),
          });
        });
      }
    );

    this.onMessage(
      'astra:toggle_equip_item',
      (client, payload: { characterId: string; itemId: string }) => {
        this.withCampaignMutation(client, (campaign, meta, role) => {
          const char = campaign.characters.find((c) => c.id === payload?.characterId);
          if (!char) return { error: 'Karakter tidak ditemukan.' };
          if (!isGmRole(role) && char.ownerId !== meta.playerId) {
            return { error: 'Anda tidak mengendalikan karakter ini.' };
          }
          const item = char.inventory.find((i) => i.id === payload?.itemId);
          if (!item) return { error: 'Item tidak ditemukan.' };
          if (item.category === 'consumable' || item.category === 'material') {
            return { error: 'Item ini tidak bisa dipasang sebagai equipment.' };
          }
          item.equipped = !item.equipped;
          const catalog = astraCatalogStore.getCatalog();
          char.derived = calculateDerivedStats(
            char.attributes,
            char.level,
            char.raceId,
            char.classId,
            char.inventory,
            char.conditions,
            campaign.ruleset,
            catalog
          );
          const tok = campaign.map.tokens.find((t) => t.characterId === char.id);
          if (tok) {
            tok.armorRating = char.derived.armorRating;
            tok.movementSpeed = char.derived.movementSpeed;
            const eqWeapon = char.inventory.find((i) => i.equipped && i.damageFormula);
            tok.attackFormula = eqWeapon?.damageFormula ?? '1d6+STR';
          }
        });
      }
    );

    this.onMessage(
      'astra:use_class_ability',
      (client, payload: { characterId: string; targetTokenId?: string }) => {
        this.withCampaignMutation(client, (campaign, meta, role) => {
          const char = campaign.characters.find((c) => c.id === payload?.characterId);
          if (!char) return { error: 'Karakter tidak ditemukan.' };
          if (!isGmRole(role) && char.ownerId !== meta.playerId) {
            return { error: 'Anda tidak mengendalikan karakter ini.' };
          }
          const catalog = astraCatalogStore.getCatalog();
          const cls = catalog.classes.find((c) => c.id === char.classId);
          if (!cls?.activeAbility) return { error: 'Kemampuan aktif kelas tidak ditemukan.' };

          const ability = cls.activeAbility;
          if (char.mp < ability.mpCost) {
            return { error: `MP tidak cukup untuk ${ability.name} (butuh ${ability.mpCost} MP).` };
          }

          if (campaign.combat.phase === 'ACTIVE') {
            const activePart = campaign.combat.participants[campaign.combat.activeIndex];
            if (!isGmRole(role) && activePart?.ownerId !== meta.playerId) {
              return { error: `Sekarang giliran ${activePart?.name ?? 'peserta lain'}.` };
            }
            if (activePart && activePart.apRemaining < ability.apCost) {
              return { error: `AP tidak cukup (butuh ${ability.apCost} AP).` };
            }
            if (activePart) activePart.apRemaining -= ability.apCost;
          }

          const targetToken = payload?.targetTokenId
            ? campaign.map.tokens.find((t) => t.id === payload.targetTokenId)
            : campaign.map.tokens.find((t) => t.characterId !== char.id);
          if (!targetToken) {
            return { error: 'Pilih token target di peta terlebih dahulu.' };
          }
          const targetPart = campaign.combat.participants.find((p) => p.tokenId === targetToken.id);
          const targetChar = targetToken.characterId
            ? campaign.characters.find((c) => c.id === targetToken.characterId)
            : undefined;

          char.mp -= ability.mpCost;
          const dmg = calculateDamage(
            ability.formula,
            buildAttributeVariables(char.attributes, char.level),
            targetToken.armorRating,
            Boolean(targetPart?.defending),
            serverCryptoRng
          );
          targetToken.hp = Math.max(0, targetToken.hp - dmg.finalDamage);
          if (targetChar) targetChar.hp = targetToken.hp;
          if (targetToken.hp <= 0 && targetPart) targetPart.downed = true;

          campaign.feed.push({
            id: nextId('log'),
            kind: 'combat',
            actorId: meta.playerId,
            actorName: char.name,
            content: `${char.name} mengerahkan ${ability.name} ke ${targetToken.name}: ${dmg.finalDamage} damage (mitigasi ${dmg.mitigated}). HP target: ${targetToken.hp}/${targetToken.maxHp}.`,
            visibility: 'public',
            timestamp: Date.now(),
          });
        });
      }
    );

    this.onMessage(
      'astra:character_rest',
      (client, payload: { characterId: string; restType: 'short' | 'long' }) => {
        this.withCampaignMutation(client, (campaign, meta, role) => {
          if (campaign.combat.phase === 'ACTIVE') {
            return { error: 'Tidak dapat beristirahat selama pertempuran berlangsung!' };
          }
          const char = campaign.characters.find((c) => c.id === payload?.characterId);
          if (!char) return { error: 'Karakter tidak ditemukan.' };
          if (!isGmRole(role) && char.ownerId !== meta.playerId) {
            return { error: 'Anda tidak mengendalikan karakter ini.' };
          }
          if (payload.restType === 'long') {
            char.hp = char.derived.maxHp;
            char.mp = char.derived.maxMp;
            char.sp = char.derived.maxSp;
            char.conditions = [];
          } else {
            char.hp = Math.min(char.derived.maxHp, char.hp + Math.max(3, Math.round(char.derived.maxHp * 0.3)));
            char.mp = Math.min(char.derived.maxMp, char.mp + Math.max(2, Math.round(char.derived.maxMp * 0.3)));
            char.sp = char.derived.maxSp;
          }
          const tok = campaign.map.tokens.find((t) => t.characterId === char.id);
          if (tok) {
            tok.hp = char.hp;
            tok.conditions = [...char.conditions];
          }
          campaign.feed.push({
            id: nextId('log'),
            kind: 'narrative',
            actorId: meta.playerId,
            actorName: char.name,
            content:
              payload.restType === 'long'
                ? `${char.name} mengambil Istirahat Panjang (HP, MP, SP pulih penuh & kondisi bersih).`
                : `${char.name} mengambil Istirahat Singkat (Stamina pulih penuh, HP/MP terpulih sebagian).`,
            visibility: 'public',
            timestamp: Date.now(),
          });
        });
      }
    );

    this.onMessage(
      'astra:update_character_profile',
      (
        client,
        payload: {
          characterId: string;
          portraitUrl?: string;
          portraitColor?: string;
          biography?: string;
          personality?: string;
        }
      ) => {
        this.withCampaignMutation(client, (campaign, meta, role) => {
          const char = campaign.characters.find((c) => c.id === payload?.characterId);
          if (!char) return { error: 'Karakter tidak ditemukan.' };
          if (!isGmRole(role) && char.ownerId !== meta.playerId) {
            return { error: 'Anda tidak berhak mengubah profil karakter ini.' };
          }
          if (payload.portraitUrl !== undefined) char.portraitUrl = payload.portraitUrl;
          if (payload.portraitColor) char.portraitColor = payload.portraitColor;
          if (payload.biography !== undefined) char.biography = payload.biography;
          if (payload.personality !== undefined) char.personality = payload.personality;
          char.updatedAt = Date.now();

          const tok = campaign.map.tokens.find((t) => t.characterId === char.id);
          if (tok) {
            tok.portraitUrl = char.portraitUrl;
            tok.color = char.portraitColor;
          }
        });
      }
    );

    this.onMessage('astra:ping_map', (client, payload: { x: number; y: number }) => {
      const meta = this.clientMetas.get(client.sessionId);
      if (!meta) return;
      if (!Number.isFinite(payload?.x) || !Number.isFinite(payload?.y)) return;
      this.broadcast('astra:ping', {
        id: nextId('ping'),
        x: payload.x,
        y: payload.y,
        actorName: meta.playerName,
        color: '#C9A66B',
        timestamp: Date.now(),
      });
    });
  }
}
