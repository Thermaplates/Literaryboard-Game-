import { useEffect, useMemo, useState } from 'react';
import {
  Crosshair,
  Flame,
  Layers,
  Map as MapIcon,
  ScrollText,
  Shield,
  Skull,
  Sparkles,
  Swords,
  Trophy,
  Wand2,
  X,
} from 'lucide-react';
import type {
  AstraBattleCard,
  AstraBattleCardCategory,
  AstraClientCampaignState,
  AstraCombatParticipant,
  AstraContentCatalog,
} from '@aetherboard/shared';
import { CrimsonStar, FiligreeDivider } from '../components/GothicOrnaments';

interface AstraBattleStageProps {
  campaign: AstraClientCampaignState;
  catalog: AstraContentCatalog;
  isGm: boolean;
  onPeekOverworld: () => void;
  onSend: (type: string, payload?: Record<string, unknown>) => void;
}

const CARD_STYLE: Record<
  AstraBattleCardCategory,
  { border: string; headerBg: string; tag: string; icon: typeof Swords }
> = {
  attack: {
    border: 'border-[#7E2422] hover:border-[#E06D6B]',
    headerBg: 'bg-gradient-to-r from-[#551414] to-[#7E2422]',
    tag: 'ATTACK',
    icon: Swords,
  },
  defend: {
    border: 'border-[#4A6B82] hover:border-[#8BB4CE]',
    headerBg: 'bg-gradient-to-r from-[#1A2936] to-[#2C475E]',
    tag: 'DEFEND',
    icon: Shield,
  },
  skill: {
    border: 'border-[#A6834B] hover:border-[#F4D98B]',
    headerBg: 'bg-gradient-to-r from-[#3A2B16] to-[#6E5229]',
    tag: 'SKILL',
    icon: Sparkles,
  },
  spell: {
    border: 'border-[#6E4A7E] hover:border-[#C084FC]',
    headerBg: 'bg-gradient-to-r from-[#281633] to-[#4F2D63]',
    tag: 'SPELL',
    icon: Wand2,
  },
};

