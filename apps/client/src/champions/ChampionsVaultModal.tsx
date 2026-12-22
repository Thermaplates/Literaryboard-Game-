import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Crown,
  Flame,
  Heart,
  Maximize2,
  Search,
  Shield,
  Skull,
  Swords,
  Target,
  X,
  Zap,
} from 'lucide-react';
import {
  CHAMPION_ROLES,
  CHAMPION_ROLE_META,
  ELEMENT_META,
  RARITY_META,
  estimateSkillCardOutputs,
  type ChampionEncounter,
  type ChampionRarity,
  type ChampionRole,
  type ChampionSkillCard,
  type DungeonDirection,
  type PixelSpriteAnimKey,
  type PixelSpriteAsset,
  type ResolvedChampion,
} from '@aetherboard/shared';
import { ElementGlyph } from '../components/CardView';
import { useUiSettings } from '../contexts/UiSettingsContext';
import { FiligreeDivider } from '../components/GothicOrnaments';
import { getSkillArtImgStyle } from './skillArtStyle';
import { SkillDescriptionRich } from './SkillDescriptionRich';
import {
  drawCustomPixelAnimKey,
  drawCustomPixelSprite,
  drawProceduralHeroSprite,
} from './dungeon/pixelSpriteAtlas';

function VaultPixelHeroCanvas({
  champion,
  sprite,
  mode,
  dir,
  moving,
  battleAnim,
}: {
  champion: ResolvedChampion;
  sprite?: PixelSpriteAsset;
  mode: 'explore' | 'battle';
  dir: DungeonDirection;
  moving: boolean;
  battleAnim: PixelSpriteAnimKey;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    let raf = 0;
    const render = (now: number) => {
      raf = window.requestAnimationFrame(render);
      const c = canvasRef.current;
      if (!c) return;
      const ctx = c.getContext('2d');
      if (!ctx) return;

      const w = c.width;
      const h = c.height;
      ctx.clearRect(0, 0, w, h);
      ctx.imageSmoothingEnabled = false;

      const cx = Math.round(w / 2);
      const bottomY = Math.round(h * 0.94);

      // Rich golden-obsidian pedestal shadow beneath feet
      const glow = ctx.createRadialGradient(cx, bottomY, 8, cx, bottomY, 68);
      glow.addColorStop(0, mode === 'battle' ? 'rgba(244, 63, 94, 0.38)' : 'rgba(250, 204, 21, 0.34)');
      glow.addColorStop(0.55, 'rgba(0, 0, 0, 0.65)');
      glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.ellipse(cx, bottomY, 68, 18, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(0, 0, 0, 0.74)';
      ctx.beginPath();
      ctx.ellipse(cx, bottomY, 38, 10, 0, 0, Math.PI * 2);
      ctx.fill();

      const tSec = now / 1000;
      const drew = sprite
        ? mode === 'battle'
          ? drawCustomPixelAnimKey(ctx, sprite, battleAnim, cx, bottomY, tSec, 162, true, false)
          : drawCustomPixelSprite(ctx, sprite, cx, bottomY, dir, moving, tSec, 162, false)
        : false;
      if (!drew) {
        drawProceduralHeroSprite(
          ctx,
          champion.role,
          cx,
          bottomY,
          mode === 'battle' ? 'right' : dir,
          mode === 'battle' ? battleAnim !== 'battle_idle' : moving,
          tSec,
          126,
          false
        );
      }
    };
    raf = window.requestAnimationFrame(render);
    return () => window.cancelAnimationFrame(raf);
  }, [battleAnim, champion.role, dir, mode, moving, sprite]);

  return (
    <div className="relative w-[188px] h-[188px] sm:w-[224px] sm:h-[224px] overflow-visible pointer-events-none">
      {/* 2x oversized bleed canvas centered on feet so tall/large-scale champions (e.g. Sir Aldric) never clip */}
      <canvas
        ref={canvasRef}
        width={480}
        height={480}
        className="pointer-events-none absolute left-1/2 bottom-0 -translate-x-1/2 w-[200%] h-[200%] max-w-none drop-shadow-[0_12px_24px_rgba(0,0,0,0.95)]"
        style={{ imageRendering: 'pixelated' }}
      />
    </div>
  );
}

interface ChampionsVaultModalProps {
  roster: ResolvedChampion[];
  encounters: ChampionEncounter[];
  pixelSprites?: PixelSpriteAsset[];
  selectedCardId?: string;
  canSelectChampion?: boolean;
  onSelectChampion?: (cardId: string) => void;
  onClose: () => void;
}

type DetailTab = 'attribute' | 'power_card' | 'deck' | 'faction';
type SortKey = 'cp' | 'hp' | 'pwr' | 'crit' | 'rarity';

const RARITY_RANK: Record<ChampionRarity, string> = {
  mythic: 'MIT',
  legendary: 'LEG',
  epic: 'EPI',
};

const RARITY_PIPS: Record<ChampionRarity, number> = {
  epic: 3,
  legendary: 4,
  mythic: 5,
};

const RARITY_ORDER: Record<ChampionRarity, number> = {
  mythic: 3,
  legendary: 2,
  epic: 1,
};

