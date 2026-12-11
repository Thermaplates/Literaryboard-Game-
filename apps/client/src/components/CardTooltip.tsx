import {
  ELEMENT_CHAOS_META,
  ELEMENT_META,
  findCardInFactions,
  RARITY_META,
  type CardDefinition,
  type ClientBoardCard,
  type FactionDefinition,
  type UnitScoreBreakdown,
} from '@aetherboard/shared';
import { CrimsonStar } from './GothicOrnaments';
import { CardView } from './CardView';
import { CardRelationGraph } from './CardRelationGraph';
import { CardStatsRadar } from './CardStatsRadar';
import { useGameSettings } from '../utils/gameSettings';

interface CardTooltipProps {
  card: ClientBoardCard | { previewDef: CardDefinition; faction?: FactionDefinition };
  factionsSnapshot: Record<string, FactionDefinition>;
  breakdown?: UnitScoreBreakdown;
  fxEnabled?: boolean;
}

function StatusAndTagBadges({
  def,
  armor,
  shield,
  resilient,
  immune,
  overloadImmune,
  taunt,
  tempPower,
  locked,
  bounty,
  orderReady,
  orderUsed,
}: {
  def: CardDefinition;
  armor?: number;
  shield?: boolean;
  resilient?: boolean;
  immune?: boolean;
  overloadImmune?: boolean;
  taunt?: boolean;
  tempPower?: number;
  locked?: boolean;
  bounty?: boolean;
  orderReady?: boolean;
  orderUsed?: boolean;
}) {
  const el = ELEMENT_META[def.element];
  const rar = RARITY_META[def.rarity ?? 'common'];
  const effArmor = armor ?? def.armor ?? 0;
  const effTp = tempPower ?? def.tempPower ?? 0;
  const effShield = shield ?? Boolean(def.shield);
  const effRes = resilient ?? Boolean(def.resilient);
  const effImm = immune ?? Boolean(def.immune);
  const effOverloadImm = overloadImmune ?? Boolean(def.overloadImmune);
  const effTaunt = taunt ?? Boolean(def.taunt);

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap gap-1 text-[10px]">
        <span
          className="px-1.5 py-0.5 rounded bg-[#1C1818] border border-[#3C3C3C] font-semibold"
          style={{ color: el?.color ?? '#FFFDF7' }}
        >
          {el?.label ?? def.element}
        </span>
        <span
          className="px-1.5 py-0.5 rounded bg-[#1C1818] font-bold border"
          style={{ color: rar.color, borderColor: rar.borderColor }}
        >
          {rar.badge}
        </span>
        {effTaunt && !locked && (
          <span className="px-1.5 py-0.5 rounded bg-[#B45309] border border-[#FDE68A] text-[#FFFDF7] font-bold">
            Taunt (Wajib Target)
          </span>
        )}
        {effTp > 0 && (
          <span className="px-1.5 py-0.5 rounded bg-[#0F766E] border border-[#5EEAD4] text-[#ECFEFF] font-semibold">
            TP {effTp}
          </span>
        )}
        {effArmor > 0 && (
          <span className="px-1.5 py-0.5 rounded bg-[#1E293B] border border-[#94A3B8] text-[#FFFDF7]">
            Armor {effArmor}
          </span>
        )}
        {effShield && (
          <span className="px-1.5 py-0.5 rounded bg-[#0369A1] text-[#FFFDF7]">
            Shield 1x
          </span>
        )}
        {effRes && (
          <span className="px-1.5 py-0.5 rounded bg-[#4B6352] text-[#FFFDF7]">
            Resilient
          </span>
        )}
        {effImm && (
          <span className="px-1.5 py-0.5 rounded bg-[#5B21B6] text-[#FFFDF7]">
            Kebal Target
          </span>
        )}
        {effOverloadImm && (
          <span className="px-1.5 py-0.5 rounded bg-[#A6834B] text-[#141313] font-semibold">
            Kebal Overload
          </span>
        )}
        {locked && (
          <span className="px-1.5 py-0.5 rounded bg-[#551414] border border-[#E06D6B] text-[#FFFDF7]">
            Terkunci
          </span>
        )}
        {bounty && (
          <span className="px-1.5 py-0.5 rounded bg-[#7E2422] border border-[#FBBF24] text-[#FFFDF7] font-semibold">
            Buruan (Bounty)
          </span>
        )}
        {def.ritualOnly && (
          <span className="px-1.5 py-0.5 rounded bg-[#4A044E] border border-[#E879F9] text-[#FDF4FF] font-bold">
            Tersegel • Ritual Outer Pantheon
          </span>
        )}
        {def.conquestOnly && (
          <span className="px-1.5 py-0.5 rounded bg-[#7E2422] border border-[#F59E0B] text-[#FEF3C7] font-bold">
            Mode Wilayah • Peluang {Math.round((def.rareDropChance ?? 0.05) * 100)}%
          </span>
        )}
        {def.oncePerMatch && (
          <span className="px-1.5 py-0.5 rounded bg-[#1F2937] border border-[#94A3B8] text-[#F1F5F9] font-bold">
            1x/Permainan
          </span>
        )}
        {def.orderEffect && def.orderEffect !== 'none' && !orderUsed && (
          <span className="px-1.5 py-0.5 rounded bg-[#2B2418] border border-[#D4A351] text-[#D4A351] font-semibold">
            Order{orderReady ? ' (Siap!)' : ''}
          </span>
        )}
        {def.deathwishEffect && def.deathwishEffect !== 'none' && (
          <span className="px-1.5 py-0.5 rounded bg-[#6D28D9] text-[#FFFDF7] font-semibold">
            Deathwish
          </span>
        )}
      </div>
      {def.tags && def.tags.length > 0 && (
        <div className="flex flex-wrap gap-1 text-[9px] text-[#D9D9D9]/80">
          {def.tags.map((t) => (
            <span
              key={t}
              className="px-1.5 py-0.2 rounded-full bg-[#1F1C1C] border border-[#3C3C3C]"
            >
              #{t}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

function OrderDeathwishDetails({
  def,
  orderReady,
  orderUsed,
  isPreview = false,
}: {
  def: CardDefinition;
  orderReady?: boolean;
  orderUsed?: boolean;
  isPreview?: boolean;
}) {
  const hasOrder = Boolean(def.orderEffect && def.orderEffect !== 'none');
  const hasDw = Boolean(def.deathwishEffect && def.deathwishEffect !== 'none');
  if (!hasOrder && !hasDw) return null;

  return (
    <div className="rounded border border-[#3C3C3C] bg-[#191616] px-2.5 py-1.5 space-y-1 text-[11px]">
      {hasOrder && (
        <div className="text-[#D4A351]">
          <strong>Order:</strong>{' '}
          {def.orderEffect === 'damage_enemy'
            ? `Serang musuh -${def.orderValue || 2} poin`
            : def.orderEffect === 'buff_ally'
              ? `Perkuat sekutu +${def.orderValue || 2} permanen`
              : def.orderEffect === 'grant_tp_ally'
                ? `Beri +${def.orderValue || 2} TP ke sekutu`
                : def.orderEffect === 'clone_self'
                  ? `Gandakan diri (klon ${def.orderValue || def.power} poin)`
                  : `Tambah +${def.orderValue || 2} Armor & Shield 1x`}
          {isPreview
            ? ' (Aktif 1 giliran setelah turun)'
            : orderUsed
              ? ' (Sudah dipakai)'
              : orderReady
                ? ' (Siap!)'
                : ' (Menunggu giliran berikut)'}
        </div>
      )}
      {hasDw && (
        <div className="text-[#C084FC]">
          <strong>Wasiat (Deathwish):</strong>{' '}
          {def.deathwishEffect === 'buff_neighbors'
            ? `Beri +${def.deathwishValue || 2} permanen ke tetangga sebaris`
            : def.deathwishEffect === 'damage_enemy_top'
              ? `Serang unit terkuat lawan -${def.deathwishValue || 2}`
              : def.deathwishEffect === 'summon_graveyard'
                ? `Bangkitkan 1 unit kuburan (≤${def.deathwishValue || 6} poin)`
                : def.deathwishEffect === 'grant_tp_neighbors'
                  ? `Beri +${def.deathwishValue || 2} TP ke tetangga sebaris`
                  : `Tarik +${Math.min(2, def.deathwishValue || 1)} kartu`}
        </div>
      )}
    </div>
  );
}

export function CardTooltip({
  card,
  factionsSnapshot,
  breakdown,
  fxEnabled = true,
}: CardTooltipProps) {
  const isDesktop = typeof window === 'undefined' || window.innerWidth >= 1024;
  const { fullGfxEnabled } = useGameSettings();
  if ('previewDef' in card) {
    return (
      <div className="w-full grimoire-frame rounded-[2px] p-3 text-xs space-y-2">
        <div className="w-32 mx-auto">
          <CardView
            card={card.previewDef}
            faction={card.faction}
            enableWebGLShader={isDesktop && fullGfxEnabled}
            enableHologram={isDesktop && fullGfxEnabled}
            interactive
            fxEnabled={fxEnabled}
          />
        </div>
        <div className="flex items-center justify-between gap-2 border-b border-[#C9A66B]/20 pb-2">
          <div>
            <div className="font-gothic text-lg text-[#FFFDF7] leading-none">
              {card.previewDef.name}
            </div>
            {card.faction && (
              <div className="text-[10px] font-quill italic text-[#D9D9D9]/70 mt-0.5">
                {card.faction.authorName}
              </div>
            )}
          </div>
          <span className="font-mono font-bold text-[#FFFDF7] bg-[#7E2422] px-2 py-0.5 rounded-full text-[11px]">
            Dasar: {card.previewDef.infinitePower ? '∞' : card.previewDef.power}
          </span>
        </div>
        <StatusAndTagBadges def={card.previewDef} />
        <p className="text-[#D9D9D9] leading-snug">
          {card.previewDef.description}
        </p>
        <OrderDeathwishDetails def={card.previewDef} isPreview />
        {card.faction?.cards.some((entry) => entry.id === card.previewDef.id) && (
          <>
            <details className="group">
              <summary className="cursor-pointer text-[10px] font-semibold text-[#D4A351]">
                Lihat graph relasi kartu
              </summary>
              <CardRelationGraph
                factions={Object.values(factionsSnapshot)}
                cardId={card.previewDef.id}
                compact
              />
            </details>
            <details className="group">
              <summary className="cursor-pointer text-[10px] font-semibold text-[#38BDF8]">
                Lihat radar statistik kartu
              </summary>
              <CardStatsRadar
                factions={Object.values(factionsSnapshot)}
                cardId={card.previewDef.id}
                compact
              />
            </details>
          </>
        )}
      </div>
    );
  }

  if ('hidden' in card && card.hidden) {
    return (
      <div className="w-full rounded-lg bg-[#141313] border border-[#551414] p-3 text-xs space-y-2">
        <div className="flex items-center gap-1.5 font-gothic text-lg text-[#FFFDF7]">
          <CrimsonStar className="w-2.5 h-2.5" />
          Kartu Tertutup (Phantom)
        </div>
        <div className="border-t border-[#551414] pt-2 text-[#D9D9D9] space-y-1">
          <p>
            Klaim lawan:{' '}
            <strong className="text-[#FFFDF7]">
              {card.claim === 'strong'
                ? 'Unit Kuat (≥6)'
                : 'Ringan/Taktik (≤5)'}
            </strong>
          </p>
          <p className="text-[#D9D9D9]/70">
            Skor sementara: 0. Klik Tantang di giliran Anda untuk membukanya.
          </p>
        </div>
      </div>
    );
  }

  const resolved = findCardInFactions(
    factionsSnapshot,
    card.cardId,
    card.factionId
  );
  if (!resolved) return null;
  const def = resolved.card;

  const fmt = (val: number) => (val >= 0 ? `+${val}` : `${val}`);

  return (
    <div className="w-full grimoire-frame rounded-[2px] p-3 text-xs space-y-2">
      <div className="w-32 mx-auto">
        <CardView
          card={def}
          faction={resolved.faction}
          effectivePower={card.faceDown ? 0 : breakdown?.total ?? card.power}
          breakdown={breakdown}
          armor={card.faceDown ? 0 : card.armor}
          shield={card.faceDown ? false : card.shield}
          resilient={card.faceDown ? false : card.resilient}
          immune={card.faceDown ? false : card.immune}
          overloadImmune={card.faceDown ? false : card.overloadImmune}
          taunt={card.faceDown ? false : card.taunt}
          tempPower={card.faceDown ? 0 : card.tempPower}
          locked={card.faceDown ? false : card.locked}
          enableWebGLShader={isDesktop && fullGfxEnabled}
          enableHologram={isDesktop && fullGfxEnabled}
          interactive
          fxEnabled={fxEnabled}
        />
      </div>
      <div className="flex items-center justify-between gap-2 border-b border-[#C9A66B]/20 pb-2">
        <div>
          <div className="font-gothic text-lg text-[#FFFDF7] leading-none">
            {def.name}
          </div>
          <div className="text-[10px] font-quill italic text-[#D9D9D9]/70 mt-0.5">
            {resolved.faction.authorName}
          </div>
        </div>
        <span className="font-mono font-bold text-[#FFFDF7] bg-[#7E2422] px-2 py-0.5 rounded-full text-[11px]">
          Total: {breakdown?.isInfinite || card.infinitePower || def.infinitePower ? '∞' : breakdown?.total ?? card.power}
        </span>
      </div>

      <StatusAndTagBadges
        def={def}
        armor={card.armor}
        shield={card.shield}
        resilient={card.resilient}
        immune={card.immune}
        overloadImmune={card.overloadImmune}
        taunt={card.taunt}
        tempPower={card.tempPower}
        locked={card.locked}
        bounty={card.bounty}
        orderReady={card.orderReady}
        orderUsed={card.orderUsed}
      />

      <p className="text-[#D9D9D9] leading-snug">{def.description}</p>
      <details className="group">
        <summary className="cursor-pointer text-[10px] font-semibold text-[#D4A351]">
          Lihat graph relasi kartu
        </summary>
        <CardRelationGraph
          factions={Object.values(factionsSnapshot)}
          cardId={def.id}
          compact
        />
      </details>
      <details className="group">
        <summary className="cursor-pointer text-[10px] font-semibold text-[#38BDF8]">
          Lihat radar statistik kartu
        </summary>
        <CardStatsRadar
          factions={Object.values(factionsSnapshot)}
          cardId={def.id}
          compact
        />
      </details>
      {def.type === 'unit' && ELEMENT_CHAOS_META[def.element] && (
        <div
          className="rounded-md border px-2 py-1 text-[10px] leading-snug space-y-0.5"
          style={{
            borderColor: `${ELEMENT_META[def.element].color}55`,
            backgroundColor: `${ELEMENT_META[def.element].color}14`,
          }}
        >
          <div
            className="font-bold flex items-center gap-1"
            style={{ color: ELEMENT_META[def.element].color }}
          >
            <span>✦ Chaos ({ELEMENT_META[def.element].label}):</span>
            <span>{ELEMENT_CHAOS_META[def.element].title}</span>
          </div>
          <div className="text-[#FFFDF7]/85">
            {ELEMENT_CHAOS_META[def.element].summary}
          </div>
        </div>
      )}

      <OrderDeathwishDetails
        def={def}
        orderReady={card.orderReady}
        orderUsed={card.orderUsed}
      />

      {breakdown?.chainLabel && (
        <div className="rounded border border-[#A6834B]/50 bg-[#1B1713] px-2 py-1 text-[10px] text-[#D4A351] flex items-center justify-between">
          <span>{breakdown.chainLabel}</span>
          <span className="font-mono font-bold">+{breakdown.linkBonus}</span>
        </div>
      )}

      {breakdown && !breakdown.isHidden && (
        <div className="border border-[#551414] rounded-md overflow-hidden">
          <div className="grid grid-cols-3 divide-x divide-y divide-[#551414] text-center">
            <div className="p-1">
              <div className="font-gothic text-[10px] text-[#7E2422]">dasar</div>
              <div className="font-mono font-semibold text-[#FFFDF7]">
                {breakdown.basePower}
              </div>
            </div>
            <div className="p-1">
              <div className="font-gothic text-[10px] text-[#7E2422]">bonus</div>
              <div className="font-mono font-semibold text-[#FFFDF7]">
                {fmt(breakdown.bonus)}
              </div>
            </div>
            <div className="p-1">
              <div className="font-gothic text-[10px] text-[#7E2422]">arena</div>
              <div className="font-mono font-semibold text-[#FFFDF7]">
                {fmt(breakdown.arenaBonus)}
              </div>
            </div>
            <div className="p-1">
              <div className="font-gothic text-[10px] text-[#7E2422]">cuaca</div>
              <div className="font-mono font-semibold text-[#FFFDF7]">
                {fmt(breakdown.weatherBonus)}
              </div>
            </div>
            <div className="p-1">
              <div className="font-gothic text-[10px] text-[#7E2422]">link</div>
              <div className="font-mono font-semibold text-[#FFFDF7]">
                {fmt(breakdown.linkBonus)}
              </div>
            </div>
            <div className="p-1">
              <div className="font-gothic text-[10px] text-[#7E2422]">overload</div>
              <div className="font-mono font-semibold text-[#FFFDF7]">
                {fmt(breakdown.overloadPenalty)}
              </div>
            </div>
          </div>
          <div className="bg-[#1C1616] border-t border-[#551414] px-2 py-1 font-mono text-[10px] text-[#D9D9D9] text-center">
            {breakdown.isInfinite ? (
              <strong className="text-[#F472B6]">Poin ∞ (Outer Void Pantheon)</strong>
            ) : (
              <>
                {breakdown.basePower} {fmt(breakdown.bonus)} {fmt(breakdown.arenaBonus)}{' '}
                {fmt(breakdown.weatherBonus)} {fmt(breakdown.linkBonus)}{' '}
                {fmt(breakdown.overloadPenalty)} ={' '}
                <strong className="text-[#FFFDF7]">{breakdown.total}</strong>
              </>
            )}
          </div>
          {breakdown.floorClamped && (
            <div className="bg-[#141313] border-t border-[#551414] px-2 py-0.5 text-[10px] text-[#A6834B] text-center">
              * Dibatasi minimal 1 poin
            </div>
          )}
        </div>
      )}

      {card.bonusHistory.length > 0 && (
        <div className="border-t border-[#551414] pt-1.5 space-y-0.5">
          <div className="text-[10px] uppercase tracking-widest text-[#D9D9D9]/70">
            Riwayat Modifikasi
          </div>
          {card.bonusHistory.map((b, i) => (
            <div
              key={i}
              className="flex items-center justify-between text-[11px]"
            >
              <span className="text-[#D9D9D9]">{b.label}</span>
              <span
                className={
                  b.delta >= 0
                    ? 'text-[#7AA384] font-semibold'
                    : 'text-[#C95C5A] font-semibold'
                }
              >
                {fmt(b.delta)}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
