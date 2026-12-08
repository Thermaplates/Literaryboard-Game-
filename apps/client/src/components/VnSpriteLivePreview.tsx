import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Crown,
  Eye,
  FlipHorizontal2,
  Grid3x3,
  Minus,
  Move,
  Plus,
  RotateCcw,
  Sparkles,
  Swords,
} from 'lucide-react';
import {
  CAMPAIGN_EXPRESSION_PRESETS,
} from '@aetherboard/shared';
import type {
  CampaignChapter,
  CampaignCharacter,
  CampaignConfig,
  CampaignDialogueLine,
} from '../data/campaign';
import {
  computeStageActors,
  getSpeakerNameColor,
  getStageActorStyle,
  resolveSceneBg,
  type StageActor,
} from '../utils/vnStage';

type CharacterPreviewSlot = 'left' | 'center' | 'right' | 'duo';

interface SpriteTransformPatch {
  spriteScale?: number;
  spriteOffsetX?: number;
  spriteOffsetY?: number;
  spriteFlipX?: boolean;
}

type VnSpriteLivePreviewProps =
  | {
      mode: 'character';
      config: CampaignConfig;
      character: CampaignCharacter;
      onUpdateCharacter: (patch: Partial<CampaignCharacter>) => void;
      onSelectCharacter?: (charId: string) => void;
    }
  | {
      mode: 'scene';
      config: CampaignConfig;
      lines: CampaignDialogueLine[];
      lineIdx: number;
      onSelectLineIdx: (idx: number) => void;
      fallbackBgUrl?: string;
      chapter?: CampaignChapter | null;
      onUpdateLine: (idx: number, patch: Partial<CampaignDialogueLine>) => void;
      onUpdateCharacter: (charId: string, patch: Partial<CampaignCharacter>) => void;
    };

