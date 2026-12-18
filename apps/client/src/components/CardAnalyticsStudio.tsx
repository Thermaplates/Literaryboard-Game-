import { useMemo, useRef, useState, type PointerEvent } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  Expand,
  Focus,
  GitFork,
  Image as ImageIcon,
  Plus,
  Search,
  Settings2,
  Shrink,
  X,
} from 'lucide-react';
import { ELEMENT_META, RARITY_META } from '@aetherboard/shared';
import type {
  CampaignConfig,
  CampaignDialogueLine,
  CardDefinition,
  FactionDefinition,
} from '@aetherboard/shared';
import {
  CARD_STAT_AXES,
  CardStatsRadar,
  getCardStatValues,
  getFactionStatValues,
  type CardStatValues,
} from './CardStatsRadar';

interface CardAnalyticsStudioProps {
  factions: FactionDefinition[];
  campaignConfig: CampaignConfig;
  onOpenStorytelling: () => void;
}

interface CatalogCard {
  card: CardDefinition;
  faction: FactionDefinition;
}

interface GraphNode {
  id: string;
  kind: 'faction' | 'card';
  label: string;
  x: number;
  y: number;
  color: string;
  card?: CardDefinition;
  faction?: FactionDefinition;
}

interface GraphEdge {
  from: string;
  to: string;
  kind: 'faction' | 'element' | 'effect' | 'tag';
}

interface RadarAxis {
  id: string;
  label: string;
  max: number;
  color: string;
  metric?: keyof CardStatValues;
}

interface CampaignTimelineEvent {
  id: string;
  order: number;
  section: string;
  title: string;
  subtitle: string;
  body: string;
  speaker?: string;
  kind: 'dialogue' | 'chapter';
}

const INITIAL_AXES: RadarAxis[] = CARD_STAT_AXES.map((axis) => ({
  id: axis.key,
  label: axis.label,
  max: 5,
  color: axis.color,
  metric: axis.key,
}));

const CARD_TYPE_LABELS: Record<CardDefinition['type'], string> = {
  unit: 'Unit',
  weather: 'Cuaca',
};

const EDGE_COLORS: Record<GraphEdge['kind'], string> = {
  faction: '#D4A351',
  element: '#38BDF8',
  effect: '#C084FC',
  tag: '#34D399',
};

function stableHash(value: string): number {
  let hash = 0;
  for (let i = 0; i < value.length; i += 1) {
    hash = (hash * 31 + value.charCodeAt(i)) | 0;
  }
  return Math.abs(hash);
}

function makeGraphNodes(
  factions: FactionDefinition[],
  spacing: number,
  factionFilter: string
): GraphNode[] {
  const activeFactions = factions.filter(
    (faction) => !factionFilter || faction.id === factionFilter
  );
  const nodes: GraphNode[] = [];

  activeFactions.forEach((faction, factionIndex) => {
    const total = activeFactions.length;
    const clusterAngle = total === 1
      ? 0
      : (Math.PI * 2 * factionIndex) / total - Math.PI / 2;
    const clusterRadius = total === 1 ? 0 : 245 * spacing;
    const centerX = 600 + Math.cos(clusterAngle) * clusterRadius;
    const centerY = 390 + Math.sin(clusterAngle) * clusterRadius;
    const cards = faction.cards.filter((card) => !card.ritualOnly);

    nodes.push({
      id: `faction:${faction.id}`,
      kind: 'faction',
      label: faction.universeTitle || faction.authorName,
      x: centerX,
      y: centerY,
      color: faction.themeColor || '#A6834B',
      faction,
    });

    cards.forEach((card, cardIndex) => {
      const cardAngle =
        (Math.PI * 2 * cardIndex) / Math.max(cards.length, 1) -
        Math.PI / 2 +
        stableHash(card.id) % 17 / 100;
      const orbitRadius = Math.max(50, Math.min(115, cards.length * 4.5)) * spacing;
      nodes.push({
        id: card.id,
        kind: 'card',
        label: card.name,
        x: centerX + Math.cos(cardAngle) * orbitRadius,
        y: centerY + Math.sin(cardAngle) * orbitRadius,
        color: faction.accentColor || faction.themeColor || '#D4A351',
        card,
        faction,
      });
    });
  });

  return nodes;
}

function makeGraphEdges(cards: CatalogCard[]): GraphEdge[] {
  const edges: GraphEdge[] = [];
  const seen = new Set<string>();
  const addEdge = (from: string, to: string, kind: GraphEdge['kind']) => {
    if (from === to) return;
    const [first, second] = [from, to].sort();
    const key = `${kind}:${first}:${second}`;
    if (seen.has(key)) return;
    seen.add(key);
    edges.push({ from, to, kind });
  };

  for (const { card, faction } of cards) {
    addEdge(card.id, `faction:${faction.id}`, 'faction');
  }

  const connectGroups = (
    groups: Map<string, CatalogCard[]>,
    kind: GraphEdge['kind']
  ) => {
    for (const group of groups.values()) {
      const ordered = [...group].sort((a, b) => a.card.name.localeCompare(b.card.name));
      for (let index = 0; index < ordered.length - 1; index += 1) {
        addEdge(ordered[index].card.id, ordered[index + 1].card.id, kind);
      }
    }
  };

  const elementGroups = new Map<string, CatalogCard[]>();
  const effectGroups = new Map<string, CatalogCard[]>();
  const tagGroups = new Map<string, CatalogCard[]>();
  for (const entry of cards) {
    const { card } = entry;
    if (card.element) {
      const group = elementGroups.get(card.element) ?? [];
      group.push(entry);
      elementGroups.set(card.element, group);
    }
    if (card.effect && card.effect !== 'none') {
      const group = effectGroups.get(card.effect) ?? [];
      group.push(entry);
      effectGroups.set(card.effect, group);
    }
    for (const tag of card.tags ?? []) {
      const group = tagGroups.get(tag.toLowerCase()) ?? [];
      group.push(entry);
      tagGroups.set(tag.toLowerCase(), group);
    }
  }
  connectGroups(elementGroups, 'element');
  connectGroups(effectGroups, 'effect');
  connectGroups(tagGroups, 'tag');
  return edges;
}

function getSvgPoint(svg: SVGSVGElement, event: PointerEvent<SVGElement>) {
  const matrix = svg.getScreenCTM();
  if (!matrix) return null;
  const point = svg.createSVGPoint();
  point.x = event.clientX;
  point.y = event.clientY;
  const local = point.matrixTransform(matrix.inverse());
  return { x: local.x, y: local.y };
}

function addDialogueEvents(
  events: CampaignTimelineEvent[],
  lines: CampaignDialogueLine[] | undefined,
  section: string
) {
  for (const line of lines ?? []) {
    events.push({
      id: `${section}:${line.id}`,
      order: events.length + 1,
      section,
      title: line.role || line.speaker || 'Narasi',
      subtitle: line.speaker || 'Narator',
      body: line.text,
      speaker: line.speaker,
      kind: 'dialogue',
    });
  }
}

function buildCampaignTimeline(config: CampaignConfig): CampaignTimelineEvent[] {
  const events: CampaignTimelineEvent[] = [];
  addDialogueEvents(events, config.prologue, 'Prolog');

  for (const chapter of [...(config.chapters ?? [])].sort((a, b) => a.number - b.number)) {
    const section = `Bab ${chapter.number}`;
    events.push({
      id: `chapter:${chapter.id}`,
      order: events.length + 1,
      section,
      title: chapter.title,
      subtitle: `${chapter.region} · ${chapter.enemyName}`,
      body: chapter.subtitle,
      kind: 'chapter',
    });
    addDialogueEvents(events, chapter.preBattleDialogue, `${section} · Pra-pertarungan`);
    events.push({
      id: `battle:${chapter.id}`,
      order: events.length + 1,
      section,
      title: `Pertempuran: ${chapter.enemyName}`,
      subtitle: chapter.enemyTitle || chapter.difficultyLabel,
      body: `${chapter.region}. Hadiah: ${chapter.rewardCard.name}. ${chapter.rewardCard.skillSummary}`,
      kind: 'chapter',
    });
    addDialogueEvents(events, chapter.postBattleDialogue, `${section} · Pasca-pertarungan`);
  }
  return events.map((event, index) => ({ ...event, order: index + 1 }));
}

