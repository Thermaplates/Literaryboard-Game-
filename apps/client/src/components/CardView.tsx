import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import {
  Aperture,
  Brain,
  CloudLightning,
  Cog,
  Compass,
  Crosshair,
  Crown,
  Dna,
  Droplet,
  Flame,
  FlaskConical,
  Gem,
  Leaf,
  Link2,
  Lock,
  Moon,
  Mountain,
  Orbit,
  RefreshCw,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Skull,
  Snowflake,
  Sparkles,
  Sun,
  Volume2,
  Waves,
  Wind,
  Zap,
} from 'lucide-react';
import {
  ELEMENT_META,
  RARITY_META,
  type CardDefinition,
  type ElementType,
  type FactionDefinition,
  type UnitScoreBreakdown,
} from '@aetherboard/shared';
import { useUiSettings } from '../contexts/UiSettingsContext';
import { Hologram3DCanvas } from './Hologram3DCanvas';
import { WebGLCardShader } from './WebGLCardShader';

interface CardViewProps {
  card: CardDefinition;
  faction?: FactionDefinition;
  effectivePower?: number;
  breakdown?: UnitScoreBreakdown;
  armor?: number;
  shield?: boolean;
  resilient?: boolean;
  resilientRoundsLeft?: number;
  chaosMode?: boolean;
  immune?: boolean;
  overloadImmune?: boolean;
  taunt?: boolean;
  tempPower?: number;
  locked?: boolean;
  bounty?: boolean;
  orderReady?: boolean;
  orderUsed?: boolean;
  bonusTags?: Array<{ label: string; tone: 'moss' | 'carmine' | 'brass' | 'dark' }>;
  usesStatus?: { remaining: number; max: number };
  className?: string;
  compact?: boolean;
  interactive?: boolean;
  enableWebGLShader?: boolean;
  enableHologram?: boolean;
  fxEnabled?: boolean;
}

const ROW_TAG: Record<string, string> = {
  front: 'Depan',
  back: 'Blkg',
  any: 'Bebas',
};

const ELEMENT_AURA: Record<
  ElementType,
  { a: string; b: string }
> = {
  fire: { a: '#FF6B4A', b: '#FFD166' },
  steel: { a: '#CBD5E1', b: '#38BDF8' },
  shadow: { a: '#A855F7', b: '#991B1B' },
  void: { a: '#38BDF8', b: '#D946EF' },
  flesh: { a: '#34D399', b: '#A3E635' },
  arcane: { a: '#F59E0B', b: '#FEF08A' },
  frost: { a: '#67E8F9', b: '#E0F2FE' },
  storm: { a: '#FACC15', b: '#60A5FA' },
  blood: { a: '#EF4444', b: '#FDA4AF' },
  aether: { a: '#FDE68A', b: '#FFFDF7' },
  nature: { a: '#22C55E', b: '#86EFAC' },
  venom: { a: '#A3E635', b: '#4ADE80' },
  clockwork: { a: '#FB923C', b: '#FDE047' },
  psychic: { a: '#E879F9', b: '#818CF8' },
  earth: { a: '#D97706', b: '#92400E' },
  water: { a: '#0EA5E9', b: '#7DD3FC' },
  wind: { a: '#2DD4BF', b: '#CCFBF1' },
  sound: { a: '#F472B6', b: '#C084FC' },
  gravity: { a: '#818CF8', b: '#312E81' },
  chaos: { a: '#EC4899', b: '#F43F5E' },
};

