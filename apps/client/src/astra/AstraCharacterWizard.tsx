import { useMemo, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Dice5, Shield, X } from 'lucide-react';
import {
  ASTRA_ATTRIBUTES,
  calculateDerivedStats,
  getAttributeDie,
  getDraftAttributePointSum,
  getEffectiveAttributes,
  type AstraAttributeKey,
  type AstraAttributes,
  type AstraCharacterDraft,
  type AstraContentCatalog,
  type AstraRuleset,
} from '@aetherboard/shared';
import { CrimsonStar, FiligreeDivider } from '../components/GothicOrnaments';
import { AstraArtPickerField } from '../components/AstraArtPickerField';

interface AstraCharacterWizardProps {
  ruleset: AstraRuleset;
  catalog: AstraContentCatalog;
  onUploadPortrait: (file: File) => Promise<string | null>;
  onClose: () => void;
  onSubmit: (draft: AstraCharacterDraft) => void;
}

const PORTRAIT_COLORS = [
  '#C9A66B',
  '#7E2422',
  '#4A6B82',
  '#3F7D58',
  '#6E4A7E',
  '#A67B38',
  '#6C6862',
];

const STEP_TITLES = [
  'I · Identitas',
  'II · Ras',
  'III · Kelas',
  'IV · Origin Vilia',
  'V · Atribut',
  'VI · Skill',
  'VII · Equipment',
  'VIII · Statistik',
  'IX · Pengesahan',
];

