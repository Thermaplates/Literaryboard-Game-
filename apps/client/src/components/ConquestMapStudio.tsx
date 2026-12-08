import { useRef, useState, type ChangeEvent, type MouseEvent } from 'react';
import {
  ARENAS,
  ARENA_IDS,
  CONQUEST_TERRITORY_TEMPLATES,
  CUSTOM_CONQUEST_MAP_MAX_TERRITORIES,
  CUSTOM_CONQUEST_MAP_MIN_TERRITORIES,
  type ConquestSettings,
  type CustomConquestTerritory,
  type CustomConquestTerritoryKind,
  type FactionDefinition,
  type TerritoryPassiveType,
} from '@aetherboard/shared';
import { Crown, MapPin, Music, Play, Plus, Trash2, Upload, X } from 'lucide-react';
import { sfx } from '../audio/sfx';

interface ConquestMapStudioProps {
  settings: ConquestSettings;
  factions: FactionDefinition[];
  onChange: (next: ConquestSettings) => void;
  uploadMap: (file: File) => Promise<string | null>;
  uploadAudio: (file: File) => Promise<string | null>;
}

const PASSIVE_OPTIONS = Array.from(
  new Map(
    CONQUEST_TERRITORY_TEMPLATES.map((template) => [
      template.passive,
      {
        id: template.passive,
        label: template.passiveLabel,
        description: template.passiveDesc,
      },
    ])
  ).values()
);