export function ElementGlyph({
  element,
  className = 'w-4 h-4',
}: {
  element: ElementType;
  className?: string;
}) {
  const { elementLogoUrls } = useUiSettings();
  const customUrl = elementLogoUrls?.[element];
  if (customUrl) {
    return (
      <img
        src={customUrl}
        alt={ELEMENT_META[element]?.label ?? element}
        className={`${className} object-contain`}
        draggable={false}
      />
    );
  }
  if (element === 'fire') return <Flame className={className} />;
  if (element === 'steel') return <Shield className={className} />;
  if (element === 'shadow') return <Moon className={className} />;
  if (element === 'void') return <Orbit className={className} />;
  if (element === 'flesh') return <Dna className={className} />;
  if (element === 'frost') return <Snowflake className={className} />;
  if (element === 'storm') return <CloudLightning className={className} />;
  if (element === 'blood') return <Droplet className={className} />;
  if (element === 'aether') return <Sun className={className} />;
  if (element === 'nature') return <Leaf className={className} />;
  if (element === 'venom') return <FlaskConical className={className} />;
  if (element === 'clockwork') return <Cog className={className} />;
  if (element === 'psychic') return <Brain className={className} />;
  if (element === 'earth') return <Mountain className={className} />;
  if (element === 'water') return <Waves className={className} />;
  if (element === 'wind') return <Wind className={className} />;
  if (element === 'sound') return <Volume2 className={className} />;
  if (element === 'gravity') return <Compass className={className} />;
  if (element === 'chaos') return <Aperture className={className} />;
  return <Sparkles className={className} />;
}

/**
 * Reusable 3-layer card renderer (`flow.md` section 3) with resilient WebP/tunnel retry:
 * Layer 1 (z-0): Artwork image (up to 2 automatic retries) or faction gradient + element emblem
 * Layer 2 (z-10): Custom/Faction transparent PNG border or Gothic CSS frame
 * Layer 3 (z-20): Dynamic HUD (effective power, armor, element/row pill, nameplate, status tags)
 */