export function ChampionsVaultModal({
  roster,
  encounters,
  pixelSprites = [],
  selectedCardId,
  canSelectChampion = false,
  onSelectChampion,
  onClose,
}: ChampionsVaultModalProps) {
  const [vaultSection, setVaultSection] = useState<'champions' | 'bosses'>('champions');
  const [viewMode, setViewMode] = useState<'grid' | 'detail'>('grid');
  const [detailTab, setDetailTab] = useState<DetailTab>('attribute');
  const [artLightboxOpen, setArtLightboxOpen] = useState(false);
  const [skillLightboxCard, setSkillLightboxCard] = useState<ChampionSkillCard | null>(null);
  const [pixelMode, setPixelMode] = useState<'explore' | 'battle'>('explore');
  const [pixelDir, setPixelDir] = useState<DungeonDirection>('down');
  const [pixelMoving, setPixelMoving] = useState<boolean>(false);
  const [battlePreviewAnim, setBattlePreviewAnim] = useState<PixelSpriteAnimKey>('battle_idle');

  const pixelSpriteById = useMemo(() => {
    const map = new Map<string, PixelSpriteAsset>();
    for (const sp of pixelSprites) map.set(sp.id, sp);
    return map;
  }, [pixelSprites]);

  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | ChampionRole>('all');
  const [rarityFilter, setRarityFilter] = useState<'all' | ChampionRarity>('all');
  const [rowFilter, setRowFilter] = useState<'all' | 'front' | 'back'>('all');
  const [factionFilter, setFactionFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<SortKey>('cp');
  const [inspectedCardId, setInspectedCardId] = useState<string>(
    () => selectedCardId || roster[0]?.cardId || ''
  );

  const { elementLogoUrls } = useUiSettings();

  const factions = useMemo(() => {
    const map = new Map<string, { id: string; name: string; count: number }>();
    for (const c of roster) {
      const cur = map.get(c.factionId);
      if (cur) cur.count += 1;
      else map.set(c.factionId, { id: c.factionId, name: c.factionName, count: 1 });
    }
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [roster]);

  const roleCounts = useMemo(() => {
    const counts: Record<ChampionRole, number> = {
      tank: 0,
      fighter: 0,
      marksman: 0,
      assassin: 0,
      mage: 0,
      support: 0,
    };
    for (const c of roster) {
      if (factionFilter !== 'all' && c.factionId !== factionFilter) continue;
      counts[c.role] += 1;
    }
    return counts;
  }, [roster, factionFilter]);

  const filteredChampions = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = roster.filter((c) => {
      if (roleFilter !== 'all' && c.role !== roleFilter) return false;
      if (rarityFilter !== 'all' && c.rarity !== rarityFilter) return false;
      if (rowFilter !== 'all' && c.preferredRow !== rowFilter) return false;
      if (factionFilter !== 'all' && c.factionId !== factionFilter) return false;
      if (q) {
        const hit =
          c.name.toLowerCase().includes(q) ||
          c.factionName.toLowerCase().includes(q) ||
          c.element.toLowerCase().includes(q) ||
          c.role.toLowerCase().includes(q) ||
          c.skillCards.some((s) => s.name.toLowerCase().includes(q));
        if (!hit) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'cp') return b.combatPowerScore - a.combatPowerScore;
      if (sortBy === 'hp') return b.maxHp - a.maxHp;
      if (sortBy === 'pwr') return b.power - a.power;
      if (sortBy === 'crit') return b.critChancePct - a.critChancePct;
      const rDiff = RARITY_ORDER[b.rarity] - RARITY_ORDER[a.rarity];
      return rDiff !== 0 ? rDiff : b.combatPowerScore - a.combatPowerScore;
    });
  }, [roster, search, roleFilter, rarityFilter, rowFilter, factionFilter, sortBy]);

  useEffect(() => {
    if (
      filteredChampions.length > 0 &&
      !filteredChampions.some((c) => c.cardId === inspectedCardId)
    ) {
      setInspectedCardId(filteredChampions[0].cardId);
    }
  }, [filteredChampions, inspectedCardId]);

  const selectedIndex = Math.max(
    0,
    filteredChampions.findIndex((c) => c.cardId === inspectedCardId)
  );
  const selectedChampion: ResolvedChampion | null =
    filteredChampions[selectedIndex] ?? filteredChampions[0] ?? roster[0] ?? null;

  const stepChampion = (delta: number) => {
    if (filteredChampions.length === 0) return;
    const nextIdx =
      (selectedIndex + delta + filteredChampions.length) % filteredChampions.length;
    setInspectedCardId(filteredChampions[nextIdx].cardId);
    setArtLightboxOpen(false);
    setSkillLightboxCard(null);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (skillLightboxCard) {
          setSkillLightboxCard(null);
        } else if (artLightboxOpen) {
          setArtLightboxOpen(false);
        } else if (viewMode === 'detail') {
          setViewMode('grid');
        } else {
          onClose();
        }
      } else if (vaultSection === 'champions' && viewMode === 'detail' && e.key === 'ArrowLeft') {
        stepChampion(-1);
      } else if (vaultSection === 'champions' && viewMode === 'detail' && e.key === 'ArrowRight') {
        stepChampion(1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    viewMode,
    vaultSection,
    selectedIndex,
    filteredChampions,
    artLightboxOpen,
    skillLightboxCard,
    onClose,
  ]);

  const bossRaids = useMemo(
    () => encounters.filter((e) => e.category === 'raid_boss'),
    [encounters]
  );

  const maxCpInList = Math.max(1, ...roster.map((c) => c.combatPowerScore));
  const maxHpInList = Math.max(1, ...roster.map((c) => c.maxHp));

  const renderCardOutputEstimate = (
    sc: ChampionSkillCard,
    champ: ResolvedChampion
  ): string => {
    const out = estimateSkillCardOutputs(sc, champ);
    const parts: string[] = [];
    if (out.damageMax > 0) {
      parts.push(
        `${out.damageLabel} ${out.damageMin.toLocaleString('id-ID')}–${out.damageMax.toLocaleString('id-ID')}`
      );
    }
    if (out.blockMax > 0) {
      parts.push(
        `BLK ${out.blockMin.toLocaleString('id-ID')}–${out.blockMax.toLocaleString('id-ID')}`
      );
    }
    if (out.healMax > 0) {
      parts.push(
        `HEAL ${out.healMin.toLocaleString('id-ID')}–${out.healMax.toLocaleString('id-ID')}`
      );
    }
    return parts.join(' | ');
  };

  return (
    <div
      className="fixed inset-0 z-50 h-[100dvh] w-full overflow-hidden bg-[#0E1111] text-[#FFFDF7] flex flex-col select-none"
      style={{
        backgroundImage:
          'radial-gradient(ellipse 80% 55% at 55% 40%, rgba(28,58,52,0.38), rgba(11,13,14,0.96) 75%)',
      }}
    >
      {/* TOP CODEX BAR */}
      <header className="shrink-0 grimoire-dialog-header safe-x-pad sm:px-6 py-1.5 sm:py-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          {vaultSection === 'champions' && viewMode === 'detail' ? (
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#A6834B]/70 bg-[#181512] hover:bg-[#27211B] px-3 py-1.5 text-xs font-bold text-[#FDE68A] cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Daftar Champions</span>
            </button>
          ) : (
            <div className="flex items-center gap-2 min-w-0">
              <BookOpen className="w-4 h-4 text-[#D4A351] shrink-0" />
              <div className="min-w-0">
                <h2 className="font-gothic text-lg sm:text-2xl text-[#FFFDF7] leading-none truncate">
                  Vault Champions
                </h2>
                <span className="hidden sm:flex items-center gap-1.5 text-[10px] font-quill italic text-[#86EFAC]/75">
                  Champions Codex • {roster.length} Champion Mythic–Epic
                </span>
              </div>
            </div>
          )}

          {vaultSection === 'champions' && viewMode === 'grid' && (
            <>
              <select
                aria-label="Pilih Faksi"
                value={factionFilter}
                onChange={(e) => setFactionFilter(e.target.value)}
                className="rounded-lg border border-[#A6834B]/70 bg-[#171A19] px-2.5 py-1 text-xs font-semibold text-[#FDE68A] focus:outline-none focus:border-[#D4A351] cursor-pointer max-w-[165px] sm:max-w-xs"
              >
                <option value="all">Semua Faksi ({roster.length})</option>
                {factions.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name} ({f.count})
                  </option>
                ))}
              </select>

              <div className="relative hidden md:block w-52">
                <Search className="w-3.5 h-3.5 text-[#C9A66B] absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari Champion / skill..."
                  className="w-full rounded-lg border border-[#8F7A52]/60 bg-[#171A19] pl-8 pr-2.5 py-1 text-xs text-[#FFFDF7] focus:outline-none focus:border-[#D4A351]"
                />
              </div>
            </>
          )}
        </div>

        {/* Right Controls */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setVaultSection('champions');
              setViewMode('grid');
            }}
            className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold cursor-pointer transition ${
              vaultSection === 'champions'
                ? 'border-[#D4A351] bg-[#2B2014] text-[#FDE68A]'
                : 'border-[#8F7A52]/50 bg-[#161918] text-[#D9D9D9]'
            }`}
          >
            Champions ({roster.length})
          </button>
          <button
            type="button"
            onClick={() => setVaultSection('bosses')}
            className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold cursor-pointer transition ${
              vaultSection === 'bosses'
                ? 'border-[#F43F5E] bg-[#450A0A] text-[#FECACA]'
                : 'border-[#8F7A52]/50 bg-[#161918] text-[#D9D9D9]'
            }`}
          >
            <Skull className="w-3 h-3 inline mr-1" />
            Raid Boss ({bossRaids.length})
          </button>

          {vaultSection === 'champions' && viewMode === 'grid' && (
            <>
              <select
                aria-label="Urutkan"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortKey)}
                className="rounded-md border border-[#8F7A52]/70 bg-[#171A19] px-2 py-1 text-[11px] text-[#EAE6DF] cursor-pointer focus:outline-none"
              >
                <option value="cp">Urut: Combat Power</option>
                <option value="hp">Urut: Max HP</option>
                <option value="pwr">Urut: Vault PWR</option>
                <option value="crit">Urut: Crit %</option>
                <option value="rarity">Urut: Rarity</option>
              </select>
              <select
                aria-label="Filter Rarity"
                value={rarityFilter}
                onChange={(e) => setRarityFilter(e.target.value as ChampionRarity | 'all')}
                className="hidden sm:block rounded-md border border-[#8F7A52]/70 bg-[#171A19] px-2 py-1 text-[11px] text-[#EAE6DF] cursor-pointer focus:outline-none"
              >
                <option value="all">Semua Rarity</option>
                <option value="mythic">Mitos (MIT)</option>
                <option value="legendary">Legendaris (LEG)</option>
                <option value="epic">Epik (EPI)</option>
              </select>
              <select
                aria-label="Filter Baris"
                value={rowFilter}
                onChange={(e) => setRowFilter(e.target.value as 'all' | 'front' | 'back')}
                className="hidden lg:block rounded-md border border-[#8F7A52]/70 bg-[#171A19] px-2 py-1 text-[11px] text-[#EAE6DF] cursor-pointer focus:outline-none"
              >
                <option value="all">Semua Baris</option>
                <option value="front">Baris Depan</option>
                <option value="back">Baris Belakang</option>
              </select>
            </>
          )}

          {vaultSection === 'champions' && viewMode === 'detail' && selectedChampion && (
            <span className="hidden sm:inline text-xs font-mono text-[#D9D9D9]/80 px-2">
              {selectedIndex + 1} / {filteredChampions.length} • {selectedChampion.factionName}
            </span>
          )}

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-[#551414] bg-[#1D1515] hover:bg-[#551414]/60 p-1.5 text-[#D9D9D9] hover:text-[#FFFDF7] cursor-pointer"
            title="Tutup Vault"
            aria-label="Tutup Vault"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* =======================================================
          VIEW 1: CODEX PORTRAIT GRID (MATCHES VaultCardModal)
         ======================================================= */}
      {vaultSection === 'champions' && viewMode === 'grid' && (
        <div className="flex-1 min-h-0 flex overflow-hidden">
          {/* Left Vertical Diamond Role Filter Rail */}
          <aside className="w-16 landscape:w-36 sm:w-44 shrink-0 border-r border-[#8F7A52]/25 bg-[#0C0F0F]/80 py-2 sm:py-3 px-1.5 sm:px-3 overflow-y-auto slim-scroll relative">
            <div className="hidden landscape:block sm:block absolute left-[22px] top-6 bottom-6 w-[1px] bg-gradient-to-b from-transparent via-[#8F7A52]/45 to-transparent pointer-events-none" />
            <div className="space-y-1 sm:space-y-1.5 relative z-10">
              <button
                type="button"
                onClick={() => setRoleFilter('all')}
                className={`w-full flex items-center gap-2 rounded-lg px-2 py-1.5 sm:py-2 text-left transition cursor-pointer ${
                  roleFilter === 'all'
                    ? 'bg-gradient-to-r from-[#1A3B32]/90 to-transparent text-[#86EFAC] font-bold'
                    : 'text-[#D9D9D9]/70 hover:text-[#FFFDF7]'
                }`}
              >
                <span
                  className={`w-2.5 h-2.5 rotate-45 border shrink-0 transition ${
                    roleFilter === 'all'
                      ? 'bg-[#C9A66B] border-[#EFE6D5]'
                      : 'bg-[#141717] border-[#8F7A52]/70'
                  }`}
                />
                <span className="text-[10px] sm:text-xs truncate">
                  Semua ({Object.values(roleCounts).reduce((a, b) => a + b, 0)})
                </span>
              </button>

              {CHAMPION_ROLES.map((roleId) => {
                const active = roleFilter === roleId;
                const meta = CHAMPION_ROLE_META[roleId];
                return (
                  <button
                    key={roleId}
                    type="button"
                    onClick={() => setRoleFilter(roleId)}
                    className={`w-full flex items-center justify-between gap-1.5 rounded-lg px-2 py-1.5 sm:py-2 text-left transition cursor-pointer ${
                      active
                        ? 'bg-gradient-to-r from-[#1A3B32]/90 to-transparent font-bold'
                        : 'text-[#D9D9D9]/75 hover:text-[#FFFDF7]'
                    }`}
                    title={meta.bonusSummary}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        style={{
                          backgroundColor: active ? meta.color : '#141717',
                          borderColor: meta.color,
                        }}
                        className="w-2.5 h-2.5 rotate-45 border shrink-0 transition"
                      />
                      <span
                        style={{ color: active ? meta.color : undefined }}
                        className="text-[10px] sm:text-xs truncate"
                      >
                        {meta.label}
                      </span>
                    </div>
                    <span className="hidden sm:inline text-[10px] font-mono text-[#D9D9D9]/60">
                      {roleCounts[roleId]}
                    </span>
                  </button>
                );
              })}
            </div>
          </aside>

          {/* Right Ornate Double-Bordered Portrait Cards Grid */}
          <main className="flex-1 min-h-0 overflow-y-auto slim-scroll p-2.5 sm:p-5">
            {filteredChampions.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs font-quill italic text-[#D9D9D9]/60">
                Tidak ada Champion yang cocok dengan filter ini.
              </div>
            ) : (
              <div className="grid grid-cols-2 landscape:grid-cols-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2.5 sm:gap-4 max-w-6xl mx-auto">
                {filteredChampions.map((c) => {
                  const rank = RARITY_RANK[c.rarity];
                  const pips = RARITY_PIPS[c.rarity];
                  const elMeta = ELEMENT_META[c.element];
                  const roleMeta = CHAMPION_ROLE_META[c.role];
                  const isCurrentSelected = selectedCardId === c.cardId;

                  return (
                    <button
                      key={c.cardId}
                      type="button"
                      onClick={() => {
                        setInspectedCardId(c.cardId);
                        setDetailTab('attribute');
                        setViewMode('detail');
                      }}
                      className={`group relative aspect-[3/4.1] rounded-lg p-[3px] bg-gradient-to-b from-[#9E8A61] via-[#5E523A] to-[#8F7A52] shadow-xl hover:-translate-y-1 hover:from-[#FDE68A] hover:to-[#D4A351] transition-all cursor-pointer text-left ${
                        isCurrentSelected ? 'ring-2 ring-[#FDE68A]' : ''
                      }`}
                    >
                      <div className="relative h-full w-full rounded-[5px] overflow-hidden border border-[#2A2419] bg-[#16191A] flex flex-col justify-between">
                        {/* Full Portrait Art */}
                        {c.artUrl ? (
                          <img
                            src={c.artUrl}
                            alt={c.name}
                            loading="lazy"
                            className="absolute inset-0 w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-300"
                          />
                        ) : (
                          <div
                            className="absolute inset-0 flex items-center justify-center opacity-50"
                            style={{
                              background: `radial-gradient(circle at 50% 35%, ${elMeta?.color ?? '#A6834B'}44, #141617 75%)`,
                            }}
                          >
                            <span style={{ color: elMeta?.color ?? '#D4A351' }}>
                              <ElementGlyph element={c.element} className="w-12 h-12 opacity-60" />
                            </span>
                          </div>
                        )}

                        {/* Inner vignette */}
                        <div
                          className="absolute inset-0 pointer-events-none"
                          style={{
                            background:
                              'linear-gradient(to bottom, rgba(12,14,15,0.6) 0%, transparent 28%, rgba(12,14,15,0.2) 52%, rgba(10,12,13,0.96) 95%)',
                          }}
                        />

                        {/* Top-Left Rarity + Role | Top-Right Faction Emblem & Row */}
                        <div className="relative z-10 p-2 flex items-start justify-between gap-1">
                          <div className="flex flex-col items-start gap-1">
                            <span
                              className="font-gothic text-lg sm:text-xl leading-none drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)]"
                              style={{ color: RARITY_META[c.rarity].color }}
                            >
                              {rank}
                            </span>
                            <span
                              style={{ borderColor: roleMeta.color, color: roleMeta.color }}
                              className="rounded bg-black/85 border px-1.5 py-[1px] text-[8px] font-bold uppercase tracking-wider"
                            >
                              {roleMeta.label}
                            </span>
                          </div>

                          <div className="flex flex-col items-end gap-1 shrink-0">
                            {c.factionEmblemUrl && (
                              <div
                                className="w-9 h-9 sm:w-11 sm:h-11 rounded-full overflow-hidden bg-[#090909] border border-[#D4A351]/70 shadow-[0_3px_10px_rgba(0,0,0,0.9)] flex items-center justify-center"
                                title={`Faksi: ${c.factionName}`}
                              >
                                <img
                                  src={c.factionEmblemUrl}
                                  alt={c.factionName}
                                  loading="lazy"
                                  className="w-full h-full rounded-full object-cover"
                                  draggable={false}
                                />
                              </div>
                            )}
                            <span
                              className={`rounded px-1.5 py-[1px] text-[8px] font-bold border ${
                                c.preferredRow === 'front'
                                  ? 'bg-[#450A0A]/90 border-[#FB7185]/60 text-[#FECACA]'
                                  : 'bg-[#0C2438]/90 border-[#60A5FA]/60 text-[#BAE6FD]'
                              }`}
                            >
                              {c.preferredRow === 'front' ? 'DEPAN' : 'BELAKANG'}
                            </span>
                          </div>
                        </div>

                        {/* Bottom Stats Bar: CP, HP, Element & Stars */}
                        <div className="relative z-10 px-2 pb-2 pt-3 space-y-1">
                          <div className="flex items-end justify-between gap-1">
                            <div className="leading-none space-y-0.5">
                              <div className="flex items-baseline gap-1">
                                <span className="text-[8px] font-semibold uppercase text-[#FDE68A]/80">
                                  CP
                                </span>
                                <span className="font-gothic text-base sm:text-lg text-[#FFFDF7]">
                                  {c.combatPowerScore.toLocaleString('id-ID')}
                                </span>
                              </div>
                              <div className="text-[9px] font-mono text-[#D9D9D9]/85">
                                {c.maxHp.toLocaleString('id-ID')} HP · PWR {c.power}
                              </div>
                            </div>

                            <div className="flex flex-col items-end gap-0.5">
                              <span
                                style={{ color: elMeta?.color ?? '#D4A351' }}
                                className="drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)]"
                              >
                                <ElementGlyph
                                  element={c.element}
                                  className="w-7 h-7 sm:w-8 sm:h-8"
                                />
                              </span>
                              <span className="text-xs leading-none tracking-[0.06em] text-[#FDE68A] drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)]">
                                {'✦'.repeat(pips)}
                              </span>
                            </div>
                          </div>

                          <div className="text-xs font-semibold text-[#FFFDF7] truncate drop-shadow">
                            {c.name}
                          </div>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </main>
        </div>
      )}

      {/* =======================================================
          VIEW 2: CHAMPION DOSSIER DETAIL (MATCHES VaultCardModal)
         ======================================================= */}
      {vaultSection === 'champions' &&
        viewMode === 'detail' &&
        selectedChampion &&
        (() => {
          const rank = RARITY_RANK[selectedChampion.rarity];
          const pips = RARITY_PIPS[selectedChampion.rarity];
          const elMeta = ELEMENT_META[selectedChampion.element];
          const roleMeta = CHAMPION_ROLE_META[selectedChampion.role];
          const powerCard =
            selectedChampion.skillCards.find((s) => s.id === selectedChampion.powerCardId) ??
            selectedChampion.skillCards[selectedChampion.skillCards.length - 1];
          const cpPct = Math.min(
            100,
            Math.max(10, Math.round((selectedChampion.combatPowerScore / maxCpInList) * 100))
          );
          const hpPct = Math.min(
            100,
            Math.max(10, Math.round((selectedChampion.maxHp / maxHpInList) * 100))
          );

          return (
            <div className="flex-1 min-h-0 flex flex-col landscape:grid landscape:grid-cols-12 md:grid md:grid-cols-12 overflow-y-auto landscape:overflow-hidden md:overflow-hidden slim-scroll relative">
              {/* Left Diamond Sub-Tab Rail */}
              <aside className="landscape:col-span-2 md:col-span-2 shrink-0 border-b landscape:border-b-0 md:border-b-0 landscape:border-r md:border-r border-[#8F7A52]/25 bg-[#0C0F0F]/70 px-3 py-1.5 landscape:py-3 lg:py-6 flex landscape:flex-col md:flex-col items-center landscape:items-stretch md:items-stretch gap-1.5 sm:gap-2 overflow-x-auto slim-scroll relative">
                <div className="hidden landscape:block md:block absolute left-[24px] top-10 bottom-10 w-[1px] bg-gradient-to-b from-transparent via-[#8F7A52]/40 to-transparent pointer-events-none" />
                {(
                  [
                    { id: 'attribute', label: 'Atribut & Role' },
                    { id: 'power_card', label: 'Kartu Power' },
                    { id: 'deck', label: `Dek Skill (${selectedChampion.skillCards.length})` },
                    { id: 'faction', label: 'Lore & Faksi' },
                  ] as const
                ).map((tab) => {
                  const active = detailTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setDetailTab(tab.id)}
                      className={`relative z-10 flex items-center gap-2 sm:gap-2.5 rounded-lg px-2.5 py-1.5 sm:py-2 text-xs font-semibold transition whitespace-nowrap cursor-pointer ${
                        active
                          ? 'text-[#86EFAC] bg-gradient-to-r from-[#1A3B32]/85 to-transparent'
                          : 'text-[#D9D9D9]/70 hover:text-[#FFFDF7]'
                      }`}
                    >
                      <span
                        className={`w-2.5 h-2.5 rotate-45 border shrink-0 transition ${
                          active
                            ? 'bg-[#C9A66B] border-[#EFE6D5]'
                            : 'bg-[#141717] border-[#8F7A52]/70'
                        }`}
                      />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </aside>

              {/* Center Champion Artwork Spotlight */}
              <section className="landscape:col-span-5 md:col-span-5 relative flex flex-col items-center justify-between p-3 sm:p-5 min-h-[240px] landscape:min-h-0 md:min-h-0 shrink-0 overflow-hidden">
                <button
                  type="button"
                  onClick={() => stepChampion(-1)}
                  className="absolute left-2 sm:left-3 top-1/2 -translate-y-1/2 z-20 w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-[#141717]/80 hover:bg-[#232826] border border-[#D4A351]/70 flex items-center justify-center text-[#FDE68A] cursor-pointer shadow-lg"
                  title="Champion Sebelumnya"
                >
                  <ChevronLeft className="w-4 h-4 sm:w-5 sm:h-5" />
                </button>

                <button
                  type="button"
                  onClick={() => stepChampion(1)}
                  className="landscape:hidden md:hidden absolute right-2 top-1/2 -translate-y-1/2 z-20 w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-[#141717]/80 hover:bg-[#232826] border border-[#D4A351]/70 flex items-center justify-center text-[#FDE68A] cursor-pointer shadow-lg"
                  title="Champion Berikutnya"
                >
                  <ChevronRight className="w-4 h-4 sm:w-5 sm:h-5" />
                </button>

                <div className="flex-1 min-h-0 w-full flex flex-col items-center justify-center px-8 gap-2">
                  {/* Layered Showcase: Champion Card in the BACK, Live Pixel Sprite standing in FRONT */}
                  <div className="relative flex flex-col items-center justify-center">
                    <div
                      style={{ borderColor: RARITY_META[selectedChampion.rarity].color }}
                      className="relative group w-48 sm:w-60 lg:w-68 aspect-[3/4] rounded-lg border-2 bg-[#141617] overflow-hidden shadow-[0_20px_50px_rgba(0,0,0,0.9)]"
                    >
                      {selectedChampion.artUrl ? (
                        <img
                          src={selectedChampion.artUrl}
                          alt={selectedChampion.name}
                          className="w-full h-full object-cover object-top brightness-90"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center">
                          <Swords className="w-16 h-16 text-[#C9A66B]/40" />
                        </div>
                      )}

                      <div
                        className="absolute inset-0 pointer-events-none"
                        style={{
                          background:
                            'linear-gradient(to bottom, rgba(12,14,15,0.45) 0%, transparent 28%, rgba(10,12,13,0.94) 94%)',
                        }}
                      />

                      <div className="absolute top-2.5 left-2.5 flex flex-col gap-1">
                        <span
                          className="font-gothic text-xl leading-none"
                          style={{ color: RARITY_META[selectedChampion.rarity].color }}
                        >
                          {rank}
                        </span>
                        <span
                          style={{ borderColor: roleMeta.color, color: roleMeta.color }}
                          className="px-2 py-0.5 rounded bg-black/85 border text-[9px] font-bold uppercase"
                        >
                          {roleMeta.label}
                        </span>
                      </div>

                      {selectedChampion.factionEmblemUrl && (
                        <div className="absolute top-2.5 right-2.5 w-11 h-11 rounded-full overflow-hidden bg-[#090909] border border-[#D4A351]/75 shadow-lg">
                          <img
                            src={selectedChampion.factionEmblemUrl}
                            alt={selectedChampion.factionName}
                            className="w-full h-full object-cover"
                          />
                        </div>
                      )}

                      {selectedChampion.artUrl && (
                        <button
                          type="button"
                          onClick={() => setArtLightboxOpen(true)}
                          className="absolute bottom-2 right-2 z-20 inline-flex items-center gap-1 rounded-lg bg-[#0D1010]/85 hover:bg-[#1E2221] border border-[#D4A351]/60 px-2 py-1 text-[10px] font-semibold text-[#FDE68A] cursor-pointer"
                        >
                          <Maximize2 className="w-3 h-3" />
                          Perbesar
                        </button>
                      )}

                      <div className="absolute bottom-2 left-2.5 z-20">
                        <div className="text-xs font-mono text-[#FDE68A]">
                          CP {selectedChampion.combatPowerScore.toLocaleString('id-ID')}
                        </div>
                      </div>
                    </div>

                    {/* Pixel Character Standing Prominently in Front of the Champion Card */}
                    <div className="pointer-events-none absolute -bottom-5 left-1/2 -translate-x-1/2 z-10 flex flex-col items-center">
                      <VaultPixelHeroCanvas
                        champion={selectedChampion}
                        sprite={
                          selectedChampion.pixelSpriteId
                            ? pixelSpriteById.get(selectedChampion.pixelSpriteId)
                            : undefined
                        }
                        mode={pixelMode}
                        dir={pixelDir}
                        moving={pixelMoving}
                        battleAnim={battlePreviewAnim}
                      />
                    </div>
                  </div>

                  {/* 2-Mode Switcher (Eksplorasi vs Battle) + Preview Controls */}
                  <div className="mt-4 flex flex-col items-center gap-1.5">
                    <div className="inline-flex items-center gap-1 p-0.5 rounded-full border border-[#C9A66B]/45 bg-[#120F0E]/95">
                      <button
                        type="button"
                        onClick={() => setPixelMode('explore')}
                        className={`px-3 py-0.5 rounded-full text-[9.5px] font-display uppercase tracking-wider cursor-pointer transition ${
                          pixelMode === 'explore'
                            ? 'bg-[#362614] text-[#FEF08A] border border-[#FACC15]/70'
                            : 'text-[#EFE6D5]/65 hover:text-white'
                        }`}
                      >
                        Eksplorasi
                      </button>
                      <button
                        type="button"
                        onClick={() => setPixelMode('battle')}
                        className={`px-3 py-0.5 rounded-full text-[9.5px] font-display uppercase tracking-wider cursor-pointer transition ${
                          pixelMode === 'battle'
                            ? 'bg-[#551414] text-[#FECACA] border border-[#F43F5E]/75'
                            : 'text-[#EFE6D5]/65 hover:text-white'
                        }`}
                      >
                        Battle
                      </button>
                    </div>

                    {pixelMode === 'explore' ? (
                      <div className="flex items-center gap-1 px-2 py-1 rounded-full border border-[#C9A66B]/40 bg-[#120F0E]/90">
                        {(
                          [
                            ['down', '↓'],
                            ['left', '←'],
                            ['right', '→'],
                            ['up', '↑'],
                          ] as Array<[DungeonDirection, string]>
                        ).map(([d, glyph]) => (
                          <button
                            key={d}
                            type="button"
                            onClick={() => setPixelDir(d)}
                            className={`w-6 h-6 rounded-full text-[10px] font-mono font-bold cursor-pointer transition ${
                              pixelDir === d
                                ? 'bg-[#7E2422] text-[#FFFDF7] border border-[#F4D98B]'
                                : 'bg-[#1C1716] text-[#EFE6D5]/70 hover:text-white'
                            }`}
                            title={`Hadap ${d}`}
                          >
                            {glyph}
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={() => setPixelMoving((v) => !v)}
                          className={`ml-1 px-2 py-0.5 rounded-full text-[9px] font-display uppercase tracking-wider border cursor-pointer ${
                            pixelMoving
                              ? 'border-[#4ADE80]/70 bg-[#14291D] text-[#86EFAC]'
                              : 'border-[#A6834B]/50 bg-[#1C1716] text-[#F4D98B]'
                          }`}
                        >
                          {pixelMoving ? 'Jalan' : 'Diam'}
                        </button>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center justify-center gap-1 px-2 py-1 rounded-full border border-[#F43F5E]/40 bg-[#160E10]/90">
                        {(
                          [
                            ['battle_idle', 'Idle'],
                            ['battle_run', 'Run'],
                            ['battle_attack', 'Attack'],
                            ['battle_skill', 'Skill'],
                            ['battle_buff', 'Buff'],
                            ['battle_hit', 'Hit'],
                            ['battle_dead', 'Dead'],
                          ] as Array<[PixelSpriteAnimKey, string]>
                        ).map(([k, lbl]) => (
                          <button
                            key={k}
                            type="button"
                            onClick={() => setBattlePreviewAnim(k)}
                            className={`px-2 py-0.5 rounded-full text-[9px] font-display uppercase tracking-wider cursor-pointer transition ${
                              battlePreviewAnim === k
                                ? 'bg-[#7E2422] text-[#FFFDF7] border border-[#F4D98B]'
                                : 'bg-[#1C1516] text-[#EFE6D5]/70 hover:text-white'
                            }`}
                          >
                            {lbl}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {canSelectChampion && onSelectChampion && (
                  <button
                    type="button"
                    onClick={() => {
                      onSelectChampion(selectedChampion.cardId);
                      onClose();
                    }}
                    className="mt-2 wax-seal-btn px-5 py-2 rounded-sm font-display text-xs uppercase tracking-[0.16em] text-[#FFFDF7] cursor-pointer"
                  >
                    Gunakan Champion Ini
                  </button>
                )}

                <div className="relative z-10 mt-2 max-w-md text-center px-3 py-1.5 rounded-xl bg-[#0D1010]/75 border border-[#8F7A52]/30 short-ls-hide lg:block">
                  <p className="font-quill italic text-xs sm:text-sm text-[#EAE6DF] leading-snug line-clamp-2">
                    “{selectedChampion.description}”
                  </p>
                </div>
              </section>

              {/* Right Aged Parchment Dossier Sheet */}
              <section className="landscape:col-span-5 md:col-span-5 relative flex items-center justify-center p-2 sm:p-4 landscape:pr-11 md:pr-12 min-h-0 shrink-0 landscape:h-full md:h-full landscape:overflow-hidden md:overflow-hidden">
                <button
                  type="button"
                  onClick={() => stepChampion(1)}
                  className="hidden landscape:flex md:flex absolute right-2 sm:right-3 top-1/2 -translate-y-1/2 z-20 w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-[#141717]/80 hover:bg-[#232826] border border-[#D4A351]/70 items-center justify-center text-[#FDE68A] cursor-pointer shadow-lg"
                  title="Champion Berikutnya"
                >
                  <ChevronRight className="w-4 h-4 sm:w-5 sm:h-5" />
                </button>

                <div className="relative w-full max-w-lg h-auto landscape:h-full md:h-full lg:max-h-[640px] flex flex-col">
                  <div className="hidden sm:block absolute -inset-1 rotate-1 rounded-xl bg-[#A6834B]/15 pointer-events-none" />
                  <div className="relative flex-1 min-h-0 rounded-xl border-2 border-[#A6834B]/80 bg-gradient-to-b from-[#1B1716] via-[#151313] to-[#110F10] shadow-2xl flex flex-col overflow-hidden text-[#FFFDF7]">
                    {/* Dossier Header */}
                    <div className="shrink-0 px-3 py-2.5 lg:px-4 border-b border-[#3C3C3C] bg-[#1E1816] flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        {elementLogoUrls?.[selectedChampion.element] ? (
                          <img
                            src={elementLogoUrls[selectedChampion.element]}
                            alt={elMeta?.label ?? selectedChampion.element}
                            className="w-12 h-12 sm:w-14 sm:h-14 object-contain shrink-0"
                          />
                        ) : (
                          <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-gradient-to-br from-[#FDE68A] via-[#C69C43] to-[#785719] border-2 border-[#FFFDF7]/50 flex items-center justify-center shrink-0">
                            <span className="text-[#1A1309]">
                              <ElementGlyph element={selectedChampion.element} className="w-7 h-7" />
                            </span>
                          </div>
                        )}
                        <div className="min-w-0">
                          <h3 className="font-gothic text-lg sm:text-2xl text-[#FFFDF7] leading-tight truncate">
                            {selectedChampion.name}
                          </h3>
                          <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-[#D9D9D9]/80">
                            <span className="text-sm tracking-widest text-[#FDE68A]">
                              {'✦'.repeat(pips)}
                            </span>
                            <span>• {elMeta?.label ?? selectedChampion.element}</span>
                            <span style={{ color: roleMeta.color }}>• {roleMeta.label}</span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Dossier Tab Body */}
                    <div className="flex-1 min-h-0 overflow-y-auto slim-scroll p-3.5 sm:p-4 space-y-3">
                      {detailTab === 'attribute' && (
                        <>
                          <div className="space-y-2">
                            <div>
                              <div className="flex justify-between text-[11px] mb-1">
                                <span className="text-[#D9D2C5]">Combat Power (CP)</span>
                                <span className="font-mono font-bold text-[#FDE68A]">
                                  {selectedChampion.combatPowerScore.toLocaleString('id-ID')}
                                </span>
                              </div>
                              <div className="h-2 rounded-full bg-[#100E0E] border border-[#C9A66B]/30 overflow-hidden">
                                <div
                                  style={{ width: `${cpPct}%` }}
                                  className="h-full bg-gradient-to-r from-[#A6834B] to-[#FDE68A]"
                                />
                              </div>
                            </div>
                            <div>
                              <div className="flex justify-between text-[11px] mb-1">
                                <span className="text-[#D9D2C5]">Max HP</span>
                                <span className="font-mono font-bold text-[#FCA5A5]">
                                  {selectedChampion.maxHp.toLocaleString('id-ID')} HP
                                </span>
                              </div>
                              <div className="h-2 rounded-full bg-[#100E0E] border border-[#7E2422]/40 overflow-hidden">
                                <div
                                  style={{ width: `${hpPct}%` }}
                                  className="h-full bg-gradient-to-r from-[#7E2422] to-[#EF4444]"
                                />
                              </div>
                            </div>
                          </div>

                          <div className="grid grid-cols-2 gap-2">
                            <div className="p-2 rounded-lg border border-white/10 bg-[#121010]">
                              <div className="text-[9px] text-[#C9A66B] flex items-center gap-1">
                                <Shield className="w-3 h-3 text-[#60A5FA]" /> ARMOR
                              </div>
                              <div className="font-mono text-sm font-bold text-[#FFFDF7]">
                                {selectedChampion.armor.toLocaleString('id-ID')}
                              </div>
                            </div>
                            <div className="p-2 rounded-lg border border-white/10 bg-[#121010]">
                              <div className="text-[9px] text-[#C9A66B] flex items-center gap-1">
                                <Flame className="w-3 h-3 text-[#FB923C]" /> VAULT PWR
                              </div>
                              <div className="font-mono text-sm font-bold text-[#FFFDF7]">
                                {selectedChampion.power.toLocaleString('id-ID')}
                              </div>
                            </div>
                            <div className="p-2 rounded-lg border border-white/10 bg-[#121010]">
                              <div className="text-[9px] text-[#C9A66B] flex items-center gap-1">
                                <Zap className="w-3 h-3 text-[#FACC15]" /> MAX ENERGY
                              </div>
                              <div className="font-mono text-sm font-bold text-[#F4D98B]">
                                {selectedChampion.maxEnergy} EN / Ronde
                              </div>
                            </div>
                            <div className="p-2 rounded-lg border border-white/10 bg-[#121010]">
                              <div className="text-[9px] text-[#C9A66B]">FORMASI</div>
                              <div className="text-xs font-bold text-[#BAE6FD]">
                                {selectedChampion.preferredRow === 'front'
                                  ? 'Baris Depan (Garda)'
                                  : 'Baris Belakang'}
                              </div>
                            </div>
                            <div className="p-2 rounded-lg border border-white/10 bg-[#121010]">
                              <div className="text-[9px] text-[#C9A66B]">BONUS ATK</div>
                              <div className="font-mono text-xs font-bold text-[#FCA5A5]">
                                +{selectedChampion.attackBonusPct}% DMG
                              </div>
                            </div>
                            <div className="p-2 rounded-lg border border-white/10 bg-[#121010]">
                              <div className="text-[9px] text-[#C9A66B]">BONUS DEF / HEAL</div>
                              <div className="font-mono text-xs font-bold text-[#93C5FD]">
                                +{selectedChampion.defenseBonusPct}%
                              </div>
                            </div>
                            <div className="p-2 rounded-lg border border-white/10 bg-[#121010]">
                              <div className="text-[9px] text-[#C9A66B] flex items-center gap-1">
                                <Target className="w-3 h-3 text-[#FACC15]" /> CRIT
                              </div>
                              <div className="font-mono text-xs font-bold text-[#FDE68A]">
                                {selectedChampion.critChancePct}% ({selectedChampion.critMultiplier}x)
                              </div>
                            </div>
                            <div className="p-2 rounded-lg border border-white/10 bg-[#121010]">
                              <div className="text-[9px] text-[#C9A66B] flex items-center gap-1">
                                <Swords className="w-3 h-3 text-[#FCA5A5]" /> PHYSICAL ATK
                              </div>
                              <div className="font-mono text-xs font-bold text-[#FCA5A5]">
                                {selectedChampion.physicalAttack.toLocaleString('id-ID')}
                              </div>
                            </div>
                            <div className="p-2 rounded-lg border border-white/10 bg-[#121010]">
                              <div className="text-[9px] text-[#C9A66B] flex items-center gap-1">
                                <Zap className="w-3 h-3 text-[#C4B5FD]" /> MAGIC POWER
                              </div>
                              <div className="font-mono text-xs font-bold text-[#C4B5FD]">
                                {selectedChampion.magicPower.toLocaleString('id-ID')}
                              </div>
                            </div>
                            <div className="p-2 rounded-lg border border-white/10 bg-[#121010]">
                              <div className="text-[9px] text-[#C9A66B] flex items-center gap-1">
                                <Shield className="w-3 h-3 text-[#818CF8]" /> MAGIC RESIST
                              </div>
                              <div className="font-mono text-xs font-bold text-[#818CF8]">
                                {selectedChampion.magicResist.toLocaleString('id-ID')}
                              </div>
                            </div>
                            <div className="p-2 rounded-lg border border-white/10 bg-[#121010]">
                              <div className="text-[9px] text-[#C9A66B] flex items-center gap-1">
                                <Heart className="w-3 h-3 text-[#34D399]" /> LIFESTEAL
                              </div>
                              <div className="font-mono text-xs font-bold text-[#34D399]">
                                {selectedChampion.lifestealPct}% HP
                              </div>
                            </div>
                          </div>

                          <div
                            style={{ borderColor: roleMeta.color }}
                            className="p-2.5 rounded-lg border bg-[#121010] space-y-1"
                          >
                            <div
                              style={{ color: roleMeta.color }}
                              className="text-[10px] font-display uppercase tracking-wider font-bold"
                            >
                              Role: {roleMeta.label} — {roleMeta.title}
                            </div>
                            <div className="text-[11px] text-[#EFE6D5]/85">
                              {selectedChampion.passiveDesc}
                            </div>
                          </div>
                        </>
                      )}

                      {detailTab === 'power_card' && powerCard && (
                        <div className="space-y-3">
                          <div className="rounded-lg border-2 border-[#C9A66B] bg-gradient-to-br from-[#281516] to-[#121010] p-3.5 space-y-2.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1.5 text-[10px] font-display uppercase tracking-[0.18em] text-[#F4D98B]">
                                <Crown className="w-3.5 h-3.5 text-[#FACC15]" />
                                Kartu Power Utama
                              </span>
                              <span className="px-2 py-0.5 rounded bg-[#551414] border border-[#C9A66B]/60 font-mono text-[10px] text-[#F4D98B]">
                                {powerCard.energyCost} EN · x{powerCard.copiesInDeck ?? 1}
                              </span>
                            </div>

                            {powerCard.artUrl && (
                              <button
                                type="button"
                                onClick={() => setSkillLightboxCard(powerCard)}
                                className="group relative w-full h-52 sm:h-60 rounded-lg overflow-hidden border border-[#C9A66B]/55 bg-[#0D0B0B] cursor-zoom-in block text-left"
                                title="Klik untuk memperbesar gambar kartu power"
                              >
                                <img
                                  src={powerCard.artUrl}
                                  alt={powerCard.name}
                                  style={getSkillArtImgStyle(powerCard)}
                                  className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                                />
                                <span className="absolute bottom-2 right-2 px-2 py-1 rounded bg-black/75 border border-[#C9A66B]/60 text-[10px] font-display uppercase tracking-wider text-[#FDE68A] inline-flex items-center gap-1">
                                  <Maximize2 className="w-3 h-3" />
                                  Perbesar
                                </span>
                              </button>
                            )}

                            <div className="font-gothic text-2xl text-[#FFFDF7] leading-tight">
                              {powerCard.name}
                            </div>
                            <div className="text-xs font-mono font-bold text-[#FCA5A5]">
                              {renderCardOutputEstimate(powerCard, selectedChampion) ||
                                'Efek Strategis'}
                            </div>
                            <div className="text-[10px] font-mono text-[#C9A66B]/85 space-y-0.5">
                              <div>
                                Formula:{' '}
                                {[
                                  powerCard.damageFormula,
                                  powerCard.magicDamageFormula
                                    ? `${powerCard.convertMagicToPhysical ? 'MAG→PHYS: ' : 'MAG: '}${powerCard.magicDamageFormula}`
                                    : '',
                                  powerCard.blockFormula,
                                  powerCard.healFormula,
                                ]
                                  .filter(Boolean)
                                  .join(' / ') || '-'}
                              </div>
                              {powerCard.target === 'enemy_chosen_row' && (
                                <div className="text-[#FDE68A]">
                                  Target: 1 Baris Pilihan (Depan ATAU Belakang; baris lain tidak terkena)
                                </div>
                              )}
                              {powerCard.convertMagicToPhysical && (
                                <div className="text-[#FCA5A5]">
                                  Efek Khusus: Mengonversi seluruh Damage Magic menjadi Physical Damage
                                </div>
                              )}
                            </div>
                            <SkillDescriptionRich
                              card={powerCard}
                              role={selectedChampion.role}
                              className="text-xs text-[#EFE6D5]/90 leading-relaxed"
                            />
                            <p className="text-[11px] font-quill italic text-[#EFE6D5]/70 leading-relaxed">
                              {powerCard.description}
                            </p>
                          </div>
                        </div>
                      )}

                      {detailTab === 'deck' && (
                        <div className="space-y-2">
                          {selectedChampion.skillCards.map((sc) => {
                            const out = renderCardOutputEstimate(sc, selectedChampion);
                            const isPower = sc.id === selectedChampion.powerCardId;
                            return (
                              <div
                                key={sc.id}
                                className={`rounded-lg border p-2.5 flex items-start gap-2.5 ${
                                  isPower
                                    ? 'border-[#C9A66B] bg-[#241616]'
                                    : 'border-[#3C332B] bg-[#121010]'
                                }`}
                              >
                                {sc.artUrl && (
                                  <button
                                    type="button"
                                    onClick={() => setSkillLightboxCard(sc)}
                                    className="group relative w-24 h-28 sm:w-28 sm:h-32 rounded-md overflow-hidden border border-[#C9A66B]/60 bg-[#0D0B0B] shrink-0 cursor-zoom-in"
                                    title={`Perbesar gambar ${sc.name}`}
                                  >
                                    <img
                                      src={sc.artUrl}
                                      alt={sc.name}
                                      style={getSkillArtImgStyle(sc)}
                                      className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                                    />
                                    <span className="absolute bottom-1 right-1 p-1 rounded bg-black/75 border border-[#C9A66B]/50 text-[#FDE68A]">
                                      <Maximize2 className="w-3 h-3" />
                                    </span>
                                  </button>
                                )}
                                <div className="min-w-0 flex-1 space-y-1">
                                  <div className="flex items-center justify-between gap-1">
                                    <span className="font-gothic text-base text-[#FFFDF7] truncate">
                                      {isPower ? '★ ' : ''}
                                      {sc.name}
                                    </span>
                                    <span className="text-[10px] font-mono text-[#F4D98B] shrink-0">
                                      {sc.energyCost} EN · x{sc.copiesInDeck ?? 1}
                                    </span>
                                  </div>
                                  <div className="text-[9px] font-display uppercase text-[#C9A66B]">
                                    {sc.category} ·{' '}
                                    {sc.target === 'enemy_chosen_row'
                                      ? '1 Baris Pilihan'
                                      : sc.target === 'enemy_front_row'
                                        ? 'Baris Depan'
                                        : sc.target === 'enemy_back_row'
                                          ? 'Baris Belakang'
                                          : sc.target}
                                    {sc.convertMagicToPhysical ? ' · Magic→Phys' : ''}
                                    {sc.pierceFrontRow || roleMeta.pierceAllAttacks
                                      ? ' · Tembus Baris'
                                      : ''}
                                  </div>
                                  {out && (
                                    <div className="text-[11px] font-mono font-bold text-[#FCA5A5]">
                                      {out}
                                    </div>
                                  )}
                                  <SkillDescriptionRich
                                    card={sc}
                                    role={selectedChampion.role}
                                    className="text-[11px] text-[#EFE6D5]/90 leading-snug"
                                  />
                                  <p className="text-[10px] font-quill italic text-[#EFE6D5]/65">{sc.description}</p>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {detailTab === 'faction' && (
                        <div className="space-y-3 text-xs text-[#EFE6D5]/85">
                          <div className="flex items-center gap-3 p-3 rounded-lg border border-[#A6834B]/40 bg-[#121010]">
                            {selectedChampion.factionEmblemUrl && (
                              <img
                                src={selectedChampion.factionEmblemUrl}
                                alt={selectedChampion.factionName}
                                className="w-12 h-12 rounded-full object-cover border border-[#C9A66B]"
                              />
                            )}
                            <div>
                              <div className="text-[10px] font-display uppercase text-[#C9A66B]">
                                Faksi Asal
                              </div>
                              <div className="font-gothic text-lg text-[#FFFDF7]">
                                {selectedChampion.factionName}
                              </div>
                            </div>
                          </div>
                          <div className="p-3 rounded-lg border border-white/10 bg-[#121010] space-y-1.5">
                            <div className="text-[10px] font-display uppercase text-[#C9A66B]">
                              Deskripsi Vault
                            </div>
                            <p className="font-quill italic text-sm leading-relaxed">
                              {selectedChampion.description}
                            </p>
                          </div>
                          {selectedChampion.lore && (
                            <div className="p-3 rounded-lg border border-white/10 bg-[#121010] space-y-1.5">
                              <div className="text-[10px] font-display uppercase text-[#C9A66B]">
                                Lore Karakter
                              </div>
                              <p className="font-quill text-xs leading-relaxed">
                                {selectedChampion.lore}
                              </p>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </section>

              {artLightboxOpen && selectedChampion.artUrl && (
                <div
                  className="fixed inset-0 z-[120] grimoire-backdrop flex items-center justify-center p-4 cursor-zoom-out"
                  onClick={() => setArtLightboxOpen(false)}
                >
                  <button
                    type="button"
                    onClick={() => setArtLightboxOpen(false)}
                    className="absolute top-4 right-4 w-9 h-9 rounded-full bg-[#171515]/90 border border-[#D4A351]/70 flex items-center justify-center text-[#FDE68A] cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                  <img
                    src={selectedChampion.artUrl}
                    alt={selectedChampion.name}
                    className="max-h-[92vh] max-w-[94vw] rounded-xl object-contain shadow-2xl border border-[#D4A351]/50"
                    onClick={(e) => e.stopPropagation()}
                  />
                </div>
              )}

              {skillLightboxCard && skillLightboxCard.artUrl && (
                <div
                  className="fixed inset-0 z-[125] grimoire-backdrop flex flex-col items-center justify-center p-4 gap-3 cursor-zoom-out"
                  onClick={() => setSkillLightboxCard(null)}
                >
                  <button
                    type="button"
                    onClick={() => setSkillLightboxCard(null)}
                    className="absolute top-4 right-4 w-9 h-9 rounded-full bg-[#171515]/90 border border-[#D4A351]/70 flex items-center justify-center text-[#FDE68A] cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                  <img
                    src={skillLightboxCard.artUrl}
                    alt={skillLightboxCard.name}
                    className="max-h-[70vh] max-w-[92vw] rounded-xl object-contain shadow-2xl border border-[#D4A351]/60 bg-[#0A0808]"
                    onClick={(e) => e.stopPropagation()}
                  />
                  <div
                    className="max-w-xl w-full rounded-xl border border-[#A6834B]/70 bg-[#151211]/95 px-4 py-3 text-center space-y-1 shadow-xl cursor-default"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="flex flex-wrap items-center justify-center gap-2">
                      <span className="font-gothic text-xl text-[#FFFDF7]">
                        {skillLightboxCard.isPowerCard ? '★ ' : ''}
                        {skillLightboxCard.name}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-[#551414] border border-[#C9A66B]/60 font-mono text-[10px] text-[#F4D98B]">
                        {skillLightboxCard.energyCost} EN · x{skillLightboxCard.copiesInDeck ?? 1}
                      </span>
                    </div>
                    <div className="text-xs font-mono font-bold text-[#FCA5A5]">
                      {renderCardOutputEstimate(skillLightboxCard, selectedChampion) ||
                        'Efek Strategis'}
                    </div>
                    <p className="text-xs text-[#EFE6D5]/80">{skillLightboxCard.description}</p>
                  </div>
                </div>
              )}
            </div>
          );
        })()}

      {/* =======================================================
          TAB 2: RAID BOSS EKSKLUSIF (THE NULL & THERE IS NO GOD)
         ======================================================= */}
      {vaultSection === 'bosses' && (
        <main className="flex-1 min-h-0 overflow-y-auto slim-scroll p-4 sm:p-6">
          <div className="max-w-6xl mx-auto space-y-4">
            <div className="rounded-lg border border-[#F43F5E]/50 bg-[#241114] p-3.5 text-xs text-[#FECACA]">
              Entitas berikut merupakan <strong>Anomali Boss Eksklusif</strong> yang tidak dapat dipilih pemain dan hanya dapat ditantang melalui mode Raid Boss Nightmare.
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {bossRaids.map((enc) => {
                const finalWave = enc.waves[enc.waves.length - 1];
                const boss = finalWave?.enemies.find((e) => e.isBoss) ?? finalWave?.enemies[0];
                return (
                  <div
                    key={enc.id}
                    className="rounded-xl border-2 border-[#7E2422] bg-[#161112] p-4 space-y-3 shadow-xl"
                  >
                    <div className="flex items-start gap-4">
                      {boss?.artUrl ? (
                        <img
                          src={boss.artUrl}
                          alt={boss.name}
                          className="w-24 h-32 rounded-lg object-cover object-top border border-[#F43F5E] shrink-0"
                        />
                      ) : (
                        <div className="w-24 h-32 rounded-lg bg-[#291315] border border-[#F43F5E] flex items-center justify-center shrink-0">
                          <Skull className="w-10 h-10 text-[#F43F5E]" />
                        </div>
                      )}
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="inline-block px-2 py-0.5 rounded bg-[#450A0A] border border-[#F43F5E] text-[9px] font-display uppercase text-[#FECACA]">
                          {boss?.title || 'RAID BOSS'}
                        </div>
                        <h3 className="font-gothic text-2xl text-[#FFFDF7]">{enc.name}</h3>
                        <div className="flex flex-wrap gap-3 text-xs font-mono text-[#F4D98B]">
                          <span>HP: {boss?.maxHp.toLocaleString('id-ID')}</span>
                          <span>ARMOR: {boss?.armor.toLocaleString('id-ID')}</span>
                          <span>{enc.waves.length} Wave</span>
                        </div>
                        <p className="font-quill italic text-xs text-[#EFE6D5]/80">
                          {enc.description}
                        </p>
                      </div>
                    </div>

                    <FiligreeDivider />

                    <div className="space-y-1.5">
                      <div className="text-[10px] font-display uppercase tracking-wider text-[#C9A66B]">
                        Pola Serangan Boss
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        {boss?.intentPattern.map((it, idx) => (
                          <div
                            key={idx}
                            className="p-2 rounded-lg border border-[#7E2422]/50 bg-[#100C0D] text-[11px]"
                          >
                            <div className="font-semibold text-[#FFFDF7]">{it.label}</div>
                            <div className="font-mono text-[10px] text-[#FCA5A5]">
                              {it.kind.toUpperCase()} · {it.value.toLocaleString('id-ID')}
                              {it.statusKind ? ` · +${it.statusKind}` : ''}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </main>
      )}
    </div>
  );
}