function clampVal(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function roundHalf(val: number): number {
  return Math.round(val * 2) / 2;
}

function formatXLabel(offsetX: number): string {
  if (Math.abs(offsetX) < 0.25) return 'Tengah (0%)';
  return offsetX < 0 ? `Kiri ${Math.abs(offsetX)}%` : `Kanan +${offsetX}%`;
}

function formatYLabel(offsetY: number): string {
  if (Math.abs(offsetY) < 0.25) return 'Bawaan (0%)';
  return offsetY > 0 ? `Kebawah +${offsetY}%` : `Ke atas ${Math.abs(offsetY)}%`;
}

export function VnSpriteLivePreview(props: VnSpriteLivePreviewProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [showGrid, setShowGrid] = useState(true);
  const [slotPreview, setSlotPreview] = useState<CharacterPreviewSlot>(() =>
    props.mode === 'character'
      ? props.character.isProtagonist
        ? 'left'
        : 'duo'
      : 'center'
  );
  const [bgOverrideUrl, setBgOverrideUrl] = useState<string>('');
  const [previewExprKey, setPreviewExprKey] = useState<string>('');
  const [editScope, setEditScope] = useState<'character' | 'line'>('character');
  const [selectedActorKey, setSelectedActorKey] = useState<string>('');
  const [dragState, setDragState] = useState<{
    actorKey: string;
    startClientX: number;
    startClientY: number;
    baseX: number;
    baseY: number;
    targetMode: 'character' | 'line';
    targetCharId?: string;
    targetLineIdx?: number;
  } | null>(null);

  // Sync default character preview slot when switching active character
  const activeCharacterId = props.mode === 'character' ? props.character.id : '';
  const activeCharacterIsMc = props.mode === 'character' ? Boolean(props.character.isProtagonist) : false;
  useEffect(() => {
    if (props.mode !== 'character') return;
    setSlotPreview(activeCharacterIsMc ? 'left' : 'duo');
    setPreviewExprKey('');
  }, [props.mode, activeCharacterId, activeCharacterIsMc]);

  // Reset scope when moving between lines in scene mode
  const sceneLineIdx = props.mode === 'scene' ? props.lineIdx : 0;
  useEffect(() => {
    if (props.mode !== 'scene') return;
    setSelectedActorKey('');
  }, [props.mode, sceneLineIdx]);

  // Build background options in character mode
  const bgOptions: Array<{ label: string; url: string }> = [];
  if (props.config.prologueBgUrl) {
    bgOptions.push({ label: 'Background Prolog', url: props.config.prologueBgUrl });
  }
  for (const ch of props.config.chapters) {
    if (ch.bgUrl) {
      bgOptions.push({ label: `Ch.${ch.number}: ${ch.title}`, url: ch.bgUrl });
    }
  }

  // Compute rendered scene/actors depending on mode
  let stageBgUrl: string | undefined;
  let isBlackNarration = false;
  let sceneLabel = '';
  let speakerName = '';
  let speakerRole = '';
  let speakerAccent: CampaignDialogueLine['accent'] = 'orchestrator';
  let speakerColor: string | undefined;
  let sampleText = '';
  let stageActors: StageActor[] = [];

  const safeSceneIdx =
    props.mode === 'scene'
      ? Math.min(props.lineIdx, Math.max(0, props.lines.length - 1))
      : 0;
  const activeLine = props.mode === 'scene' ? props.lines[safeSceneIdx] : undefined;

  if (props.mode === 'character') {
    const ch = props.character;
    const mcChar =
      props.config.characters.find((c) => c.isProtagonist) ?? props.config.characters[0];
    stageBgUrl = bgOverrideUrl || props.config.prologueBgUrl;
    sceneLabel = `Live Preview Karakter • ${ch.name}`;
    speakerName = ch.name;
    speakerRole = ch.role;
    speakerAccent = ch.accent;
    speakerColor = ch.nameColor;
    sampleText = `Tampilan ${ch.name} di layar Visual Novel. Geser sprite langsung dengan mouse atau atur slider di samping.`;

    const targetScale = ch.spriteScale ?? 1;
    const targetOffsetX = ch.spriteOffsetX ?? 0;
    const targetOffsetY = ch.spriteOffsetY ?? 0;
    const targetFlipX = Boolean(ch.spriteFlipX);
    const activeCharSprite =
      (previewExprKey && ch.expressions?.[previewExprKey]) || ch.defaultSpriteUrl;

    if (slotPreview === 'duo' && mcChar && mcChar.id !== ch.id) {
      stageActors = [
        {
          key: mcChar.id,
          characterId: mcChar.id,
          name: mcChar.name,
          role: mcChar.role,
          accent: mcChar.accent,
          spriteUrl: mcChar.defaultSpriteUrl || props.config.orchestratorSpriteUrl,
          isMc: true,
          isActive: false,
          slot: 'left',
          spriteScale: mcChar.spriteScale ?? 1,
          spriteOffsetX: mcChar.spriteOffsetX ?? 0,
          spriteOffsetY: mcChar.spriteOffsetY ?? 0,
          spriteFlipX: Boolean(mcChar.spriteFlipX),
        },
        {
          key: ch.id,
          characterId: ch.id,
          name: ch.name,
          role: ch.role,
          accent: ch.accent,
          spriteUrl: activeCharSprite,
          isMc: Boolean(ch.isProtagonist),
          isActive: true,
          slot: 'right',
          spriteScale: targetScale,
          spriteOffsetX: targetOffsetX,
          spriteOffsetY: targetOffsetY,
          spriteFlipX: targetFlipX,
        },
      ];
    } else {
      const slot: StageActor['slot'] =
        slotPreview === 'duo' ? (ch.isProtagonist ? 'left' : 'center') : slotPreview;
      stageActors = [
        {
          key: ch.id,
          characterId: ch.id,
          name: ch.name,
          role: ch.role,
          accent: ch.accent,
          spriteUrl: activeCharSprite,
          isMc: Boolean(ch.isProtagonist),
          isActive: true,
          slot,
          spriteScale: targetScale,
          spriteOffsetX: targetOffsetX,
          spriteOffsetY: targetOffsetY,
          spriteFlipX: targetFlipX,
        },
      ];
    }
  } else if (activeLine) {
    const curMode = activeLine.mode ?? 'standard';
    isBlackNarration = curMode === 'narration_black';
    stageBgUrl = isBlackNarration
      ? undefined
      : resolveSceneBg(props.lines, safeSceneIdx, props.fallbackBgUrl);
    stageActors = computeStageActors(
      props.lines,
      safeSceneIdx,
      props.config,
      props.chapter
    );
    const matchedChar =
      (activeLine.characterId
        ? props.config.characters.find((c) => c.id === activeLine.characterId)
        : undefined) ??
      props.config.characters.find(
        (c) => c.name.toLowerCase() === activeLine.speaker.toLowerCase()
      );
    sceneLabel =
      activeLine.role ||
      (props.chapter ? `Babak ${props.chapter.number} • ${props.chapter.title}` : 'Live Preview Adegan');
    speakerName = activeLine.speaker;
    speakerRole = activeLine.role;
    speakerAccent = activeLine.accent;
    speakerColor = matchedChar?.nameColor;
    sampleText = activeLine.text;
  }

  // Resolve active transform target actor & values
  const defaultTargetActor =
    props.mode === 'character'
      ? stageActors.find((a) => a.characterId === props.character.id) ?? stageActors[0]
      : stageActors.find((a) => a.key === selectedActorKey) ??
        stageActors.find((a) => a.isActive) ??
        stageActors[0];

  const targetChar =
    props.mode === 'character'
      ? props.character
      : defaultTargetActor?.characterId
        ? props.config.characters.find((c) => c.id === defaultTargetActor.characterId)
        : props.config.characters.find(
            (c) => c.name.toLowerCase() === defaultTargetActor?.name.toLowerCase()
          );

  const activeLineSpeakerKey =
    activeLine && activeLine.position !== 'narrator'
      ? activeLine.characterId || activeLine.speaker
      : '';
  const canEditLineOverride =
    props.mode === 'scene' &&
    Boolean(activeLine) &&
    Boolean(defaultTargetActor) &&
    defaultTargetActor?.key === activeLineSpeakerKey;

  const effectiveScope: 'character' | 'line' =
    props.mode === 'character'
      ? 'character'
      : editScope === 'line' && canEditLineOverride
        ? 'line'
        : targetChar
          ? 'character'
          : canEditLineOverride
            ? 'line'
            : 'character';

  const hasLineOverride =
    props.mode === 'scene' &&
    Boolean(activeLine) &&
    (activeLine?.spriteScale !== undefined ||
      activeLine?.spriteOffsetX !== undefined ||
      activeLine?.spriteOffsetY !== undefined ||
      activeLine?.spriteFlipX !== undefined);

  const curScale =
    effectiveScope === 'line' && activeLine
      ? activeLine.spriteScale ?? targetChar?.spriteScale ?? 1
      : defaultTargetActor?.spriteScale ?? 1;
  const curOffsetX =
    effectiveScope === 'line' && activeLine
      ? activeLine.spriteOffsetX ?? targetChar?.spriteOffsetX ?? 0
      : defaultTargetActor?.spriteOffsetX ?? 0;
  const curOffsetY =
    effectiveScope === 'line' && activeLine
      ? activeLine.spriteOffsetY ?? targetChar?.spriteOffsetY ?? 0
      : defaultTargetActor?.spriteOffsetY ?? 0;
  const curFlipX =
    effectiveScope === 'line' && activeLine
      ? activeLine.spriteFlipX ?? targetChar?.spriteFlipX ?? false
      : defaultTargetActor?.spriteFlipX ?? false;

  const applyTransformPatch = (patch: SpriteTransformPatch) => {
    if (props.mode === 'character') {
      props.onUpdateCharacter(patch);
      return;
    }
    if (effectiveScope === 'line' && canEditLineOverride) {
      props.onUpdateLine(safeSceneIdx, patch);
      return;
    }
    if (targetChar) {
      props.onUpdateCharacter(targetChar.id, patch);
    } else if (canEditLineOverride) {
      props.onUpdateLine(safeSceneIdx, patch);
    }
  };

  const resetTransform = () => {
    applyTransformPatch({
      spriteScale: undefined,
      spriteOffsetX: undefined,
      spriteOffsetY: undefined,
      spriteFlipX: undefined,
    });
  };

  const handleActorPointerDown = (
    e: ReactPointerEvent<HTMLDivElement>,
    actor: StageActor
  ) => {
    e.preventDefault();
    e.stopPropagation();

    let targetMode: 'character' | 'line' = 'character';
    let targetCharId = actor.characterId;
    if (props.mode === 'character') {
      if (actor.characterId && actor.characterId !== props.character.id) {
        props.onSelectCharacter?.(actor.characterId);
      }
      targetMode = 'character';
      targetCharId = actor.characterId ?? props.character.id;
    } else {
      setSelectedActorKey(actor.key);
      const isLineSpeaker = actor.key === activeLineSpeakerKey;
      if (editScope === 'line' && isLineSpeaker) {
        targetMode = 'line';
      } else if (actor.characterId) {
        targetMode = 'character';
        targetCharId = actor.characterId;
      } else if (isLineSpeaker) {
        targetMode = 'line';
      } else {
        return;
      }
    }

    e.currentTarget.setPointerCapture(e.pointerId);
    setDragState({
      actorKey: actor.key,
      startClientX: e.clientX,
      startClientY: e.clientY,
      baseX: actor.spriteOffsetX,
      baseY: actor.spriteOffsetY,
      targetMode,
      targetCharId,
      targetLineIdx: props.mode === 'scene' ? safeSceneIdx : undefined,
    });
  };

  const handleActorPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!dragState || !stageRef.current) return;
    const rect = stageRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const dxPct = ((e.clientX - dragState.startClientX) / rect.width) * 100;
    const dyPct = ((e.clientY - dragState.startClientY) / rect.height) * 100;
    const nextX = roundHalf(clampVal(dragState.baseX + dxPct, -60, 60));
    const nextY = roundHalf(clampVal(dragState.baseY + dyPct, -50, 60));

    if (dragState.targetMode === 'line' && props.mode === 'scene' && dragState.targetLineIdx !== undefined) {
      props.onUpdateLine(dragState.targetLineIdx, {
        spriteOffsetX: nextX,
        spriteOffsetY: nextY,
      });
    } else if (dragState.targetCharId) {
      if (props.mode === 'character') {
        props.onUpdateCharacter({ spriteOffsetX: nextX, spriteOffsetY: nextY });
      } else {
        props.onUpdateCharacter(dragState.targetCharId, {
          spriteOffsetX: nextX,
          spriteOffsetY: nextY,
        });
      }
    }
  };

  const handleActorPointerEnd = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!dragState) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setDragState(null);
  };

  const controlsDisabled =
    props.mode === 'scene' && (isBlackNarration || stageActors.length === 0 || (!targetChar && !canEditLineOverride));

  return (
    <div className="rounded-xl border border-[#A6834B]/70 bg-[#121011] p-3.5 space-y-3">
      {/* Header Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2C2526] pb-2.5">
        <div className="flex items-center gap-2">
          <Eye className="w-4 h-4 text-[#E5C07B]" />
          <span className="font-semibold text-xs text-[#FDE68A]">
            {props.mode === 'character'
              ? `Live Preview Sprite — ${props.character.name}`
              : `Live Preview Adegan (${props.lines.length > 0 ? `Baris #${safeSceneIdx + 1}/${props.lines.length}` : 'Kosong'})`}
          </span>
          <span className="hidden sm:inline-flex items-center gap-1 rounded bg-[#1E191B] border border-[#3C3C3C] px-2 py-0.5 text-[10px] text-[#D9D9D9]/80">
            <Move className="w-3 h-3 text-[#93C5FD]" />
            Seret sprite langsung di layar atau atur slider
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {props.mode === 'character' ? (
            <>
              {(
                [
                  { id: 'left', label: 'Kiri' },
                  { id: 'center', label: 'Tengah' },
                  { id: 'right', label: 'Kanan' },
                  { id: 'duo', label: 'Duo' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSlotPreview(opt.id)}
                  className={`px-2 py-1 rounded border text-[10px] font-semibold cursor-pointer ${
                    slotPreview === opt.id
                      ? 'bg-[#7E2422] border-[#D4A351] text-[#FFFDF7]'
                      : 'bg-[#181515] border-[#3C3C3C] text-[#D9D9D9]/80 hover:border-[#A6834B]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
              {bgOptions.length > 0 && (
                <select
                  value={bgOverrideUrl}
                  onChange={(e) => setBgOverrideUrl(e.target.value)}
                  className="rounded border border-[#3C3C3C] bg-[#181515] px-2 py-1 text-[10px] text-[#FFFDF7]"
                >
                  <option value="">Latar Bawaan / Gelap</option>
                  {bgOptions.map((bg, i) => (
                    <option key={`${bg.url}_${i}`} value={bg.url}>
                      {bg.label}
                    </option>
                  ))}
                </select>
              )}
              {Object.keys(props.character.expressions ?? {}).length > 0 && (
                <select
                  value={previewExprKey}
                  onChange={(e) => setPreviewExprKey(e.target.value)}
                  className="rounded border border-[#C084FC]/60 bg-[#1C1426] px-2 py-1 text-[10px] text-[#E9D5FF]"
                  title="Preview ekspresi karakter"
                >
                  <option value="">Ekspresi: Netral</option>
                  {Object.keys(props.character.expressions ?? {}).map((k) => {
                    const label =
                      CAMPAIGN_EXPRESSION_PRESETS.find((p) => p.key === k)?.label ?? k;
                    return (
                      <option key={k} value={k}>
                        Ekspresi: {label}
                      </option>
                    );
                  })}
                </select>
              )}
            </>
          ) : (
            props.lines.length > 0 && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={safeSceneIdx <= 0}
                  onClick={() => props.onSelectLineIdx(Math.max(0, safeSceneIdx - 1))}
                  className="rounded border border-[#3C3C3C] disabled:opacity-35 bg-[#181515] hover:border-[#A6834B] p-1 text-[#FFFDF7] cursor-pointer"
                  title="Baris sebelumnya"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <select
                  value={safeSceneIdx}
                  onChange={(e) => props.onSelectLineIdx(Number(e.target.value))}
                  className="max-w-[190px] rounded border border-[#3C3C3C] bg-[#181515] px-2 py-1 text-[10px] text-[#FFFDF7]"
                >
                  {props.lines.map((l, idx) => (
                    <option key={`${l.id}_${idx}`} value={idx}>
                      #{idx + 1} • {l.speaker}: {l.text.slice(0, 26)}
                      {l.text.length > 26 ? '...' : ''}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={safeSceneIdx >= props.lines.length - 1}
                  onClick={() =>
                    props.onSelectLineIdx(Math.min(props.lines.length - 1, safeSceneIdx + 1))
                  }
                  className="rounded border border-[#3C3C3C] disabled:opacity-35 bg-[#181515] hover:border-[#A6834B] p-1 text-[#FFFDF7] cursor-pointer"
                  title="Baris berikutnya"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )
          )}

          <button
            type="button"
            onClick={() => setShowGrid((g) => !g)}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded border text-[10px] font-semibold cursor-pointer ${
              showGrid
                ? 'bg-[#2E1065] border-[#C084FC] text-[#FFFDF7]'
                : 'bg-[#181515] border-[#3C3C3C] text-[#D9D9D9]/75'
            }`}
            title="Tampilkan garis panduan tata letak"
          >
            <Grid3x3 className="w-3 h-3" /> Grid
          </button>
        </div>
      </div>

      {/* Main Split: 16:9 Live VN Stage + Precision Sliders */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3.5 items-start">
        {/* Live 16:9 VN Canvas */}
        <div className="xl:col-span-8">
          <div
            ref={stageRef}
            className="relative aspect-video w-full rounded-lg border border-[#3C3C3C] bg-black overflow-hidden select-none shadow-2xl"
          >
            {/* Background layer matching CampaignModal */}
            {isBlackNarration ? (
              <div className="absolute inset-0 bg-black" />
            ) : (
              <>
                {stageBgUrl ? (
                  <img
                    src={stageBgUrl}
                    alt=""
                    className="pointer-events-none absolute inset-0 w-full h-full object-cover"
                  />
                ) : (
                  <div
                    className="pointer-events-none absolute inset-0"
                    style={{
                      background:
                        'linear-gradient(180deg, #161215 0%, #1C1618 45%, #0B090A 100%)',
                    }}
                  />
                )}
                <div
                  className="pointer-events-none absolute inset-0"
                  style={{
                    background:
                      'linear-gradient(to bottom, rgba(0,0,0,0.22) 0%, rgba(0,0,0,0.04) 45%, rgba(0,0,0,0.68) 100%)',
                  }}
                />
              </>
            )}

            {/* Optional Layout Guide Grid */}
            {showGrid && (
              <div className="pointer-events-none absolute inset-0 z-30">
                <div className="absolute inset-y-0 left-[28%] border-l border-dashed border-[#E5C07B]/25" />
                <div className="absolute inset-y-0 left-1/2 border-l border-dashed border-white/25" />
                <div className="absolute inset-y-0 left-[72%] border-l border-dashed border-[#93C5FD]/25" />
                <div className="absolute inset-x-0 top-1/2 border-t border-dashed border-white/15" />
                <div className="absolute inset-x-0 bottom-[26%] border-t border-dashed border-[#FCA5A5]/35" />
              </div>
            )}

            {/* Quiet Top-Left Scene Watermark */}
            <div className="pointer-events-none absolute top-2 left-3 z-10 text-[10px] font-serif tracking-wide text-white/50 drop-shadow">
              {sceneLabel}
            </div>

            {/* Interactive Portrait Stage matching CampaignModal 1:1 */}
            {!isBlackNarration && stageActors.length > 0 && (
              <div className="absolute inset-0 z-10 overflow-hidden">
                {stageActors.map((actor) => {
                  const { slotStyle, imgStyle } = getStageActorStyle(actor);
                  const isBeingDragged = dragState?.actorKey === actor.key;
                  const isSelected = defaultTargetActor?.key === actor.key;
                  const canDragThis =
                    props.mode === 'character' ||
                    Boolean(actor.characterId) ||
                    actor.key === activeLineSpeakerKey;

                  return (
                    <div
                      key={actor.key}
                      style={slotStyle}
                      onPointerDown={(e) => {
                        if (canDragThis) handleActorPointerDown(e, actor);
                      }}
                      onPointerMove={handleActorPointerMove}
                      onPointerUp={handleActorPointerEnd}
                      onPointerCancel={handleActorPointerEnd}
                      title={
                        canDragThis
                          ? `Seret untuk menggeser ${actor.name}`
                          : actor.name
                      }
                      className={`absolute h-[84%] w-[34%] -translate-x-1/2 flex items-end justify-center ${
                        isBeingDragged ? 'transition-none' : 'transition-all duration-300 ease-out'
                      } ${
                        canDragThis
                          ? 'touch-none cursor-grab active:cursor-grabbing'
                          : 'pointer-events-none'
                      } ${
                        actor.isActive
                          ? 'opacity-100 brightness-105 scale-[1.02] z-20'
                          : 'opacity-45 brightness-[0.68] scale-95 z-10'
                      }`}
                    >
                      {actor.spriteUrl ? (
                        <img
                          src={actor.spriteUrl}
                          alt={actor.name}
                          draggable={false}
                          style={imgStyle}
                          className={`max-h-full w-auto object-contain drop-shadow-[0_10px_28px_rgba(0,0,0,0.9)] ${
                            isSelected && showGrid
                              ? 'outline outline-1 outline-dashed outline-[#E5C07B]/55 rounded'
                              : ''
                          }`}
                        />
                      ) : (
                        <div
                          style={imgStyle}
                          className={`pb-12 flex flex-col items-center text-center opacity-85 ${
                            isSelected && showGrid
                              ? 'outline outline-1 outline-dashed outline-[#E5C07B]/55 rounded px-3 pt-3'
                              : ''
                          }`}
                        >
                          {actor.accent === 'orchestrator' || actor.isMc ? (
                            <Crown className="w-10 h-10 sm:w-14 sm:h-14 text-[#D4A351]/75 stroke-[1.2] drop-shadow-[0_6px_18px_rgba(0,0,0,0.95)]" />
                          ) : actor.accent === 'enemy' ? (
                            <Swords className="w-10 h-10 sm:w-14 sm:h-14 text-[#FCA5A5]/75 stroke-[1.2] drop-shadow-[0_6px_18px_rgba(0,0,0,0.95)]" />
                          ) : (
                            <Sparkles className="w-10 h-10 sm:w-14 sm:h-14 text-[#93C5FD]/75 stroke-[1.2] drop-shadow-[0_6px_18px_rgba(0,0,0,0.95)]" />
                          )}
                          <span
                            className={`mt-1 font-gothic text-sm sm:text-lg tracking-wider drop-shadow ${getSpeakerNameColor(
                              actor.accent
                            )}`}
                          >
                            {actor.name}
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Bottom Dialogue Band / Black Narration Overlay */}
            {isBlackNarration ? (
              <div className="pointer-events-none relative z-20 h-full flex flex-col items-center justify-center px-8 text-center">
                <div className="w-full max-w-lg border-y border-white/30 py-4 space-y-1.5">
                  {speakerRole && (
                    <div className="text-[9px] uppercase tracking-[0.22em] text-white/45 font-serif">
                      {speakerRole}
                    </div>
                  )}
                  <p className="text-xs sm:text-sm leading-relaxed font-serif text-[#F5F3EE] line-clamp-4">
                    {sampleText}
                  </p>
                </div>
              </div>
            ) : (
              <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/95 via-black/82 to-black/65 px-4 sm:px-6 pt-2 pb-2.5 border-t border-white/25">
                {speakerAccent !== 'narrator' && (
                  <div className="flex items-baseline gap-1.5 mb-0.5">
                    <span
                      className={`font-serif font-bold text-xs sm:text-sm ${
                        speakerColor ? '' : getSpeakerNameColor(speakerAccent)
                      }`}
                      style={speakerColor ? { color: speakerColor } : undefined}
                    >
                      {speakerName}
                    </span>
                    {speakerRole && (
                      <span className="text-[10px] font-serif italic text-white/45">
                        — {speakerRole}
                      </span>
                    )}
                  </div>
                )}
                <p className="text-[11px] sm:text-xs leading-relaxed font-serif text-[#F5F3EE] line-clamp-2">
                  {sampleText}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Precision Transform Controls */}
        <div className="xl:col-span-4 rounded-lg border border-[#3C3C3C] bg-[#171415] p-3 space-y-3">
          {props.mode === 'scene' && stageActors.length > 0 && (
            <div className="space-y-2 border-b border-[#2B2627] pb-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-semibold text-[#E5C07B]">
                  Sprite Target
                </span>
                {stageActors.length > 1 && (
                  <div className="flex items-center gap-1">
                    {stageActors.map((a) => (
                      <button
                        key={a.key}
                        type="button"
                        onClick={() => setSelectedActorKey(a.key)}
                        className={`px-2 py-0.5 rounded border text-[10px] font-semibold cursor-pointer ${
                          defaultTargetActor?.key === a.key
                            ? 'bg-[#7E2422] border-[#D4A351] text-[#FFFDF7]'
                            : 'bg-[#110F10] border-[#3C3C3C] text-[#D9D9D9]/80'
                        }`}
                      >
                        {a.name}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {targetChar && (
                  <button
                    type="button"
                    onClick={() => setEditScope('character')}
                    className={`flex-1 px-2 py-1 rounded border text-[10px] font-semibold cursor-pointer ${
                      effectiveScope === 'character'
                        ? 'bg-[#2E1065] border-[#C084FC] text-[#FFFDF7]'
                        : 'bg-[#110F10] border-[#3C3C3C] text-[#D9D9D9]/75'
                    }`}
                  >
                    Default Karakter
                  </button>
                )}
                {canEditLineOverride && (
                  <button
                    type="button"
                    onClick={() => setEditScope('line')}
                    className={`flex-1 px-2 py-1 rounded border text-[10px] font-semibold cursor-pointer ${
                      effectiveScope === 'line'
                        ? 'bg-[#7E2422] border-[#D4A351] text-[#FFFDF7]'
                        : 'bg-[#110F10] border-[#3C3C3C] text-[#D9D9D9]/75'
                    }`}
                  >
                    Khusus Baris Ini
                  </button>
                )}
              </div>

              {hasLineOverride && (
                <button
                  type="button"
                  onClick={() =>
                    props.onUpdateLine(safeSceneIdx, {
                      spriteScale: undefined,
                      spriteOffsetX: undefined,
                      spriteOffsetY: undefined,
                      spriteFlipX: undefined,
                    })
                  }
                  className="w-full rounded border border-[#FCA5A5]/45 bg-[#2A1416] hover:bg-[#3A191C] py-1 text-[10px] text-[#FECACA] cursor-pointer"
                >
                  Hapus Override Baris (Ikuti Default Karakter)
                </button>
              )}
            </div>
          )}

          {controlsDisabled ? (
            <div className="py-6 text-center text-[11px] text-[#D9D9D9]/60">
              {isBlackNarration
                ? 'Baris ini memakai Mode Narator Layar Hitam (tidak menampilkan sprite).'
                : 'Tidak ada sprite karakter pada baris ini.'}
            </div>
          ) : (
            <>
              {/* Scale Slider */}
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-[#FDE68A] font-semibold">Ukuran Sprite</span>
                  <span className="font-mono text-[#FFFDF7]">
                    {Math.round(curScale * 100)}%
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      applyTransformPatch({
                        spriteScale: Math.round(clampVal(curScale - 0.05, 0.3, 2.5) * 100) / 100,
                      })
                    }
                    className="rounded border border-[#3C3C3C] bg-[#110F10] hover:border-[#A6834B] p-1 text-[#D9D9D9] cursor-pointer"
                    title="Perkecil 5%"
                  >
                    <Minus className="w-3 h-3" />
                  </button>
                  <input
                    type="range"
                    min={30}
                    max={250}
                    step={5}
                    value={Math.round(curScale * 100)}
                    onChange={(e) =>
                      applyTransformPatch({
                        spriteScale: Math.round(Number(e.target.value)) / 100,
                      })
                    }
                    className="flex-1 accent-[#D4A351] cursor-pointer"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      applyTransformPatch({
                        spriteScale: Math.round(clampVal(curScale + 0.05, 0.3, 2.5) * 100) / 100,
                      })
                    }
                    className="rounded border border-[#3C3C3C] bg-[#110F10] hover:border-[#A6834B] p-1 text-[#D9D9D9] cursor-pointer"
                    title="Perbesar 5%"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                </div>
              </div>

              {/* Horizontal X Offset Slider */}
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-[#93C5FD] font-semibold">
                    Geser Samping (Kiri ↔ Kanan)
                  </span>
                  <span className="font-mono text-[#FFFDF7]">{formatXLabel(curOffsetX)}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      applyTransformPatch({
                        spriteOffsetX: roundHalf(clampVal(curOffsetX - 1, -60, 60)),
                      })
                    }
                    className="rounded border border-[#3C3C3C] bg-[#110F10] hover:border-[#38BDF8] p-1 text-[#D9D9D9] cursor-pointer"
                    title="Geser ke kiri 1%"
                  >
                    <ChevronLeft className="w-3 h-3" />
                  </button>
                  <input
                    type="range"
                    min={-60}
                    max={60}
                    step={1}
                    value={curOffsetX}
                    onChange={(e) =>
                      applyTransformPatch({ spriteOffsetX: Number(e.target.value) })
                    }
                    className="flex-1 accent-[#38BDF8] cursor-pointer"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      applyTransformPatch({
                        spriteOffsetX: roundHalf(clampVal(curOffsetX + 1, -60, 60)),
                      })
                    }
                    className="rounded border border-[#3C3C3C] bg-[#110F10] hover:border-[#38BDF8] p-1 text-[#D9D9D9] cursor-pointer"
                    title="Geser ke kanan 1%"
                  >
                    <ChevronRight className="w-3 h-3" />
                  </button>
                </div>
              </div>

              {/* Vertical Y Offset Slider */}
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-[#86EFAC] font-semibold">
                    Letak Vertikal (Atas ↔ Kebawah)
                  </span>
                  <span className="font-mono text-[#FFFDF7]">{formatYLabel(curOffsetY)}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      applyTransformPatch({
                        spriteOffsetY: roundHalf(clampVal(curOffsetY - 1, -50, 60)),
                      })
                    }
                    className="rounded border border-[#3C3C3C] bg-[#110F10] hover:border-[#86EFAC] p-1 text-[#D9D9D9] cursor-pointer"
                    title="Naikkan 1%"
                  >
                    <Minus className="w-3 h-3" />
                  </button>
                  <input
                    type="range"
                    min={-50}
                    max={60}
                    step={1}
                    value={curOffsetY}
                    onChange={(e) =>
                      applyTransformPatch({ spriteOffsetY: Number(e.target.value) })
                    }
                    className="flex-1 accent-[#86EFAC] cursor-pointer"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      applyTransformPatch({
                        spriteOffsetY: roundHalf(clampVal(curOffsetY + 1, -50, 60)),
                      })
                    }
                    className="rounded border border-[#3C3C3C] bg-[#110F10] hover:border-[#86EFAC] p-1 text-[#D9D9D9] cursor-pointer"
                    title="Turunkan 1%"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                </div>
              </div>

              {/* Flip & Reset */}
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => applyTransformPatch({ spriteFlipX: !curFlipX })}
                  className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded border py-1.5 text-[11px] font-semibold cursor-pointer ${
                    curFlipX
                      ? 'bg-[#1E293B] border-[#38BDF8] text-[#BAE6FD]'
                      : 'bg-[#110F10] border-[#3C3C3C] text-[#D9D9D9]'
                  }`}
                >
                  <FlipHorizontal2 className="w-3.5 h-3.5" />
                  {curFlipX ? 'Flip Aktif' : 'Balik Arah'}
                </button>
                <button
                  type="button"
                  onClick={resetTransform}
                  className="inline-flex items-center justify-center gap-1 rounded border border-[#3C3C3C] hover:border-[#FCA5A5] bg-[#110F10] px-3 py-1.5 text-[11px] text-[#FCA5A5] cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Reset
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
