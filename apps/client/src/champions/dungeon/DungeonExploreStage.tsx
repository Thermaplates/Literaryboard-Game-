import { useEffect, useRef, useState } from 'react';
import { sfx } from '../../audio/sfx';
import type {
  ChampionEmoteBroadcast,
  ChampionItemId,
  ChampionRoomState,
  ChampionRuneId,
  DungeonEncounterPull,
  DungeonTickPayload,
  PixelSpriteAsset,
} from '@aetherboard/shared';
import { ExpeditionInventoryModal } from '../ExpeditionInventoryModal';
import { DungeonCanvasStage } from './DungeonCanvasStage';
import { DungeonHudOverlay } from './DungeonHudOverlay';

export interface DungeonExploreStageProps {
  roomState: ChampionRoomState;
  pixelSprites: PixelSpriteAsset[];
  pingMs?: number | null;
  latestTickRef: React.MutableRefObject<DungeonTickPayload | null>;
  encounterPull: DungeonEncounterPull | null;
  error: string | null;
  onDismissError: () => void;
  onMoveInput: (payload: {
    vx: number;
    vy: number;
    sneaking?: boolean;
    targetX?: number;
    targetY?: number;
  }) => void;
  onToggleSneak: () => void;
  onInteract: () => void;
  onDash?: () => void;
  onDistract?: () => void;
  onClosePoi: () => void;
  onLeaveRoom: () => void;
  onReturnLobby: () => void;
  onSaveAndExitSolo?: () => void;
  onSendEmote?: (emoteId: string, text: string) => void;
  latestEmote?: ChampionEmoteBroadcast | null;
  onCampfireAction: (
    action: 'rest' | 'upgrade' | 'socket_rune' | 'take_consumable' | 'swap_row' | 'reincarnation_stone',
    targetCardId?: string,
    runeId?: ChampionRuneId
  ) => void;
  onMerchantBuy: (offerId: string, targetCardId?: string) => void;
  onBuyEquipment: (equipmentId: string, autoEquip?: boolean) => void;
  onEquipGear: (equipmentId: string, bagIndex?: number) => void;
  onUnequipGear: (slotIndex: number) => void;
  onSellGear: (source: 'equipped' | 'bag', index: number) => void;
  onSellItem?: (itemId: ChampionItemId) => void;
  onSellRune?: (runeId: ChampionRuneId, runeIndex: number) => void;
  onShareGear?: (targetSeatId: string, bagIndex: number) => void;
  onRuneForgeApply: (runeId: ChampionRuneId, targetCardId: string) => void;
  onRuneForgeUnsocket?: (targetCardId: string, runeIndex: number) => void;
  onRuneForgeFuseOnCard?: (targetCardId: string, runeId: ChampionRuneId) => void;
  onEventChoice: (choiceId: string) => void;
  onShareGold: (targetSeatId: string, amount: number) => void;
  onShareItem: (targetSeatId: string, itemId: ChampionItemId) => void;
  onUseInventoryItem: (itemId: ChampionItemId) => void;
  onSocketInventoryRune: (runeId: ChampionRuneId, targetCardId: string, runeIndex?: number) => void;
  onFuseRunes: (runeId: ChampionRuneId) => void;
  onCombineRunes?: (runeIndices: number[]) => void;
  onClaimRewardCard: (cardId: string) => void;
  onClaimRewardRune: (runeId: ChampionRuneId, targetCardId?: string) => void;
  onClaimRewardPassive: (passiveId: string) => void;
  onClaimRewardGear: (equipmentId: string) => void;
  onProceedToPaths: () => void;
  onChoosePath: (choiceId: string) => void;
  onToggleNodeReady: () => void;
}