function createTerritory(
  index: number,
  kind: Exclude<CustomConquestTerritoryKind, 'auto'>,
  faction?: FactionDefinition
): CustomConquestTerritory {
  const template = CONQUEST_TERRITORY_TEMPLATES[index % CONQUEST_TERRITORY_TEMPLATES.length];
  const angle = index * 2.39996 - Math.PI / 2;
  const radius = index < 6 ? 38 : 17 + (index % 3) * 7;

  return {
    id: `custom_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    kind,
    ...(kind === 'capital' && faction ? { factionId: faction.id } : {}),
    name:
      kind === 'capital'
        ? `${faction?.universeTitle ?? 'Faksi'} - Wilayah Utama`
        : `Wilayah Netral ${index + 1}`,
    regionLabel: faction?.universeTitle ?? `Region ${index + 1}`,
    x: Math.round(50 + Math.cos(angle) * radius),
    y: Math.round(50 + Math.sin(angle) * radius),
    arena: template.arena,
    passive: template.passive,
    passiveLabel: template.passiveLabel,
    passiveDesc: template.passiveDesc,
    colorHint: template.colorHint,
  };
}

export function ConquestMapStudio({
  settings,
  factions,
  onChange,
  uploadMap,
  uploadAudio,
}: ConquestMapStudioProps) {
  const customMap = settings.customMap ?? {
    enabled: false,
    backgroundImageUrl: '',
    showTerritoryLabels: false,
    territories: [],
  };
  const [selectedId, setSelectedId] = useState<string | null>(
    customMap.territories[0]?.id ?? null
  );
  const [showPinDetails, setShowPinDetails] = useState(
    customMap.territories.length > 0
  );
  const [mapUploading, setMapUploading] = useState(false);
  const [audioUploadingId, setAudioUploadingId] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const mapInputRef = useRef<HTMLInputElement>(null);
  const audioInputRef = useRef<HTMLInputElement>(null);
  const audioTargetId = useRef<string | null>(null);
  const neutralTerritories = customMap.territories.filter(
    (territory) => territory.kind === 'neutral'
  );
  const capitalTerritories = customMap.territories.filter(
    (territory) => territory.kind === 'capital'
  );
  const missingFactionCapitals = factions.filter(
    (faction) =>
      !capitalTerritories.some((territory) => territory.factionId === faction.id)
  );
  const [factionToAddId, setFactionToAddId] = useState('');
  const factionToAdd =
    factions.find(
      (faction) =>
        faction.id === factionToAddId &&
        missingFactionCapitals.some((missing) => missing.id === faction.id)
    ) ?? missingFactionCapitals[0];
  const selectedIdCurrent = customMap.territories.some((item) => item.id === selectedId)
    ? selectedId
    : customMap.territories[0]?.id ?? null;
  const selectedTerritory = customMap.territories.find(
    (territory) => territory.id === selectedIdCurrent
  );
  const isReady = (
    territories: CustomConquestTerritory[],
    imageUrl = customMap.backgroundImageUrl
  ) => {
    const isLegacy =
      territories.length >= CUSTOM_CONQUEST_MAP_MIN_TERRITORIES &&
      territories.every((territory) => territory.kind === 'auto' || !territory.kind);
    if (isLegacy) return Boolean(imageUrl);

    const capitals = territories.filter((territory) => territory.kind === 'capital');
    const neutrals = territories.filter((territory) => territory.kind === 'neutral');
    return (
      Boolean(imageUrl) &&
      factions.length > 0 &&
      neutrals.length >= 2 &&
      factions.every((faction) =>
        capitals.some((territory) => territory.factionId === faction.id)
      )
    );
  };
  const mapReady = isReady(customMap.territories);
  const showMapLabels =
    customMap.showTerritoryLabels === true && customMap.territories.length <= 6;
  const mapStatus = !customMap.backgroundImageUrl
    ? 'Unggah gambar peta terlebih dahulu.'
    : factions.length === 0
      ? 'Daftar faksi belum tersedia.'
      : missingFactionCapitals.length > 0
        ? `Tambahkan titik utama untuk ${missingFactionCapitals.length} faksi yang belum memiliki lokasi.`
        : neutralTerritories.length < 2
          ? 'Tambahkan minimal 2 titik wilayah netral.'
          : `Siap digunakan: ${capitalTerritories.length} titik utama dan ${neutralTerritories.length} titik netral.`;
  const slotsLeft = CUSTOM_CONQUEST_MAP_MAX_TERRITORIES - customMap.territories.length;
  const canAddAllCapitals =
    missingFactionCapitals.length > 0 && missingFactionCapitals.length <= slotsLeft;

  const updateMap = (
    patch: Partial<typeof customMap>,
    territories = customMap.territories
  ) => {
    const nextMap = {
      ...customMap,
      ...patch,
      territories,
    };
    if (nextMap.enabled && !isReady(territories, nextMap.backgroundImageUrl)) {
      nextMap.enabled = false;
    }
    onChange({
      ...settings,
      customMap: nextMap,
    });
  };

  const updateTerritory = (
    territoryId: string,
    patch: Partial<CustomConquestTerritory>
  ) => {
    updateMap(
      {},
      customMap.territories.map((territory) =>
        territory.id === territoryId ? { ...territory, ...patch } : territory
      )
    );
  };

  const handleMapUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file) return;
    setMapUploading(true);
    setUploadError(null);
    try {
      const url = await uploadMap(file);
      if (url) updateMap({ backgroundImageUrl: url });
    } catch (error) {
      setUploadError(error instanceof Error ? error.message : 'Gagal mengunggah gambar peta.');
    } finally {
      setMapUploading(false);
    }
  };

  const handleAudioUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    const territoryId = audioTargetId.current;
    event.currentTarget.value = '';
    if (!file || !territoryId) return;
    setAudioUploadingId(territoryId);
    setUploadError(null);
    try {
      const url = await uploadAudio(file);
      if (url) updateTerritory(territoryId, { bgmUrl: url });
    } catch (error) {
      setUploadError(error instanceof Error ? error.message : 'Gagal mengunggah lagu wilayah.');
    } finally {
      setAudioUploadingId(null);
    }
  };

  const placeSelectedTerritory = (event: MouseEvent<HTMLDivElement>) => {
    if (!selectedIdCurrent) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    const x = Math.max(4, Math.min(96, ((event.clientX - bounds.left) / bounds.width) * 100));
    const y = Math.max(5, Math.min(95, ((event.clientY - bounds.top) / bounds.height) * 100));
    updateTerritory(selectedIdCurrent, { x: Math.round(x), y: Math.round(y) });
  };

  const addTerritory = (
    kind: Exclude<CustomConquestTerritoryKind, 'auto'>,
    faction?: FactionDefinition
  ) => {
    if (customMap.territories.length >= CUSTOM_CONQUEST_MAP_MAX_TERRITORIES) return;
    if (
      kind === 'capital' &&
      (!faction ||
        capitalTerritories.some((territory) => territory.factionId === faction.id))
    ) {
      return;
    }
    const territory = createTerritory(customMap.territories.length, kind, faction);
    const next = [...customMap.territories, territory];
    updateMap({}, next);
    setSelectedId(territory.id);
    setShowPinDetails(true);
  };

  const addAllFactionCapitals = () => {
    if (!canAddAllCapitals) return;
    const next = [...customMap.territories];
    for (const faction of missingFactionCapitals) {
      next.push(createTerritory(next.length, 'capital', faction));
    }
    updateMap({}, next);
    setSelectedId(next[next.length - 1]?.id ?? null);
    setShowPinDetails(true);
  };

  const updateTerritoryKind = (
    territory: CustomConquestTerritory,
    kind: Exclude<CustomConquestTerritoryKind, 'auto'>
  ) => {
    if (kind === 'neutral') {
      updateTerritory(territory.id, { kind, factionId: undefined });
      return;
    }
    const isAvailable = (faction: FactionDefinition) =>
      !capitalTerritories.some(
        (other) =>
          other.id !== territory.id && other.factionId === faction.id
      );
    const currentFaction = factions.find(
      (candidate) =>
        candidate.id === territory.factionId && isAvailable(candidate)
    );
    const faction = currentFaction ?? factions.find(isAvailable);
    updateTerritory(territory.id, {
      kind,
      factionId: faction?.id,
    });
  };

  const deleteTerritory = (territoryId: string) => {
    const next = customMap.territories.filter((territory) => territory.id !== territoryId);
    updateMap({ enabled: customMap.enabled && isReady(next) }, next);
    if (selectedIdCurrent === territoryId) setSelectedId(next[0]?.id ?? null);
  };

  return (
    <div className="space-y-4">
      <section className="rounded-xl border border-[#7E2422]/70 bg-[#181515] p-4 space-y-3">
        {uploadError && (
          <div role="alert" className="rounded border border-[#E06D6B]/60 bg-[#7E2422]/20 px-3 py-2 text-xs text-[#FCA5A5]">
            {uploadError}
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-gothic text-lg text-[#FFFDF7]">Peta Wilayah Kustom</h3>
            <p className="text-xs text-[#D9D9D9]/70">
              Unggah gambar peta, tambah titik wilayah, lalu pilih titik dan ketuk peta untuk mengatur posisinya.
            </p>
          </div>
          <label className="inline-flex items-center gap-2 rounded-md border border-[#3C3C3C] bg-[#141313] px-3 py-2 text-xs">
            <input
              type="checkbox"
              checked={customMap.enabled}
              disabled={!mapReady}
              onChange={(event) => updateMap({ enabled: event.currentTarget.checked })}
            />
            Aktifkan peta kustom
          </label>
        </div>
        <label className="inline-flex items-center gap-2 text-xs text-[#D9D9D9]/80">
          <input
            type="checkbox"
            checked={customMap.showTerritoryLabels === true}
            onChange={(event) =>
              updateMap({ showTerritoryLabels: event.currentTarget.checked })
            }
          />
          Tampilkan nama di peta (otomatis disembunyikan bila titik lebih dari 6)
        </label>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => mapInputRef.current?.click()}
            disabled={mapUploading}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#7E2422] px-3 py-2 text-xs font-semibold text-[#FFFDF7] hover:bg-[#551414] disabled:opacity-50 cursor-pointer"
          >
            <Upload className="h-3.5 w-3.5" />
            {mapUploading ? 'Mengunggah...' : customMap.backgroundImageUrl ? 'Ganti Gambar Peta' : 'Unggah Gambar Peta'}
          </button>
          <input
            ref={mapInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(event) => void handleMapUpload(event)}
          />
          <span className="text-[11px] text-[#D9D9D9]/60">PNG, JPG, WebP · maks. 10 MB</span>
        </div>

        <div
          role="group"
          aria-label="Peta untuk menempatkan titik wilayah"
          onClick={placeSelectedTerritory}
          className={`relative w-full overflow-hidden rounded-lg border border-[#551414] bg-[#100F10] cursor-crosshair ${
            customMap.backgroundImageUrl ? '' : 'aspect-[9/8]'
          }`}
        >
          {customMap.backgroundImageUrl ? (
            <img
              src={customMap.backgroundImageUrl}
              alt=""
              className="block h-auto w-full opacity-70"
            />
          ) : (
            <div className="absolute inset-0 grid place-items-center text-center text-xs text-[#D9D9D9]/45">
              Unggah gambar untuk melihat pratinjau peta
            </div>
          )}
          <div className="absolute inset-0 bg-black/25 pointer-events-none" />
          {customMap.territories.map((territory, index) => (
            <button
              key={territory.id}
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                setSelectedId(territory.id);
                setShowPinDetails(true);
              }}
              style={{
                left: `${territory.x}%`,
                top: `${territory.y}%`,
                borderColor:
                  selectedIdCurrent === territory.id ? '#FFFDF7' : territory.colorHint,
                backgroundColor:
                  territory.kind === 'capital' ? '#7E2422' : '#161414',
              }}
              aria-label={`${territory.kind === 'capital' ? 'Wilayah utama' : 'Wilayah netral'}: ${territory.name}`}
              className={`absolute z-10 -translate-x-1/2 -translate-y-1/2 border-2 text-[9px] font-bold text-white shadow-lg ${
                !showMapLabels
                  ? `h-3 w-3 rounded-full p-0 ${selectedIdCurrent === territory.id ? 'ring-2 ring-white' : ''}`
                  : `rounded-full px-2 py-1 ${selectedIdCurrent === territory.id ? 'ring-2 ring-white' : ''}`
              }`}
              title={
                !showMapLabels
                  ? undefined
                  : `${index + 1}. ${territory.name} · pilih lalu ketuk posisi baru`
              }
            >
              {!showMapLabels ? (
                <span className="sr-only">{territory.name}</span>
              ) : (
                <span className="inline-flex max-w-24 items-center gap-1">
                  {territory.kind === 'capital' ? (
                    <Crown className="h-3 w-3 shrink-0" />
                  ) : (
                    <MapPin className="h-3 w-3 shrink-0" />
                  )}
                  <span className="truncate">{territory.name}</span>
                </span>
              )}
            </button>
          ))}
          {showPinDetails && selectedTerritory && (
            <div
              onClick={(event) => event.stopPropagation()}
              className="absolute bottom-2 right-2 z-20 max-h-[58%] w-[min(18rem,calc(100%-1rem))] overflow-y-auto rounded-lg border border-[#A6834B]/80 bg-[#141313]/95 p-2.5 text-[#FFFDF7] shadow-xl backdrop-blur-sm sm:bottom-3 sm:right-3 sm:p-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1 text-[9px] uppercase tracking-wider text-[#D4A351]">
                    {selectedTerritory.kind === 'capital' ? (
                      <Crown className="h-3 w-3 shrink-0" />
                    ) : (
                      <MapPin className="h-3 w-3 shrink-0" />
                    )}
                    <span className="truncate">
                      {selectedTerritory.kind === 'capital'
                        ? factions.find(
                            (faction) =>
                              faction.id === selectedTerritory.factionId
                          )?.authorName ?? 'Wilayah utama'
                        : selectedTerritory.kind === 'neutral'
                          ? 'Wilayah netral'
                          : 'Wilayah otomatis'}
                    </span>
                  </div>
                  <h4 className="mt-0.5 truncate font-gothic text-sm sm:text-base">
                    {selectedTerritory.name}
                  </h4>
                </div>
                <button
                  type="button"
                  aria-label="Tutup keterangan pin"
                  onClick={() => setShowPinDetails(false)}
                  className="shrink-0 rounded p-1 text-[#D9D9D9]/70 hover:bg-white/10 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="mt-2 space-y-1.5 text-[10px] leading-snug sm:text-[11px]">
                <div className="text-[#D9D9D9]/75">
                  <span className="font-semibold text-[#D4A351]">Region:</span>{' '}
                  {selectedTerritory.regionLabel}
                </div>
                <div className="text-[#D9D9D9]/75">
                  <span className="font-semibold text-[#D4A351]">Arena:</span>{' '}
                  {ARENAS[selectedTerritory.arena].name}
                </div>
                <div>
                  <span className="font-semibold text-[#D4A351]">
                    {selectedTerritory.passiveLabel}:
                  </span>{' '}
                  <span className="text-[#D9D9D9]/85">
                    {selectedTerritory.passiveDesc}
                  </span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-x-2 text-[9px] text-[#D9D9D9]/60">
                  <span>
                    Posisi {selectedTerritory.x}%, {selectedTerritory.y}%
                  </span>
                  {selectedTerritory.bgmUrl && (
                    <span className="inline-flex items-center gap-1 text-[#FDE68A]">
                      <Music className="h-3 w-3" />
                      Lagu tersedia
                    </span>
                  )}
                </div>
              </div>
            </div>
          )}
          {!selectedIdCurrent && customMap.territories.length > 0 && (
            <div className="absolute inset-x-0 bottom-2 text-center text-[10px] text-white/80">
              Pilih wilayah dari daftar untuk mengatur posisinya
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <span className={mapReady ? 'text-[#86EFAC]' : 'text-[#FDE68A]'}>
            {mapStatus}
          </span>
          <span className="text-[#D9D9D9]/55">
            {customMap.territories.length}/{CUSTOM_CONQUEST_MAP_MAX_TERRITORIES} titik
          </span>
        </div>
      </section>

      <section className="rounded-xl border border-[#7E2422]/70 bg-[#181515] p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="font-gothic text-lg text-[#FFFDF7]">Titik Wilayah</h3>
            <p className="text-xs text-[#D9D9D9]/65">
              Titik utama terikat ke faksi; titik netral tersedia untuk semua pemain.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-end gap-2 rounded-lg border border-[#3C3C3C] bg-[#141313] p-3">
          <label className="min-w-[220px] flex-1 text-[10px] text-[#D9D9D9]/75">
            Faksi untuk titik utama
            <select
              value={factionToAdd?.id ?? ''}
              onChange={(event) => setFactionToAddId(event.currentTarget.value)}
              className="mt-1 w-full rounded border border-[#3C3C3C] bg-[#100F10] px-2 py-2 text-xs text-white"
            >
              {missingFactionCapitals.length === 0 ? (
                <option value="">Semua faksi sudah punya titik utama</option>
              ) : (
                missingFactionCapitals.map((faction) => (
                  <option key={faction.id} value={faction.id}>
                    {faction.authorName} — {faction.universeTitle}
                  </option>
                ))
              )}
            </select>
          </label>
          <button
            type="button"
            onClick={() => factionToAdd && addTerritory('capital', factionToAdd)}
            disabled={!factionToAdd || slotsLeft <= 0}
            className="inline-flex items-center gap-1 rounded-md bg-[#7E2422] px-3 py-2 text-xs font-semibold text-[#FFFDF7] hover:bg-[#551414] disabled:opacity-50 cursor-pointer"
          >
            <Crown className="h-3.5 w-3.5" />
            Tambah titik utama
          </button>
          <button
            type="button"
            onClick={addAllFactionCapitals}
            disabled={!canAddAllCapitals}
            title={
              missingFactionCapitals.length > slotsLeft
                ? 'Batas peta tidak cukup untuk semua titik utama.'
                : undefined
            }
            className="inline-flex items-center gap-1 rounded-md border border-[#A6834B]/60 bg-[#211A14] px-3 py-2 text-xs font-semibold text-[#FDE68A] hover:bg-[#2F241A] disabled:opacity-50 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            Tambah semua faksi ({missingFactionCapitals.length})
          </button>
          <button
            type="button"
            onClick={() => addTerritory('neutral')}
            disabled={slotsLeft <= 0}
            className="inline-flex items-center gap-1 rounded-md border border-[#3C3C3C] bg-[#100F10] px-3 py-2 text-xs font-semibold text-[#D9D9D9] hover:border-[#A6834B] disabled:opacity-50 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            Tambah wilayah netral
          </button>
        </div>

        {customMap.territories.length === 0 ? (
          <div className="rounded-lg border border-dashed border-[#3C3C3C] p-6 text-center text-xs text-[#D9D9D9]/60">
            Belum ada titik. Tambahkan lokasi utama faksi dan minimal dua wilayah netral.
          </div>
        ) : (
          <div className="space-y-2">
            {customMap.territories.map((territory, index) => {
              const passive = PASSIVE_OPTIONS.find((option) => option.id === territory.passive);
              const isSelected = selectedIdCurrent === territory.id;
              const bgmUrl = territory.bgmUrl;
              const assignableFactions = factions.filter(
                (faction) =>
                  faction.id === territory.factionId ||
                  !capitalTerritories.some(
                    (other) =>
                      other.id !== territory.id && other.factionId === faction.id
                  )
              );

              return (
                <details
                  key={territory.id}
                  open={isSelected}
                  onToggle={(event) => {
                    if (event.currentTarget.open) {
                      setSelectedId(territory.id);
                      setShowPinDetails(true);
                    }
                  }}
                  className="rounded-lg border border-[#3C3C3C] bg-[#141313]"
                >
                  <summary className="flex cursor-pointer list-none items-center gap-2 p-3 text-xs">
                    <span
                      className="h-3 w-3 shrink-0 rounded-full border border-white/30"
                      style={{ backgroundColor: territory.colorHint }}
                    />
                    <span className="min-w-0 flex-1 truncate font-semibold text-[#FFFDF7]">
                      {index + 1}. {territory.name}
                    </span>
                    <span className="rounded bg-[#242020] px-1.5 py-0.5 text-[9px] uppercase text-[#D4A351]">
                      {territory.kind === 'capital'
                        ? factions.find((faction) => faction.id === territory.factionId)?.authorName ?? 'Utama'
                        : territory.kind === 'neutral'
                          ? 'Netral'
                          : 'Otomatis'}
                    </span>
                    <span className="hidden text-[10px] text-[#D9D9D9]/60 sm:inline">
                      {territory.x}%, {territory.y}%
                    </span>
                    {territory.bgmUrl && <Music className="h-3.5 w-3.5 text-[#D4A351]" />}
                  </summary>
                  {isSelected && (
                    <div className="grid gap-3 border-t border-[#3C3C3C] p-3 md:grid-cols-2">
                      <label className="text-[10px] text-[#D9D9D9]/75">
                        Jenis wilayah
                        <select
                          value={territory.kind === 'capital' ? 'capital' : 'neutral'}
                          onChange={(event) =>
                            updateTerritoryKind(
                              territory,
                              event.currentTarget.value as Exclude<CustomConquestTerritoryKind, 'auto'>
                            )
                          }
                          className="mt-1 w-full rounded border border-[#3C3C3C] bg-[#100F10] px-2 py-1.5 text-xs text-white"
                        >
                          <option value="capital">Wilayah utama faksi</option>
                          <option value="neutral">Wilayah netral</option>
                        </select>
                      </label>
                      {territory.kind === 'capital' && (
                        <label className="text-[10px] text-[#D9D9D9]/75">
                          Faksi pemilik wilayah utama
                          <select
                            value={territory.factionId ?? ''}
                            onChange={(event) =>
                              updateTerritory(territory.id, {
                                factionId: event.currentTarget.value || undefined,
                              })
                            }
                            className="mt-1 w-full rounded border border-[#3C3C3C] bg-[#100F10] px-2 py-1.5 text-xs text-white"
                          >
                            <option value="">Pilih faksi</option>
                            {assignableFactions.map((faction) => (
                              <option key={faction.id} value={faction.id}>
                                {faction.authorName} — {faction.universeTitle}
                              </option>
                            ))}
                          </select>
                        </label>
                      )}
                      <label className="text-[10px] text-[#D9D9D9]/75">
                        Nama wilayah
                        <input
                          value={territory.name}
                          maxLength={48}
                          onChange={(event) => updateTerritory(territory.id, { name: event.currentTarget.value })}
                          className="mt-1 w-full rounded border border-[#3C3C3C] bg-[#100F10] px-2 py-1.5 text-xs text-white"
                        />
                      </label>
                      <label className="text-[10px] text-[#D9D9D9]/75">
                        Region
                        <input
                          value={territory.regionLabel}
                          maxLength={32}
                          onChange={(event) => updateTerritory(territory.id, { regionLabel: event.currentTarget.value })}
                          className="mt-1 w-full rounded border border-[#3C3C3C] bg-[#100F10] px-2 py-1.5 text-xs text-white"
                        />
                      </label>
                      <label className="text-[10px] text-[#D9D9D9]/75">
                        Efek arena
                        <select
                          value={territory.arena}
                          onChange={(event) => updateTerritory(territory.id, { arena: event.currentTarget.value as CustomConquestTerritory['arena'] })}
                          className="mt-1 w-full rounded border border-[#3C3C3C] bg-[#100F10] px-2 py-1.5 text-xs text-white"
                        >
                          {ARENA_IDS.map((arenaId) => (
                            <option key={arenaId} value={arenaId}>{ARENAS[arenaId].name}</option>
                          ))}
                        </select>
                      </label>
                      <label className="text-[10px] text-[#D9D9D9]/75">
                        Pasif pemilik
                        <select
                          value={territory.passive}
                          onChange={(event) => {
                            const nextPassive = event.currentTarget.value as TerritoryPassiveType;
                            const option = PASSIVE_OPTIONS.find((item) => item.id === nextPassive);
                            if (option) {
                              updateTerritory(territory.id, {
                                passive: nextPassive,
                                passiveLabel: option.label,
                                passiveDesc: option.description,
                              });
                            }
                          }}
                          className="mt-1 w-full rounded border border-[#3C3C3C] bg-[#100F10] px-2 py-1.5 text-xs text-white"
                        >
                          {PASSIVE_OPTIONS.map((option) => (
                            <option key={option.id} value={option.id}>{option.label}</option>
                          ))}
                        </select>
                      </label>
                      {passive && (
                        <p className="md:col-span-2 text-[10px] text-[#D9D9D9]/60">
                          {passive.description}
                        </p>
                      )}
                      <label className="text-[10px] text-[#D9D9D9]/75">
                        Warna titik
                        <input
                          type="color"
                          value={territory.colorHint}
                          onChange={(event) => updateTerritory(territory.id, { colorHint: event.currentTarget.value })}
                          className="mt-1 block h-8 w-14 cursor-pointer rounded border border-[#3C3C3C] bg-[#100F10] p-1"
                        />
                      </label>
                      <div className="flex flex-wrap items-end gap-2">
                        <input
                          ref={audioInputRef}
                          type="file"
                          accept="audio/*,.mp3,.wav,.ogg,.m4a,.webm,.aac"
                          className="hidden"
                          onChange={(event) => void handleAudioUpload(event)}
                        />
                        <button
                          type="button"
                          onClick={() => {
                            audioTargetId.current = territory.id;
                            audioInputRef.current?.click();
                          }}
                          disabled={audioUploadingId === territory.id}
                          className="inline-flex items-center gap-1 rounded border border-[#3C3C3C] bg-[#100F10] px-2.5 py-2 text-[10px] text-[#FFFDF7] hover:border-[#A6834B] disabled:opacity-50 cursor-pointer"
                        >
                          <Upload className="h-3 w-3" />
                          {audioUploadingId === territory.id ? 'Mengunggah...' : territory.bgmUrl ? 'Ganti Lagu' : 'Unggah Lagu'}
                        </button>
                        {bgmUrl && (
                          <>
                            <button
                              type="button"
                              onClick={() => sfx.previewUrl(bgmUrl, true)}
                              title="Preview lagu"
                              className="inline-flex items-center gap-1 rounded border border-[#3C3C3C] px-2.5 py-2 text-[10px] text-[#FDE68A] hover:border-[#A6834B] cursor-pointer"
                            >
                              <Play className="h-3 w-3" /> Preview
                            </button>
                            <button
                              type="button"
                              onClick={() => updateTerritory(territory.id, { bgmUrl: undefined })}
                              className="rounded border border-[#3C3C3C] px-2 py-2 text-[10px] text-[#D9D9D9] hover:border-[#E06D6B] cursor-pointer"
                            >
                              Hapus lagu
                            </button>
                          </>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => deleteTerritory(territory.id)}
                        className="inline-flex items-center justify-self-start gap-1 rounded border border-[#7E2422]/70 px-2.5 py-1.5 text-[10px] text-[#FCA5A5] hover:bg-[#7E2422]/30 cursor-pointer md:col-span-2"
                      >
                        <Trash2 className="h-3 w-3" /> Hapus titik wilayah
                      </button>
                    </div>
                  )}
                </details>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