export function CardView({
  card,
  faction,
  effectivePower,
  breakdown,
  armor,
  shield,
  resilient,
  resilientRoundsLeft,
  chaosMode,
  immune,
  overloadImmune,
  taunt,
  tempPower,
  locked,
  bounty,
  orderReady,
  orderUsed,
  bonusTags = [],
  usesStatus,
  className = '',
  compact = false,
  interactive = true,
  enableWebGLShader = false,
  enableHologram = false,
  fxEnabled = true,
}: CardViewProps) {
  const themeColor = faction?.themeColor || '#1E1A1A';
  const accentColor = faction?.accentColor || '#D4A351';
  const rarity = card.rarity ?? 'common';
  const rarityMeta = RARITY_META[rarity];
  const elAura = ELEMENT_AURA[card.element] ?? ELEMENT_AURA.arcane;
  const isHighRarity =
    rarity === 'epic' || rarity === 'legendary' || rarity === 'mythic';
  const frameColor = rarityMeta.borderColor;
  const elementColor = ELEMENT_META[card.element]?.color ?? accentColor;
  const borderImg = card.borderImageUrl || faction?.defaultBorderImageUrl || '';
  const isInfinite = Boolean(card.infinitePower || breakdown?.isInfinite);
  const displayPower = effectivePower ?? card.power;
  const displayArmor = armor ?? card.armor ?? 0;
  const displayTempPower = tempPower ?? card.tempPower ?? 0;
  const hasShield = shield ?? Boolean(card.shield);
  const hasResilient = resilient ?? Boolean(card.resilient);
  const isImmune = immune ?? Boolean(card.immune);
  const isOverloadImmune = overloadImmune ?? Boolean(card.overloadImmune);
  const hasTaunt = taunt ?? Boolean(card.taunt);
  const isLocked = Boolean(locked);
  const hasOrder = Boolean(card.orderEffect && card.orderEffect !== 'none' && !orderUsed);
  const hasDeathwish = Boolean(card.deathwishEffect && card.deathwishEffect !== 'none');
  const hasBounty = Boolean(bounty);

  const [imgState, setImgState] = useState<'loading' | 'loaded' | 'error'>(
    card.artImageUrl ? 'loading' : 'error'
  );
  const [retryCount, setRetryCount] = useState(0);
  const [borderFailed, setBorderFailed] = useState(false);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const prevArtUrlRef = useRef<string | undefined>(card.artImageUrl);

  const wrapRef = useRef<HTMLDivElement | null>(null);
  const innerRef = useRef<HTMLDivElement | null>(null);
  const tiltRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const tiltRafRef = useRef<number>(0);

  useEffect(() => {
    return () => {
      if (tiltRafRef.current) cancelAnimationFrame(tiltRafRef.current);
    };
  }, []);

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') return;
    if (!fxEnabled || !interactive || !wrapRef.current || !innerRef.current) return;
    const rect = wrapRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const nx = Math.max(-1, Math.min(1, ((e.clientX - rect.left) / rect.width) * 2 - 1));
    const ny = Math.max(-1, Math.min(1, ((e.clientY - rect.top) / rect.height) * 2 - 1));
    const maxDeg = compact ? 10 : 14;
    if (tiltRafRef.current) cancelAnimationFrame(tiltRafRef.current);
    tiltRafRef.current = requestAnimationFrame(() => {
      tiltRef.current = { x: nx, y: ny };
      if (!innerRef.current) return;
      innerRef.current.style.setProperty('--rx', `${(-ny * maxDeg).toFixed(2)}deg`);
      innerRef.current.style.setProperty('--ry', `${(nx * maxDeg).toFixed(2)}deg`);
      innerRef.current.style.setProperty('--mx', `${((nx * 0.5 + 0.5) * 100).toFixed(1)}%`);
      innerRef.current.style.setProperty('--my', `${((ny * 0.5 + 0.5) * 100).toFixed(1)}%`);
    });
  };

  const handlePointerLeave = () => {
    if (tiltRafRef.current) cancelAnimationFrame(tiltRafRef.current);
    tiltRafRef.current = requestAnimationFrame(() => {
      tiltRef.current = { x: 0, y: 0 };
      if (!innerRef.current) return;
      innerRef.current.style.setProperty('--rx', '0deg');
      innerRef.current.style.setProperty('--ry', '0deg');
      innerRef.current.style.setProperty('--mx', '50%');
      innerRef.current.style.setProperty('--my', '35%');
    });
  };

  useEffect(() => {
    if (prevArtUrlRef.current === card.artImageUrl) return;
    prevArtUrlRef.current = card.artImageUrl;
    setRetryCount(0);
    setImgState(card.artImageUrl ? 'loading' : 'error');
  }, [card.artImageUrl]);

  useEffect(() => {
    setBorderFailed(false);
  }, [borderImg]);

  useEffect(() => {
    if (!card.artImageUrl || imgState !== 'error' || retryCount >= 2) return;
    const t = setTimeout(() => {
      setRetryCount((c) => c + 1);
      setImgState('loading');
    }, 700);
    return () => clearTimeout(t);
  }, [card.artImageUrl, imgState, retryCount]);

  const artSrc = card.artImageUrl
    ? retryCount > 0
      ? `${card.artImageUrl}${card.artImageUrl.includes('?') ? '&' : '?'}r=${retryCount}`
      : card.artImageUrl
    : '';

  useEffect(() => {
    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth > 0 && imgState !== 'loaded') {
      setImgState('loaded');
    }
  }, [artSrc, imgState]);

  const powerColor = isInfinite
    ? '#F472B6'
    : effectivePower === undefined
      ? '#FFFDF7'
      : displayPower > card.power
        ? '#7AA384'
        : displayPower < card.power
          ? '#E06D6B'
          : '#FFFDF7';

  const rowLabel =
    card.type === 'weather'
      ? card.tags?.includes('Power') || faction?.id === 'faction_orchestrator'
        ? 'POWER'
        : 'Cuaca'
      : card.effect === 'spy_draw'
        ? 'Spy'
        : ROW_TAG[card.row];

  const hasAura = fxEnabled && isHighRarity && !isLocked;
  const hasRingMask =
    fxEnabled && !isLocked && (rarity === 'legendary' || rarity === 'mythic');
  const mistOpacity =
    rarity === 'mythic' ? 0.96 : rarity === 'legendary' ? 0.72 : 0.42;
  const outerAuraClass =
    !fxEnabled || isLocked
      ? ''
      : rarity === 'mythic'
        ? 'mythic-outer-aura'
        : rarity === 'legendary'
          ? 'legendary-outer-aura'
          : rarity === 'epic'
            ? 'epic-outer-aura'
            : rarity === 'rare'
              ? 'rare-outer-aura'
              : '';
  const auraStyle =
    rarity === 'mythic'
      ? ({ '--aura-a': '#F43F5E', '--aura-b': '#38BDF8' } as CSSProperties)
      : rarity === 'legendary'
        ? ({ '--aura-a': '#F59E0B', '--aura-b': '#FDE68A' } as CSSProperties)
        : hasAura
          ? ({ '--aura-a': '#C084FC', '--aura-b': elAura.a } as CSSProperties)
          : undefined;

  return (
    <div
      ref={wrapRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      onPointerCancel={handlePointerLeave}
      className={`card-3d-wrap relative aspect-[3/4] w-full select-none ${className}`}
    >
      <div
        ref={innerRef}
        style={auraStyle}
        className={`card-3d-inner relative w-full h-full rounded-lg ${outerAuraClass}`}
      >
        {/* Outer Elemental Swirling Mist (inside 3D-tilting inner container so mist tilts 1:1!) */}
        {hasAura && (
          <div
            style={{ opacity: mistOpacity }}
            className={`card-mist-outer ${compact ? 'card-mist-outer-compact' : ''}`}
          >
            <div className="card-mist-cloud-a" />
            <div className="card-mist-cloud-b" />
          </div>
        )}

        {/* Clipped Inner Card Face */}
        <div className="relative w-full h-full overflow-hidden rounded-lg bg-[#141313]">
          {/* Base Fallback Gradient (always underneath while image loads or on error) */}
          <div
            className={`absolute inset-0 z-0 flex items-center justify-center ${
              artSrc && imgState === 'loading' ? 'animate-pulse' : ''
            }`}
            style={{
              background: `radial-gradient(circle at 50% 35%, ${accentColor}30 0%, ${themeColor} 58%, #141313 100%)`,
            }}
          >
            <div
              className="opacity-25 flex items-center justify-center"
              style={{ color: accentColor }}
            >
              <ElementGlyph
                element={card.element}
                className={compact ? 'w-9 h-9' : 'w-14 h-14'}
              />
            </div>
          </div>

          {/* Layer 1 (z-1): Character Artwork (cached-image fix preserved) */}
          {artSrc && imgState !== 'error' && (
            <img
              ref={imgRef}
              src={artSrc}
              alt={card.name}
              loading="lazy"
              decoding="async"
              onLoad={() => setImgState('loaded')}
              onError={() => setImgState('error')}
              className={`absolute inset-0 z-[1] w-full h-full object-cover text-transparent ${
                isLocked ? 'grayscale-[45%] brightness-75' : ''
              }`}
              draggable={false}
            />
          )}

          {/* Layer 1.5 (z-3): Real WebGL GLSL Fragment Shader (only on focal cards) */}
          {fxEnabled && enableWebGLShader && (
            <WebGLCardShader
              element={card.element}
              rarity={rarity}
              tiltRef={tiltRef}
              className="absolute inset-0 z-[3] mix-blend-screen"
            />
          )}

          {/* Layer 1.7 (z-4): Lightweight 3D Wireframe Hologram Projection */}
          {fxEnabled && enableHologram && (
            <Hologram3DCanvas
              element={card.element}
              rarity={rarity}
              tiltRef={tiltRef}
              size={compact ? 'sm' : 'lg'}
              showGrid={!compact}
              className="absolute inset-0 z-[4]"
            />
          )}

          {/* Subtle bottom vignette for readable nameplate */}
          <div className="absolute inset-x-0 bottom-0 h-2/3 z-[5] bg-gradient-to-t from-[#141313] via-[#141313]/65 to-transparent pointer-events-none" />

          {/* Layer 1.9 (z-6): GPU Holographic Foil Sweep & Tilt-Reactive Glare */}
          {fxEnabled && !isLocked && rarity !== 'common' && (
            <>
              <div
                className={`absolute inset-0 z-[6] holo-foil-overlay ${
                  rarity === 'mythic'
                    ? 'holo-foil-idle opacity-90'
                    : rarity === 'legendary'
                      ? 'holo-foil-idle opacity-65'
                      : rarity === 'epic'
                        ? 'holo-foil-idle opacity-45'
                        : 'opacity-25'
                }`}
              />
              <div className="absolute inset-0 z-[6] holo-glare-overlay" />
            </>
          )}

          {/* Inner Rarity Rim Glow */}
          {hasAura && (
            <>
              <div
                className="card-mist-inner z-[7]"
                style={{ opacity: mistOpacity }}
              />
              <div
                className="pointer-events-none absolute inset-0 z-[8] rounded-lg"
                style={{
                  boxShadow: `inset 0 0 ${
                    rarity === 'mythic' ? '18px' : rarity === 'legendary' ? '13px' : '9px'
                  } ${frameColor}66`,
                }}
              />
            </>
          )}

          {/* Hollow Perimeter Energy Ring (Legendary = Molten Gold / Mythic = Prismatic) */}
          {hasRingMask && (
            <div
              className={`${
                rarity === 'mythic' ? 'mythic-ring-mask' : 'legendary-ring-mask'
              } pointer-events-none absolute inset-0 z-[12]`}
            />
          )}

          {/* Layer 2 (z-10): Transparent Border PNG or Rarity-Distinct Gothic Frame */}
          {borderImg && !borderFailed ? (
            <img
              src={borderImg}
              alt=""
              loading="lazy"
              decoding="async"
              onError={() => setBorderFailed(true)}
              className="absolute inset-0 z-10 w-full h-full object-fill pointer-events-none"
              draggable={false}
            />
          ) : (
            <div
              className={`absolute inset-0 z-10 pointer-events-none rounded-lg ${
                rarity === 'common' ? 'border-[1.5px]' : 'border-2'
              }`}
              style={{ borderColor: frameColor }}
            >
              {rarity !== 'common' && (
                <div
                  className="absolute inset-[3px] rounded-[5px] border"
                  style={{
                    borderColor:
                      rarity === 'mythic'
                        ? 'rgba(253, 230, 138, 0.55)'
                        : rarity === 'legendary'
                          ? 'rgba(253, 230, 138, 0.48)'
                          : `${frameColor}55`,
                  }}
                />
              )}
              {(rarity === 'epic' || rarity === 'legendary' || rarity === 'mythic') && (
                <>
                  <span
                    className="absolute top-0.5 left-0.5 w-2 h-2 border-t-2 border-l-2 rounded-tl-[2px]"
                    style={{ borderColor: rarity === 'legendary' ? '#FDE68A' : frameColor }}
                  />
                  <span
                    className="absolute top-0.5 right-0.5 w-2 h-2 border-t-2 border-r-2 rounded-tr-[2px]"
                    style={{ borderColor: rarity === 'legendary' ? '#FDE68A' : frameColor }}
                  />
                  <span
                    className="absolute bottom-0.5 left-0.5 w-2 h-2 border-b-2 border-l-2 rounded-bl-[2px]"
                    style={{ borderColor: rarity === 'legendary' ? '#FDE68A' : frameColor }}
                  />
                  <span
                    className="absolute bottom-0.5 right-0.5 w-2 h-2 border-b-2 border-r-2 rounded-br-[2px]"
                    style={{ borderColor: rarity === 'legendary' ? '#FDE68A' : frameColor }}
                  />
                </>
              )}
            </div>
          )}

          {/* Layer 3 (z-20): Dynamic HUD */}
      <div className="relative z-20 h-full flex flex-col justify-between p-1">
        {/* Top Row: Power + TP + Armor (left) & Rarity + Element/Row (right) */}
        <div className="flex items-start justify-between gap-0.5">
          <div className="flex flex-wrap items-center gap-0.5">
            <div
              className={`h-5 px-1 rounded bg-[#141313]/92 border flex items-center justify-center font-gothic leading-none shadow ${
                isInfinite
                  ? 'min-w-[24px] text-base'
                  : displayPower >= 1000
                    ? 'min-w-[28px] text-[9px]'
                    : displayPower >= 100
                      ? 'min-w-[26px] text-[11px]'
                      : 'min-w-[20px] text-sm'
              }`}
              style={{ borderColor: frameColor, color: powerColor }}
            >
              {isInfinite ? '∞' : displayPower}
            </div>
            {displayTempPower > 0 && (
              <div
                className="h-4 px-1 rounded bg-[#0F766E]/95 border border-[#5EEAD4] flex items-center gap-0.5 text-[8px] font-bold text-[#ECFEFF]"
                title={`Temporary Points (${displayTempPower} TP — menahan damage & debuff)`}
              >
                <Sparkles className="w-2 h-2 text-[#99F6E4]" />
                <span>TP{displayTempPower}</span>
              </div>
            )}
            {displayArmor > 0 && (
              <div
                className="h-4 px-1 rounded bg-[#1E293B]/95 border border-[#94A3B8] flex items-center gap-0.5 text-[9px] font-bold text-[#FFFDF7]"
                title={`Armor ${displayArmor}`}
              >
                <Shield className="w-2 h-2 text-[#94A3B8]" />
                <span>{displayArmor}</span>
              </div>
            )}
            {usesStatus && usesStatus.max > 0 && (
              <div
                className={`h-4 px-1 rounded border flex items-center text-[8px] font-extrabold tracking-tight leading-none shadow ${
                  usesStatus.remaining <= 0
                    ? 'bg-[#7F1D1D]/95 border-[#FCA5A5] text-[#FEE2E2]'
                    : 'bg-[#2C1F0E]/95 border-[#E5C07B] text-[#FDE68A]'
                }`}
                title={
                  usesStatus.remaining <= 0
                    ? `Kuota habis (0/${usesStatus.max} per duel)`
                    : `Sisa pemakaian: ${usesStatus.remaining}/${usesStatus.max} per duel`
                }
              >
                {usesStatus.remaining <= 0
                  ? 'HABIS'
                  : `${usesStatus.remaining}/${usesStatus.max}`}
              </div>
            )}
          </div>

          <div className="flex flex-col items-end gap-0.5 shrink-0">
            <div className="inline-flex items-center gap-0.5 px-1 py-0.5 rounded bg-[#141313]/85 border border-[#3C3C3C] text-[8px] font-semibold text-[#FFFDF7]">
              <span style={{ color: elementColor }}>
                <ElementGlyph
                  element={card.element}
                  className={compact ? 'w-3.5 h-3.5' : 'w-5 h-5'}
                />
              </span>
              <span>{rowLabel}</span>
            </div>
            {rarity !== 'common' && (
              <div
                className="inline-flex items-center gap-0.5 px-1 py-[1px] rounded text-[7px] font-extrabold tracking-wide leading-none shadow"
                style={{
                  background:
                    rarity === 'mythic'
                      ? 'linear-gradient(90deg, #BE123C, #7E22CE, #0284C7)'
                      : rarity === 'legendary'
                        ? 'linear-gradient(90deg, #92400E, #D97706)'
                        : rarity === 'epic'
                          ? 'rgba(88, 28, 135, 0.92)'
                          : 'rgba(12, 74, 110, 0.9)',
                  border: `1px solid ${frameColor}`,
                  color: rarity === 'legendary' ? '#FEF3C7' : '#FFFDF7',
                }}
                title={`Rarity: ${rarityMeta.label}`}
              >
                {rarity === 'mythic' ? (
                  <Sparkles className="w-2 h-2" />
                ) : rarity === 'legendary' ? (
                  <Crown className="w-2 h-2" />
                ) : rarity === 'epic' ? (
                  <Gem className="w-2 h-2" />
                ) : null}
                <span>
                  {card.ritualOnly
                    ? 'RITUAL'
                    : compact
                      ? rarityMeta.label.slice(0, 3).toUpperCase()
                      : rarityMeta.badge}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Bottom: Status Tags + Gothic Nameplate */}
        <div className="space-y-0.5">
          {(() => {
            const badges: Array<{ key: string; label: string; node: ReactNode }> = [];
            if (hasTaunt && !isLocked) {
              badges.push({
                key: 'taunt',
                label: 'TAUNT',
                node: (
                  <span
                    key="taunt"
                    className="inline-flex items-center gap-0.5 text-[7px] font-extrabold px-1 py-0.2 rounded bg-[#B45309] border border-[#FDE68A] text-[#FFFDF7]"
                    title="Taunt — Lawan wajib menyerang unit ini lebih dulu"
                  >
                    <ShieldAlert className="w-2 h-2 text-[#FEF3C7]" />
                    TAUNT
                  </span>
                ),
              });
            }
            if (hasBounty) {
              badges.push({
                key: 'bounty',
                label: 'BNT',
                node: (
                  <span
                    key="bounty"
                    className="inline-flex items-center gap-0.5 text-[7px] font-bold px-1 py-0.2 rounded bg-[#7E2422] border border-[#FBBF24]/70 text-[#FFFDF7]"
                    title="Target Buruan (Bounty)"
                  >
                    <Crosshair className="w-2 h-2 text-[#FBBF24]" />
                    BNT
                  </span>
                ),
              });
            }
            if (hasOrder && !isLocked) {
              badges.push({
                key: 'order',
                label: 'ORD',
                node: (
                  <span
                    key="order"
                    className={`inline-flex items-center gap-0.5 text-[7px] font-bold px-1 py-0.2 rounded ${
                      orderReady
                        ? 'bg-[#D4A351] text-[#141313] animate-pulse'
                        : 'bg-[#2B2418] border border-[#A6834B]/70 text-[#D4A351]'
                    }`}
                    title={orderReady ? 'Order Siap Diaktifkan' : 'Kemampuan Order'}
                  >
                    <Zap className="w-2 h-2" />
                    ORD
                  </span>
                ),
              });
            }
            if (hasDeathwish && !isLocked) {
              badges.push({
                key: 'dw',
                label: 'DW',
                node: (
                  <span
                    key="dw"
                    className="inline-flex items-center gap-0.5 text-[7px] font-bold px-1 py-0.2 rounded bg-[#6D28D9] text-[#FFFDF7]"
                    title="Wasiat Terakhir (Deathwish)"
                  >
                    <Skull className="w-2 h-2" />
                    DW
                  </span>
                ),
              });
            }
            if (hasShield) {
              badges.push({
                key: 'shield',
                label: 'SHD',
                node: (
                  <span
                    key="shield"
                    className="inline-flex items-center gap-0.5 text-[7px] font-bold px-1 py-0.2 rounded bg-[#0369A1] text-[#FFFDF7]"
                    title="Shield (SHD) — Menangkis 1x serangan, kutukan, atau skill penghancur"
                  >
                    <ShieldCheck className="w-2 h-2" />
                    SHD
                  </span>
                ),
              });
            }
            if (chaosMode) {
              badges.push({
                key: 'chaos',
                label: 'CHAOS MODE',
                node: (
                  <span
                    key="chaos"
                    className="inline-flex items-center text-[7px] font-extrabold tracking-wider px-1 py-0.2 rounded bg-gradient-to-r from-[#7E22CE] to-[#BE123C] border border-[#F43F5E] text-[#FFFDF7] animate-pulse shadow"
                    title="CHAOS MODE — Shield & TP dilebur menjadi Power; akan menghilang setelah ronde ini"
                  >
                    CHAOS MODE
                  </span>
                ),
              });
            }
            if (hasResilient) {
              const roundsBadge =
                typeof resilientRoundsLeft === 'number' && resilientRoundsLeft > 0
                  ? `${resilientRoundsLeft}R`
                  : 'RES';
              badges.push({
                key: 'res',
                label: roundsBadge,
                node: (
                  <span
                    key="res"
                    className="inline-flex items-center gap-0.5 text-[7px] font-bold px-1 py-0.2 rounded bg-[#4B6352] border border-[#86EFAC]/50 text-[#FFFDF7]"
                    title={
                      typeof resilientRoundsLeft === 'number' && resilientRoundsLeft > 0
                        ? `Bertahan di papan selama ${resilientRoundsLeft} ronde lagi`
                        : 'Resilient (RES) — Bertahan di papan saat berganti ke ronde berikutnya'
                    }
                  >
                    <RefreshCw className="w-2 h-2" />
                    {roundsBadge}
                  </span>
                ),
              });
            }
            if (isImmune) {
              badges.push({
                key: 'imm',
                label: 'IMM',
                node: (
                  <span
                    key="imm"
                    className="inline-flex items-center gap-0.5 text-[7px] font-bold px-1 py-0.2 rounded bg-[#5B21B6] text-[#FFFDF7]"
                    title="Immune (IMM) — Kebal; tidak bisa dipilih sebagai target langsung skill lawan"
                  >
                    IMM
                  </span>
                ),
              });
            }
            if (isOverloadImmune) {
              badges.push({
                key: 'stbl',
                label: 'STBL',
                node: (
                  <span
                    key="stbl"
                    className="inline-flex items-center gap-0.5 text-[7px] font-bold px-1 py-0.2 rounded bg-[#A6834B] text-[#141313]"
                    title="Kebal Overload (STBL) — Baris/unit terlindungi dari penalti Overload"
                  >
                    <Zap className="w-2 h-2" />
                    STBL
                  </span>
                ),
              });
            }
            if (isLocked) {
              badges.push({
                key: 'lock',
                label: 'LOCK',
                node: (
                  <span
                    key="lock"
                    className="inline-flex items-center gap-0.5 text-[7px] font-bold px-1 py-0.2 rounded bg-[#551414] border border-[#E06D6B] text-[#FFFDF7]"
                    title="Locked (LOCK) — Order, Deathwish, Taunt, dan efek pasif dimatikan"
                  >
                    <Lock className="w-2 h-2" />
                    LOCK
                  </span>
                ),
              });
            }
            if (breakdown?.isLinked) {
              badges.push({
                key: 'link',
                label: 'LINK',
                node: (
                  <span key="link" className="inline-flex items-center gap-0.5 text-[7px] font-bold px-1 py-0.2 rounded bg-[#4B6352] text-[#FFFDF7]">
                    <Link2 className="w-2 h-2" />
                    LINK
                  </span>
                ),
              });
            }
            if (breakdown?.isResonant && !breakdown?.isLinked) {
              badges.push({
                key: 'rnt',
                label: 'RNT +1',
                node: (
                  <span
                    key="rnt"
                    className="inline-flex items-center gap-0.5 text-[7px] font-bold px-1 py-0.2 rounded bg-[#1E3A3A] border border-[#2DD4BF]/70 text-[#99F6E4]"
                    title={breakdown.chainLabel ?? 'Reaksi Elemen (+1)'}
                  >
                    <Sparkles className="w-2 h-2" />
                    RNT +1
                  </span>
                ),
              });
            }
            if (breakdown?.isOverloaded) {
              badges.push({
                key: 'ol',
                label: '-3',
                node: (
                  <span key="ol" className="inline-flex items-center gap-0.5 text-[7px] font-bold px-1 py-0.2 rounded bg-[#7E2422] text-[#FFFDF7]">
                    <Zap className="w-2 h-2" />
                    -3
                  </span>
                ),
              });
            }
            bonusTags.forEach((t, i) => {
              badges.push({
                key: `bonus_${i}`,
                label: t.label,
                node: (
                  <span
                    key={`bonus_${i}`}
                    className={`text-[7px] font-bold px-1 py-0.2 rounded ${
                      t.tone === 'brass'
                        ? 'bg-[#A6834B] text-[#141313]'
                        : t.tone === 'carmine'
                          ? 'bg-[#7E2422] text-[#FFFDF7]'
                          : t.tone === 'moss'
                            ? 'bg-[#4B6352] text-[#FFFDF7]'
                            : 'bg-[#3C3C3C] text-[#FFFDF7]'
                    }`}
                  >
                    {t.label}
                  </span>
                ),
              });
            });

            if (badges.length === 0) return null;
            const maxVisible = compact ? 3 : badges.length;
            const visibleBadges = badges.slice(0, maxVisible);
            const overflowBadges = badges.slice(maxVisible);

            return (
              <div className="flex flex-wrap gap-0.5">
                {visibleBadges.map((b) => b.node)}
                {overflowBadges.length > 0 && (
                  <span
                    className="text-[7px] font-extrabold px-1 py-0.2 rounded bg-[#1F1A1A] border border-[#A6834B]/70 text-[#FDE68A]"
                    title={`Status lainnya: ${overflowBadges.map((b) => b.label).join(', ')}`}
                  >
                    +{overflowBadges.length}
                  </span>
                )}
              </div>
            );
          })()}

          <div
            className="rounded px-1 py-0.5 text-center shadow-sm border"
            style={{
              backgroundColor:
                rarity === 'mythic'
                  ? '#1F0F18'
                  : rarity === 'legendary'
                    ? '#FEF3C7'
                    : '#FFFDF7',
              borderColor: rarity === 'common' ? '#3C3C3C' : frameColor,
            }}
          >
            <div
              className={`font-gothic leading-tight truncate ${
                compact ? 'text-[10px]' : 'text-xs'
              }`}
              style={{
                color: rarity === 'mythic' ? '#FFFDF7' : '#141313',
              }}
            >
              {card.name}
            </div>
          </div>
        </div>
      </div>
      </div>
      </div>
    </div>
  );
}