export function CardAnalyticsStudio({
  factions,
  campaignConfig,
  onOpenStorytelling,
}: CardAnalyticsStudioProps) {
  const [activeTool, setActiveTool] = useState<'graph' | 'radar' | 'timeline' | 'tree'>('graph');
  const [graphSearch, setGraphSearch] = useState('');
  const [factionFilter, setFactionFilter] = useState('');
  const [cardTypeFilter, setCardTypeFilter] = useState<'all' | 'unit' | 'weather'>('all');
  const [labelMode, setLabelMode] = useState<'hover' | 'main' | 'all'>('main');
  const [graphSettingsOpen, setGraphSettingsOpen] = useState(false);
  const [showPictures, setShowPictures] = useState(true);
  const [showTypeAreas, setShowTypeAreas] = useState(true);
  const [showUnlinked, setShowUnlinked] = useState(true);
  const [spacing, setSpacing] = useState(1);
  const [cardSize, setCardSize] = useState(1);
  const [linkOpacity, setLinkOpacity] = useState(0.65);
  const [zoom, setZoom] = useState(1);
  const [selectedCardId, setSelectedCardId] = useState('');
  const [hoveredNodeId, setHoveredNodeId] = useState('');
  const [positionOverrides, setPositionOverrides] = useState<Record<string, { x: number; y: number }>>({});
  const [draggingNodeId, setDraggingNodeId] = useState<string | null>(null);
  const [radarCardIds, setRadarCardIds] = useState<string[]>([]);
  const [radarFactionIds, setRadarFactionIds] = useState<string[]>([]);
  const [radarScope, setRadarScope] = useState<'cards' | 'factions'>('cards');
  const [radarAxes, setRadarAxes] = useState<RadarAxis[]>(INITIAL_AXES);
  const [radarValues, setRadarValues] = useState<Record<string, Record<string, number>>>({});
  const [radarEditMode, setRadarEditMode] = useState(false);
  const [radarSearch, setRadarSearch] = useState('');
  const [expanded, setExpanded] = useState(false);
  const [timelineSearch, setTimelineSearch] = useState('');
  const [timelineSectionFilter, setTimelineSectionFilter] = useState('');
  const [timelineView, setTimelineView] = useState<'timeline' | 'list'>('timeline');
  const [timelineZoom, setTimelineZoom] = useState(1);
  const [selectedTimelineEventId, setSelectedTimelineEventId] = useState('');
  const [treeSearch, setTreeSearch] = useState('');
  const [treeFactionFilter, setTreeFactionFilter] = useState('');
  const [expandedTreeIds, setExpandedTreeIds] = useState<Set<string>>(
    () => new Set(['root', ...factions.map((faction) => `faction:${faction.id}`)])
  );
  const [selectedTreeCardId, setSelectedTreeCardId] = useState('');
  const graphRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const dragOffsetRef = useRef<{ id: string; x: number; y: number } | null>(null);

  const catalog = useMemo(
    () =>
      factions.flatMap((faction) =>
        faction.cards
          .filter((card) => !card.ritualOnly)
          .map((card) => ({ card, faction }))
      ),
    [factions]
  );
  const allCardDefinitions = useMemo(
    () => catalog.map((entry) => entry.card),
    [catalog]
  );
  const maxGraphPower = Math.max(
    1,
    ...allCardDefinitions.map((card) => Math.max(0, card.power))
  );
  const cardLookup = useMemo(
    () => new Map(catalog.map((entry) => [entry.card.id, entry])),
    [catalog]
  );
  const graphNodes = useMemo(() => {
    const initial = makeGraphNodes(factions, spacing, factionFilter);
    return initial.map((node) => ({
      ...node,
      ...(positionOverrides[node.id] ?? {}),
    }));
  }, [factions, spacing, factionFilter, positionOverrides]);
  const graphNodeMap = useMemo(
    () => new Map(graphNodes.map((node) => [node.id, node])),
    [graphNodes]
  );
  const graphEdges = useMemo(() => makeGraphEdges(catalog), [catalog]);
  const timelineEvents = useMemo(
    () => buildCampaignTimeline(campaignConfig),
    [campaignConfig]
  );
  const visibleTimelineEvents = useMemo(() => {
    const query = timelineSearch.trim().toLowerCase();
    return timelineEvents.filter((event) => {
      if (timelineSectionFilter && event.section !== timelineSectionFilter) return false;
      return (
        !query ||
        `${event.section} ${event.title} ${event.subtitle} ${event.body} ${event.speaker ?? ''}`
          .toLowerCase()
          .includes(query)
      );
    });
  }, [timelineEvents, timelineSearch, timelineSectionFilter]);
  const selectedTimelineEvent =
    visibleTimelineEvents.find((event) => event.id === selectedTimelineEventId) ??
    visibleTimelineEvents[0];
  const timelineSections = [...new Set(timelineEvents.map((event) => event.section))];
  const visibleTreeFactions = useMemo(() => {
    const query = treeSearch.trim().toLowerCase();
    return factions
      .filter((faction) => !treeFactionFilter || faction.id === treeFactionFilter)
      .map((faction) => {
        const factionMatches =
          `${faction.authorName} ${faction.universeTitle} ${faction.leader.name} ${faction.leader.skillName}`
            .toLowerCase()
            .includes(query);
        const cards = faction.cards.filter(
          (card) =>
            !card.ritualOnly &&
            (!query ||
              factionMatches ||
              `${card.name} ${card.element} ${card.effect} ${(card.tags ?? []).join(' ')}`
                .toLowerCase()
                .includes(query))
        );
        return { faction, cards, factionMatches };
      })
      .filter(({ faction, cards, factionMatches }) => {
        if (!query) return true;
        return factionMatches || cards.length > 0;
      });
  }, [factions, treeSearch, treeFactionFilter]);
  const selectedTreeCard = selectedTreeCardId ? cardLookup.get(selectedTreeCardId) : undefined;

  const isTreeExpanded = (id: string) =>
    Boolean(treeSearch.trim()) || expandedTreeIds.has(id);
  const toggleTreeNode = (id: string) => {
    setExpandedTreeIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const visibleGraphNodes = useMemo(() => {
    const query = graphSearch.trim().toLowerCase();
    const visibleCardIds = new Set(
      graphNodes
        .filter((node) => node.kind === 'card')
        .filter((node) => cardTypeFilter === 'all' || node.card?.type === cardTypeFilter)
        .filter((node) => !query || `${node.label} ${node.faction?.authorName} ${node.faction?.universeTitle} ${node.card?.element} ${node.card?.effect} ${(node.card?.tags ?? []).join(' ')}`.toLowerCase().includes(query))
        .map((node) => node.id)
    );
    const visibleFactionIds = new Set(
      [...visibleCardIds]
        .map((id) => cardLookup.get(id)?.faction.id)
        .filter((id): id is string => Boolean(id))
    );
    const nodeDegrees = new Map<string, number>();
    for (const edge of graphEdges) {
      if (edge.kind === 'faction') continue;
      nodeDegrees.set(edge.from, (nodeDegrees.get(edge.from) ?? 0) + 1);
      nodeDegrees.set(edge.to, (nodeDegrees.get(edge.to) ?? 0) + 1);
    }
    return graphNodes.filter((node) => {
      if (node.kind === 'faction') return visibleFactionIds.has(node.faction?.id ?? '');
      if (!visibleCardIds.has(node.id)) return false;
      return showUnlinked || (nodeDegrees.get(node.id) ?? 0) > 0;
    });
  }, [graphNodes, graphSearch, cardTypeFilter, graphEdges, cardLookup, showUnlinked]);

  const visibleGraphEdges = useMemo(() => {
    const visibleIds = new Set(visibleGraphNodes.map((node) => node.id));
    return graphEdges.filter((edge) => visibleIds.has(edge.from) && visibleIds.has(edge.to));
  }, [graphEdges, visibleGraphNodes]);

  const selectedCard = selectedCardId ? cardLookup.get(selectedCardId) : undefined;
  const radarCards = radarCardIds
    .map((id) => cardLookup.get(id))
    .filter((entry): entry is CatalogCard => Boolean(entry));
  const radarFactions = radarFactionIds
    .map((id) => factions.find((faction) => faction.id === id))
    .filter((faction): faction is FactionDefinition => Boolean(faction));
  const radarCardsInSearch = catalog.filter((entry) =>
    `${entry.card.name} ${entry.faction.universeTitle} ${entry.card.element}`
      .toLowerCase()
      .includes(radarSearch.trim().toLowerCase())
  );
  const radarFactionsInSearch = factions.filter((faction) =>
    `${faction.universeTitle} ${faction.authorName}`
      .toLowerCase()
      .includes(radarSearch.trim().toLowerCase())
  );

  const selectRadarCard = (cardId: string) => {
    setRadarCardIds((current) => {
      if (current.includes(cardId)) return current.filter((id) => id !== cardId);
      return current.length >= 4 ? [...current.slice(1), cardId] : [...current, cardId];
    });
  };
  const selectRadarFaction = (factionId: string) => {
    setRadarFactionIds((current) => {
      if (current.includes(factionId)) {
        return current.filter((id) => id !== factionId);
      }
      return current.length >= 4 ? [...current.slice(1), factionId] : [...current, factionId];
    });
  };

  const moveGraphNode = (event: PointerEvent<SVGElement>, nodeId: string) => {
    if (!svgRef.current) return;
    const point = getSvgPoint(svgRef.current, event);
    if (!point) return;
    const offset =
      dragOffsetRef.current?.id === nodeId ? dragOffsetRef.current : { x: 0, y: 0 };
    setPositionOverrides((current) => ({
      ...current,
      [nodeId]: { x: point.x - offset.x, y: point.y - offset.y },
    }));
  };

  const updateRadarValue = (seriesId: string, axisId: string, value: number) => {
    setRadarValues((current) => ({
      ...current,
      [seriesId]: {
        ...current[seriesId],
        [axisId]: value,
      },
    }));
  };

  const addRadarAxis = () => {
    if (radarAxes.length >= 8) return;
    const id = `custom-${Date.now()}`;
    setRadarAxes((current) => [
      ...current,
      { id, label: 'Atribut baru', max: 5, color: '#D4A351' },
    ]);
  };

  const updateRadarAxis = (axisId: string, updates: Partial<RadarAxis>) => {
    setRadarAxes((current) =>
      current.map((axis) => (axis.id === axisId ? { ...axis, ...updates } : axis))
    );
  };

  const moveRadarAxis = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= radarAxes.length) return;
    setRadarAxes((current) => {
      const next = [...current];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  const valueFor = (entry: CatalogCard, axis: RadarAxis) => {
    const override = radarValues[entry.card.id]?.[axis.id];
    if (typeof override === 'number') return Math.min(axis.max, Math.max(0, override));
    if (!axis.metric) return 0;
    return Math.min(
      axis.max,
      getCardStatValues(entry.card, allCardDefinitions)[axis.metric]
    );
  };

  const valueForFaction = (faction: FactionDefinition, axis: RadarAxis) => {
    const storageId = `faction:${faction.id}`;
    const override = radarValues[storageId]?.[axis.id];
    if (typeof override === 'number') return Math.min(axis.max, Math.max(0, override));
    if (!axis.metric) return 0;
    return Math.min(
      axis.max,
      getFactionStatValues(faction, allCardDefinitions)[axis.metric]
    );
  };

  const radarSeries =
    radarScope === 'cards'
      ? radarCards.map((entry, index) => ({
          id: entry.card.id,
          sourceId: entry.card.id,
          label: entry.card.name,
          subtitle: entry.faction.universeTitle,
          imageUrl: entry.card.artImageUrl,
          color: ['#38BDF8', '#D4A351', '#C084FC', '#34D399'][index],
          valueFor: (axis: RadarAxis) => valueFor(entry, axis),
        }))
      : radarFactions.map((faction, index) => ({
          id: `faction:${faction.id}`,
          sourceId: faction.id,
          label: faction.universeTitle || faction.authorName,
          subtitle: faction.authorName,
          imageUrl: faction.emblemImageUrl || faction.bannerImageUrl,
          color: ['#38BDF8', '#D4A351', '#C084FC', '#34D399'][index],
          valueFor: (axis: RadarAxis) => valueForFaction(faction, axis),
        }));

  const onRadarPointPointer = (
    event: PointerEvent<SVGCircleElement>,
    seriesId: string,
    axis: RadarAxis
  ) => {
    if (!radarEditMode || !svgRef.current || radarAxes.length < 3) return;
    const point = getSvgPoint(svgRef.current, event);
    if (!point) return;
    const center = 210;
    const radius = 145;
    const axisIndex = radarAxes.findIndex((item) => item.id === axis.id);
    const angle = -Math.PI / 2 + (Math.PI * 2 * axisIndex) / radarAxes.length;
    const dx = point.x - center;
    const dy = point.y - center;
    const projected = Math.max(0, Math.min(radius, dx * Math.cos(angle) + dy * Math.sin(angle)));
    updateRadarValue(seriesId, axis.id, Math.round((projected / radius) * axis.max));
  };

  return (
    <section
      ref={graphRef}
      className={`bg-[#141313] border border-[#551414] rounded-xl p-4 sm:p-5 space-y-4 text-xs text-[#FFFDF7] ${
        expanded ? 'fixed inset-2 z-50 overflow-auto shadow-2xl' : ''
      }`}
    >
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#551414] pb-4">
        <div>
          <div className="flex items-center gap-2">
            <Focus className="w-5 h-5 text-[#D4A351]" />
            <h2 className="font-gothic text-2xl">Visualisasi Dunia Kartu</h2>
          </div>
          <p className="mt-1 text-[11px] text-[#D9D9D9]/75">
            Jelajahi relasi, bandingkan atribut, dan susun alur cerita campaign.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setActiveTool('graph')}
            aria-pressed={activeTool === 'graph'}
            className={`rounded-lg border px-3 py-2 font-semibold transition ${
              activeTool === 'graph'
                ? 'border-[#D4A351] bg-[#551414] text-[#FFFDF7]'
                : 'border-[#3C3C3C] bg-[#181515] text-[#D9D9D9]'
            }`}
          >
            World Graph
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTool('radar');
              setRadarCardIds((current) =>
                current.length ? current : catalog.slice(0, 3).map((entry) => entry.card.id)
              );
            }}
            aria-pressed={activeTool === 'radar'}
            className={`rounded-lg border px-3 py-2 font-semibold transition ${
              activeTool === 'radar'
                ? 'border-[#38BDF8] bg-[#102C37] text-[#FFFDF7]'
                : 'border-[#3C3C3C] bg-[#181515] text-[#D9D9D9]'
            }`}
          >
            Radar Chart
          </button>
          <button
            type="button"
            onClick={() => setActiveTool('timeline')}
            aria-pressed={activeTool === 'timeline'}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 font-semibold transition ${
              activeTool === 'timeline'
                ? 'border-[#D4A351] bg-[#551414] text-[#FFFDF7]'
                : 'border-[#3C3C3C] bg-[#181515] text-[#D9D9D9]'
            }`}
          >
            <CalendarDays className="h-3.5 w-3.5" />
            Linimasa
          </button>
          <button
            type="button"
            onClick={() => setActiveTool('tree')}
            aria-pressed={activeTool === 'tree'}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 font-semibold transition ${
              activeTool === 'tree'
                ? 'border-[#C084FC] bg-[#2E1065] text-[#FFFDF7]'
                : 'border-[#3C3C3C] bg-[#181515] text-[#D9D9D9]'
            }`}
          >
            <GitFork className="h-3.5 w-3.5" />
            Pohon Relasi
          </button>
        </div>
      </header>

      <div className="lg:max-h-[calc(100vh-13.5rem)] lg:overflow-y-auto slim-scroll admin-scroll-pane pr-1.5 space-y-4">
      {activeTool === 'graph' ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <label className="relative min-w-[210px] flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#D9D9D9]/60" />
              <input
                value={graphSearch}
                onChange={(event) => setGraphSearch(event.target.value)}
                placeholder="Cari kartu, elemen, atau efek..."
                className="w-full rounded-lg border border-[#3C3C3C] bg-[#181515] py-2 pl-9 pr-3 text-[#FFFDF7] outline-none focus:border-[#D4A351]"
              />
            </label>
            <select
              value={factionFilter}
              onChange={(event) => {
                setFactionFilter(event.target.value);
                setPositionOverrides({});
              }}
              aria-label="Filter faksi"
              className="rounded-lg border border-[#3C3C3C] bg-[#181515] px-3 py-2 text-[#FFFDF7]"
            >
              <option value="">Semua faksi</option>
              {factions.map((faction) => (
                <option key={faction.id} value={faction.id}>
                  {faction.universeTitle || faction.authorName}
                </option>
              ))}
            </select>
            <select
              value={cardTypeFilter}
              onChange={(event) =>
                setCardTypeFilter(event.target.value as 'all' | 'unit' | 'weather')
              }
              aria-label="Filter tipe kartu"
              className="rounded-lg border border-[#3C3C3C] bg-[#181515] px-3 py-2 text-[#FFFDF7]"
            >
              <option value="all">Semua tipe</option>
              <option value="unit">Unit</option>
              <option value="weather">Cuaca</option>
            </select>
            <button
              type="button"
              onClick={() => setGraphSettingsOpen((open) => !open)}
              aria-expanded={graphSettingsOpen}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#3C3C3C] bg-[#181515] px-3 py-2 text-[#D9D9D9] hover:border-[#D4A351]"
            >
              <Settings2 className="h-4 w-4" />
              Pengaturan
            </button>
            <button
              type="button"
              onClick={() => setExpanded((current) => !current)}
              aria-label={expanded ? 'Keluar layar penuh' : 'Layar penuh'}
              className="rounded-lg border border-[#3C3C3C] bg-[#181515] p-2 text-[#D9D9D9] hover:border-[#D4A351]"
            >
              {expanded ? <Shrink className="h-4 w-4" /> : <Expand className="h-4 w-4" />}
            </button>
          </div>

          {graphSettingsOpen && (
            <div className="grid gap-3 rounded-lg border border-[#3C3C3C] bg-[#181515] p-3 sm:grid-cols-2 lg:grid-cols-4">
              <fieldset className="space-y-2">
                <legend className="mb-1 font-semibold text-[#D4A351]">Label nama</legend>
                {([
                  ['hover', 'Saat diarahkan'],
                  ['main', 'Faksi & pilihan'],
                  ['all', 'Semua'],
                ] as const).map(([value, label]) => (
                  <label key={value} className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="graph-label-mode"
                      checked={labelMode === value}
                      onChange={() => setLabelMode(value)}
                    />
                    {label}
                  </label>
                ))}
              </fieldset>
              <div className="space-y-2">
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={showPictures} onChange={(event) => setShowPictures(event.target.checked)} />
                  <ImageIcon className="h-3.5 w-3.5" /> Gambar kartu
                </label>
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={showTypeAreas} onChange={(event) => setShowTypeAreas(event.target.checked)} />
                  Area faksi
                </label>
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={showUnlinked} onChange={(event) => setShowUnlinked(event.target.checked)} />
                  Kartu tanpa relasi
                </label>
              </div>
              <label className="space-y-1">
                <span className="block">Jarak kelompok</span>
                <input type="range" min="0.65" max="1.45" step="0.05" value={spacing} onChange={(event) => { setSpacing(Number(event.target.value)); setPositionOverrides({}); }} className="w-full accent-[#D4A351]" />
              </label>
              <label className="space-y-1">
                <span className="block">Skala node (berdasarkan daya)</span>
                <input type="range" min="0.7" max="1.5" step="0.05" value={cardSize} onChange={(event) => setCardSize(Number(event.target.value))} className="w-full accent-[#D4A351]" />
              </label>
              <label className="space-y-1">
                <span className="block">Kekuatan garis</span>
                <input type="range" min="0.1" max="1" step="0.05" value={linkOpacity} onChange={(event) => setLinkOpacity(Number(event.target.value))} className="w-full accent-[#D4A351]" />
              </label>
              <label className="space-y-1">
                <span className="block">Zoom peta</span>
                <input type="range" min="0.55" max="1.5" step="0.05" value={zoom} onChange={(event) => setZoom(Number(event.target.value))} className="w-full accent-[#D4A351]" />
              </label>
              <button
                type="button"
                onClick={() => {
                  setPositionOverrides({});
                  setZoom(1);
                  setSpacing(1);
                  setCardSize(1);
                  setLinkOpacity(0.65);
                  setLabelMode('main');
                  setShowPictures(true);
                  setShowTypeAreas(true);
                  setShowUnlinked(true);
                }}
                className="self-end rounded-md border border-[#3C3C3C] px-3 py-2 hover:border-[#D4A351]"
              >
                Reset tampilan
              </button>
            </div>
          )}

          <div className="overflow-hidden rounded-xl border border-[#3C3C3C] bg-[#100F10]">
            <svg
              ref={svgRef}
              viewBox="0 0 1200 780"
              role="img"
              aria-label={`Peta relasi ${visibleGraphNodes.filter((node) => node.kind === 'card').length} kartu dan ${visibleGraphEdges.length} hubungan`}
              className={`h-[min(68vh,720px)] min-h-[440px] w-full touch-none ${expanded ? 'h-[calc(100vh-210px)]' : ''}`}
              onPointerMove={(event) => {
                if (draggingNodeId) moveGraphNode(event, draggingNodeId);
              }}
              onPointerUp={() => {
                setDraggingNodeId(null);
                dragOffsetRef.current = null;
              }}
              onPointerCancel={() => {
                setDraggingNodeId(null);
                dragOffsetRef.current = null;
              }}
            >
              <defs>
                <radialGradient id="graph-glow">
                  <stop offset="0%" stopColor="#7E2422" stopOpacity=".22" />
                  <stop offset="100%" stopColor="#100F10" stopOpacity="0" />
                </radialGradient>
              </defs>
              <rect width="1200" height="780" fill="url(#graph-glow)" />
              <g transform={`translate(${600 * (1 - zoom)} ${390 * (1 - zoom)}) scale(${zoom})`}>
                {showTypeAreas &&
                  visibleGraphNodes
                    .filter((node) => node.kind === 'faction')
                    .map((node) => (
                      <circle
                        key={`area:${node.id}`}
                        cx={node.x}
                        cy={node.y}
                        r={Math.max(82, 133 * spacing)}
                        fill={node.color}
                        fillOpacity=".06"
                        stroke={node.color}
                        strokeOpacity=".16"
                        strokeDasharray="4 7"
                      />
                    ))}
                {visibleGraphEdges.map((edge, index) => {
                  const from = graphNodeMap.get(edge.from);
                  const to = graphNodeMap.get(edge.to);
                  if (!from || !to) return null;
                  return (
                    <line
                      key={`${edge.kind}:${edge.from}:${edge.to}:${index}`}
                      x1={from.x}
                      y1={from.y}
                      x2={to.x}
                      y2={to.y}
                      stroke={EDGE_COLORS[edge.kind]}
                      strokeOpacity={linkOpacity * (edge.kind === 'faction' ? 0.42 : 0.72)}
                      strokeWidth={edge.kind === 'faction' ? 1 : 1.5}
                    />
                  );
                })}
                {visibleGraphNodes.map((node) => {
                  const isSelected = node.id === selectedCardId;
                  const isHovered = node.id === hoveredNodeId;
                  const powerRatio = node.card
                    ? Math.sqrt(
                        node.card.infinitePower
                          ? 1
                          : Math.max(0, node.card.power) / maxGraphPower
                      )
                    : 0;
                  const radius =
                    node.kind === 'faction'
                      ? 19
                      : (6 + powerRatio * 6) * cardSize;
                  const labelVisible =
                    node.kind === 'faction' ||
                    labelMode === 'all' ||
                    (labelMode === 'main' && (isSelected || isHovered)) ||
                    (labelMode === 'hover' && isHovered);
                  const cardImage = node.card?.artImageUrl;
                  const elementColor = node.card
                    ? ELEMENT_META[node.card.element]?.color ?? node.color
                    : node.color;
                  const rarityColor = node.card
                    ? RARITY_META[node.card.rarity ?? 'common'].color
                    : node.color;
                  const imageClipId = `clip-${stableHash(node.id)}`;
                  return (
                    <g
                      key={node.id}
                      className="cursor-grab active:cursor-grabbing"
                      onPointerDown={(event) => {
                        event.stopPropagation();
                        event.currentTarget.setPointerCapture(event.pointerId);
                        setDraggingNodeId(node.id);
                        setSelectedCardId(node.kind === 'card' ? node.id : selectedCardId);
                        const point = svgRef.current
                          ? getSvgPoint(svgRef.current, event)
                          : null;
                        if (point) {
                          dragOffsetRef.current = {
                            id: node.id,
                            x: point.x - node.x,
                            y: point.y - node.y,
                          };
                        }
                      }}
                      onPointerMove={(event) => {
                        if (draggingNodeId === node.id) moveGraphNode(event, node.id);
                      }}
                      onPointerUp={() => {
                        setDraggingNodeId(null);
                        dragOffsetRef.current = null;
                      }}
                      onPointerEnter={() => setHoveredNodeId(node.id)}
                      onPointerLeave={() => setHoveredNodeId('')}
                      onClick={() => {
                        if (node.kind === 'card') setSelectedCardId(node.id);
                      }}
                    >
                      {node.kind === 'card' && showPictures && cardImage && (
                        <defs>
                          <clipPath id={imageClipId}>
                            <circle cx={node.x} cy={node.y} r={radius} />
                          </clipPath>
                        </defs>
                      )}
                      {node.kind === 'card' && showPictures && cardImage ? (
                        <image
                          href={cardImage}
                          x={node.x - radius}
                          y={node.y - radius}
                          width={radius * 2}
                          height={radius * 2}
                          preserveAspectRatio="xMidYMid slice"
                          clipPath={`url(#${imageClipId})`}
                        />
                      ) : (
                        <circle
                          cx={node.x}
                          cy={node.y}
                          r={radius}
                          fill={node.color}
                          fillOpacity={node.kind === 'faction' ? 0.9 : 0.85}
                        />
                      )}
                      <circle
                        cx={node.x}
                        cy={node.y}
                        r={radius + 1}
                        fill="none"
                        stroke={elementColor}
                        strokeOpacity=".95"
                        strokeWidth="2"
                      />
                      {node.kind === 'card' && (
                        <circle
                          cx={node.x}
                          cy={node.y}
                          r={radius + 3.5}
                          fill="none"
                          stroke={rarityColor}
                          strokeOpacity=".9"
                          strokeWidth="1.5"
                        />
                      )}
                      {isSelected && (
                        <circle
                          cx={node.x}
                          cy={node.y}
                          r={radius + 6}
                          fill="none"
                          stroke="#FFFDF7"
                          strokeOpacity=".95"
                          strokeWidth="2"
                        />
                      )}
                      {labelVisible && (
                        <text
                          x={node.x}
                          y={node.y + radius + 14}
                          textAnchor="middle"
                          fill={node.kind === 'faction' ? '#FFFDF7' : '#D9D9D9'}
                          fontSize={node.kind === 'faction' ? 12 : 10}
                          paintOrder="stroke"
                          stroke="#100F10"
                          strokeWidth="3"
                        >
                          {node.label.length > 24 ? `${node.label.slice(0, 22)}…` : node.label}
                        </text>
                      )}
                      <title>
                        {node.kind === 'card'
                          ? `${node.label} · ${node.faction?.universeTitle} · Daya ${node.card?.infinitePower ? '∞' : node.card?.power} · ${node.card?.element} · ${node.card?.effect} (${node.card?.effectValue ?? 0}) · Armor ${node.card?.armor ?? 0} · ${node.card?.rarity ?? 'common'}`
                          : node.label}
                      </title>
                    </g>
                  );
                })}
              </g>
            </svg>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#3C3C3C] px-3 py-2 text-[10px] text-[#D9D9D9]/70">
              <span>
                {visibleGraphNodes.filter((node) => node.kind === 'card').length} kartu · {visibleGraphEdges.length} relasi
              </span>
              <div className="flex flex-wrap gap-3">
                {Object.entries(EDGE_COLORS).map(([kind, color]) => (
                  <span key={kind} className="inline-flex items-center gap-1">
                    <i className="h-2 w-2 rounded-full" style={{ backgroundColor: color }} />
                    {kind === 'faction' ? 'Faksi' : kind === 'element' ? 'Elemen' : kind === 'effect' ? 'Efek' : 'Tag'}
                  </span>
                ))}
                <span>Ukuran node: daya</span>
                <span>Cincin: elemen &amp; rarity</span>
                <span>Seret node untuk mengatur posisi selama sesi ini.</span>
              </div>
            </div>
          </div>

          {selectedCard && (
            <div className="flex flex-wrap items-start gap-3 rounded-lg border border-[#3C3C3C] bg-[#181515] p-3">
              {selectedCard.card.artImageUrl ? (
                <img
                  src={selectedCard.card.artImageUrl}
                  alt=""
                  className="h-16 w-12 rounded object-cover"
                />
              ) : (
                <div className="grid h-16 w-12 place-items-center rounded bg-[#3C3C3C] text-[#D4A351]">
                  {selectedCard.card.element.slice(0, 1).toUpperCase()}
                </div>
              )}
              <div className="min-w-[180px] flex-1">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-semibold text-sm">{selectedCard.card.name}</h3>
                    <p className="text-[10px] text-[#D9D9D9]/70">
                      {selectedCard.faction.universeTitle} · {selectedCard.card.element} · {CARD_TYPE_LABELS[selectedCard.card.type]}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedCardId('')}
                    aria-label="Tutup detail kartu"
                    className="rounded p-1 text-[#D9D9D9]/60 hover:text-white"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <p className="mt-1 text-[#D9D9D9]">
                  Power {selectedCard.card.infinitePower ? '∞' : selectedCard.card.power}
                  {' · '}Efek {selectedCard.card.effect} ({selectedCard.card.effectValue})
                  {' · '}Armor {selectedCard.card.armor ?? 0}
                  {' · '}{selectedCard.card.rarity ?? 'common'}
                  {selectedCard.card.tags?.length ? ` · Tag: ${selectedCard.card.tags.join(', ')}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setRadarCardIds((current) =>
                    current.includes(selectedCard.card.id)
                      ? current
                      : current.length >= 4
                        ? [...current.slice(1), selectedCard.card.id]
                        : [...current, selectedCard.card.id]
                  );
                  setRadarScope('cards');
                  setActiveTool('radar');
                }}
                className="rounded-lg border border-[#38BDF8]/50 bg-[#102C37] px-3 py-2 font-semibold text-[#BAE6FD] hover:bg-[#143B4B]"
              >
                Bandingkan di Radar
              </button>
            </div>
          )}
        </div>
      ) : activeTool === 'radar' ? (
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1.4fr)_minmax(300px,.8fr)]">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-gothic text-xl">
                  Radar perbandingan {radarScope === 'cards' ? 'kartu' : 'faksi'}
                </h3>
                <p className="text-[10px] text-[#D9D9D9]/65">
                  {radarScope === 'cards'
                    ? 'Bandingkan atribut nyata tiap kartu; edit titik hanya mengubah simulasi lokal.'
                    : 'Bandingkan rata-rata atribut seluruh kartu pada tiap faksi.'}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <div className="inline-flex rounded-lg border border-[#3C3C3C] bg-[#181515] p-1">
                  {(['cards', 'factions'] as const).map((scope) => (
                    <button
                      key={scope}
                      type="button"
                      onClick={() => {
                        setRadarScope(scope);
                        if (scope === 'cards' && !radarCardIds.length) {
                          setRadarCardIds(catalog.slice(0, 3).map((entry) => entry.card.id));
                        }
                        if (scope === 'factions' && !radarFactionIds.length) {
                          setRadarFactionIds(factions.slice(0, 3).map((faction) => faction.id));
                        }
                      }}
                      aria-pressed={radarScope === scope}
                      className={`rounded-md px-3 py-1.5 text-[10px] font-semibold ${
                        radarScope === scope
                          ? 'bg-[#2A2116] text-[#FDE68A]'
                          : 'text-[#D9D9D9]/65 hover:text-white'
                      }`}
                    >
                      {scope === 'cards' ? 'Kartu' : 'Faksi'}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setRadarEditMode((editing) => !editing)}
                  aria-pressed={radarEditMode}
                  className={`rounded-lg border px-3 py-2 font-semibold ${
                    radarEditMode
                      ? 'border-[#38BDF8] bg-[#102C37] text-[#BAE6FD]'
                      : 'border-[#3C3C3C] bg-[#181515] text-[#D9D9D9]'
                  }`}
                >
                  {radarEditMode ? 'Selesai mengedit' : 'Edit data radar'}
                </button>
              </div>
            </div>

            <div className="overflow-hidden rounded-xl border border-[#3C3C3C] bg-[#100F10]">
              <svg
                ref={svgRef}
                viewBox="0 0 420 420"
                role="img"
                aria-label="Radar perbandingan atribut kartu"
                className="mx-auto block aspect-square max-h-[min(70vh,620px)] w-full max-w-[620px]"
              >
                {radarAxes.length >= 3 && (
                  <>
                    {[1, 2, 3, 4, 5].map((level) => {
                      const points = radarAxes.map((axis, index) => {
                        const angle = -Math.PI / 2 + (Math.PI * 2 * index) / radarAxes.length;
                        const radius = 145 * (level / 5);
                        return `${210 + Math.cos(angle) * radius},${210 + Math.sin(angle) * radius}`;
                      });
                      return (
                        <polygon
                          key={level}
                          points={points.join(' ')}
                          fill="none"
                          stroke="#3C3C3C"
                          strokeWidth="1"
                        />
                      );
                    })}
                    {radarAxes.map((axis, index) => {
                      const angle = -Math.PI / 2 + (Math.PI * 2 * index) / radarAxes.length;
                      const endX = 210 + Math.cos(angle) * 150;
                      const endY = 210 + Math.sin(angle) * 150;
                      const labelX = 210 + Math.cos(angle) * 177;
                      const labelY = 210 + Math.sin(angle) * 177;
                      return (
                        <g key={axis.id}>
                          <line x1="210" y1="210" x2={endX} y2={endY} stroke={axis.color} strokeOpacity=".38" />
                          <text
                            x={labelX}
                            y={labelY}
                            textAnchor="middle"
                            dominantBaseline="middle"
                            fill={axis.color}
                            fontSize="10"
                          >
                            {axis.label}
                          </text>
                        </g>
                      );
                    })}
                    {radarSeries.map((series) => {
                      const points = radarAxes.map((axis, axisIndex) => {
                        const angle = -Math.PI / 2 + (Math.PI * 2 * axisIndex) / radarAxes.length;
                        const value = series.valueFor(axis);
                        const ratio = value / Math.max(1, axis.max);
                        const radius = 145 * Math.min(1, ratio);
                        return {
                          x: 210 + Math.cos(angle) * radius,
                          y: 210 + Math.sin(angle) * radius,
                          axis,
                          value,
                        };
                      });
                      return (
                        <g key={series.id}>
                          <polygon
                            points={points.map((point) => `${point.x},${point.y}`).join(' ')}
                            fill={series.color}
                            fillOpacity=".13"
                            stroke={series.color}
                            strokeWidth="2"
                          />
                          {points.map((point) => (
                            <circle
                              key={`${series.id}:${point.axis.id}`}
                              cx={point.x}
                              cy={point.y}
                              r={radarEditMode ? 6 : 4}
                              fill={series.color}
                              stroke="#100F10"
                              strokeWidth="2"
                              className={radarEditMode ? 'cursor-grab' : ''}
                              tabIndex={radarEditMode ? 0 : -1}
                              role={radarEditMode ? 'slider' : undefined}
                              aria-label={`${series.label} ${point.axis.label}`}
                              aria-valuemin={0}
                              aria-valuemax={point.axis.max}
                              aria-valuenow={Math.round(point.value)}
                              onPointerDown={(event) => {
                                if (!radarEditMode) return;
                                event.currentTarget.setPointerCapture(event.pointerId);
                                onRadarPointPointer(event, series.id, point.axis);
                              }}
                              onPointerMove={(event) => {
                                if (radarEditMode && event.buttons === 1) {
                                  onRadarPointPointer(event, series.id, point.axis);
                                }
                              }}
                              onKeyDown={(event) => {
                                if (event.key === 'ArrowUp' || event.key === 'ArrowRight') {
                                  updateRadarValue(series.id, point.axis.id, Math.min(point.axis.max, series.valueFor(point.axis) + 1));
                                }
                                if (event.key === 'ArrowDown' || event.key === 'ArrowLeft') {
                                  updateRadarValue(series.id, point.axis.id, Math.max(0, series.valueFor(point.axis) - 1));
                                }
                              }}
                            >
                              <title>
                                {series.label}: {point.axis.label} {Math.round(point.value)}/{point.axis.max}
                              </title>
                            </circle>
                          ))}
                        </g>
                      );
                    })}
                  </>
                )}
              </svg>
              <div className="flex flex-wrap gap-3 border-t border-[#3C3C3C] px-3 py-2">
                {radarSeries.map((series) => (
                  <span key={series.id} className="inline-flex items-center gap-1.5 text-[10px]">
                    {series.imageUrl ? (
                      <img src={series.imageUrl} alt="" className="h-6 w-6 rounded object-cover" />
                    ) : (
                      <i className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: series.color }} />
                    )}
                    {series.label} <span className="text-[#D9D9D9]/60">· {series.subtitle}</span>
                    <button
                      type="button"
                      onClick={() =>
                        radarScope === 'cards'
                          ? setRadarCardIds((current) => current.filter((id) => id !== series.sourceId))
                          : setRadarFactionIds((current) => current.filter((id) => id !== series.sourceId))
                      }
                      aria-label={`Hapus ${series.label} dari radar`}
                      className="ml-1 text-[#D9D9D9]/50 hover:text-white"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
                {!radarSeries.length && (
                  <span className="text-[10px] text-[#D9D9D9]/60">
                    Pilih {radarScope === 'cards' ? 'kartu' : 'faksi'} untuk mulai membandingkan.
                  </span>
                )}
              </div>
            </div>
            <p className="rounded-lg border border-[#A6834B]/30 bg-[#A6834B]/5 p-2 text-[10px] text-[#D9D9D9]/75">
              Nilai awal berasal dari atribut kartu. Perubahan pada radar hanya simulasi lokal di halaman ini dan tidak mengubah data kartu atau gameplay.
            </p>
          </div>

          <aside className="space-y-3">
            <div className="rounded-xl border border-[#3C3C3C] bg-[#181515] p-3">
              <div className="mb-2 flex items-center justify-between gap-2">
                <h3 className="font-semibold">Sumbu radar</h3>
                <button
                  type="button"
                  onClick={addRadarAxis}
                  disabled={radarAxes.length >= 8}
                  className="inline-flex items-center gap-1 rounded border border-[#3C3C3C] px-2 py-1 text-[10px] hover:border-[#38BDF8] disabled:opacity-40"
                >
                  <Plus className="h-3 w-3" /> Tambah
                </button>
              </div>
              <div className="space-y-2">
                {radarAxes.map((axis, index) => (
                  <div key={axis.id} className="rounded-lg border border-[#3C3C3C] bg-[#141313] p-2">
                    <div className="flex items-center gap-1.5">
                      <input
                        value={axis.label}
                        onChange={(event) => updateRadarAxis(axis.id, { label: event.target.value })}
                        aria-label={`Nama sumbu ${axis.label}`}
                        className="min-w-0 flex-1 rounded border border-[#3C3C3C] bg-[#100F10] px-2 py-1 text-[#FFFDF7]"
                      />
                      <input
                        type="number"
                        min="1"
                        max="20"
                        value={axis.max}
                        onChange={(event) => updateRadarAxis(axis.id, { max: Math.max(1, Math.min(20, Number(event.target.value) || 1)) })}
                        aria-label={`Nilai maksimum ${axis.label}`}
                        className="w-14 rounded border border-[#3C3C3C] bg-[#100F10] px-1.5 py-1 text-[#FFFDF7]"
                      />
                      <button type="button" onClick={() => moveRadarAxis(index, -1)} aria-label={`Naikkan sumbu ${axis.label}`} className="rounded p-1 text-[#D9D9D9]/70 hover:text-white">
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button type="button" onClick={() => moveRadarAxis(index, 1)} aria-label={`Turunkan sumbu ${axis.label}`} className="rounded p-1 text-[#D9D9D9]/70 hover:text-white">
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={radarAxes.length <= 3}
                        onClick={() => setRadarAxes((current) => current.filter((item) => item.id !== axis.id))}
                        aria-label={`Hapus sumbu ${axis.label}`}
                        className="rounded p-1 text-[#FCA5A5]/70 hover:text-[#FCA5A5] disabled:opacity-30"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <label className="mt-1 flex items-center gap-2 text-[10px] text-[#D9D9D9]/70">
                      <span className="w-10">Warna</span>
                      <input
                        type="color"
                        value={axis.color}
                        aria-label={`Warna sumbu ${axis.label}`}
                        className="h-5 w-8 cursor-pointer border-0 bg-transparent p-0"
                        onChange={(event) => updateRadarAxis(axis.id, { color: event.target.value })}
                      />
                      <span>Nilai maks. {axis.max}</span>
                    </label>
                  </div>
                ))}
              </div>
            </div>

            {radarEditMode && (
              <div className="rounded-xl border border-[#38BDF8]/30 bg-[#102C37]/30 p-3">
                <h3 className="mb-2 font-semibold text-[#BAE6FD]">Nilai simulasi</h3>
                {radarSeries.length ? (
                  <div className="max-h-[320px] space-y-3 overflow-auto pr-1">
                    {radarSeries.map((series) => (
                      <div key={series.id} className="space-y-2 border-b border-[#3C3C3C] pb-3 last:border-0">
                        <p className="font-semibold">{series.label}</p>
                        {radarAxes.map((axis) => (
                          <label key={axis.id} className="grid grid-cols-[1fr_auto] items-center gap-x-2 gap-y-1">
                            <span className="text-[10px] text-[#D9D9D9]/80">{axis.label}</span>
                            <span className="font-mono text-[10px]">{Math.round(series.valueFor(axis))}/{axis.max}</span>
                            <input
                              type="range"
                              min="0"
                              max={axis.max}
                              step="1"
                              value={series.valueFor(axis)}
                              onChange={(event) => updateRadarValue(series.id, axis.id, Number(event.target.value))}
                              className="col-span-2 w-full accent-[#38BDF8]"
                            />
                          </label>
                        ))}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-[10px] text-[#D9D9D9]/70">
                    Tambahkan {radarScope === 'cards' ? 'kartu' : 'faksi'} dari daftar di bawah.
                  </p>
                )}
              </div>
            )}

            <div className="rounded-xl border border-[#3C3C3C] bg-[#181515] p-3">
              <label className="relative mb-2 block">
                <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#D9D9D9]/50" />
                <input
                  value={radarSearch}
                  onChange={(event) => setRadarSearch(event.target.value)}
                  placeholder={`Cari ${radarScope === 'cards' ? 'kartu' : 'faksi'} untuk dibandingkan...`}
                  className="w-full rounded border border-[#3C3C3C] bg-[#100F10] py-2 pl-8 pr-2 text-[10px] text-[#FFFDF7]"
                />
              </label>
              <div className="max-h-56 space-y-1 overflow-auto">
                {radarScope === 'cards'
                  ? radarCardsInSearch.slice(0, 60).map((entry) => {
                      const checked = radarCardIds.includes(entry.card.id);
                      return (
                        <label key={entry.card.id} className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 hover:bg-[#221F1F]">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => selectRadarCard(entry.card.id)}
                            aria-label={`Bandingkan ${entry.card.name}`}
                          />
                          {entry.card.artImageUrl ? (
                            <img src={entry.card.artImageUrl} alt="" className="h-7 w-6 rounded object-cover" />
                          ) : null}
                          <span className="min-w-0 flex-1 truncate">{entry.card.name}</span>
                          <span className="text-[9px] text-[#D9D9D9]/55">{entry.faction.universeTitle}</span>
                          <span className="font-mono text-[9px] text-[#D4A351]">{entry.card.power}</span>
                        </label>
                      );
                    })
                  : radarFactionsInSearch.map((faction) => {
                      const checked = radarFactionIds.includes(faction.id);
                      return (
                        <label key={faction.id} className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 hover:bg-[#221F1F]">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => selectRadarFaction(faction.id)}
                            aria-label={`Bandingkan faksi ${faction.universeTitle}`}
                          />
                          {faction.emblemImageUrl || faction.bannerImageUrl ? (
                            <img
                              src={faction.emblemImageUrl || faction.bannerImageUrl}
                              alt=""
                              className="h-7 w-7 rounded object-cover"
                            />
                          ) : null}
                          <span className="min-w-0 flex-1 truncate">{faction.universeTitle || faction.authorName}</span>
                          <span className="text-[9px] text-[#D9D9D9]/55">{faction.cards.filter((card) => !card.ritualOnly).length} kartu</span>
                        </label>
                      );
                    })}
                {!radarCardsInSearch.length && radarScope === 'cards' && (
                  <p className="px-2 py-3 text-[10px] text-[#D9D9D9]/60">Tidak ada kartu yang cocok.</p>
                )}
                {!radarFactionsInSearch.length && radarScope === 'factions' && (
                  <p className="px-2 py-3 text-[10px] text-[#D9D9D9]/60">Tidak ada faksi yang cocok.</p>
                )}
              </div>
              <p className="mt-2 text-[9px] text-[#D9D9D9]/55">
                Maksimal 4 {radarScope === 'cards' ? 'kartu' : 'faksi'} · {radarScope === 'cards' ? radarCardIds.length : radarFactionIds.length}/4 dipilih
              </p>
            </div>
          </aside>
        </div>
      ) : activeTool === 'timeline' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <label className="relative min-w-[210px] flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#D9D9D9]/60" />
              <input
                value={timelineSearch}
                onChange={(event) => setTimelineSearch(event.target.value)}
                placeholder="Cari adegan, tokoh, atau lokasi..."
                className="w-full rounded-lg border border-[#3C3C3C] bg-[#181515] py-2 pl-9 pr-3 text-[#FFFDF7] outline-none focus:border-[#D4A351]"
              />
            </label>
            <select
              value={timelineSectionFilter}
              onChange={(event) => setTimelineSectionFilter(event.target.value)}
              aria-label="Filter bagian campaign"
              className="rounded-lg border border-[#3C3C3C] bg-[#181515] px-3 py-2 text-[#FFFDF7]"
            >
              <option value="">Semua bagian</option>
              {timelineSections.map((section) => (
                <option key={section} value={section}>{section}</option>
              ))}
            </select>
            <div className="inline-flex rounded-lg border border-[#3C3C3C] bg-[#181515] p-1">
              <button
                type="button"
                onClick={() => setTimelineView('timeline')}
                aria-pressed={timelineView === 'timeline'}
                className={`rounded px-2.5 py-1.5 ${timelineView === 'timeline' ? 'bg-[#551414] text-white' : 'text-[#D9D9D9]/70'}`}
              >
                Linimasa
              </button>
              <button
                type="button"
                onClick={() => setTimelineView('list')}
                aria-pressed={timelineView === 'list'}
                className={`rounded px-2.5 py-1.5 ${timelineView === 'list' ? 'bg-[#551414] text-white' : 'text-[#D9D9D9]/70'}`}
              >
                Daftar
              </button>
            </div>
            {timelineView === 'timeline' && (
              <label className="flex min-w-[150px] items-center gap-2 rounded-lg border border-[#3C3C3C] bg-[#181515] px-3 py-2">
                <span>Zoom</span>
                <input
                  type="range"
                  min="0.7"
                  max="1.6"
                  step="0.1"
                  value={timelineZoom}
                  onChange={(event) => setTimelineZoom(Number(event.target.value))}
                  className="w-20 accent-[#D4A351]"
                />
              </label>
            )}
            <button
              type="button"
              onClick={() => {
                setTimelineSearch('');
                setTimelineSectionFilter('');
                setTimelineZoom(1);
              }}
              className="rounded-lg border border-[#3C3C3C] bg-[#181515] px-3 py-2 text-[#D9D9D9] hover:border-[#D4A351]"
            >
              Fit
            </button>
            <button
              type="button"
              onClick={onOpenStorytelling}
              className="rounded-lg border border-[#D4A351]/50 bg-[#551414] px-3 py-2 font-semibold text-[#FFFDF7] hover:bg-[#7E2422]"
            >
              Edit campaign
            </button>
          </div>

          {timelineEvents.length ? (
            <div className="overflow-x-auto rounded-xl border border-[#3C3C3C] bg-[#100F10]">
              {timelineView === 'timeline' ? (
                <div
                  className="relative min-h-[310px] px-5 pb-5 pt-4"
                  style={{
                    width: `${Math.max(680, visibleTimelineEvents.length * 190 * timelineZoom)}px`,
                  }}
                >
                  <div className="absolute left-8 right-8 top-[34px] h-px bg-[#A6834B]/65" />
                  <div
                    className="relative grid gap-3"
                    style={{
                      gridTemplateColumns: `repeat(${Math.max(1, visibleTimelineEvents.length)}, minmax(150px, 1fr))`,
                    }}
                  >
                    {visibleTimelineEvents.map((event) => (
                      <button
                        key={event.id}
                        type="button"
                        onClick={() => setSelectedTimelineEventId(event.id)}
                        aria-pressed={selectedTimelineEvent?.id === event.id}
                        className={`relative min-w-0 pt-8 text-left ${
                          selectedTimelineEvent?.id === event.id ? 'text-white' : 'text-[#D9D9D9]'
                        }`}
                      >
                        <span
                          className={`absolute left-3 top-[14px] z-10 h-4 w-4 rounded-full border-2 ${
                            event.kind === 'chapter'
                              ? 'border-[#D4A351] bg-[#7E2422]'
                              : 'border-[#38BDF8] bg-[#102C37]'
                          }`}
                        />
                        <span className={`block h-full rounded-lg border p-3 ${
                          selectedTimelineEvent?.id === event.id
                            ? 'border-[#D4A351] bg-[#221A18]'
                            : 'border-[#3C3C3C] bg-[#181515]'
                        }`}>
                          <span className="block text-[9px] uppercase tracking-wide text-[#D4A351]">
                            {event.order}. {event.section}
                          </span>
                          <span className="mt-1 block line-clamp-2 font-semibold">{event.title}</span>
                          <span className="mt-1 block text-[10px] text-[#D9D9D9]/60">{event.subtitle}</span>
                          <span className="mt-2 block line-clamp-3 text-[10px] text-[#D9D9D9]/75">
                            {event.body}
                          </span>
                        </span>
                      </button>
                    ))}
                    {!visibleTimelineEvents.length && (
                      <p className="col-span-full py-12 text-center text-[#D9D9D9]/60">
                        Tidak ada adegan yang cocok dengan filter.
                      </p>
                    )}
                  </div>
                </div>
              ) : (
                <div className="divide-y divide-[#3C3C3C]">
                  {visibleTimelineEvents.map((event) => (
                    <button
                      key={event.id}
                      type="button"
                      onClick={() => setSelectedTimelineEventId(event.id)}
                      aria-pressed={selectedTimelineEvent?.id === event.id}
                      className={`flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-[#181515] ${
                        selectedTimelineEvent?.id === event.id ? 'bg-[#221A18]' : ''
                      }`}
                    >
                      <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full border border-[#A6834B]/60 text-[10px] text-[#D4A351]">
                        {event.order}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[9px] uppercase tracking-wide text-[#D4A351]">{event.section}</span>
                        <span className="block font-semibold">{event.title}</span>
                        <span className="block text-[10px] text-[#D9D9D9]/65">{event.subtitle}</span>
                      </span>
                    </button>
                  ))}
                  {!visibleTimelineEvents.length && (
                    <p className="py-12 text-center text-[#D9D9D9]/60">
                      Tidak ada adegan yang cocok dengan filter.
                    </p>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-[#3C3C3C] bg-[#100F10] px-5 py-12 text-center">
              <CalendarDays className="mx-auto h-8 w-8 text-[#D4A351]" />
              <h3 className="mt-3 font-semibold">Belum ada adegan campaign</h3>
              <p className="mx-auto mt-1 max-w-md text-[11px] text-[#D9D9D9]/65">
                Linimasa disusun dari prolog dan dialog tiap bab. Tambahkan atau edit adegan melalui Storytelling Studio.
              </p>
              <button
                type="button"
                onClick={onOpenStorytelling}
                className="mt-4 rounded-lg border border-[#D4A351]/50 bg-[#551414] px-3 py-2 font-semibold hover:bg-[#7E2422]"
              >
                Buka Storytelling Studio
              </button>
            </div>
          )}

          {selectedTimelineEvent && (
            <div className="rounded-xl border border-[#3C3C3C] bg-[#181515] p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="text-[9px] uppercase tracking-wide text-[#D4A351]">
                    Adegan {selectedTimelineEvent.order} · {selectedTimelineEvent.section}
                  </p>
                  <h3 className="mt-1 font-gothic text-xl">{selectedTimelineEvent.title}</h3>
                  <p className="text-[10px] text-[#D9D9D9]/65">{selectedTimelineEvent.subtitle}</p>
                </div>
                {selectedTimelineEvent.speaker && (
                  <span className="rounded-full border border-[#38BDF8]/40 bg-[#102C37] px-2.5 py-1 text-[10px] text-[#BAE6FD]">
                    {selectedTimelineEvent.speaker}
                  </span>
                )}
              </div>
              <p className="mt-3 whitespace-pre-wrap text-[11px] leading-relaxed text-[#D9D9D9]">
                {selectedTimelineEvent.body}
              </p>
            </div>
          )}
        </div>
      ) : (
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1.3fr)_minmax(280px,.7fr)]">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <label className="relative min-w-[210px] flex-1">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#D9D9D9]/60" />
                <input
                  value={treeSearch}
                  onChange={(event) => setTreeSearch(event.target.value)}
                  placeholder="Cari faksi, kartu, efek, atau elemen..."
                  className="w-full rounded-lg border border-[#3C3C3C] bg-[#181515] py-2 pl-9 pr-3 text-[#FFFDF7] outline-none focus:border-[#C084FC]"
                />
              </label>
              <select
                value={treeFactionFilter}
                onChange={(event) => setTreeFactionFilter(event.target.value)}
                aria-label="Filter pohon berdasarkan faksi"
                className="rounded-lg border border-[#3C3C3C] bg-[#181515] px-3 py-2 text-[#FFFDF7]"
              >
                <option value="">Semua faksi</option>
                {factions.map((faction) => (
                  <option key={faction.id} value={faction.id}>
                    {faction.universeTitle || faction.authorName}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => setExpandedTreeIds(new Set(['root', ...visibleTreeFactions.map(({ faction }) => `faction:${faction.id}`)]))}
                className="rounded-lg border border-[#3C3C3C] bg-[#181515] px-3 py-2 text-[#D9D9D9] hover:border-[#C084FC]"
              >
                Buka faksi
              </button>
              <button
                type="button"
                onClick={() => setExpandedTreeIds(new Set(['root']))}
                className="rounded-lg border border-[#3C3C3C] bg-[#181515] px-3 py-2 text-[#D9D9D9] hover:border-[#C084FC]"
              >
                Tutup semua
              </button>
            </div>

            <div className="max-h-[68vh] overflow-auto rounded-xl border border-[#3C3C3C] bg-[radial-gradient(ellipse_at_top,#221918,#100F10_65%)] p-3">
              <div className="min-w-[420px]">
                <button
                  type="button"
                  onClick={() => toggleTreeNode('root')}
                  aria-expanded={isTreeExpanded('root')}
                  className="flex items-center gap-2 rounded-xl border border-[#C084FC]/25 bg-[#21172B] px-3 py-2.5 text-left font-semibold shadow-lg hover:border-[#C084FC]/60"
                >
                  {isTreeExpanded('root') ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                  <span className="grid h-8 w-8 place-items-center rounded-lg border border-[#C084FC]/40 bg-[#100F10]">
                    <GitFork className="h-4 w-4 text-[#D8B4FE]" />
                  </span>
                  <span className="flex-1">
                    <span className="block">Aetherboard</span>
                    <span className="block text-[9px] font-normal text-[#D9D9D9]/55">
                      Dunia kartu · {visibleTreeFactions.length} faksi
                    </span>
                  </span>
                </button>

                {isTreeExpanded('root') && (
                  <div className="ml-4 border-l border-[#3C3C3C] pl-3">
                    {visibleTreeFactions.map(({ faction, cards, factionMatches }) => {
                      const factionNodeId = `faction:${faction.id}`;
                      const factionOpen = isTreeExpanded(factionNodeId);
                      const groups = [
                        { id: 'front', label: 'Baris Depan', cards: cards.filter((card) => card.type === 'unit' && card.row === 'front') },
                        { id: 'back', label: 'Baris Belakang', cards: cards.filter((card) => card.type === 'unit' && card.row === 'back') },
                        { id: 'any', label: 'Baris Bebas', cards: cards.filter((card) => card.type === 'unit' && card.row === 'any') },
                        { id: 'weather', label: 'Kartu Cuaca', cards: cards.filter((card) => card.type === 'weather') },
                      ].filter((group) => group.cards.length > 0);

                      return (
                        <div key={faction.id} className="border-l border-[#3C3C3C] pl-3">
                          <button
                            type="button"
                            onClick={() => toggleTreeNode(factionNodeId)}
                            aria-expanded={factionOpen}
                            className="flex w-full items-center gap-2 rounded-xl border border-transparent px-2.5 py-2 text-left transition hover:border-[#A6834B]/35 hover:bg-[#1B1715]"
                          >
                            {factionOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                            {faction.emblemImageUrl || faction.bannerImageUrl ? (
                              <img
                                src={faction.emblemImageUrl || faction.bannerImageUrl}
                                alt=""
                                className="h-9 w-10 shrink-0 rounded-md border object-cover"
                                style={{ borderColor: `${faction.accentColor}88` }}
                              />
                            ) : (
                              <span
                                className="grid h-9 w-10 shrink-0 place-items-center rounded-md border font-gothic text-sm"
                                style={{
                                  color: faction.accentColor,
                                  borderColor: `${faction.accentColor}88`,
                                  backgroundColor: `${faction.themeColor}99`,
                                }}
                              >
                                {faction.authorName.slice(0, 1)}
                              </span>
                            )}
                            <span className="min-w-0 flex-1">
                              <span className="block truncate font-semibold">
                                {faction.universeTitle || faction.authorName}
                              </span>
                              <span className="block truncate text-[9px] text-[#D9D9D9]/55">
                                {faction.authorName} · {cards.length} kartu
                              </span>
                            </span>
                            <span
                              className="h-2.5 w-2.5 shrink-0 rounded-full"
                              style={{ backgroundColor: faction.accentColor }}
                            />
                          </button>

                          {factionOpen && (
                            <div className="ml-4 border-l border-[#3C3C3C] pl-3">
                              {(!treeSearch.trim() || factionMatches) && (
                                <div className="my-1 flex items-center gap-2 rounded-lg border border-[#D4A351]/20 bg-[#241B12] px-2 py-1.5">
                                  {faction.leader.artImageUrl ? (
                                    <img
                                      src={faction.leader.artImageUrl}
                                      alt=""
                                      className="h-9 w-8 shrink-0 rounded border border-[#D4A351]/45 object-cover"
                                    />
                                  ) : (
                                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded border border-[#D4A351]/35 text-[#D4A351]">♛</span>
                                  )}
                                  <span className="min-w-0">
                                    <span className="block truncate text-[10px] font-semibold text-[#FDE68A]">
                                      {faction.leader.name}
                                    </span>
                                    <span className="block truncate text-[9px] text-[#D9D9D9]/60">
                                      {faction.leader.skillName}
                                    </span>
                                  </span>
                                </div>
                              )}
                              {groups.map((group) => {
                                const groupId = `${faction.id}:${group.id}`;
                                const groupOpen = isTreeExpanded(groupId);
                                return (
                                  <div key={groupId}>
                                    <button
                                      type="button"
                                      onClick={() => toggleTreeNode(groupId)}
                                      aria-expanded={groupOpen}
                                      className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-[10px] text-[#D9D9D9]/80 transition hover:bg-[#181515]"
                                    >
                                      {groupOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                                      <span className="h-1.5 w-1.5 rounded-full bg-[#C084FC]/75" />
                                      {group.label}
                                      <span className="ml-auto rounded-full bg-[#2A242D] px-1.5 py-0.5 text-[9px] text-[#D9D9D9]/60">{group.cards.length}</span>
                                    </button>
                                    {groupOpen && (
                                      <div className="ml-4 border-l border-[#3C3C3C] pl-3">
                                        {group.cards.map((card) => {
                                          const cardOpen = isTreeExpanded(`card:${card.id}`);
                                          return (
                                            <div key={card.id}>
                                              <button
                                                type="button"
                                                onClick={() => {
                                                  toggleTreeNode(`card:${card.id}`);
                                                  setSelectedTreeCardId(card.id);
                                                }}
                                                aria-expanded={cardOpen}
                                                aria-pressed={selectedTreeCardId === card.id}
                                                className={`flex w-full items-center gap-2 rounded-lg border px-2 py-1.5 text-left transition ${
                                                  selectedTreeCardId === card.id
                                                    ? 'border-[#C9A66B]/65 bg-[#241618] text-[#EFE6D5]'
                                                    : 'border-transparent text-[#D9D9D9] hover:border-white/10 hover:bg-[#181515]'
                                                }`}
                                              >
                                                {cardOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                                                {card.artImageUrl ? (
                                                  <img
                                                    src={card.artImageUrl}
                                                    alt=""
                                                    className="h-10 w-8 shrink-0 rounded border border-[#A6834B]/35 object-cover"
                                                  />
                                                ) : (
                                                  <span className="grid h-10 w-8 shrink-0 place-items-center rounded border border-[#A6834B]/25 bg-[#201D1B] text-[9px] font-bold text-[#D4A351]">
                                                    {card.element.slice(0, 1).toUpperCase()}
                                                  </span>
                                                )}
                                                <span className="min-w-0 flex-1">
                                                  <span className="block truncate text-[10px] font-medium">{card.name}</span>
                                                  <span className="block truncate text-[8px] text-[#D9D9D9]/50">
                                                    {card.element} · {card.rarity ?? 'common'}
                                                  </span>
                                                </span>
                                                <span className="shrink-0 rounded-md border border-[#D4A351]/30 bg-[#2A2116] px-1.5 py-1 font-mono text-[9px] text-[#FDE68A]">
                                                  {card.infinitePower ? '∞' : card.power}
                                                </span>
                                              </button>
                                              {cardOpen && (
                                                <div className="ml-5 border-l border-[#3C3C3C] pl-3 py-1 text-[10px] text-[#D9D9D9]/70">
                                                  <div>Power: {card.power} · Efek: {card.effect}</div>
                                                  {card.orderEffect && card.orderEffect !== 'none' && <div>Order: {card.orderEffect}</div>}
                                                  {card.deathwishEffect && card.deathwishEffect !== 'none' && <div>Deathwish: {card.deathwishEffect}</div>}
                                                  {card.tags?.length ? <div>Tag: {card.tags.join(', ')}</div> : null}
                                                </div>
                                              )}
                                            </div>
                                          );
                                        })}
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                    {!visibleTreeFactions.length && (
                      <p className="px-3 py-8 text-[10px] text-[#D9D9D9]/60">Tidak ada relasi yang cocok.</p>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>

          <aside className="rounded-xl border border-[#3C3C3C] bg-[#181515] p-4">
            {selectedTreeCard ? (
              <>
                <div className="flex items-start gap-3">
                  {selectedTreeCard.card.artImageUrl ? (
                    <img src={selectedTreeCard.card.artImageUrl} alt="" className="h-20 w-14 rounded object-cover" />
                  ) : (
                    <div className="grid h-20 w-14 place-items-center rounded bg-[#3C3C3C] text-[#D4A351]">
                      {selectedTreeCard.card.element.slice(0, 1).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="text-[9px] uppercase tracking-wide text-[#C084FC]">Kartu dalam pohon relasi</p>
                    <h3 className="mt-1 font-gothic text-xl">{selectedTreeCard.card.name}</h3>
                    <p className="text-[10px] text-[#D9D9D9]/65">{selectedTreeCard.faction.universeTitle}</p>
                  </div>
                </div>
                <dl className="mt-4 grid grid-cols-2 gap-2 text-[10px]">
                  <div className="rounded bg-[#100F10] p-2"><dt className="text-[#D9D9D9]/55">Elemen</dt><dd>{selectedTreeCard.card.element}</dd></div>
                  <div className="rounded bg-[#100F10] p-2"><dt className="text-[#D9D9D9]/55">Power</dt><dd>{selectedTreeCard.card.power}</dd></div>
                  <div className="rounded bg-[#100F10] p-2"><dt className="text-[#D9D9D9]/55">Efek</dt><dd className="break-all">{selectedTreeCard.card.effect}</dd></div>
                  <div className="rounded bg-[#100F10] p-2"><dt className="text-[#D9D9D9]/55">Rarity</dt><dd>{selectedTreeCard.card.rarity ?? 'common'}</dd></div>
                </dl>
                <p className="mt-3 text-[10px] leading-relaxed text-[#D9D9D9]/75">
                  {selectedTreeCard.card.description || 'Tidak ada deskripsi kartu.'}
                </p>
                <div className="mt-3">
                  <CardStatsRadar
                    factions={factions}
                    cardId={selectedTreeCard.card.id}
                    compact
                  />
                </div>
                <div className="mt-4 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCardId(selectedTreeCard.card.id);
                      setActiveTool('graph');
                    }}
                    className="rounded-lg border border-[#D4A351]/50 px-3 py-2 text-[10px] text-[#F3D28B] hover:bg-[#551414]"
                  >
                    Lihat di World Graph
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRadarCardIds((current) =>
                        current.includes(selectedTreeCard.card.id)
                          ? current
                          : current.length >= 4
                            ? [...current.slice(1), selectedTreeCard.card.id]
                            : [...current, selectedTreeCard.card.id]
                      );
                      setRadarScope('cards');
                      setActiveTool('radar');
                    }}
                    className="rounded-lg border border-[#38BDF8]/50 px-3 py-2 text-[10px] text-[#BAE6FD] hover:bg-[#102C37]"
                  >
                    Bandingkan di Radar
                  </button>
                </div>
              </>
            ) : (
              <div className="grid min-h-48 place-items-center text-center text-[#D9D9D9]/60">
                <div>
                  <GitFork className="mx-auto h-8 w-8 text-[#C084FC]" />
                  <p className="mt-2">Pilih kartu pada pohon untuk melihat detail relasinya.</p>
                </div>
              </div>
            )}
          </aside>
        </div>
      )}
      </div>
    </section>
  );
}
