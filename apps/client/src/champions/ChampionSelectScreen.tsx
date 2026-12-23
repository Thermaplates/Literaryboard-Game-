import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Crown,
  Flame,
  Shield,
  Sparkles,
  Swords,
  Wand2,
} from 'lucide-react';
import {
  CHAMPION_ROLE_META,
  ELEMENT_META,
  RARITY_META,
  type ChampionRole,
  type ChampionSkillCard,
  type PixelSpriteAsset,
  type ResolvedChampion,
} from '@aetherboard/shared';
import { GothicAssetButton } from '../components/GothicAssetButton';
import { BattlePixelUnitCanvas } from './dungeon/BattlePixelUnitCanvas';
import { getSkillArtImgStyle } from './skillArtStyle';
import { SkillDescriptionRich } from './SkillDescriptionRich';

interface ChampionSelectScreenProps {
  roster: ResolvedChampion[];
  pixelSprites?: PixelSpriteAsset[];
  initialChampionId?: string;
  onConfirmChampion: (cardId: string) => void;
  onBack: () => void;
  backLabel?: string;
}

type RoleDiamondId = 'tank' | 'striker' | 'marksman' | 'mage' | 'support';

const ROLE_DIAMONDS: {
  id: RoleDiamondId;
  label: string;
  roles: ChampionRole[];
}[] = [
  { id: 'tank', label: 'Tank', roles: ['tank'] },
  { id: 'striker', label: 'Fighter / Assassin', roles: ['fighter', 'assassin'] },
  { id: 'marksman', label: 'Marksman', roles: ['marksman'] },
  { id: 'mage', label: 'Mage', roles: ['mage'] },
  { id: 'support', label: 'Support', roles: ['support'] },
];

const TAG_ROTATIONS = ['-rotate-2', 'rotate-[1.5deg]', '-rotate-1'] as const;

function RoleDiamondIcon({ id, active }: { id: RoleDiamondId; active: boolean }) {
  const strokeColor = active ? '#FFFDF7' : '#C9A66B';
  const common =
    'w-4 h-4 sm:w-5 sm:h-5 [@media(max-height:540px)]:w-3.5 [@media(max-height:540px)]:h-3.5';

  switch (id) {
    case 'tank':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={common}>
          <path
            d="M12 3L5 6v5.5c0 4.6 3 8.4 7 9.5 4-1.1 7-4.9 7-9.5V6l-7-3z"
            fill={active ? '#FFFDF7' : 'none'}
            stroke={strokeColor}
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'striker':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={common}>
          <path
            d="M18.5 4.5L14 9m4.5-4.5l-2 6.5-6.5 6.5-2.5-2.5 6.5-6.5 4.5-4zM6.5 14.5l3 3M5 19l2.5-2.5"
            stroke={strokeColor}
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'marksman':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={common}>
          <path
            d="M7 17c4.5 1.5 9.5-3.5 8-8M7 17L17 7m0 0h-4.5M17 7v4.5M5 19l3-3"
            stroke={strokeColor}
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'mage':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={common}>
          <path
            d="M15.5 8.5a3 3 0 1 0-4.24-4.24 3 3 0 0 0 4.24 4.24zM11.5 12.5L5 19"
            stroke={strokeColor}
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M15.5 8.5L11.5 12.5"
            stroke={strokeColor}
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </svg>
      );
    case 'support':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={common}>
          <path
            d="M12 3l2.1 6.2L20 12l-5.9 2.8L12 21l-2.1-6.2L4 12l5.9-2.8L12 3z"
            fill={active ? '#FFFDF7' : 'none'}
            stroke={strokeColor}
            strokeWidth="1.7"
            strokeLinejoin="round"
          />
        </svg>
      );
  }
}

function SkillFallbackIcon({ skill }: { skill: ChampionSkillCard }) {
  if (skill.isPowerCard) return <Crown className="w-5 h-5 sm:w-6 sm:h-6 text-[#14100E]" />;
  switch (skill.category) {
    case 'attack':
      return <Swords className="w-5 h-5 sm:w-6 sm:h-6 text-[#14100E]" />;
    case 'defend':
      return <Shield className="w-5 h-5 sm:w-6 sm:h-6 text-[#14100E]" />;
    case 'spell':
      return <Wand2 className="w-5 h-5 sm:w-6 sm:h-6 text-[#14100E]" />;
    default:
      return <Sparkles className="w-5 h-5 sm:w-6 sm:h-6 text-[#14100E]" />;
  }
}

