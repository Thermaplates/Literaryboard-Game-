import { useEffect, useMemo, useState } from 'react';
import { ELEMENT_META, RARITY_META, type CardDefinition, type FactionDefinition } from '@aetherboard/shared';

interface CardRelationGraphProps {
  factions: FactionDefinition[];
  factionId?: string;
  cardId?: string;
  compact?: boolean;
  onSelectCard?: (cardId: string) => void;
}

interface GraphCard {
  card: CardDefinition;
  faction: FactionDefinition;
}

interface Relation {
  label: string;
  color: string;
  strength: number;
}

function getRelations(left: GraphCard, right: GraphCard): Relation[] {
  const relations: Relation[] = [];
  if (left.faction.id === right.faction.id) {
    relations.push({ label: 'Satu faksi', color: '#D4A351', strength: 1 });
  }
  if (left.card.element === right.card.element) {
    relations.push({ label: 'Elemen sama', color: '#38BDF8', strength: 2 });
  }
  if (
    left.card.effect !== 'none' &&
    left.card.effect === right.card.effect
  ) {
    relations.push({ label: 'Efek sama', color: '#C084FC', strength: 2 });
  }
  const sharedTag = (left.card.tags ?? []).find((tag) =>
    (right.card.tags ?? []).some(
      (otherTag) => otherTag.toLowerCase() === tag.toLowerCase()
    )
  );
  if (sharedTag) {
    relations.push({ label: `Tag ${sharedTag}`, color: '#34D399', strength: 3 });
  }
  return relations;
}

function formatNodeName(value: string, limit: number): string {
  return value.length > limit ? `${value.slice(0, limit - 1)}…` : value;
}

