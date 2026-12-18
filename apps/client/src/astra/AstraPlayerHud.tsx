import { useState } from 'react';
import {
  Backpack,
  Compass,
  Dice5,
  Eye,
  Flame,
  HeartPulse,
  MapPin,
  Maximize2,
  Minimize2,
  Package,
  Pencil,
  Settings,
  Shield,
  Sparkles,
  Sun,
  Swords,
  UserPlus,
  Wand2,
  X,
} from 'lucide-react';
import {
  getAttributeDie,
  type AstraCharacter,
  type AstraCombatState,
  type AstraContentCatalog,
  type AstraRollMode,
} from '@aetherboard/shared';
import { AstraArtPickerField } from '../components/AstraArtPickerField';
import type { AstraHudPrefs } from './AstraMapCanvas';

interface AstraPlayerHudProps {
  viewerId: string;
  isGm: boolean;
  characters: AstraCharacter[];
  activeCharId: string;
  onSelectCharId: (id: string) => void;
  selectedTokenId: string | null;
  tokensOnMap: Array<{ id: string; characterId?: string; name: string }>;
  combat: AstraCombatState;
  catalog: AstraContentCatalog;
  pingMode: boolean;
  onTogglePingMode: () => void;
  hudPrefs: AstraHudPrefs;
  onUpdateHudPrefs: (patch: Partial<AstraHudPrefs>) => void;
  onOpenWizard: () => void;
  onOpenDeckBuilder: () => void;
  onUploadPortrait: (file: File) => Promise<string | null>;
  onSend: (type: string, payload?: Record<string, unknown>) => void;
}

type HotbarTab = 'aksi' | 'skill' | 'sihir' | 'item' | 'dadu';