export function DungeonExploreStage({
  roomState,
  pixelSprites,
  pingMs = null,
  latestTickRef,
  encounterPull,
  error,
  onDismissError,
  onMoveInput,
  onToggleSneak,
  onInteract,
  onDash,
  onDistract,
  onClosePoi,
  onLeaveRoom,
  onReturnLobby,
  onSaveAndExitSolo,
  onSendEmote,
  latestEmote,
  onCampfireAction,
  onMerchantBuy,
  onBuyEquipment,
  onEquipGear,
  onUnequipGear,
  onSellGear,
  onSellItem,
  onSellRune,
  onShareGear,
  onRuneForgeApply,
  onRuneForgeUnsocket,
  onRuneForgeFuseOnCard,
  onEventChoice,
  onShareGold,
  onShareItem,
  onUseInventoryItem,
  onSocketInventoryRune,
  onFuseRunes,
  onCombineRunes,
  onClaimRewardCard,
  onClaimRewardRune,
  onClaimRewardPassive,
  onClaimRewardGear,
  onProceedToPaths,
  onChoosePath,
  onToggleNodeReady,
}: DungeonExploreStageProps) {
  const floor = roomState.dungeon;
  const [inventoryOpen, setInventoryOpen] = useState(false);
  const [inventoryTab, setInventoryTab] = useState<'gear' | 'runes' | 'deck'>('gear');
  const joystickVecRef = useRef<{ vx: number; vy: number }>({ vx: 0, vy: 0 });
  const revealedSetRef = useRef<Uint8Array>(new Uint8Array(0));
  const lastFloorKeyRef = useRef<string>('');

  // Calm/mysterious BGM while exploring the dungeon
  useEffect(() => {
    sfx.setBgmContext('council');
  }, [floor?.floorNumber]);

  // Sync revealed fog-of-war buffer when floor initializes or updates
  useEffect(() => {
    if (!floor) return;
    const key = `${floor.floorNumber}_${floor.seed}`;
    const total = floor.width * floor.height;
    if (lastFloorKeyRef.current !== key || revealedSetRef.current.length !== total) {
      const buf = new Uint8Array(total);
      for (let i = 0; i < total && i < floor.revealed.length; i++) {
        if (floor.revealed.charCodeAt(i) === 49) buf[i] = 1; // '1'
      }
      revealedSetRef.current = buf;
      lastFloorKeyRef.current = key;
    } else {
      const buf = revealedSetRef.current;
      for (let i = 0; i < total && i < floor.revealed.length; i++) {
        if (floor.revealed.charCodeAt(i) === 49) buf[i] = 1;
      }
    }
  }, [floor]);

  // Apply incremental newlyRevealed indices from latestTickRef every frame via lightweight interval
  useEffect(() => {
    const id = window.setInterval(() => {
      const tick = latestTickRef.current;
      if (!tick?.newlyRevealed || !floor || tick.floorNumber !== floor.floorNumber) return;
      const buf = revealedSetRef.current;
      for (const idx of tick.newlyRevealed) {
        if (idx >= 0 && idx < buf.length) buf[idx] = 1;
      }
      tick.newlyRevealed = undefined;
    }, 60);
    return () => window.clearInterval(id);
  }, [floor, latestTickRef]);

  if (!floor) return null;

  const me = roomState.players[roomState.viewerSeatId];
  const mergedSprites =
    roomState.pixelSprites && roomState.pixelSprites.length > 0
      ? roomState.pixelSprites
      : pixelSprites;

  return (
    <div className="relative w-screen h-[100dvh] overflow-hidden bg-[#070607] select-none touch-none">
      <DungeonCanvasStage
        roomState={roomState}
        floor={floor}
        pixelSprites={mergedSprites}
        latestTickRef={latestTickRef}
        revealedSetRef={revealedSetRef}
        encounterPull={encounterPull}
        onMoveInput={onMoveInput}
        onToggleSneak={onToggleSneak}
        onInteract={onInteract}
        onDash={onDash}
        onDistract={onDistract}
        joystickVecRef={joystickVecRef}
      />

      <DungeonHudOverlay
        roomState={roomState}
        floor={floor}
        pingMs={pingMs}
        latestTickRef={latestTickRef}
        revealedSetRef={revealedSetRef}
        encounterPull={encounterPull}
        joystickVecRef={joystickVecRef}
        onToggleSneak={onToggleSneak}
        onInteract={onInteract}
        onDash={onDash}
        onDistract={onDistract}
        onClosePoi={onClosePoi}
        onOpenInventory={(tab = 'gear') => {
          setInventoryTab(tab);
          setInventoryOpen(true);
        }}
        onLeaveRoom={onLeaveRoom}
        onReturnLobby={onReturnLobby}
        onSaveAndExitSolo={onSaveAndExitSolo}
        onSendEmote={onSendEmote}
        latestEmote={latestEmote}
        onCampfireAction={onCampfireAction}
        onMerchantBuy={onMerchantBuy}
        onBuyEquipment={onBuyEquipment}
        onUnequipGear={onUnequipGear}
        onSellGear={onSellGear}
        onSellItem={onSellItem}
        onSellRune={onSellRune}
        onRuneForgeApply={onRuneForgeApply}
        onRuneForgeUnsocket={onRuneForgeUnsocket}
        onRuneForgeFuseOnCard={onRuneForgeFuseOnCard}
        onEventChoice={onEventChoice}
        onShareGold={onShareGold}
        onClaimRewardCard={onClaimRewardCard}
        onClaimRewardRune={onClaimRewardRune}
        onClaimRewardPassive={onClaimRewardPassive}
        onClaimRewardGear={onClaimRewardGear}
        onProceedToPaths={onProceedToPaths}
        onChoosePath={onChoosePath}
        onToggleNodeReady={onToggleNodeReady}
      />

      {error && (
        <button
          type="button"
          onClick={onDismissError}
          className="fixed top-12 left-1/2 -translate-x-1/2 z-50 px-3 py-1.5 rounded-sm border border-[#F43F5E] bg-[#2D1014]/95 text-[11px] font-display text-[#FECACA] shadow-xl cursor-pointer"
        >
          {error}
        </button>
      )}

      {inventoryOpen && me && (
        <ExpeditionInventoryModal
          state={roomState}
          me={me}
          initialTab={inventoryTab}
          lockedTab={inventoryTab}
          onClose={() => setInventoryOpen(false)}
          onUseItem={onUseInventoryItem}
          onSocketInventoryRune={onSocketInventoryRune}
          onFuseRunes={onFuseRunes}
          onCombineRunes={onCombineRunes}
          onEquipGear={onEquipGear}
          onUnequipGear={onUnequipGear}
          onSellGear={onSellGear}
          onSellItem={onSellItem}
          onSellRune={onSellRune}
          onShareGear={onShareGear}
          onUnsocketRune={onRuneForgeUnsocket}
        />
      )}
    </div>
  );
}