export function AstraCharacterWizard({
  ruleset,
  catalog,
  onUploadPortrait,
  onClose,
  onSubmit,
}: AstraCharacterWizardProps) {
  const races = catalog.races;
  const classes = catalog.classes;
  const origins = catalog.origins;
  const skills = catalog.skills;
  const items = catalog.items;

  const [step, setStep] = useState(0);
  const [name, setName] = useState('');
  const [portraitUrl, setPortraitUrl] = useState('');
  const [biography, setBiography] = useState('');
  const [personality, setPersonality] = useState('');
  const [portraitColor, setPortraitColor] = useState(PORTRAIT_COLORS[0]);
  const [raceId, setRaceId] = useState(races[0]?.id ?? 'human');
  const [classId, setClassId] = useState(classes[0]?.id ?? 'warrior');
  const [originId, setOriginId] = useState(origins[0]?.id ?? 'free_wanderer');
  const [attributes, setAttributes] = useState<AstraAttributes>({
    STR: 3,
    AGI: 3,
    VIT: 3,
    INT: 3,
    WIS: 3,
    CHA: 3,
    LCK: Math.max(0, ruleset.startingPointBudget - 18),
  });
  const [chosenSkills, setChosenSkills] = useState<string[]>([]);
  const [chosenEquipmentIds, setChosenEquipmentIds] = useState<string[]>(
    classes[0]?.startingEquipmentIds ?? []
  );

  const selectedRace = races.find((r) => r.id === raceId) ?? races[0];
  const selectedClass = classes.find((c) => c.id === classId) ?? classes[0];
  const selectedOrigin = origins.find((o) => o.id === originId) ?? origins[0];

  const spentPoints = getDraftAttributePointSum(attributes);
  const remainingPoints = ruleset.startingPointBudget - spentPoints;
  const effectiveAttrs = useMemo(
    () => getEffectiveAttributes(attributes, selectedRace?.id ?? raceId, catalog),
    [attributes, selectedRace, raceId, catalog]
  );

  const previewItems = useMemo(
    () =>
      chosenEquipmentIds
        .map((id) => items.find((i) => i.id === id))
        .filter((i): i is NonNullable<typeof i> => Boolean(i)),
    [chosenEquipmentIds, items]
  );

  const derived = useMemo(
    () =>
      calculateDerivedStats(
        effectiveAttrs,
        1,
        selectedRace?.id ?? raceId,
        selectedClass?.id ?? classId,
        previewItems,
        [],
        ruleset,
        catalog
      ),
    [effectiveAttrs, selectedRace, selectedClass, raceId, classId, previewItems, ruleset, catalog]
  );

  const adjustAttr = (key: AstraAttributeKey, delta: number) => {
    setAttributes((prev) => {
      const nextVal = prev[key] + delta;
      if (nextVal < ruleset.attributeMin || nextVal > ruleset.attributeMax) return prev;
      if (delta > 0 && remainingPoints <= 0) return prev;
      return { ...prev, [key]: nextVal };
    });
  };

  const handleSelectClass = (id: string) => {
    setClassId(id);
    const cls = classes.find((c) => c.id === id);
    if (cls) setChosenEquipmentIds(cls.startingEquipmentIds);
  };

  const toggleExtraSkill = (skillId: string) => {
    setChosenSkills((prev) => {
      if (prev.includes(skillId)) return prev.filter((id) => id !== skillId);
      if (prev.length >= 3) return [...prev.slice(1), skillId];
      return [...prev, skillId];
    });
  };

  const toggleEquip = (itemId: string) => {
    setChosenEquipmentIds((prev) => {
      if (prev.includes(itemId)) return prev.filter((id) => id !== itemId);
      if (prev.length >= 5) return prev;
      return [...prev, itemId];
    });
  };

  const canProceed = step !== 0 || name.trim().length > 0;

  const handleFinish = () => {
    if (!name.trim()) return;
    onSubmit({
      name: name.trim(),
      portraitUrl: portraitUrl.trim(),
      portraitColor,
      raceId,
      classId,
      originId,
      background: selectedOrigin.name,
      biography: biography.trim(),
      personality: personality.trim(),
      attributes,
      chosenSkills,
      chosenEquipmentIds,
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/82 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5">
      <div className="grimoire-dialog w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="grimoire-dialog-header px-5 py-3.5 flex items-center justify-between">
          <div>
            <h2 className="font-gothic text-xl text-[#FFFDF7] flex items-center gap-2 tracking-wide">
              <CrimsonStar className="w-3 h-3" />
              Lembar Pendaftaran Pengembara ASTRA
            </h2>
            <p className="font-display text-[10px] uppercase tracking-[0.18em] text-[#C9A66B]">
              {STEP_TITLES[step]}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-sm border border-[#A6834B]/30 hover:border-[#FFFDF7] text-[#EFE6D5]/75 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 py-2 border-b border-[#A6834B]/20 bg-[#141313]/85 flex gap-1.5 overflow-x-auto">
          {STEP_TITLES.map((label, idx) => (
            <button
              key={label}
              type="button"
              onClick={() => idx <= step && setStep(idx)}
              className={`px-2.5 py-1 rounded-sm border text-[10px] font-display uppercase tracking-wider whitespace-nowrap cursor-pointer ${
                idx === step
                  ? 'border-[#C9A66B] bg-[#7E2422]/45 text-[#FFFDF7]'
                  : idx < step
                    ? 'border-[#A6834B]/35 bg-[#1B1816] text-[#C9A66B]'
                    : 'border-white/10 bg-transparent text-[#EFE6D5]/40'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs text-[#EFE6D5]">
          {step === 0 && (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <label className="font-display text-[10px] uppercase tracking-[0.14em] text-[#C9A66B]">
                  Nama Karakter *
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Contoh: Kaelen Stormblade"
                  maxLength={36}
                  className="w-full px-3 py-2 rounded-sm bg-[#141313] border border-[#A6834B]/35 focus:border-[#FFFDF7] outline-none font-quill text-base text-[#FFFDF7]"
                />
              </div>
              <div className="space-y-1.5">
                <AstraArtPickerField
                  label="Portrait Karakter (Upload atau Pilih Galeri)"
                  value={portraitUrl}
                  onChange={setPortraitUrl}
                  onUploadFile={onUploadPortrait}
                />
              </div>
              <div className="space-y-1.5">
                <label className="font-display text-[10px] uppercase tracking-[0.14em] text-[#C9A66B]">
                  Segel Warna Token
                </label>
                <div className="flex gap-2.5">
                  {PORTRAIT_COLORS.map((col) => (
                    <button
                      key={col}
                      type="button"
                      onClick={() => setPortraitColor(col)}
                      style={{ backgroundColor: col }}
                      className={`w-7 h-7 rounded-full border-2 cursor-pointer transition ${
                        portraitColor === col
                          ? 'border-[#FFFDF7] scale-110 shadow-lg'
                          : 'border-[#141313] opacity-65'
                      }`}
                    />
                  ))}
                </div>
              </div>
              <div className="space-y-1.5">
                <label className="font-display text-[10px] uppercase tracking-[0.14em] text-[#C9A66B]">
                  Sifat &amp; Temperamen
                </label>
                <input
                  type="text"
                  value={personality}
                  onChange={(e) => setPersonality(e.target.value)}
                  placeholder="Contoh: Tenang, setia pada sumpah, waspada terhadap sihir terlarang"
                  className="w-full px-3 py-2 rounded-sm bg-[#141313] border border-[#A6834B]/35 focus:border-[#FFFDF7] outline-none text-xs text-[#FFFDF7]"
                />
              </div>
              <div className="space-y-1.5">
                <label className="font-display text-[10px] uppercase tracking-[0.14em] text-[#C9A66B]">
                  Biografi Singkat
                </label>
                <textarea
                  rows={3}
                  value={biography}
                  onChange={(e) => setBiography(e.target.value)}
                  placeholder="Kisah pengembaraan karakter Anda sebelum menjejakkan kaki di kronik ini..."
                  className="w-full px-3 py-2 rounded-sm bg-[#141313] border border-[#A6834B]/35 focus:border-[#FFFDF7] outline-none font-quill text-sm text-[#FFFDF7]"
                />
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {races.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setRaceId(r.id)}
                  className={`text-left p-3.5 rounded-sm border transition cursor-pointer flex gap-3 ${
                    raceId === r.id
                      ? 'border-[#C9A66B] bg-[#7E2422]/25'
                      : 'border-[#A6834B]/20 bg-[#141313]/85 hover:border-[#A6834B]/50'
                  }`}
                >
                  {r.artUrl && (
                    <img src={r.artUrl} alt={r.name} className="w-14 h-14 rounded-sm object-cover border border-[#A6834B]/40 shrink-0" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between">
                      <span className="font-display text-sm uppercase tracking-wider text-[#FFFDF7]">
                        {r.name}
                      </span>
                      <span className="text-[10px] font-display text-[#C9A66B]">
                        Speed {r.baseSpeed}
                      </span>
                    </div>
                    <p className="font-quill italic text-xs text-[#EFE6D5]/75 mt-1">{r.summary}</p>
                    <div className="mt-2 flex flex-wrap gap-1">
                      {Object.entries(r.attributeModifiers).map(([k, v]) => (
                        <span
                          key={k}
                          className="px-1.5 py-0.5 rounded-sm border border-[#A6834B]/30 bg-[#181514] text-[10px] font-display text-[#FFFDF7]"
                        >
                          +{v} {k}
                        </span>
                      ))}
                      {r.traits.map((t) => (
                        <span
                          key={t}
                          className="px-1.5 py-0.5 rounded-sm bg-[#C9A66B]/15 text-[#C9A66B] text-[10px]"
                        >
                          {t}
                        </span>
                      ))}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}

          {step === 2 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {classes.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => handleSelectClass(c.id)}
                  className={`text-left p-3.5 rounded-sm border transition cursor-pointer flex gap-3 ${
                    classId === c.id
                      ? 'border-[#C9A66B] bg-[#7E2422]/25'
                      : 'border-[#A6834B]/20 bg-[#141313]/85 hover:border-[#A6834B]/50'
                  }`}
                >
                  {c.artUrl && (
                    <img src={c.artUrl} alt={c.name} className="w-14 h-14 rounded-sm object-cover border border-[#A6834B]/40 shrink-0" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between">
                      <span className="font-display text-sm uppercase tracking-wider text-[#FFFDF7]">
                        {c.name}
                      </span>
                      <span className="text-[10px] font-display text-[#C9A66B]">
                        {c.primaryAttributes.join(' / ')}
                      </span>
                    </div>
                    <p className="font-quill italic text-xs text-[#EFE6D5]/75 mt-1">{c.summary}</p>
                    <div className="mt-2 pt-2 border-t border-[#A6834B]/15 text-[10px] text-[#EFE6D5]/65 space-y-0.5">
                      <div>Pasif: {c.passiveAbility}</div>
                      <div>
                        Aktif: {c.activeAbility.name} ({c.activeAbility.formula})
                      </div>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}

          {step === 3 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {origins.map((o) => (
                <button
                  key={o.id}
                  type="button"
                  onClick={() => setOriginId(o.id)}
                  className={`text-left p-3.5 rounded-sm border transition cursor-pointer flex gap-3 ${
                    originId === o.id
                      ? 'border-[#C9A66B] bg-[#7E2422]/25'
                      : 'border-[#A6834B]/20 bg-[#141313]/85 hover:border-[#A6834B]/50'
                  }`}
                >
                  {o.artUrl && (
                    <img src={o.artUrl} alt={o.name} className="w-12 h-12 rounded-sm object-cover border border-[#A6834B]/40 shrink-0" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="font-display text-sm uppercase tracking-wider text-[#FFFDF7]">
                      {o.name}
                    </div>
                    <div className="text-[10px] font-display text-[#C9A66B] mt-0.5">{o.region}</div>
                    <p className="font-quill italic text-xs text-[#EFE6D5]/75 mt-1">{o.summary}</p>
                    <div className="mt-2 text-[10px] text-[#C9A66B]">
                      Relik: {o.startingRelicName} • Bonus Skill: {o.bonusSkillId}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}

          {step === 4 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between p-3 rounded-sm bg-[#141313] border border-[#A6834B]/35">
                <span className="font-display text-[11px] uppercase tracking-wider text-[#EFE6D5]/80">
                  Sisa Poin Atribut (Anggaran Ruleset: {ruleset.startingPointBudget})
                </span>
                <span className="font-display text-base text-[#C9A66B]">{remainingPoints} Poin</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {ASTRA_ATTRIBUTES.map((attr) => {
                  const baseVal = attributes[attr.key];
                  const effVal = effectiveAttrs[attr.key];
                  const die = getAttributeDie(effVal);
                  return (
                    <div
                      key={attr.key}
                      className="p-3 rounded-sm border border-[#A6834B]/20 bg-[#141313]/90 flex items-center justify-between gap-2"
                    >
                      <div>
                        <div className="font-display text-xs uppercase tracking-wider text-[#FFFDF7]">
                          {attr.abbr} — {attr.name}
                        </div>
                        <div className="text-[10px] text-[#EFE6D5]/60 mt-0.5">
                          Total (termasuk ras): {effVal} → Dadu{' '}
                          <span className="text-[#C9A66B] font-mono">
                            D{die.sides}
                            {die.bonus ? `+${die.bonus}` : ''}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => adjustAttr(attr.key, -1)}
                          className="w-7 h-7 rounded-sm border border-[#A6834B]/30 bg-[#181514] hover:border-[#FFFDF7] font-bold cursor-pointer"
                        >
                          -
                        </button>
                        <span className="w-6 text-center font-mono text-sm text-[#FFFDF7]">
                          {baseVal}
                        </span>
                        <button
                          type="button"
                          onClick={() => adjustAttr(attr.key, 1)}
                          className="w-7 h-7 rounded-sm border border-[#C9A66B]/60 bg-[#7E2422]/45 hover:bg-[#7E2422] text-[#FFFDF7] font-bold cursor-pointer"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {step === 5 && (
            <div className="space-y-3">
              <div className="p-3 rounded-sm bg-[#141313] border border-[#A6834B]/25 font-quill text-sm text-[#EFE6D5]/85">
                Skill awal kelas ({selectedClass?.startingSkills.join(', ')}) dan bonus origin ({selectedOrigin?.bonusSkillId}) otomatis aktif. Pilih hingga <strong>3 skill tambahan</strong> ({chosenSkills.length}/3):
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {skills.map((sk) => {
                  const picked = chosenSkills.includes(sk.id);
                  const fromClass = selectedClass?.startingSkills.includes(sk.id);
                  const fromOrigin = selectedOrigin?.bonusSkillId === sk.id;
                  return (
                    <button
                      key={sk.id}
                      type="button"
                      onClick={() => toggleExtraSkill(sk.id)}
                      className={`text-left p-2.5 rounded-sm border text-[11px] cursor-pointer ${
                        picked
                          ? 'border-[#C9A66B] bg-[#7E2422]/30 text-[#FFFDF7]'
                          : 'border-[#A6834B]/20 bg-[#141313]/80 text-[#EFE6D5]/75'
                      }`}
                    >
                      <div className="font-display uppercase tracking-wider flex items-center justify-between text-[10px]">
                        <span>{sk.name}</span>
                        <span className="text-[9px] text-[#C9A66B]">{sk.primaryAttribute}</span>
                      </div>
                      {(fromClass || fromOrigin) && (
                        <div className="text-[9px] font-quill italic text-[#C9A66B] mt-0.5">
                          {fromClass ? 'Bawaan Kelas ' : ''}
                          {fromOrigin ? 'Bawaan Origin' : ''}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {step === 6 && (
            <div className="space-y-3">
              <div className="p-3 rounded-sm bg-[#141313] border border-[#A6834B]/25 font-quill text-sm text-[#EFE6D5]/85">
                Pilih hingga <strong>5 perlengkapan awal</strong> ({chosenEquipmentIds.length}/5). Relik Origin ({selectedOrigin?.startingRelicName || 'Standar'}) otomatis disertakan.
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {items.map((item) => {
                  const picked = chosenEquipmentIds.includes(item.id);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => toggleEquip(item.id)}
                      className={`text-left p-3 rounded-sm border cursor-pointer flex items-center gap-2.5 ${
                        picked
                          ? 'border-[#C9A66B] bg-[#7E2422]/30'
                          : 'border-[#A6834B]/20 bg-[#141313]/80'
                      }`}
                    >
                      {item.artUrl && (
                        <img src={item.artUrl} alt={item.name} className="w-10 h-10 rounded-sm object-cover border border-[#A6834B]/35 shrink-0" />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-display text-xs uppercase tracking-wider text-[#FFFDF7] truncate">
                            {item.name}
                          </span>
                          <span className="text-[9px] font-display uppercase text-[#C9A66B] shrink-0">
                            {item.category}
                          </span>
                        </div>
                        <div className="font-quill italic text-xs text-[#EFE6D5]/70 mt-1">
                          {item.damageFormula && `Damage: ${item.damageFormula} `}
                          {item.armorBonus && `Armor: +${item.armorBonus} `}
                          {item.healFormula && `Heal: ${item.healFormula} `}
                          {item.manaRestore && `MP +${item.manaRestore}`}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {step === 7 && (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div className="p-4 rounded-sm bg-[#1B1213] border border-[#7E2422]/60">
                <div className="font-display text-[10px] text-[#E06D6B] uppercase tracking-wider">
                  Health Points (HP)
                </div>
                <div className="font-gothic text-3xl text-[#FFFDF7] mt-1">{derived.maxHp}</div>
              </div>
              <div className="p-4 rounded-sm bg-[#13171D] border border-[#4A6B82]/50">
                <div className="font-display text-[10px] text-[#8BB4CE] uppercase tracking-wider">
                  Mana Points (MP)
                </div>
                <div className="font-gothic text-3xl text-[#FFFDF7] mt-1">{derived.maxMp}</div>
              </div>
              <div className="p-4 rounded-sm bg-[#1B1712] border border-[#A6834B]/50">
                <div className="font-display text-[10px] text-[#C9A66B] uppercase tracking-wider">
                  Stamina (SP)
                </div>
                <div className="font-gothic text-3xl text-[#FFFDF7] mt-1">{derived.maxSp}</div>
              </div>
              <div className="p-4 rounded-sm bg-[#141915] border border-[#5B8A68]/50">
                <div className="font-display text-[10px] text-[#8AC49A] uppercase tracking-wider flex items-center gap-1">
                  <Shield className="w-3 h-3" /> Armor Rating
                </div>
                <div className="font-gothic text-3xl text-[#FFFDF7] mt-1">{derived.armorRating}</div>
              </div>
              <div className="p-4 rounded-sm bg-[#18151A] border border-[#A6834B]/35">
                <div className="font-display text-[10px] text-[#C9A66B] uppercase tracking-wider">
                  Movement Speed
                </div>
                <div className="font-gothic text-3xl text-[#FFFDF7] mt-1">{derived.movementSpeed}</div>
              </div>
              <div className="p-4 rounded-sm bg-[#141313] border border-[#A6834B]/45">
                <div className="font-display text-[10px] text-[#C9A66B] uppercase tracking-wider flex items-center gap-1">
                  <Dice5 className="w-3 h-3" /> Action Points
                </div>
                <div className="font-gothic text-3xl text-[#FFFDF7] mt-1">
                  {ruleset.actionPointsPerTurn} AP
                </div>
              </div>
            </div>
          )}

          {step === 8 && (
            <div className="p-4 rounded-sm border border-[#A6834B]/40 bg-[#141313] space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-gothic text-2xl text-[#FFFDF7]">{name || 'Tanpa Nama'}</h3>
                  <p className="font-quill italic text-sm text-[#C9A66B]">
                    {selectedRace.name} • {selectedClass.name} • {selectedOrigin.name}
                  </p>
                </div>
                <CrimsonStar className="w-4 h-4" />
              </div>
              <FiligreeDivider />
              <div className="grid grid-cols-7 gap-1.5 text-center">
                {ASTRA_ATTRIBUTES.map((a) => {
                  const val = effectiveAttrs[a.key];
                  const die = getAttributeDie(val);
                  return (
                    <div key={a.key} className="p-2 rounded-sm bg-[#181514] border border-[#A6834B]/25">
                      <div className="font-display text-[10px] text-[#C9A66B]">{a.abbr}</div>
                      <div className="font-bold text-sm text-[#FFFDF7]">{val}</div>
                      <div className="text-[9px] font-mono text-[#EFE6D5]/70">
                        D{die.sides}
                        {die.bonus ? `+${die.bonus}` : ''}
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="pt-1 font-display text-[11px] uppercase tracking-wider text-[#EFE6D5]/80">
                HP {derived.maxHp} • MP {derived.maxMp} • SP {derived.maxSp} • Armor {derived.armorRating} • Speed {derived.movementSpeed}
              </div>
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-[#A6834B]/25 bg-[#141313]/90 flex items-center justify-between">
          <button
            type="button"
            disabled={step === 0}
            onClick={() => setStep((s) => Math.max(0, s - 1))}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-sm border border-[#A6834B]/30 text-xs font-display uppercase tracking-wider disabled:opacity-40 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
            Sebelumnya
          </button>

          {step < STEP_TITLES.length - 1 ? (
            <button
              type="button"
              disabled={!canProceed}
              onClick={() => setStep((s) => Math.min(STEP_TITLES.length - 1, s + 1))}
              className="wax-seal-btn inline-flex items-center gap-1 px-4 py-1.5 font-display text-xs uppercase tracking-wider disabled:opacity-40 cursor-pointer"
            >
              Lanjut
              <ChevronRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              disabled={!name.trim()}
              onClick={handleFinish}
              className="wax-seal-btn inline-flex items-center gap-1.5 px-5 py-1.5 font-display text-xs uppercase tracking-[0.14em] cursor-pointer"
            >
              <Check className="w-4 h-4" />
              Sahkan Karakter
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