export function AstraPlayerHud({
  viewerId,
  isGm,
  characters,
  activeCharId,
  onSelectCharId,
  selectedTokenId,
  tokensOnMap,
  combat,
  catalog,
  pingMode,
  onTogglePingMode,
  hudPrefs,
  onUpdateHudPrefs,
  onOpenWizard,
  onOpenDeckBuilder,
  onUploadPortrait,
  onSend,
}: AstraPlayerHudProps) {
  const [hotbarTab, setHotbarTab] = useState<HotbarTab>('aksi');
  const [skillDc, setSkillDc] = useState<number>(15);
  const [skillMode, setSkillMode] = useState<AstraRollMode>('normal');
  const [diceFormula, setDiceFormula] = useState('1d20');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [profileEditOpen, setProfileEditOpen] = useState(false);

  const ownedChars = isGm ? characters : characters.filter((c) => c.ownerId === viewerId);
  const activeChar =
    ownedChars.find((c) => c.id === activeCharId) ?? ownedChars[0] ?? characters[0];

  const [portraitDraft, setPortraitDraft] = useState('');
  const [bioDraft, setBioDraft] = useState('');

  const combatActive = combat.phase === 'ACTIVE';
  const activeParticipant = combatActive ? combat.participants[combat.activeIndex] ?? null : null;
  const activeCharToken = activeChar
    ? tokensOnMap.find((t) => t.characterId === activeChar.id)
    : undefined;

  const isMyCombatTurn = Boolean(
    combatActive &&
      activeParticipant &&
      (isGm || activeParticipant.ownerId === viewerId) &&
      (!activeCharToken || activeParticipant.tokenId === activeCharToken.id || isGm)
  );

  const targetTokenId =
    selectedTokenId && selectedTokenId !== activeCharToken?.id
      ? selectedTokenId
      : selectedTokenId ?? tokensOnMap.find((t) => t.id !== activeCharToken?.id)?.id;

  const activeClassDef = activeChar
    ? catalog.classes.find((c) => c.id === activeChar.classId)
    : undefined;
  const equippedWeapon = activeChar?.inventory.find((i) => i.equipped && i.damageFormula);

  const openProfileEditor = () => {
    if (!activeChar) return;
    setPortraitDraft(activeChar.portraitUrl);
    setBioDraft(activeChar.biography);
    setProfileEditOpen(true);
  };

  return (
    <div className="border-t-2 border-[#A6834B]/45 bg-gradient-to-b from-[#171413] to-[#121010] px-3 py-2.5 shrink-0">
      <div className="flex flex-col xl:flex-row items-stretch xl:items-center gap-3">
        {/* LEFT: Character Portrait & Vitals Frame */}
        {activeChar ? (
          <div className="flex items-center gap-3 pr-3 xl:border-r border-[#A6834B]/25 shrink-0">
            <button
              type="button"
              onClick={openProfileEditor}
              title="Ubah Portrait / Profil Karakter"
              className="relative group w-14 h-14 rounded-sm border-2 bg-[#141313] overflow-hidden shrink-0 cursor-pointer"
              style={{ borderColor: activeChar.portraitColor || '#C9A66B' }}
            >
              {activeChar.portraitUrl ? (
                <img
                  src={activeChar.portraitUrl}
                  alt={activeChar.name}
                  className="w-full h-full object-cover"
                />
              ) : (
                <span className="font-gothic text-2xl text-[#FFFDF7] flex items-center justify-center h-full">
                  {activeChar.name.slice(0, 2).toUpperCase()}
                </span>
              )}
              <span className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 flex items-center justify-center transition">
                <Pencil className="w-4 h-4 text-[#C9A66B]" />
              </span>
            </button>

            <div className="min-w-[175px] space-y-1">
              <div className="flex items-center justify-between gap-2">
                {ownedChars.length > 1 ? (
                  <select
                    value={activeChar.id}
                    onChange={(e) => onSelectCharId(e.target.value)}
                    className="bg-transparent font-gothic text-base text-[#FFFDF7] outline-none cursor-pointer"
                  >
                    {ownedChars.map((c) => (
                      <option key={c.id} value={c.id} className="bg-[#141313]">
                        {c.name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="font-gothic text-base text-[#FFFDF7] leading-none">
                    {activeChar.name}
                  </div>
                )}
                <span className="px-1.5 py-0.5 rounded-sm border border-[#A6834B]/40 bg-[#141313] text-[9px] font-display text-[#C9A66B]">
                  LV.{activeChar.level}
                </span>
              </div>

              <div className="text-[10px] font-quill italic text-[#C9A66B]">
                {catalog.races.find((r) => r.id === activeChar.raceId)?.name ?? activeChar.raceId} •{' '}
                {activeClassDef?.name ?? activeChar.classId} • AC {activeChar.derived.armorRating}
              </div>

              {/* Compact Vitals Bars */}
              <div className="grid grid-cols-3 gap-1.5 text-[9px] font-mono">
                <div>
                  <div className="flex justify-between text-[#F2B8B5]">
                    <span>HP</span>
                    <span>{activeChar.hp}/{activeChar.derived.maxHp}</span>
                  </div>
                  <div className="h-1.5 rounded-sm bg-black/70 border border-[#7E2422]/60 overflow-hidden">
                    <div
                      style={{
                        width: `${Math.max(0, Math.min(100, (activeChar.hp / Math.max(1, activeChar.derived.maxHp)) * 100))}%`,
                      }}
                      className="h-full bg-[#7E2422]"
                    />
                  </div>
                </div>
                <div>
                  <div className="flex justify-between text-[#8BB4CE]">
                    <span>MP</span>
                    <span>{activeChar.mp}/{activeChar.derived.maxMp}</span>
                  </div>
                  <div className="h-1.5 rounded-sm bg-black/70 border border-[#4A6B82]/60 overflow-hidden">
                    <div
                      style={{
                        width: `${Math.max(0, Math.min(100, (activeChar.mp / Math.max(1, activeChar.derived.maxMp)) * 100))}%`,
                      }}
                      className="h-full bg-[#4A6B82]"
                    />
                  </div>
                </div>
                <div>
                  <div className="flex justify-between text-[#E6C78B]">
                    <span>SP</span>
                    <span>{activeChar.sp}/{activeChar.derived.maxSp}</span>
                  </div>
                  <div className="h-1.5 rounded-sm bg-black/70 border border-[#A6834B]/60 overflow-hidden">
                    <div
                      style={{
                        width: `${Math.max(0, Math.min(100, (activeChar.sp / Math.max(1, activeChar.derived.maxSp)) * 100))}%`,
                      }}
                      className="h-full bg-[#C9A66B]"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-3 pr-3 xl:border-r border-[#A6834B]/25 shrink-0">
            <button
              type="button"
              onClick={onOpenWizard}
              className="wax-seal-btn inline-flex items-center gap-1.5 px-3.5 py-2 text-[11px] font-display uppercase tracking-wider cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              Buat Karakter Pertama
            </button>
          </div>
        )}

        {/* CENTER: RPG Action Hotbar */}
        <div className="flex-1 min-w-0 flex flex-col gap-1.5">
          {/* Hotbar Category Switcher */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1">
              {(
                [
                  { id: 'aksi', label: 'Aksi & Skill Kelas', icon: Swords },
                  { id: 'skill', label: 'Uji Skill', icon: Compass },
                  { id: 'sihir', label: 'Sihir', icon: Wand2 },
                  { id: 'item', label: 'Tas & Gear', icon: Backpack },
                  { id: 'dadu', label: 'Dadu Takdir', icon: Dice5 },
                ] as const
              ).map((t) => {
                const Icon = t.icon;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setHotbarTab(t.id)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-sm border text-[10px] font-display uppercase tracking-wider cursor-pointer transition ${
                      hotbarTab === t.id
                        ? 'border-[#C9A66B] bg-[#7E2422]/45 text-[#FFFDF7]'
                        : 'border-[#A6834B]/20 bg-[#141313] text-[#EFE6D5]/65 hover:border-[#A6834B]/50'
                    }`}
                  >
                    <Icon className="w-3 h-3 text-[#C9A66B]" />
                    <span className="hidden sm:inline">{t.label}</span>
                  </button>
                );
              })}
            </div>

            {activeChar && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={onOpenDeckBuilder}
                  className="px-2.5 py-1 rounded-sm border border-[#A6834B]/50 bg-[#221A14] hover:border-[#C9A66B] text-[#F4D98B] text-[10px] font-display uppercase tracking-wider cursor-pointer"
                >
                  Atur Deck ({activeChar.battleDeckIds?.length ?? 10})
                </button>
                {!activeCharToken && (
                  <button
                    type="button"
                    onClick={() => onSend('astra:spawn_token', { characterId: activeChar.id })}
                    className="px-2.5 py-1 rounded-sm border border-[#5B8A68] bg-[#16281C] text-[#D7F5DF] text-[10px] font-display uppercase tracking-wider cursor-pointer"
                  >
                    + Taruh Token di Peta
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Hotbar Content Tiles (collapsible via compactHud) */}
          {!hudPrefs.compactHud && (
            <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
              {/* TAB: AKSI */}
              {hotbarTab === 'aksi' && activeChar && (
                <>
                  {combatActive ? (
                    activeParticipant?.downed ? (
                      <button
                        type="button"
                        disabled={!isMyCombatTurn}
                        onClick={() =>
                          onSend('astra:death_save', { tokenId: activeParticipant.tokenId })
                        }
                        className="wax-seal-btn shrink-0 px-3 py-1.5 flex items-center gap-2 text-[10px] font-display uppercase tracking-wider cursor-pointer"
                      >
                        <HeartPulse className="w-4 h-4" />
                        Roll Death Save (D20)
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          disabled={!isMyCombatTurn}
                          onClick={() =>
                            onSend('astra:combat_action', {
                              action: 'attack',
                              targetTokenId,
                            })
                          }
                          className="shrink-0 flex items-center gap-2 px-2.5 py-1.5 rounded-sm border border-[#7E2422] bg-[#241314] hover:border-[#C9A66B] disabled:opacity-45 cursor-pointer"
                        >
                          {equippedWeapon?.artUrl ? (
                            <img
                              src={equippedWeapon.artUrl}
                              alt={equippedWeapon.name}
                              className="w-8 h-8 rounded-sm object-cover border border-[#A6834B]/40"
                            />
                          ) : (
                            <Swords className="w-6 h-6 text-[#C9A66B]" />
                          )}
                          <div className="text-left">
                            <div className="font-display text-[10px] uppercase text-[#FFFDF7]">
                              {equippedWeapon?.name ?? 'Serangan Dasar'}
                            </div>
                            <div className="text-[9px] font-mono text-[#C9A66B]">
                              1 AP • {equippedWeapon?.damageFormula ?? '1d6+STR'}
                            </div>
                          </div>
                        </button>

                        {activeClassDef?.activeAbility && (
                          <button
                            type="button"
                            disabled={!isMyCombatTurn || activeChar.mp < activeClassDef.activeAbility.mpCost}
                            onClick={() =>
                              onSend('astra:use_class_ability', {
                                characterId: activeChar.id,
                                targetTokenId,
                              })
                            }
                            title={activeClassDef.activeAbility.description}
                            className="shrink-0 flex items-center gap-2 px-2.5 py-1.5 rounded-sm border border-[#A6834B]/50 bg-[#221A14] hover:border-[#FFFDF7] disabled:opacity-45 cursor-pointer"
                          >
                            {activeClassDef.activeAbility.artUrl ? (
                              <img
                                src={activeClassDef.activeAbility.artUrl}
                                alt={activeClassDef.activeAbility.name}
                                className="w-8 h-8 rounded-sm object-cover border border-[#C9A66B]/60"
                              />
                            ) : (
                              <Flame className="w-6 h-6 text-[#C9A66B]" />
                            )}
                            <div className="text-left">
                              <div className="font-display text-[10px] uppercase text-[#FFFDF7]">
                                {activeClassDef.activeAbility.name}
                              </div>
                              <div className="text-[9px] font-mono text-[#C9A66B]">
                                {activeClassDef.activeAbility.apCost} AP •{' '}
                                {activeClassDef.activeAbility.mpCost} MP •{' '}
                                {activeClassDef.activeAbility.formula}
                              </div>
                            </div>
                          </button>
                        )}

                        <button
                          type="button"
                          disabled={!isMyCombatTurn}
                          onClick={() => onSend('astra:combat_action', { action: 'defend' })}
                          className="shrink-0 px-2.5 py-2 rounded-sm border border-[#5B8A68]/60 bg-[#152219] text-[10px] font-display uppercase text-[#D7F5DF] disabled:opacity-45 cursor-pointer"
                        >
                          Bertahan (+2 AC)
                        </button>
                        <button
                          type="button"
                          disabled={!isMyCombatTurn}
                          onClick={() => onSend('astra:combat_action', { action: 'dodge' })}
                          className="shrink-0 px-2.5 py-2 rounded-sm border border-[#A6834B]/50 bg-[#221B12] text-[10px] font-display uppercase text-[#EFE6D5] disabled:opacity-45 cursor-pointer"
                        >
                          Menghindar
                        </button>
                        <button
                          type="button"
                          disabled={!isMyCombatTurn}
                          onClick={() => onSend('astra:combat_end_turn')}
                          className="wax-seal-btn shrink-0 px-3 py-2 text-[10px] font-display uppercase disabled:opacity-45 cursor-pointer"
                        >
                          Akhiri Giliran
                        </button>
                      </>
                    )
                  ) : (
                    <>
                      {activeClassDef?.activeAbility && (
                        <button
                          type="button"
                          onClick={() =>
                            onSend('astra:use_class_ability', {
                              characterId: activeChar.id,
                              targetTokenId,
                            })
                          }
                          className="shrink-0 flex items-center gap-2 px-2.5 py-1.5 rounded-sm border border-[#A6834B]/50 bg-[#221A14] hover:border-[#C9A66B] cursor-pointer"
                        >
                          {activeClassDef.activeAbility.artUrl ? (
                            <img
                              src={activeClassDef.activeAbility.artUrl}
                              alt={activeClassDef.activeAbility.name}
                              className="w-8 h-8 rounded-sm object-cover border border-[#C9A66B]/50"
                            />
                          ) : (
                            <Flame className="w-6 h-6 text-[#C9A66B]" />
                          )}
                          <div className="text-left">
                            <div className="font-display text-[10px] uppercase text-[#FFFDF7]">
                              {activeClassDef.activeAbility.name}
                            </div>
                            <div className="text-[9px] font-mono text-[#C9A66B]">
                              {activeClassDef.activeAbility.formula}
                            </div>
                          </div>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          onSend('astra:character_rest', {
                            characterId: activeChar.id,
                            restType: 'short',
                          })
                        }
                        className="shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-sm border border-[#A6834B]/40 bg-[#181514] hover:border-[#C9A66B] text-[10px] font-display uppercase text-[#EFE6D5] cursor-pointer"
                      >
                        <Sun className="w-3.5 h-3.5 text-[#C9A66B]" />
                        Short Rest
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onSend('astra:character_rest', {
                            characterId: activeChar.id,
                            restType: 'long',
                          })
                        }
                        className="shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-sm border border-[#5B8A68]/60 bg-[#152219] hover:border-[#8AC49A] text-[10px] font-display uppercase text-[#D7F5DF] cursor-pointer"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        Long Rest (Pulih Penuh)
                      </button>
                    </>
                  )}
                </>
              )}

              {/* TAB: SKILL HOTBAR */}
              {hotbarTab === 'skill' && activeChar && (
                <>
                  <div className="shrink-0 flex items-center gap-1 pr-2 border-r border-[#A6834B]/20 text-[10px]">
                    <select
                      value={skillDc}
                      onChange={(e) => setSkillDc(Number(e.target.value))}
                      className="px-1.5 py-1 rounded-sm bg-[#141313] border border-[#A6834B]/30 text-[#C9A66B]"
                    >
                      {catalog.rulesets[0]?.defaultDifficultyClasses.map((dc) => (
                        <option key={dc} value={dc}>
                          DC {dc}
                        </option>
                      )) ?? <option value={15}>DC 15</option>}
                    </select>
                    <select
                      value={skillMode}
                      onChange={(e) => setSkillMode(e.target.value as AstraRollMode)}
                      className="px-1.5 py-1 rounded-sm bg-[#141313] border border-[#A6834B]/30 text-[#FFFDF7]"
                    >
                      <option value="normal">Normal</option>
                      <option value="advantage">Adv</option>
                      <option value="disadvantage">Dis</option>
                    </select>
                  </div>

                  {catalog.skills.map((sk) => {
                    const rank = activeChar.skills[sk.id] ?? 'untrained';
                    const attrDie = getAttributeDie(activeChar.attributes[sk.primaryAttribute] ?? 0);
                    const trained = rank !== 'untrained';
                    return (
                      <button
                        key={sk.id}
                        type="button"
                        onClick={() =>
                          onSend('astra:skill_check', {
                            characterId: activeChar.id,
                            attribute: sk.primaryAttribute,
                            skillId: sk.id,
                            dc: skillDc,
                            modifier: 0,
                            rollMode: skillMode,
                          })
                        }
                        title={`${sk.name} (${sk.primaryAttribute} D${attrDie.sides}) • Rank: ${rank}`}
                        className={`shrink-0 flex items-center gap-2 px-2 py-1.5 rounded-sm border cursor-pointer ${
                          trained
                            ? 'border-[#C9A66B]/60 bg-[#1F1A17] hover:bg-[#2A221D]'
                            : 'border-[#A6834B]/20 bg-[#141313] opacity-80 hover:opacity-100'
                        }`}
                      >
                        {sk.artUrl ? (
                          <img
                            src={sk.artUrl}
                            alt={sk.name}
                            className="w-7 h-7 rounded-sm object-cover border border-[#A6834B]/40"
                          />
                        ) : (
                          <Compass className="w-4 h-4 text-[#C9A66B]" />
                        )}
                        <div className="text-left">
                          <div className="font-display text-[10px] uppercase text-[#FFFDF7] whitespace-nowrap">
                            {sk.name}
                          </div>
                          <div className="text-[9px] font-mono text-[#C9A66B]">
                            {sk.primaryAttribute} • {rank}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </>
              )}

              {/* TAB: SIHIR */}
              {hotbarTab === 'sihir' && activeChar && (
                <>
                  {activeChar.spells.length === 0 ? (
                    <span className="font-quill italic text-xs text-[#EFE6D5]/60">
                      Karakter ini belum mempelajari mantra sihir.
                    </span>
                  ) : (
                    activeChar.spells.map((sp) => {
                      const spellArt =
                        sp.artUrl || catalog.spells.find((cs) => cs.id === sp.id)?.artUrl;
                      return (
                        <button
                          key={sp.id}
                          type="button"
                          disabled={combatActive && (!isMyCombatTurn || activeChar.mp < sp.manaCost)}
                          onClick={() =>
                            onSend('astra:combat_action', {
                              action: 'spell',
                              spellId: sp.id,
                              targetTokenId:
                                sp.targetType === 'ally' && activeCharToken
                                  ? selectedTokenId ?? activeCharToken.id
                                  : targetTokenId,
                            })
                          }
                          title={sp.description}
                          className="shrink-0 flex items-center gap-2 px-2.5 py-1.5 rounded-sm border border-[#4A6B82]/60 bg-[#141A21] hover:border-[#8BB4CE] disabled:opacity-45 cursor-pointer"
                        >
                          {spellArt ? (
                            <img
                              src={spellArt}
                              alt={sp.name}
                              className="w-8 h-8 rounded-sm object-cover border border-[#8BB4CE]/50"
                            />
                          ) : (
                            <Wand2 className="w-5 h-5 text-[#8BB4CE]" />
                          )}
                          <div className="text-left">
                            <div className="font-display text-[10px] uppercase text-[#FFFDF7]">
                              {sp.name}
                            </div>
                            <div className="text-[9px] font-mono text-[#8BB4CE]">
                              {sp.manaCost} MP • {sp.damageFormula ?? sp.healFormula ?? sp.school}
                            </div>
                          </div>
                        </button>
                      );
                    })
                  )}
                </>
              )}

              {/* TAB: ITEM & EQUIPMENT */}
              {hotbarTab === 'item' && activeChar && (
                <>
                  {activeChar.inventory.length === 0 ? (
                    <span className="font-quill italic text-xs text-[#EFE6D5]/60">
                      Tas inventaris kosong.
                    </span>
                  ) : (
                    activeChar.inventory.map((it) => {
                      const itemArt =
                        it.artUrl || catalog.items.find((ci) => ci.id === it.id)?.artUrl;
                      const isConsumable = it.category === 'consumable';
                      return (
                        <button
                          key={it.id}
                          type="button"
                          onClick={() =>
                            onSend(
                              isConsumable ? 'astra:use_item' : 'astra:toggle_equip_item',
                              {
                                characterId: activeChar.id,
                                itemId: it.id,
                                targetTokenId: activeCharToken?.id,
                              }
                            )
                          }
                          title={
                            isConsumable
                              ? 'Klik untuk menggunakan item'
                              : it.equipped
                                ? 'Terpasang — klik untuk lepas'
                                : 'Klik untuk pasang'
                          }
                          className={`shrink-0 flex items-center gap-2 px-2.5 py-1.5 rounded-sm border cursor-pointer ${
                            it.equipped
                              ? 'border-[#C9A66B] bg-[#241D15]'
                              : 'border-[#A6834B]/25 bg-[#141313] hover:border-[#A6834B]/60'
                          }`}
                        >
                          {itemArt ? (
                            <img
                              src={itemArt}
                              alt={it.name}
                              className="w-8 h-8 rounded-sm object-cover border border-[#A6834B]/40"
                            />
                          ) : (
                            <Package className="w-5 h-5 text-[#C9A66B]" />
                          )}
                          <div className="text-left">
                            <div className="font-display text-[10px] uppercase text-[#FFFDF7]">
                              {it.name} {it.quantity > 1 ? `×${it.quantity}` : ''}
                            </div>
                            <div className="text-[9px] font-mono text-[#C9A66B]">
                              {isConsumable
                                ? `Pakai (${it.healFormula ?? (it.manaRestore ? `+${it.manaRestore} MP` : 'Efek')})`
                                : it.equipped
                                  ? 'Terpasang'
                                  : 'Simpan'}
                            </div>
                          </div>
                        </button>
                      );
                    })
                  )}
                </>
              )}

              {/* TAB: MIXED DICE */}
              {hotbarTab === 'dadu' && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {(['1d4', '1d6', '1d8', '1d10', '1d12', '1d20', '1d100'] as const).map((die) => (
                    <button
                      key={die}
                      type="button"
                      onClick={() =>
                        onSend('astra:roll_dice', {
                          formula: die,
                          characterId: activeChar?.id,
                        })
                      }
                      className="px-2.5 py-1.5 rounded-sm border border-[#A6834B]/35 bg-[#1A1715] hover:border-[#C9A66B] text-[10px] font-display text-[#FFFDF7] cursor-pointer"
                    >
                      {die.toUpperCase()}
                    </button>
                  ))}
                  <input
                    type="text"
                    value={diceFormula}
                    onChange={(e) => setDiceFormula(e.target.value)}
                    placeholder="2d6+STR"
                    className="w-28 px-2.5 py-1.5 rounded-sm bg-[#141313] border border-[#A6834B]/35 text-[11px] font-mono text-[#FFFDF7]"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      onSend('astra:roll_dice', {
                        formula: diceFormula,
                        characterId: activeChar?.id,
                      })
                    }
                    className="wax-seal-btn px-3 py-1.5 text-[10px] font-display uppercase cursor-pointer"
                  >
                    Lempar
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* RIGHT: Game Controls & Settings Cluster */}
        <div className="flex items-center gap-1.5 pl-2 xl:border-l border-[#A6834B]/25 shrink-0">
          <button
            type="button"
            onClick={onTogglePingMode}
            title="Mode Ping Peta (Atau tahan Alt + Klik Peta)"
            className={`p-2 rounded-sm border cursor-pointer ${
              pingMode
                ? 'border-[#C9A66B] bg-[#7E2422]/45 text-[#FFFDF7]'
                : 'border-[#A6834B]/30 bg-[#141313] text-[#C9A66B] hover:border-[#C9A66B]'
            }`}
          >
            <MapPin className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => onUpdateHudPrefs({ showRightDock: !hudPrefs.showRightDock })}
            title={hudPrefs.showRightDock ? 'Sembunyikan Panel Kronik' : 'Tampilkan Panel Kronik'}
            className={`p-2 rounded-sm border cursor-pointer ${
              !hudPrefs.showRightDock
                ? 'border-[#C9A66B] bg-[#7E2422]/45 text-[#FFFDF7]'
                : 'border-[#A6834B]/30 bg-[#141313] text-[#C9A66B] hover:border-[#C9A66B]'
            }`}
          >
            <Eye className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => onUpdateHudPrefs({ compactHud: !hudPrefs.compactHud })}
            title={hudPrefs.compactHud ? 'Perluas Hotbar' : 'Ciutkan Hotbar'}
            className="p-2 rounded-sm border border-[#A6834B]/30 bg-[#141313] text-[#C9A66B] hover:border-[#C9A66B] cursor-pointer"
          >
            {hudPrefs.compactHud ? (
              <Maximize2 className="w-4 h-4" />
            ) : (
              <Minimize2 className="w-4 h-4" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            title="Pengaturan Layar & Meja ASTRA"
            className="inline-flex items-center gap-1 px-2.5 py-2 rounded-sm border border-[#A6834B]/40 bg-[#181514] hover:border-[#C9A66B] text-[10px] font-display uppercase tracking-wider text-[#FFFDF7] cursor-pointer"
          >
            <Settings className="w-4 h-4 text-[#C9A66B]" />
            <span className="hidden sm:inline">Opsi</span>
          </button>
        </div>
      </div>

      {/* IN-GAME SETTINGS MODAL */}
      {settingsOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setSettingsOpen(false)}
        >
          <div
            className="grimoire-dialog w-full max-w-md overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="grimoire-dialog-header px-4 py-3 flex items-center justify-between">
              <h3 className="font-display text-xs uppercase tracking-[0.18em] text-[#FFFDF7] flex items-center gap-2">
                <Settings className="w-4 h-4 text-[#C9A66B]" />
                Pengaturan Meja Roleplay ASTRA
              </h3>
              <button
                type="button"
                onClick={() => setSettingsOpen(false)}
                className="p-1 text-[#EFE6D5]/70 hover:text-[#FFFDF7] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-3 text-xs text-[#EFE6D5]">
              {(
                [
                  ['showGrid', 'Tampilkan Garis Grid Taktis di Peta'],
                  ['showTokenNames', 'Tampilkan Nama Token di Bawah Portrait'],
                  ['showHpBars', 'Tampilkan Bar HP di Atas Token Peta'],
                  ['showRightDock', 'Tampilkan Panel Samping (Kronik & Lembar)'],
                  ['compactHud', 'Mode HUD Bawah Ringkas (Layar Penuh Peta)'],
                  ['diceSfx', 'Aktifkan Efek Suara Tombol & Dadu'],
                ] as const
              ).map(([key, label]) => (
                <label
                  key={key}
                  className="flex items-center justify-between p-2.5 rounded-sm border border-[#A6834B]/20 bg-[#141313] cursor-pointer"
                >
                  <span className="font-quill text-sm">{label}</span>
                  <input
                    type="checkbox"
                    checked={hudPrefs[key]}
                    onChange={(e) => onUpdateHudPrefs({ [key]: e.target.checked })}
                    className="accent-[#7E2422] w-4 h-4"
                  />
                </label>
              ))}
              {activeChar && (
                <button
                  type="button"
                  onClick={() => {
                    setSettingsOpen(false);
                    openProfileEditor();
                  }}
                  className="w-full py-2 rounded-sm border border-[#A6834B]/40 bg-[#181514] hover:border-[#C9A66B] font-display text-[11px] uppercase tracking-wider text-[#C9A66B] cursor-pointer"
                >
                  Ubah Portrait &amp; Biografi {activeChar.name}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setSettingsOpen(false);
                  onOpenWizard();
                }}
                className="wax-seal-btn w-full py-2 font-display text-[11px] uppercase tracking-wider cursor-pointer"
              >
                + Buat Karakter Tambahan
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CHARACTER PORTRAIT & BIO EDITOR MODAL */}
      {profileEditOpen && activeChar && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setProfileEditOpen(false)}
        >
          <div
            className="grimoire-dialog w-full max-w-lg overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="grimoire-dialog-header px-4 py-3 flex items-center justify-between">
              <h3 className="font-display text-xs uppercase tracking-[0.16em] text-[#FFFDF7]">
                Ubah Portrait &amp; Biografi — {activeChar.name}
              </h3>
              <button
                type="button"
                onClick={() => setProfileEditOpen(false)}
                className="p-1 text-[#EFE6D5]/70 hover:text-[#FFFDF7] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-3 text-xs">
              <AstraArtPickerField
                label="Portrait Karakter & Token Peta"
                value={portraitDraft}
                onChange={setPortraitDraft}
                onUploadFile={onUploadPortrait}
              />
              <div>
                <div className="text-[10px] font-display uppercase tracking-wider text-[#C9A66B] mb-1">
                  Biografi Karakter
                </div>
                <textarea
                  rows={3}
                  value={bioDraft}
                  onChange={(e) => setBioDraft(e.target.value)}
                  className="w-full px-3 py-2 rounded-sm bg-[#141313] border border-[#A6834B]/30 font-quill text-sm text-[#FFFDF7]"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setProfileEditOpen(false)}
                  className="px-3 py-1.5 rounded-sm border border-[#A6834B]/30 text-[11px] font-display uppercase cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onSend('astra:update_character_profile', {
                      characterId: activeChar.id,
                      portraitUrl: portraitDraft.trim(),
                      biography: bioDraft.trim(),
                    });
                    setProfileEditOpen(false);
                  }}
                  className="wax-seal-btn px-4 py-1.5 text-[11px] font-display uppercase cursor-pointer"
                >
                  Simpan &amp; Update Token
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