export function CardRelationGraph({
  factions,
  factionId,
  cardId,
  compact = false,
  onSelectCard,
}: CardRelationGraphProps) {
  const catalog = useMemo(
    () =>
      factions.flatMap((faction) =>
        faction.cards
          .filter((card) => !card.ritualOnly)
          .map((card) => ({ card, faction }))
      ),
    [factions]
  );
  const cardLookup = useMemo(
    () => new Map(catalog.map((entry) => [entry.card.id, entry])),
    [catalog]
  );
  const focusedFaction =
    factions.find((faction) => faction.id === factionId) ??
    (cardId ? cardLookup.get(cardId)?.faction : undefined);
  const initialCardId =
    cardId && cardLookup.has(cardId)
      ? cardId
      : focusedFaction?.cards.find((card) => !card.ritualOnly)?.id ?? '';
  const [activeCardId, setActiveCardId] = useState(initialCardId);

  useEffect(() => {
    setActiveCardId(initialCardId);
  }, [initialCardId]);

  const activeCard = cardLookup.get(activeCardId);
  const cardRelations = useMemo(() => {
    if (!activeCard) return [];
    return catalog
      .filter((entry) => entry.card.id !== activeCard.card.id)
      .map((entry) => ({
        ...entry,
        relations: getRelations(activeCard, entry),
      }))
      .filter((entry) => entry.relations.length > 0)
      .sort((a, b) => {
        const scoreA = a.relations.reduce((sum, relation) => sum + relation.strength, 0);
        const scoreB = b.relations.reduce((sum, relation) => sum + relation.strength, 0);
        return scoreB - scoreA || a.card.name.localeCompare(b.card.name);
      });
  }, [activeCard, catalog]);

  if (!focusedFaction) return null;

  const isCardGraph = Boolean(cardId);
  const relatedCards = isCardGraph ? cardRelations.slice(0, 6) : [];
  const width = isCardGraph ? 520 : compact ? 520 : 760;
  const height = isCardGraph ? 280 : compact ? 390 : 570;
  const center = { x: width / 2, y: height / 2 };
  const cardNodes = isCardGraph
    ? relatedCards.map((entry, index) => {
        const angle = (Math.PI * 2 * index) / Math.max(relatedCards.length, 1) - Math.PI / 2;
        const radiusX = compact ? 156 : 190;
        const radiusY = compact ? 70 : 97;
        return {
          ...entry,
          x: center.x + Math.cos(angle) * radiusX,
          y: center.y + Math.sin(angle) * radiusY,
        };
      })
    : focusedFaction.cards
        .filter((card) => !card.ritualOnly)
        .map((card, index, cards) => {
          const ringSize = Math.ceil(cards.length / 2);
          const ringIndex = index < ringSize ? index : index - ringSize;
          const ringCount = index < ringSize ? ringSize : cards.length - ringSize;
          const angle =
            (Math.PI * 2 * ringIndex) / Math.max(ringCount, 1) -
            Math.PI / 2 +
            (index < ringSize ? 0 : Math.PI / Math.max(ringCount, 1));
          const radius =
            index < ringSize
              ? compact
                ? 96
                : 150
              : compact
                ? 140
                : 236;
          return {
            card,
            faction: focusedFaction,
            relations: [] as Relation[],
            x: center.x + Math.cos(angle) * radius,
            y: center.y + Math.sin(angle) * radius,
          };
        });

  const maxGraphPower = Math.max(
    1,
    ...catalog.map((entry) => Math.max(0, entry.card.power))
  );
  const nodeRadius = (card: CardDefinition, active = false) => {
    const powerRatio = Math.sqrt(
      card.infinitePower
        ? 1
        : Math.max(0, card.power) / maxGraphPower
    );
    return (compact ? 12 : 16) + powerRatio * (compact ? 6 : 8) + (active ? 2 : 0);
  };
  const activePowerRatio = activeCard
    ? Math.sqrt(
        activeCard.card.infinitePower
          ? 1
          : Math.max(0, activeCard.card.power) / maxGraphPower
      )
    : 0;
  const activeNodeRadius =
    (compact ? 23 : 29) + activePowerRatio * (compact ? 5 : 7);

  const cardNodeMap = new Map(cardNodes.map((node) => [node.card.id, node]));
  const factionEdges = !isCardGraph
    ? cardNodes.flatMap((node) => [
        {
          from: center,
          to: node,
          color: '#D4A351',
          key: `faction:${node.card.id}`,
        },
      ])
    : [];
  const semanticEdges = !isCardGraph
    ? (['element', 'effect'] as const).flatMap((category) => {
        const groups = new Map<string, GraphCard[]>();
        for (const entry of catalog.filter(
          (item) => item.faction.id === focusedFaction.id
        )) {
          const value =
            category === 'element'
              ? entry.card.element
              : entry.card.effect === 'none'
                ? ''
                : entry.card.effect;
          if (!value) continue;
          const group = groups.get(value) ?? [];
          group.push(entry);
          groups.set(value, group);
        }
        return [...groups.values()].flatMap((group) => {
          const ordered = [...group].sort((a, b) => a.card.name.localeCompare(b.card.name));
          return ordered
            .slice(0, -1)
            .map((entry, index) => {
              const from = cardNodeMap.get(entry.card.id);
              const to = cardNodeMap.get(ordered[index + 1].card.id);
              return from && to
                ? {
                    from,
                    to,
                    color: category === 'element' ? '#38BDF8' : '#C084FC',
                    key: `${category}:${entry.card.id}:${ordered[index + 1].card.id}`,
                  }
                : null;
            })
            .filter(
              (edge): edge is NonNullable<typeof edge> => Boolean(edge)
            );
        });
      })
    : [];
  const selectedRelations = [
    ...new Set(
      relatedCards.flatMap((entry) =>
        entry.relations.map((relation) => relation.label)
      )
    ),
  ];

  const selectCard = (nextCardId: string) => {
    setActiveCardId(nextCardId);
    onSelectCard?.(nextCardId);
  };

  return (
    <section
      className={`rounded-lg border border-[#A6834B]/45 bg-[#111313]/90 p-2 ${
        compact ? 'space-y-1.5' : 'space-y-2.5'
      }`}
      aria-label={isCardGraph ? 'Graf relasi kartu' : 'Graf relasi faksi'}
    >
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="text-[10px] font-bold uppercase tracking-wider text-[#D4A351]">
            {isCardGraph ? 'Relasi Kartu' : 'Graph Faksi'}
          </h3>
          <p className="text-[9px] text-[#D9D9D9]/60">
            {isCardGraph
              ? `${activeCard?.card.name ?? 'Kartu'} · ${relatedCards.length} kartu terhubung`
              : `${focusedFaction.universeTitle} · ${cardNodes.length} kartu`}
          </p>
        </div>
        <div className="flex flex-wrap justify-end gap-2 text-[8px] text-[#D9D9D9]/65">
          <span className="inline-flex items-center gap-1"><i className="h-1.5 w-1.5 rounded-full bg-[#D4A351]" />Faksi</span>
          <span className="inline-flex items-center gap-1"><i className="h-1.5 w-1.5 rounded-full bg-[#38BDF8]" />Elemen</span>
          <span className="inline-flex items-center gap-1"><i className="h-1.5 w-1.5 rounded-full bg-[#C084FC]" />Efek</span>
          {isCardGraph && <span className="inline-flex items-center gap-1"><i className="h-1.5 w-1.5 rounded-full bg-[#34D399]" />Tag</span>}
          <span>Ukuran node = daya · cincin = elemen/rarity</span>
        </div>
      </div>

      <div className="overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label={
            isCardGraph
              ? `Kartu terkait ${activeCard?.card.name ?? ''}`
              : `Semua kartu di faksi ${focusedFaction.universeTitle}`
          }
          className={`block w-full ${compact ? 'min-w-[320px] h-[230px]' : 'min-w-[520px] h-[min(48vh,480px)]'}`}
        >
          {!isCardGraph &&
            factionEdges.map((edge) => (
              <line
                key={edge.key}
                x1={edge.from.x}
                y1={edge.from.y}
                x2={edge.to.x}
                y2={edge.to.y}
                stroke={edge.color}
                strokeOpacity=".38"
                strokeWidth="1.25"
              />
            ))}
          {!isCardGraph &&
            semanticEdges.map((edge) => (
              <line
                key={edge.key}
                x1={edge.from.x}
                y1={edge.from.y}
                x2={edge.to.x}
                y2={edge.to.y}
                stroke={edge.color}
                strokeOpacity=".65"
                strokeWidth="1.5"
              />
            ))}
          {isCardGraph &&
            cardNodes.map((node) => {
              const relation = node.relations[0];
              return (
                <line
                  key={`card:${node.card.id}`}
                  x1={center.x}
                  y1={center.y}
                  x2={node.x}
                  y2={node.y}
                  stroke={relation?.color ?? '#A6834B'}
                  strokeOpacity=".65"
                  strokeWidth="1.5"
                />
              );
            })}

          {!isCardGraph && (
            <g>
              <circle
                cx={center.x}
                cy={center.y}
                r="37"
                fill={focusedFaction.themeColor || '#1E1A1A'}
                stroke={focusedFaction.accentColor || '#D4A351'}
                strokeWidth="2"
              />
              <text
                x={center.x}
                y={center.y - 2}
                textAnchor="middle"
                fill="#FFFDF7"
                fontSize="10"
                fontWeight="700"
              >
                {formatNodeName(focusedFaction.authorName, 15)}
              </text>
              <text
                x={center.x}
                y={center.y + 13}
                textAnchor="middle"
                fill="#D4A351"
                fontSize="8"
              >
                {formatNodeName(focusedFaction.universeTitle, 18)}
              </text>
            </g>
          )}

          {isCardGraph && activeCard && (
            <g>
              <circle
                cx={center.x}
                cy={center.y}
                r={activeNodeRadius + 3}
                fill="none"
                stroke={RARITY_META[activeCard.card.rarity ?? 'common'].color}
                strokeWidth="2"
              />
              <circle
                cx={center.x}
                cy={center.y}
                r={activeNodeRadius}
                fill={activeCard.faction.themeColor || '#1E1A1A'}
                stroke={ELEMENT_META[activeCard.card.element]?.color ?? activeCard.faction.accentColor ?? '#D4A351'}
                strokeWidth="2"
              />
              <text
                x={center.x}
                y={center.y - 7}
                textAnchor="middle"
                fill="#FFFDF7"
                fontSize="8"
                fontWeight="700"
              >
                {formatNodeName(activeCard.card.name, compact ? 15 : 19)}
              </text>
              <text
                x={center.x}
                y={center.y + 5}
                textAnchor="middle"
                fill="#D4A351"
                fontSize="7"
              >
                {activeCard.card.element}
              </text>
              <text
                x={center.x}
                y={center.y + 15}
                textAnchor="middle"
                fill="#FFFDF7"
                fontSize="7"
                fontWeight="700"
              >
                {activeCard.card.infinitePower ? '∞' : `P ${activeCard.card.power}`}
              </text>
              <title>
                {`${activeCard.card.name} · Power ${activeCard.card.infinitePower ? '∞' : activeCard.card.power} · ${activeCard.card.element} · ${activeCard.card.effect} (${activeCard.card.effectValue}) · Armor ${activeCard.card.armor ?? 0} · ${activeCard.card.rarity ?? 'common'}`}
              </title>
            </g>
          )}

          {cardNodes.map((node) => {
            const isActive = node.card.id === activeCardId;
            const color = node.faction.accentColor || node.faction.themeColor || '#D4A351';
            const radius = nodeRadius(node.card, isActive);
            const elementColor =
              ELEMENT_META[node.card.element]?.color ?? color;
            const rarityColor =
              RARITY_META[node.card.rarity ?? 'common'].color;
            const displayName = formatNodeName(node.card.name, compact ? 15 : 18);
            return (
              <g
                key={node.card.id}
                role="button"
                tabIndex={0}
                aria-label={`Pilih ${node.card.name}, power ${node.card.infinitePower ? 'tak terbatas' : node.card.power}, elemen ${node.card.element}, efek ${node.card.effect}, armor ${node.card.armor ?? 0}, rarity ${node.card.rarity ?? 'common'}`}
                onClick={() => selectCard(node.card.id)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    selectCard(node.card.id);
                  }
                }}
                className="cursor-pointer outline-none"
              >
                <circle
                  cx={node.x}
                  cy={node.y}
                  r={radius}
                  fill={color}
                  fillOpacity=".85"
                  stroke={elementColor}
                  strokeWidth="2"
                />
                <circle
                  cx={node.x}
                  cy={node.y}
                  r={radius + 2.5}
                  fill="none"
                  stroke={rarityColor}
                  strokeOpacity=".9"
                  strokeWidth="1.5"
                />
                {isActive && (
                  <circle
                    cx={node.x}
                    cy={node.y}
                    r={radius + 5}
                    fill="none"
                    stroke="#FFFDF7"
                    strokeWidth="1.5"
                  />
                )}
                <text
                  x={node.x}
                  y={node.y + 3}
                  textAnchor="middle"
                  fill="#FFFDF7"
                  fontSize="8"
                  fontWeight="700"
                >
                  {node.card.infinitePower ? '∞' : node.card.power}
                </text>
                <text
                  x={node.x}
                  y={node.y + radius + 12}
                  textAnchor="middle"
                  fill="#EAE6DF"
                  fontSize={compact ? 8 : 9}
                  paintOrder="stroke"
                  stroke="#111313"
                  strokeWidth="3"
                >
                  {displayName}
                </text>
                <title>
                  {`${node.card.name} · Power ${node.card.infinitePower ? '∞' : node.card.power} · ${node.card.element} · ${node.card.effect} (${node.card.effectValue}) · Armor ${node.card.armor ?? 0} · ${node.card.rarity ?? 'common'}`}
                </title>
              </g>
            );
          })}
        </svg>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#3C3C3C] pt-1.5">
        {activeCard ? (
          <p className="min-w-0 flex-1 truncate text-[9px] text-[#D9D9D9]/75">
            <strong className="text-[#FFFDF7]">{activeCard.card.name}</strong>
            {' · '}{activeCard.faction.universeTitle}
            {' · '}{activeCard.card.effect}
          </p>
        ) : (
          <p className="text-[9px] text-[#D9D9D9]/60">
            Pilih node kartu untuk melihat atribut dan hubungan.
          </p>
        )}
        {isCardGraph && activeCard && (
          <p className="text-[8px] text-[#D9D9D9]/55">
            {selectedRelations.length ? selectedRelations.join(' · ') : 'Kartu ini belum memiliki relasi langsung.'}
          </p>
        )}
      </div>
    </section>
  );
}