export function AstraBattleStage({
  campaign,
  catalog,
  isGm,
  onPeekOverworld,
  onSend,
}: AstraBattleStageProps) {
  const combat = campaign.combat;
  const heroes = combat.participants.filter((p) => p.side === 'hero');
  const enemies = combat.participants.filter((p) => p.side === 'enemy');

  const myHero =
    heroes.find((h) => h.ownerId === campaign.viewerId && (h.hp ?? 0) > 0) ??
    heroes.find((h) => h.ownerId === campaign.viewerId) ??
    heroes[0];

  const [selectedHeroId, setSelectedHeroId] = useState<string>('');
  const [targetEnemyId, setTargetEnemyId] = useState<string>('');
  const [logOpen, setLogOpen] = useState(false);
  const [hiddenFxIds, setHiddenFxIds] = useState<Record<string, true>>({});

  const activeHero =
    heroes.find((h) => h.tokenId === selectedHeroId) ?? myHero;
  const selectedEnemy =
    enemies.find((e) => e.tokenId === targetEnemyId && (e.hp ?? 0) > 0) ??
    enemies.find((e) => (e.hp ?? 0) > 0) ??
    enemies[0];

  const cardLookup = useMemo(() => {
    const m = new Map<string, AstraBattleCard>();
    for (const c of catalog.battleCards) m.set(c.id, c);
    return m;
  }, [catalog.battleCards]);

  const activeHeroChar = activeHero?.characterId
    ? campaign.characters.find((c) => c.id === activeHero.characterId)
    : undefined;
  const activeHeroClass = activeHeroChar
    ? catalog.classes.find((c) => c.id === activeHeroChar.classId)
    : undefined;
  const activeHeroOrigin = activeHeroChar
    ? catalog.origins.find((o) => o.id === activeHeroChar.originId)
    : undefined;

  const canPlayHero = Boolean(
    activeHero &&
      (activeHero.hp ?? 0) > 0 &&
      (isGm || activeHero.ownerId === campaign.viewerId) &&
      combat.outcome === 'ongoing'
  );

  const recentEffects = combat.lastEffects ?? [];
  const bgUrl = combat.battleBgUrl || catalog.defaultBattleBgUrl || '';

  // Auto-dismiss combat popups cleanly after 2.6 seconds
  useEffect(() => {
    const unhidden = recentEffects.filter((fx) => !hiddenFxIds[fx.id]);
    if (unhidden.length === 0) return;
    const timer = setTimeout(() => {
      setHiddenFxIds((prev) => {
        const next = { ...prev };
        for (const fx of unhidden) next[fx.id] = true;
        return next;
      });
    }, 2600);
    return () => clearTimeout(timer);
  }, [recentEffects, hiddenFxIds]);

  const playCard = (cardUid: string, cardDef: AstraBattleCard) => {
    if (!activeHero || !canPlayHero) return;
    const targetId =
      cardDef.target === 'single_enemy'
        ? selectedEnemy?.tokenId
        : cardDef.target === 'single_ally'
          ? activeHero.tokenId
          : undefined;
    onSend('astra:play_battle_card', {
      participantTokenId: activeHero.tokenId,
      cardUid,
      targetTokenId: targetId,
    });
  };

  const renderUnitPopups = (unit: AstraCombatParticipant) => {
    const mine = recentEffects
      .filter((fx) => fx.targetTokenId === unit.tokenId && !hiddenFxIds[fx.id])
      .slice(-2);
    if (mine.length === 0) return null;
    return (
      <div className="pointer-events-none absolute -top-6 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1 whitespace-nowrap">
        {mine.map((fx) => (
          <span
            key={fx.id}
            className={`px-1.5 py-0.5 rounded-sm border text-[10px] font-display uppercase tracking-wider animate-reveal-pop shadow-lg ${
              fx.kind === 'damage'
                ? 'border-[#7E2422] bg-[#551414] text-[#FFFDF7]'
                : fx.kind === 'block'
                  ? 'border-[#4A6B82] bg-[#1A2D3D] text-[#D7E9F7]'
                  : fx.kind === 'heal'
                    ? 'border-[#5B8A68] bg-[#16281C] text-[#D7F5DF]'
                    : 'border-[#A6834B] bg-[#281E12] text-[#F4D98B]'
            }`}
          >
            {fx.text}
          </span>
        ))}
      </div>
    );
  };

  const compactHeroes = heroes.length >= 3;
  const compactEnemies = enemies.length >= 3;

  return (
    <div className="relative flex-1 flex flex-col overflow-hidden bg-obsidian-grain text-[#EFE6D5]">
      {/* Battle Arena Backdrop */}
      {bgUrl ? (
        <div
          className="pointer-events-none absolute inset-0 bg-cover bg-center opacity-35"
          style={{ backgroundImage: `url(${bgUrl})` }}
        />
      ) : (
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(126,36,34,0.24)_0%,rgba(20,19,19,0.92)_70%)]" />
      )}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#141313]/85 via-transparent to-[#141313]/95" />

      {/* Grounded Arena Sigil Floor */}
      <div className="pointer-events-none absolute inset-x-0 bottom-44 h-28 mx-auto max-w-4xl rounded-[100%] border border-[#A6834B]/18 bg-[radial-gradient(ellipse_at_center,rgba(166,131,75,0.12)_0%,transparent_72%)]" />

      {/* TOP HUD BAR */}
      <div className="relative z-20 px-4 py-1.5 border-b border-[#A6834B]/30 bg-[#141313]/92 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-sm border border-[#C9A66B]/60 bg-[#7E2422]/45 font-display text-[11px] uppercase tracking-[0.16em] text-[#FFFDF7]">
            <Swords className="w-3.5 h-3.5 text-[#C9A66B]" />
            Panggung Pertempuran • Ronde {combat.round}
          </span>
          {activeHero && (
            <span className="font-quill italic text-xs sm:text-sm text-[#C9A66B]">
              Mengendalikan: <strong className="text-[#FFFDF7]">{activeHero.name}</strong>
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setLogOpen((v) => !v)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-sm border border-[#A6834B]/35 bg-[#181514] hover:border-[#C9A66B] text-[10px] font-display uppercase tracking-wider cursor-pointer"
          >
            <ScrollText className="w-3.5 h-3.5 text-[#C9A66B]" />
            Log ({campaign.feed.length})
          </button>
          <button
            type="button"
            onClick={onPeekOverworld}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-sm border border-[#A6834B]/35 bg-[#181514] hover:border-[#C9A66B] text-[10px] font-display uppercase tracking-wider cursor-pointer"
          >
            <MapIcon className="w-3.5 h-3.5 text-[#C9A66B]" />
            Lihat Peta Dunia
          </button>
          {isGm && (
            <button
              type="button"
              onClick={() => onSend('astra:combat_end')}
              className="px-2.5 py-1 rounded-sm border border-[#7E2422] bg-[#551414]/60 text-[10px] font-display uppercase tracking-wider text-[#FFFDF7] cursor-pointer"
            >
              Akhiri Duel
            </button>
          )}
        </div>
      </div>

      {/* CENTER SIDE-VIEW ARENA (Heroes Left vs Enemies Right) */}
      <div className="relative z-10 flex-1 min-h-0 overflow-y-auto slim-scroll px-4 sm:px-8 py-4 flex">
        <div className="my-auto w-full flex items-center justify-between gap-4">
          {/* LEFT RAIL: Passive / Relic / Condition Medallions */}
          <div className="hidden md:flex flex-col gap-2.5 shrink-0 pr-2">
            {activeHeroOrigin && (
              <div
                title={`Relik: ${activeHeroOrigin.startingRelicName} — ${activeHeroOrigin.startingRelicDesc}`}
                className="w-10 h-10 rounded-full border-2 border-[#C9A66B] bg-[#141313] overflow-hidden flex items-center justify-center shadow-lg"
              >
                {activeHeroOrigin.artUrl ? (
                  <img src={activeHeroOrigin.artUrl} alt={activeHeroOrigin.name} className="w-full h-full object-cover" />
                ) : (
                  <Sparkles className="w-4 h-4 text-[#C9A66B]" />
                )}
              </div>
            )}
            {activeHeroClass && (
              <div
                title={`Pasif Kelas: ${activeHeroClass.passiveAbility}`}
                className="w-10 h-10 rounded-full border-2 border-[#A6834B]/70 bg-[#141313] overflow-hidden flex items-center justify-center shadow-lg"
              >
                {activeHeroClass.artUrl ? (
                  <img src={activeHeroClass.artUrl} alt={activeHeroClass.name} className="w-full h-full object-cover" />
                ) : (
                  <Shield className="w-4 h-4 text-[#C9A66B]" />
                )}
              </div>
            )}
            {(activeHero?.conditions ?? []).map((cond, idx) => {
              const sDef = catalog.statusEffects.find((s) => s.id === cond.id);
              return (
                <div
                  key={`${cond.id}_${idx}`}
                  title={`${sDef?.name ?? cond.id} (${cond.remainingRounds} ronde)`}
                  className="w-9 h-9 rounded-full border border-[#7E2422] bg-[#241213] flex items-center justify-center text-[9px] font-display text-[#FFFDF7]"
                >
                  {sDef?.artUrl ? (
                    <img src={sDef.artUrl} alt={sDef.name} className="w-full h-full rounded-full object-cover" />
                  ) : (
                    (sDef?.name ?? cond.id).slice(0, 3).toUpperCase()
                  )}
                </div>
              );
            })}
          </div>

          {/* STAGE FLOOR: LEFT PARTY HEROES vs RIGHT ENEMIES */}
          <div className="flex-1 grid grid-cols-1 md:grid-cols-2 gap-6 items-center max-w-5xl mx-auto">
            {/* LEFT: HEROES FORMATION */}
            <div
              className={
                compactHeroes
                  ? 'grid grid-cols-2 gap-x-4 gap-y-6 justify-items-center max-w-xs mx-auto'
                  : 'flex flex-wrap items-center justify-center gap-5'
              }
            >
              {heroes.map((h) => {
                const isSelected = activeHero?.tokenId === h.tokenId;
                const hp = h.hp ?? 0;
                const maxHp = Math.max(1, h.maxHp ?? 20);
                const hpPct = Math.max(0, Math.min(100, (hp / maxHp) * 100));
                const blk = h.block ?? 0;
                const figSize = compactHeroes
                  ? 'w-24 h-28 sm:w-28 sm:h-32'
                  : 'w-32 h-40 sm:w-36 sm:h-44';
                const barWidth = compactHeroes ? 'w-24 sm:w-28' : 'w-32 sm:w-36';
                return (
                  <button
                    key={h.tokenId}
                    type="button"
                    onClick={() => setSelectedHeroId(h.tokenId)}
                    className={`relative group flex flex-col items-center cursor-pointer transition-transform pt-2 ${
                      isSelected ? 'scale-105' : 'opacity-85 hover:opacity-100'
                    } ${hp <= 0 ? 'grayscale opacity-50' : ''}`}
                  >
                    {renderUnitPopups(h)}

                    <div
                      style={{ borderColor: isSelected ? '#C9A66B' : h.color || '#A6834B' }}
                      className={`relative ${figSize} rounded-sm border-2 bg-[#141313] overflow-hidden shadow-[0_14px_32px_rgba(0,0,0,0.85)] ${
                        isSelected ? 'ring-2 ring-[#C9A66B]/80' : ''
                      }`}
                    >
                      {h.portraitUrl ? (
                        <img
                          src={h.portraitUrl}
                          alt={h.name}
                          className="w-full h-full object-cover object-top"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center bg-gradient-to-b from-[#231B18] to-[#141313]">
                          <span className="font-gothic text-3xl text-[#FFFDF7]">
                            {h.name.slice(0, 2).toUpperCase()}
                          </span>
                        </div>
                      )}
                      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/95 via-black/70 to-transparent p-1.5 text-left">
                        <div className="font-gothic text-sm text-[#FFFDF7] leading-none truncate">
                          {h.name}
                        </div>
                        <div className="text-[8px] font-display uppercase tracking-wider text-[#C9A66B] mt-0.5">
                          AC {h.armorRating ?? 0} • EN {h.energy ?? 0}/{h.maxEnergy ?? 3}
                        </div>
                      </div>

                      {blk > 0 && (
                        <div className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-sm bg-[#1A2D3D] border border-[#8BB4CE] text-[#D7E9F7] text-[9px] font-display flex items-center gap-1 shadow">
                          <Shield className="w-2.5 h-2.5" />
                          {blk}
                        </div>
                      )}
                    </div>

                    <div className={`mt-1.5 ${barWidth}`}>
                      <div className="h-3 rounded-sm bg-[#141313] border border-[#A6834B]/50 overflow-hidden relative">
                        <div style={{ width: `${hpPct}%` }} className="h-full bg-[#7E2422] transition-all" />
                        <span className="absolute inset-0 flex items-center justify-center text-[9px] font-mono text-[#FFFDF7]">
                          {hp} / {maxHp} HP
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* RIGHT: ENEMIES FORMATION */}
            <div
              className={
                compactEnemies
                  ? 'grid grid-cols-2 gap-x-4 gap-y-5 justify-items-center max-w-sm mx-auto'
                  : 'flex flex-wrap items-center justify-center gap-5'
              }
            >
              {enemies.map((en) => {
                const isTargeted = selectedEnemy?.tokenId === en.tokenId;
                const hp = en.hp ?? 0;
                const maxHp = Math.max(1, en.maxHp ?? 20);
                const hpPct = Math.max(0, Math.min(100, (hp / maxHp) * 100));
                const blk = en.block ?? 0;
                const intent = en.intent;
                const figSize = compactEnemies
                  ? 'w-24 h-24 sm:w-28 sm:h-28'
                  : 'w-32 h-36 sm:w-36 sm:h-40';
                const barWidth = compactEnemies ? 'w-24 sm:w-28' : 'w-32 sm:w-36';
                return (
                  <button
                    key={en.tokenId}
                    type="button"
                    disabled={hp <= 0}
                    onClick={() => setTargetEnemyId(en.tokenId)}
                    className={`relative group flex flex-col items-center cursor-pointer transition-transform pt-2 ${
                      isTargeted ? 'scale-105' : 'opacity-90 hover:opacity-100'
                    } ${hp <= 0 ? 'grayscale opacity-35' : ''}`}
                  >
                    {renderUnitPopups(en)}

                    {/* ENEMY INTENT BADGE */}
                    {hp > 0 && intent ? (
                      <div className="mb-1 px-2 py-0.5 rounded-sm border border-[#C9A66B]/70 bg-[#1B1413]/95 flex items-center gap-1 shadow-lg max-w-full">
                        {intent.type === 'defend' ? (
                          <Shield className="w-3 h-3 text-[#8BB4CE] shrink-0" />
                        ) : intent.type === 'aoe_attack' ? (
                          <Flame className="w-3 h-3 text-[#E06D6B] shrink-0" />
                        ) : (
                          <Swords className="w-3 h-3 text-[#E06D6B] shrink-0" />
                        )}
                        <span className="font-display text-[9px] uppercase tracking-wider text-[#FFFDF7] truncate">
                          {intent.label}
                        </span>
                        <span className="font-mono text-[11px] font-bold text-[#C9A66B] shrink-0">
                          {intent.previewValue}
                        </span>
                      </div>
                    ) : (
                      <div className="h-5" />
                    )}

                    {/* Enemy Figure */}
                    <div
                      style={{ borderColor: isTargeted ? '#FFFDF7' : en.color || '#7E2422' }}
                      className={`relative ${figSize} rounded-sm border-2 bg-[#141313] overflow-hidden shadow-[0_14px_32px_rgba(0,0,0,0.85)] ${
                        isTargeted ? 'ring-2 ring-[#7E2422]' : ''
                      }`}
                    >
                      {en.portraitUrl ? (
                        <img
                          src={en.portraitUrl}
                          alt={en.name}
                          className="w-full h-full object-cover object-top"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center bg-gradient-to-b from-[#291718] to-[#141313]">
                          <Skull className="w-9 h-9 text-[#7E2422]" />
                        </div>
                      )}
                      {isTargeted && hp > 0 && (
                        <span className="absolute top-1.5 right-1.5 p-0.5 rounded-full bg-[#7E2422] border border-[#FFFDF7]">
                          <Crosshair className="w-3 h-3 text-[#FFFDF7]" />
                        </span>
                      )}
                      {blk > 0 && (
                        <div className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-sm bg-[#1A2D3D] border border-[#8BB4CE] text-[#D7E9F7] text-[9px] font-display flex items-center gap-1">
                          <Shield className="w-2.5 h-2.5" />
                          {blk}
                        </div>
                      )}
                      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/95 via-black/70 to-transparent p-1.5 text-left">
                        <div className="font-gothic text-sm text-[#FFFDF7] leading-none truncate">
                          {en.name}
                        </div>
                        <div className="text-[8px] font-display uppercase tracking-wider text-[#E06D6B] mt-0.5">
                          AC {en.armorRating ?? 0}
                        </div>
                      </div>
                    </div>

                    <div className={`mt-1.5 ${barWidth}`}>
                      <div className="h-3 rounded-sm bg-[#141313] border border-[#7E2422]/70 overflow-hidden relative">
                        <div style={{ width: `${hpPct}%` }} className="h-full bg-[#7E2422] transition-all" />
                        <span className="absolute inset-0 flex items-center justify-center text-[9px] font-mono text-[#FFFDF7]">
                          {hp} / {maxHp} HP
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* BOTTOM DECKBUILDER BAR */}
      <div className="relative z-20 border-t-2 border-[#A6834B]/45 bg-[#121010]/95 px-3 sm:px-5 py-2.5 shrink-0">
        <div className="max-w-7xl mx-auto flex flex-col lg:flex-row items-center justify-between gap-3">
          {/* Left: Draw Pile & Energy */}
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="px-2.5 py-1.5 rounded-sm border border-[#A6834B]/40 bg-[#181514] text-center">
              <div className="flex items-center justify-center gap-1 text-[#C9A66B] text-[9px] font-display uppercase">
                <Layers className="w-3 h-3" />
                Draw
              </div>
              <div className="font-gothic text-lg text-[#FFFDF7]">
                {activeHero?.drawPile?.length ?? 0}
              </div>
            </div>

            <div className="w-14 h-14 rounded-full border-2 border-[#C9A66B] bg-gradient-to-br from-[#7E2422] to-[#3A1010] flex flex-col items-center justify-center shadow-[0_0_20px_rgba(197,155,67,0.35)]">
              <span className="font-gothic text-xl text-[#FFFDF7] leading-none">
                {activeHero?.energy ?? 0}/{activeHero?.maxEnergy ?? 3}
              </span>
              <span className="font-display text-[7px] uppercase tracking-widest text-[#F4D98B]">
                Energy
              </span>
            </div>
          </div>

          {/* Center: Scroll-Safe Centered Hand of Battle Cards (never clips leftmost card) */}
          <div className="flex-1 min-w-0 w-full overflow-x-auto slim-scroll py-2">
            <div className="flex items-end gap-2 w-max mx-auto px-2">
              {(activeHero?.hand ?? []).length === 0 ? (
                <div className="font-quill italic text-sm text-[#EFE6D5]/60 px-6 py-8">
                  Tangan kosong — klik End Turn untuk menarik 5 kartu baru &amp; memicu aksi musuh.
                </div>
              ) : (
                (activeHero?.hand ?? []).map((inst) => {
                  const def = cardLookup.get(inst.cardId);
                  if (!def) return null;
                  const style = CARD_STYLE[def.category];
                  const Icon = style.icon;
                  const affordable = canPlayHero && (activeHero?.energy ?? 0) >= def.energyCost;
                  return (
                    <button
                      key={inst.uid}
                      type="button"
                      disabled={!affordable}
                      onClick={() => playCard(inst.uid, def)}
                      className={`group relative w-32 sm:w-36 h-44 sm:h-48 shrink-0 rounded-sm border-2 bg-[#161413] flex flex-col overflow-hidden text-left transition-all cursor-pointer ${
                        style.border
                      } ${
                        affordable
                          ? 'hover:-translate-y-2.5 hover:shadow-[0_12px_24px_rgba(0,0,0,0.9)]'
                          : 'opacity-45 grayscale cursor-not-allowed'
                      }`}
                    >
                      {/* Energy Orb */}
                      <span className="absolute top-1.5 left-1.5 z-10 w-5 h-5 rounded-full bg-[#141313] border border-[#C9A66B] flex items-center justify-center font-mono text-[11px] font-bold text-[#FFFDF7] shadow">
                        {def.energyCost}
                      </span>

                      {/* Card Art */}
                      <div className="h-20 w-full bg-[#100E0E] overflow-hidden relative shrink-0">
                        {def.artUrl ? (
                          <img src={def.artUrl} alt={def.name} className="w-full h-full object-cover" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center bg-[radial-gradient(circle,rgba(197,155,67,0.18),transparent)]">
                            <Icon className="w-7 h-7 text-[#C9A66B]" />
                          </div>
                        )}
                        <div className={`absolute inset-x-0 bottom-0 px-2 py-0.5 text-[8px] font-display uppercase tracking-[0.18em] text-[#FFFDF7] ${style.headerBg}`}>
                          {style.tag}
                        </div>
                      </div>

                      {/* Card Body */}
                      <div className="flex-1 p-2 flex flex-col justify-between bg-[#181514]">
                        <div>
                          <div className="font-display text-[10px] font-semibold text-[#FFFDF7] leading-tight truncate">
                            {def.name}
                          </div>
                          <p className="font-quill text-[10px] text-[#EFE6D5]/80 leading-snug line-clamp-2 mt-0.5">
                            {def.description}
                          </p>
                        </div>
                        <div className="pt-1 border-t border-[#A6834B]/20 flex flex-wrap gap-1 text-[8px] font-mono">
                          {def.damageFormula && (
                            <span className="text-[#E06D6B]">DMG {def.damageFormula}</span>
                          )}
                          {def.blockFormula && (
                            <span className="text-[#8BB4CE]">BLK {def.blockFormula}</span>
                          )}
                          {def.healFormula && (
                            <span className="text-[#8AC49A]">HEAL {def.healFormula}</span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Right: End Turn & Discard Pile */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              disabled={combat.outcome !== 'ongoing'}
              onClick={() => onSend('astra:combat_end_turn')}
              className="wax-seal-btn px-4 py-2.5 text-[11px] font-display uppercase tracking-[0.16em] disabled:opacity-45 cursor-pointer"
            >
              End Turn
            </button>

            <div className="px-2.5 py-1.5 rounded-sm border border-[#A6834B]/30 bg-[#181514] text-center">
              <div className="text-[#EFE6D5]/65 text-[9px] font-display uppercase">Discard</div>
              <div className="font-gothic text-lg text-[#FFFDF7]">
                {activeHero?.discardPile?.length ?? 0}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* SLIDE-OVER COMBAT LOG DRAWER */}
      {logOpen && (
        <div className="absolute top-12 right-3 z-30 w-80 max-h-[60vh] grimoire-dialog flex flex-col overflow-hidden shadow-2xl">
          <div className="grimoire-dialog-header px-3 py-2 flex items-center justify-between">
            <span className="font-display text-[10px] uppercase tracking-wider text-[#FFFDF7]">
              Catatan Kronik Pertempuran
            </span>
            <button type="button" onClick={() => setLogOpen(false)} className="cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-3 space-y-2 text-[11px]">
            {campaign.feed.slice(-20).reverse().map((e) => (
              <div key={e.id} className="p-2 rounded-sm border border-[#A6834B]/20 bg-[#141313]">
                <div className="font-display text-[9px] uppercase text-[#C9A66B]">{e.actorName}</div>
                <div className="font-quill text-xs text-[#FFFDF7]">{e.content}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* VICTORY / DEFEAT OVERLAY */}
      {(combat.outcome === 'victory' || combat.outcome === 'defeat') && (
        <div className="absolute inset-0 z-40 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="grimoire-dialog w-full max-w-md p-6 text-center space-y-4">
            {combat.outcome === 'victory' ? (
              <Trophy className="w-12 h-12 text-[#C9A66B] mx-auto" />
            ) : (
              <Skull className="w-12 h-12 text-[#E06D6B] mx-auto" />
            )}
            <div className="space-y-1">
              <div className="flex items-center justify-center gap-2">
                <CrimsonStar className="w-3 h-3" />
                <h2 className="font-gothic text-3xl text-[#FFFDF7]">
                  {combat.outcome === 'victory' ? 'Kemenangan Mutlak!' : 'Party Tumbang'}
                </h2>
                <CrimsonStar className="w-3 h-3" />
              </div>
              <p className="font-quill italic text-sm text-[#EFE6D5]/80">
                {combat.outcome === 'victory'
                  ? 'Seluruh musuh telah dikalahkan dan XP telah dibagikan kepada party.'
                  : 'Seluruh hero kehabisan HP di medan tempur.'}
              </p>
            </div>
            <FiligreeDivider />
            <button
              type="button"
              onClick={() => onSend('astra:combat_end')}
              className="wax-seal-btn w-full py-2.5 font-display text-xs uppercase tracking-[0.16em] cursor-pointer"
            >
              Kembali ke Peta Dunia
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