function formatSkillCostBadge(skill: ChampionSkillCard): string {
  if (skill.isXCost) return 'X EN';
  const cost = Math.max(0, skill.energyCost ?? 0);
  if (skill.costType === 'health') return `${cost} HP`;
  if (skill.costType === 'essence') return `${cost} ESS`;
  if (skill.costType === 'poison') return `${cost} PSN`;
  return `${cost} EN`;
}

export function ChampionSelectScreen({
  roster,
  pixelSprites = [],
  initialChampionId,
  onConfirmChampion,
  onBack,
  backLabel = 'Kembali',
}: ChampionSelectScreenProps) {
  const [activeRoleDiamond, setActiveRoleDiamond] = useState<RoleDiamondId | null>(null);
  const [previewId, setPreviewId] = useState<string>(
    () => initialChampionId || roster[0]?.cardId || ''
  );
  const [activeSkillIdx, setActiveSkillIdx] = useState<number | null>(null);
  const [pixelAnimKey, setPixelAnimKey] = useState<'battle_idle' | 'battle_attack' | 'battle_skill'>('battle_idle');
  const [pixelAnimTrigger, setPixelAnimTrigger] = useState(0);
  const [isRandomRolling, setIsRandomRolling] = useState(false);

  const filteredRoster = useMemo(() => {
    if (!activeRoleDiamond) return roster;
    const def = ROLE_DIAMONDS.find((d) => d.id === activeRoleDiamond);
    if (!def) return roster;
    return roster.filter((c) => def.roles.includes(c.role));
  }, [roster, activeRoleDiamond]);

  const previewChamp = useMemo(() => {
    return (
      filteredRoster.find((c) => c.cardId === previewId) ??
      filteredRoster[0] ??
      roster.find((c) => c.cardId === previewId) ??
      roster[0] ??
      null
    );
  }, [filteredRoster, roster, previewId]);

  const previewSprite = useMemo(() => {
    if (!previewChamp?.pixelSpriteId) return null;
    return pixelSprites.find((s) => s.id === previewChamp.pixelSpriteId) ?? null;
  }, [previewChamp?.pixelSpriteId, pixelSprites]);

  useEffect(() => {
    setActiveSkillIdx(null);
    setPixelAnimKey('battle_idle');
  }, [previewChamp?.cardId]);

  // Continuous live random shuffle while "?" Random mode is armed, stops only when PILIH is pressed
  useEffect(() => {
    if (!isRandomRolling) return;
    const pool = filteredRoster.length > 0 ? filteredRoster : roster;
    if (pool.length <= 1) return;
    const timer = window.setInterval(() => {
      setPreviewId((curr) => {
        const candidates = pool.filter((c) => c.cardId !== curr);
        const next = candidates[Math.floor(Math.random() * candidates.length)] ?? pool[0];
        return next ? next.cardId : curr;
      });
    }, 115);
    return () => window.clearInterval(timer);
  }, [isRandomRolling, filteredRoster, roster]);

  // Extract up to 5 unique skills for the 5 clean skill medallions
  const uniqueSkills = useMemo(() => {
    if (!previewChamp) return [];
    const seen = new Set<string>();
    const list: ChampionSkillCard[] = [];
    for (const sk of previewChamp.skillCards) {
      const key = sk.name.trim().toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      list.push(sk);
      if (list.length >= 5) break;
    }
    return list;
  }, [previewChamp]);

  const activeSkill =
    activeSkillIdx !== null && uniqueSkills[activeSkillIdx]
      ? uniqueSkills[activeSkillIdx]
      : null;

  const accentColor = previewChamp
    ? ELEMENT_META[previewChamp.element]?.color ?? '#D97706'
    : '#C9A66B';
  const roleLabel = previewChamp
    ? CHAMPION_ROLE_META[previewChamp.role]?.label ?? previewChamp.role
    : '';
  const rarityLabel = previewChamp
    ? RARITY_META[previewChamp.rarity]?.label ?? previewChamp.rarity
    : '';
  const rowLabel = previewChamp?.preferredRow === 'front' ? 'Baris Depan' : 'Baris Belakang';

  const handleToggleRandom = () => {
    const pool = filteredRoster.length > 0 ? filteredRoster : roster;
    if (pool.length === 0) return;
    setActiveSkillIdx(null);
    setIsRandomRolling((prev) => !prev);
  };

  const handleConfirmClick = () => {
    if (isRandomRolling) {
      const pool = filteredRoster.length > 0 ? filteredRoster : roster;
      const landed =
        previewChamp ??
        pool[Math.floor(Math.random() * pool.length)] ??
        roster[0];
      setIsRandomRolling(false);
      if (landed) {
        setPreviewId(landed.cardId);
        onConfirmChampion(landed.cardId);
      }
      return;
    }
    if (previewChamp) {
      onConfirmChampion(previewChamp.cardId);
    }
  };

  return (
    <div
      className="relative h-[100dvh] w-full bg-[#110D0C] text-[#EFE6D5] flex flex-col overflow-hidden select-none"
      onClick={() => {
        if (activeSkillIdx !== null) setActiveSkillIdx(null);
      }}
    >
      {/* Custom Gothic Astrolabe Background + Dynamic Subtle Element Atmosphere */}
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
        <img
          src="/ui/bg-expedition.jpg"
          alt=""
          className="w-full h-full object-cover object-center opacity-90"
        />
        <div
          className="absolute inset-0 transition-all duration-500"
          style={{
            background: `radial-gradient(circle at 74% 48%, ${accentColor}26 0%, rgba(13,10,9,0.58) 54%, rgba(10,8,7,0.84) 100%)`,
          }}
        />
      </div>

      {/* MAIN 3-ZONE STAGE (max-h locked & centered so zoom-out never stretches apart) */}
      <main className="relative z-10 flex-1 min-h-0 w-full max-w-[1480px] max-h-[900px] my-auto mx-auto safe-x-pad safe-top-pad safe-bottom-pad px-3 sm:px-7 lg:px-10 py-2.5 sm:py-6 [@media(max-height:540px)]:py-2 [@media(max-height:540px)]:px-3 flex flex-col md:flex-row items-stretch gap-2 sm:gap-5 lg:gap-7 [@media(max-height:540px)]:gap-3 overflow-hidden">
        {/* ============================================================
            ZONE 1 (LEFT): TITLE + DEADLOCK-STYLE 6-COL PORTRAIT GRID + PILIH
            ============================================================ */}
        <section className="order-3 md:order-1 w-full md:w-[41%] lg:w-[39%] flex flex-col min-h-0 flex-1 md:flex-none justify-between gap-2 sm:gap-4 [@media(max-height:540px)]:gap-1.5">
          {/* Header Title (Desktop & Landscape) */}
          <div className="hidden md:block shrink-0">
            <h1 className="font-condensed font-extrabold text-3xl lg:text-[38px] [@media(max-height:540px)]:text-xl uppercase tracking-[0.1em] text-[#F5ECD9] leading-none">
              Pilih Champion
            </h1>
            <div className="mt-2 [@media(max-height:540px)]:mt-1 h-[2px] w-full bg-[#C9A66B]/60" />
          </div>

          {/* 6-Column Tight Portrait Grid (Zero text labels, desaturated inactive, blazing tilted active!) */}
          <div className="flex-1 min-h-0 overflow-y-auto slim-scroll pr-1.5 py-2.5 [@media(max-height:540px)]:py-1.5">
            {filteredRoster.length === 0 ? (
              <div className="h-full min-h-[120px] flex items-center justify-center border border-dashed border-[#5A4B3C]/60 rounded-[2px] text-xs font-display uppercase tracking-wider text-[#A89E8E]">
                Tidak ada Champion pada role ini
              </div>
            ) : (
              <div className="grid grid-cols-6 gap-1.5 sm:gap-2 [@media(max-height:540px)]:gap-1 px-0.5">
                {filteredRoster.map((champ) => {
                  const isActive = previewChamp?.cardId === champ.cardId;
                  const rarityColor = RARITY_META[champ.rarity]?.color ?? '#C9A66B';
                  const elColor = ELEMENT_META[champ.element]?.color ?? '#F59E0B';
                  return (
                    <button
                      key={champ.cardId}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setIsRandomRolling(false);
                        setPreviewId(champ.cardId);
                      }}
                      title={champ.name}
                      className={`group relative aspect-[2/3] w-full rounded-[1px] overflow-visible cursor-pointer transition-all duration-150 focus:outline-none ${
                        isActive
                          ? 'z-30 -rotate-2 scale-[1.10]'
                          : 'z-10 hover:z-20 hover:scale-[1.04]'
                      }`}
                    >
                      {/* Sharp Zero-Blur Flat Graphic Flame Accent on Active Portrait */}
                      {isActive && (
                        <svg
                          viewBox="0 0 90 44"
                          className="pointer-events-none absolute -top-4 -right-1.5 w-[118%] h-7 z-0"
                        >
                          <path
                            d="M12 44 C10 22, 26 12, 38 19 C44 4, 62 -2, 72 14 C80 7, 88 20, 82 44 Z"
                            fill={elColor}
                          />
                          <path
                            d="M28 44 C26 30, 38 22, 48 27 C52 14, 64 11, 70 25 C75 21, 79 31, 75 44 Z"
                            fill="#FFFDF7"
                          />
                        </svg>
                      )}

                      <span
                        style={
                          isActive
                            ? {
                                boxShadow: `4px 4px 0px ${elColor}, -2px -2px 0px #110D0C`,
                              }
                            : undefined
                        }
                        className={`relative z-10 block w-full h-full overflow-hidden rounded-[1px] bg-[#161210] ${
                          isActive
                            ? 'border-2 border-[#FFFDF7] contrast-[1.06]'
                            : 'border border-[#4A3E33]/85 portrait-ink-inactive group-hover:border-[#C9A66B]'
                        }`}
                      >
                        {champ.artUrl ? (
                          <img
                            src={champ.artUrl}
                            alt={champ.name}
                            loading="lazy"
                            className="w-full h-full object-cover object-top"
                          />
                        ) : (
                          <span className="w-full h-full flex items-center justify-center bg-[#1C1614] text-[#C9A66B]/45">
                            <Swords className="w-4 h-4" />
                          </span>
                        )}

                        {/* Deadlock-style crisp bottom-right rarity corner triangle */}
                        <span
                          className="pointer-events-none absolute bottom-0 right-0 w-2.5 h-2.5 sm:w-3 sm:h-3"
                          style={{
                            clipPath: 'polygon(100% 0, 100% 100%, 0 100%)',
                            backgroundColor: isActive ? '#FFFDF7' : rarityColor,
                          }}
                        />
                      </span>
                    </button>
                  );
                })}

                {/* Iconic "?" Live Random Roulette Tile */}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleToggleRandom();
                  }}
                  title="Mode Acak — kartu terus berganti acak sampai kamu tekan PILIH"
                  style={
                    isRandomRolling
                      ? {
                          boxShadow: `4px 4px 0px ${accentColor}, -2px -2px 0px #110D0C`,
                        }
                      : undefined
                  }
                  className={`relative aspect-[2/3] w-full rounded-[1px] flex flex-col items-center justify-center font-condensed font-extrabold cursor-pointer transition-all duration-150 ${
                    isRandomRolling
                      ? 'z-30 -rotate-2 scale-[1.08] border-2 border-[#FFFDF7] bg-[#7E1E1C] text-[#FFFDF7]'
                      : 'border border-[#5A4B3C]/80 bg-[#1B1614]/90 hover:border-[#F4D98B] hover:bg-[#2A1E1A] text-[#C9A66B] hover:text-[#FFFDF7]'
                  }`}
                >
                  <span className="text-2xl sm:text-3xl leading-none">?</span>
                  {isRandomRolling && (
                    <span className="mt-0.5 text-[8px] sm:text-[9px] uppercase tracking-widest text-[#FDE047]">
                      ACAK
                    </span>
                  )}
                </button>
              </div>
            )}
          </div>

          {/* Bottom Controls: Minimalist PILIH Button + ← KEMBALI */}
          <div className="shrink-0 flex flex-row md:flex-col items-center justify-between md:justify-center gap-2 pt-1 [@media(max-height:540px)]:pt-0.5">
            <button
              type="button"
              onClick={onBack}
              className="md:hidden inline-flex items-center gap-1 px-2 py-2 text-[10.5px] font-display uppercase tracking-[0.14em] text-[#C9A66B] hover:text-[#FFFDF7] cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{backLabel}</span>
            </button>

            <GothicAssetButton
              type="button"
              variant={isRandomRolling ? 'crimson' : 'obsidian'}
              disabled={!previewChamp}
              onClick={handleConfirmClick}
              className="flex-1 md:flex-none md:w-[225px] lg:w-[255px] [@media(max-height:540px)]:w-[175px] h-11 sm:h-[54px] [@media(max-height:540px)]:h-10 px-8 !font-condensed !font-extrabold text-xl sm:text-2xl lg:text-[26px] [@media(max-height:540px)]:text-base !tracking-[0.22em]"
            >
              {isRandomRolling ? 'Stop & Pilih' : 'Pilih'}
            </GothicAssetButton>

            <div className="hidden md:flex w-full items-center justify-start pt-1 [@media(max-height:540px)]:pt-0">
              <button
                type="button"
                onClick={onBack}
                className="inline-flex items-center gap-1.5 text-xs [@media(max-height:540px)]:text-[11px] font-condensed font-bold uppercase tracking-[0.16em] text-[#C9A66B]/85 hover:text-[#FFFDF7] transition cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>{backLabel}</span>
              </button>
            </div>
          </div>
        </section>

        {/* ============================================================
            ZONE 2 (CENTER): 5 VERTICAL ROLE DIAMONDS (ALIGNED TO TOP-MIDDLE)
            ============================================================ */}
        <aside className="order-2 md:order-2 shrink-0 flex flex-row md:flex-col items-center justify-center md:justify-start md:pt-14 [@media(max-height:540px)]:pt-7 gap-3 sm:gap-4 [@media(max-height:540px)]:gap-2 py-0.5 md:py-0 md:px-1">
          {ROLE_DIAMONDS.map((d) => {
            const active = activeRoleDiamond === d.id;
            return (
              <button
                key={d.id}
                type="button"
                title={
                  active
                    ? `${d.label} (Klik lagi untuk tampilkan semua)`
                    : `Filter Role: ${d.label}`
                }
                onClick={(e) => {
                  e.stopPropagation();
                  setActiveRoleDiamond((prev) => (prev === d.id ? null : d.id));
                }}
                className={`group relative w-8 h-8 sm:w-10 sm:h-10 [@media(max-height:540px)]:w-6 [@media(max-height:540px)]:h-6 rotate-45 flex items-center justify-center cursor-pointer transition-all duration-150 focus:outline-none ${
                  active
                    ? 'border-[1.5px] border-[#F4D98B] bg-[#7E1E1C] scale-110 shadow-[0_0_16px_rgba(165,36,34,0.65)]'
                    : 'border border-[#8E744B]/70 bg-[#171210]/90 hover:border-[#C9A66B] hover:bg-[#231B17]'
                }`}
              >
                {active && (
                  <span className="pointer-events-none absolute inset-[3px] border border-[#F4D98B]/65" />
                )}
                <span className="-rotate-45 flex items-center justify-center">
                  <RoleDiamondIcon id={d.id} active={active} />
                </span>
              </button>
            );
          })}
        </aside>

        {/* ============================================================
            ZONE 3 (RIGHT): STYLIZED GRAPHIC MEDALLION SHOWCASE + PIXEL SPRITE + 5 SKILLS
            ============================================================ */}
        <section className="order-1 md:order-3 relative md:flex-1 min-w-0 min-h-0 h-[37dvh] md:h-auto flex items-center justify-center md:justify-end overflow-visible">
          {previewChamp && (
            <div className="relative aspect-square h-[94%] md:h-auto md:w-full md:max-w-[min(50vw,78dvh,640px)] [@media(max-height:540px)]:w-auto [@media(max-height:540px)]:h-[92%] max-h-full max-w-[82vw] flex items-center justify-center">
              {/* Outer Stylized Flat-Graphic Broken Accent Ring & Diagonal Comic Slashes */}
              <svg
                viewBox="0 0 500 500"
                className="pointer-events-none absolute -inset-[6%] w-[112%] h-[112%] overflow-visible"
              >
                <circle
                  cx="250"
                  cy="250"
                  r="236"
                  fill="none"
                  stroke={accentColor}
                  strokeWidth="6"
                  strokeDasharray="190 55 80 45 140 60"
                  opacity="0.85"
                />
                <polygon points="48,145 70,128 60,162" fill={accentColor} opacity="0.85" />
                <polygon points="445,105 472,92 454,126" fill={accentColor} opacity="0.75" />
                <polygon points="462,320 484,310 470,342" fill="#C9A66B" opacity="0.7" />
                <polygon points="34,340 58,325 48,360" fill="#8C211E" opacity="0.9" />
                <polygon
                  points="80,470 430,20 475,45 125,495"
                  fill={accentColor}
                  opacity="0.16"
                />
              </svg>

              {/* Solid Crimson + Element-Tinted Flat Graphic Disc with Framed Champion Artwork */}
              <div
                key={previewChamp.cardId}
                className="pointer-events-none relative w-full h-full rounded-full overflow-hidden border-[3px] border-[#C9A66B]/75 shadow-[0_20px_55px_rgba(0,0,0,0.85)]"
                style={{
                  background: `radial-gradient(circle at 45% 38%, ${accentColor}66 0%, #841E1C 52%, #2B0A0A 100%)`,
                }}
              >
                {previewChamp.artUrl ? (
                  <img
                    src={previewChamp.artUrl}
                    alt={previewChamp.name}
                    className="w-full h-full object-cover object-top scale-[1.04] transition-transform duration-300"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center">
                    <Crown className="w-32 h-32 text-[#F4D98B]/35" />
                  </div>
                )}

                {/* Flat Graphic Comic Halftone & Crimson Rim Vignette */}
                <div
                  className="absolute inset-0 mix-blend-multiply opacity-60"
                  style={{
                    background: `radial-gradient(circle at 50% 42%, transparent 46%, #3D0B0B 88%, #140808 100%)`,
                  }}
                />
                {/* Subtle Diagonal Graphic Highlight Bar */}
                <div
                  className="absolute inset-0 opacity-20 mix-blend-screen"
                  style={{
                    background: `linear-gradient(128deg, transparent 28%, ${accentColor} 46%, transparent 56%)`,
                  }}
                />
                {/* Bottom Dark Ink Scrim for Razor-Sharp Typography Contrast */}
                <div
                  className="absolute inset-x-0 bottom-0 h-[44%]"
                  style={{
                    background:
                      'linear-gradient(to top, rgba(14,10,9,0.95) 0%, rgba(14,10,9,0.68) 48%, transparent 100%)',
                  }}
                />
                {/* Inner Fine Gold Graphic Rim */}
                <div className="absolute inset-[2.5%] rounded-full border border-[#F4D98B]/35" />
              </div>

              {/* Faction Emblem Graphic Seal Top-Left on the Circle Rim */}
              {previewChamp.factionEmblemUrl && (
                <div
                  className="pointer-events-none hidden sm:flex [@media(max-height:540px)]:hidden absolute top-[6%] left-[4%] w-12 h-12 lg:w-14 lg:h-14 rounded-full p-[2px] shadow-[0_6px_18px_rgba(0,0,0,0.85)] z-20"
                  style={{ backgroundColor: accentColor }}
                >
                  <div className="w-full h-full rounded-full overflow-hidden bg-[#140E0D] border border-[#140E0D]">
                    <img
                      src={previewChamp.factionEmblemUrl}
                      alt={previewChamp.factionName}
                      className="w-full h-full rounded-full object-cover scale-[1.08]"
                    />
                  </div>
                </div>
              )}

              {/* Intentional Mini UI Preview Box for Chibi / Pixel Sprite (No floating style clash!) */}
              {previewSprite && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setPixelAnimKey((prev) =>
                      prev === 'battle_attack' ? 'battle_skill' : 'battle_attack'
                    );
                    setPixelAnimTrigger((n) => n + 1);
                  }}
                  title="Klik untuk preview animasi serang unit pixel"
                  style={{
                    boxShadow: `4px 4px 0px ${accentColor}`,
                  }}
                  className="group absolute -left-[4%] sm:-left-[10%] lg:-left-[12%] bottom-[2%] sm:bottom-[4%] [@media(max-height:540px)]:-left-[6%] [@media(max-height:540px)]:bottom-[2%] w-[88px] h-[96px] sm:w-[116px] sm:h-[124px] lg:w-[130px] lg:h-[138px] [@media(max-height:540px)]:w-[78px] [@media(max-height:540px)]:h-[84px] bg-[#120E0D]/95 border border-[#C9A66B]/85 rounded-[1px] flex flex-col overflow-hidden z-30 cursor-pointer focus:outline-none transition-transform hover:-translate-y-0.5"
                >
                  {/* Crisp Mini Header Strip */}
                  <div className="shrink-0 w-full px-1.5 py-0.5 border-b border-[#C9A66B]/40 bg-[#1B1513] flex items-center justify-between">
                    <span className="font-condensed font-bold text-[8.5px] sm:text-[10px] uppercase tracking-[0.14em] text-[#E6D6B8]">
                      Unit
                    </span>
                    <span
                      className="font-condensed font-bold text-[8px] sm:text-[9px] uppercase tracking-wider"
                      style={{ color: accentColor }}
                    >
                      Tap
                    </span>
                  </div>
                  {/* Framed Pixel Stage (100% fit so both chibi & colossus sprites never clip!) */}
                  <div
                    className="relative flex-1 w-full flex items-center justify-center overflow-hidden"
                    style={{
                      backgroundImage:
                        'linear-gradient(to bottom, rgba(20,15,13,0.92) 0%, rgba(28,21,18,0.96) 80%, rgba(12,9,8,1) 80%)',
                    }}
                  >
                    <BattlePixelUnitCanvas
                      sprite={previewSprite}
                      animKey={pixelAnimKey}
                      triggerKey={pixelAnimTrigger}
                      facingLeft={false}
                      className="w-full h-full"
                    />
                  </div>
                </button>
              )}

              {/* LOCKED TO MEDALLION BOTTOM-RIGHT: Bold Condensed Typography + Sharp Skewed Tags + 5 Circular Skills */}
              <div className="absolute inset-x-0 md:inset-x-auto md:right-0 -bottom-2 sm:-bottom-3 [@media(max-height:540px)]:-bottom-1 z-30 flex flex-col items-center md:items-end justify-end gap-1.5 sm:gap-2.5 [@media(max-height:540px)]:gap-1 max-w-full md:max-w-[76%] px-1">
                {/* Name & Sharp Skewed Condensed Graphic Tag Strips */}
                <div className="text-center md:text-right max-w-full">
                  {isRandomRolling && (
                    <div
                      style={{ backgroundColor: accentColor, boxShadow: '2px 2px 0px #110D0C' }}
                      className="inline-block mb-1 px-2 py-0.5 rounded-[1px] font-condensed font-extrabold text-[10px] sm:text-xs uppercase tracking-[0.16em] text-[#110C0A] -rotate-1"
                    >
                      ROULETTE ACAK — TEKAN PILIH UNTUK BERHENTI
                    </div>
                  )}
                  <h2 className="font-condensed font-extrabold text-[clamp(1.25rem,2.6vw,2.65rem)] [@media(max-height:540px)]:text-xl uppercase tracking-[0.04em] leading-[0.96] text-[#FFFDF7] drop-shadow-[3px_3px_0px_rgba(12,9,8,0.95)] line-clamp-2 break-words">
                    {isRandomRolling ? '??? ACAK ???' : previewChamp.name}
                  </h2>
                  <div className="mt-1.5 sm:mt-2 [@media(max-height:540px)]:mt-1 flex flex-wrap items-center justify-center md:justify-end gap-1.5 sm:gap-2">
                    {[rarityLabel, roleLabel, rowLabel].map((tag, idx) => (
                      <span
                        key={tag}
                        style={{
                          backgroundColor: idx === 0 ? accentColor : '#D6B170',
                          boxShadow: '2px 2px 0px #110D0C',
                        }}
                        className={`${TAG_ROTATIONS[idx]} px-2 sm:px-2.5 py-0.5 [@media(max-height:540px)]:px-1.5 [@media(max-height:540px)]:py-px rounded-[1px] text-[#110C0A] text-[11px] sm:text-[13px] [@media(max-height:540px)]:text-[10px] font-condensed font-extrabold uppercase tracking-[0.12em] leading-none`}
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>

                {/* 5 Circular High-Contrast Skill Medallions + Clean 1px Dark Popover Tooltip */}
                <div
                  className="relative flex items-center justify-center md:justify-end gap-1.5 sm:gap-2.5 [@media(max-height:540px)]:gap-1.5 pt-0.5"
                  onClick={(e) => e.stopPropagation()}
                >
                  {activeSkill && (
                    <div className="absolute bottom-full mb-2.5 right-0 left-auto w-[min(86vw,310px)] sm:w-[320px] bg-[#14100E]/96 border border-[#C9A66B]/80 rounded-[1px] p-3 shadow-[0_14px_34px_rgba(0,0,0,0.9)] z-40 text-left">
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <span className="font-display font-bold text-xs sm:text-sm uppercase tracking-[0.08em] text-[#F4D98B] truncate">
                          {activeSkill.name}
                        </span>
                        <span className="shrink-0 px-1.5 py-0.5 rounded-[1px] bg-[#7E1E1C] text-[#FFFDF7] font-display font-bold text-[10px] uppercase tracking-wider">
                          {formatSkillCostBadge(activeSkill)}
                        </span>
                      </div>
                      <div className="text-[11px] sm:text-xs leading-relaxed text-[#EFE6D5]/90">
                        <SkillDescriptionRich card={activeSkill} role={previewChamp.role} />
                      </div>
                      {activeSkill.isPowerCard && (
                        <div className="mt-1.5 inline-flex items-center gap-1 text-[9.5px] font-display uppercase tracking-wider text-[#FACC15]">
                          <Flame className="w-3 h-3" />
                          <span>Ultimate Skill</span>
                        </div>
                      )}
                    </div>
                  )}

                  {uniqueSkills.map((skill, idx) => {
                    const isOpen = activeSkillIdx === idx;
                    return (
                      <button
                        key={`${skill.id}-${idx}`}
                        type="button"
                        onClick={() => setActiveSkillIdx((prev) => (prev === idx ? null : idx))}
                        title={skill.name}
                        style={{
                          borderColor: isOpen ? '#FFFDF7' : accentColor,
                          boxShadow: isOpen ? `0 0 16px ${accentColor}` : '0 4px 12px rgba(0,0,0,0.75)',
                        }}
                        className={`relative w-9 h-9 sm:w-12 sm:h-12 lg:w-13 lg:h-13 [@media(max-height:540px)]:w-8 [@media(max-height:540px)]:h-8 rounded-full border-2 overflow-hidden cursor-pointer transition-all duration-150 focus:outline-none ${
                          isOpen ? 'scale-110' : 'hover:scale-108'
                        }`}
                      >
                        {skill.artUrl ? (
                          <img
                            src={skill.artUrl}
                            alt={skill.name}
                            style={getSkillArtImgStyle(skill)}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <span
                            className="w-full h-full flex items-center justify-center"
                            style={{
                              background: `linear-gradient(180deg, ${accentColor} 0%, #8C6D3B 100%)`,
                            }}
                          >
                            <SkillFallbackIcon skill={skill} />
                          </span>
                        )}
                        {skill.isPowerCard && (
                          <span className="pointer-events-none absolute top-0.5 right-1 w-2 h-2 rotate-45 bg-[#FACC15] border border-[#14100E]" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
