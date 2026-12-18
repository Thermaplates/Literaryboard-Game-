import { useCallback, useEffect, useRef, useState } from 'react';
import type { Room } from 'colyseus.js';
import {
  DEFAULT_ASTRA_CATALOG,
  type AstraCampaignMode,
  type AstraCampaignSummary,
  type AstraClientCampaignState,
  type AstraContentCatalog,
  type AstraMapPing,
} from '@aetherboard/shared';
import { AstraCampaignHub } from './AstraCampaignHub';
import { AstraTabletop } from './AstraTabletop';
import {
  connectAstraRoom,
  createAstraCampaign,
  deleteAstraCampaign,
  fetchAstraCatalog,
  getAstraPlayerIdentity,
  joinAstraCampaign,
  listAstraCampaigns,
} from './astraService';

interface AstraAppProps {
  initialPlayerName?: string;
  onBackToHome: () => void;
}

export function AstraApp({ initialPlayerName, onBackToHome }: AstraAppProps) {
  const initialIdentity = getAstraPlayerIdentity(initialPlayerName);
  const [playerId] = useState(initialIdentity.playerId);
  const [playerName, setPlayerName] = useState(initialIdentity.playerName);
  const [campaigns, setCampaigns] = useState<AstraCampaignSummary[]>([]);
  const [catalog, setCatalog] = useState<AstraContentCatalog>(DEFAULT_ASTRA_CATALOG);
  const [activeCampaign, setActiveCampaign] = useState<AstraClientCampaignState | null>(null);
  const [pings, setPings] = useState<AstraMapPing[]>([]);
  const [loading, setLoading] = useState(false);
  const [hubError, setHubError] = useState<string | null>(null);
  const [tableError, setTableError] = useState<string | null>(null);
  const roomRef = useRef<Room | null>(null);

  const refreshCampaigns = useCallback(async () => {
    try {
      const list = await listAstraCampaigns(playerId);
      setCampaigns(list);
    } catch (err) {
      setHubError(err instanceof Error ? err.message : 'Gagal memuat campaign ASTRA.');
    }
  }, [playerId]);

  useEffect(() => {
    void refreshCampaigns();
    void fetchAstraCatalog()
      .then((c) => setCatalog(c))
      .catch(() => {
        // Fallback smoothly to DEFAULT_ASTRA_CATALOG
      });
    return () => {
      if (roomRef.current) {
        void roomRef.current.leave(true);
        roomRef.current = null;
      }
    };
  }, [refreshCampaigns]);

  const handleChangePlayerName = (name: string) => {
    setPlayerName(name);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('aether_player_name', name);
    }
  };

  const enterCampaignRoom = useCallback(
    async (campaignId: string) => {
      setLoading(true);
      setHubError(null);
      setTableError(null);
      try {
        if (roomRef.current) {
          await roomRef.current.leave(true);
          roomRef.current = null;
        }
        const room = await connectAstraRoom(campaignId, playerId, playerName || 'Petualang', {
          onState: (state) => {
            setActiveCampaign(state);
          },
          onError: (msg) => {
            setTableError(msg);
          },
          onPing: (ping) => {
            setPings((prev) => [...prev.slice(-8), ping]);
            setTimeout(() => {
              setPings((prev) => prev.filter((p) => p.id !== ping.id));
            }, 3200);
          },
          onLeave: () => {
            roomRef.current = null;
          },
        });
        roomRef.current = room;
      } catch (err) {
        setHubError(err instanceof Error ? err.message : 'Gagal masuk ke meja campaign ASTRA.');
      } finally {
        setLoading(false);
      }
    },
    [playerId, playerName]
  );

  const handleCreateCampaign = async (input: {
    title: string;
    description: string;
    mode: AstraCampaignMode;
    rulesetPresetId: string;
    useViliaMap: boolean;
  }) => {
    setLoading(true);
    setHubError(null);
    try {
      const created = await createAstraCampaign({
        ownerId: playerId,
        ownerName: playerName || 'Game Master',
        ...input,
      });
      await enterCampaignRoom(created.id);
    } catch (err) {
      setHubError(err instanceof Error ? err.message : 'Gagal membuat campaign.');
      setLoading(false);
    }
  };

  const handleJoinByCode = async (code: string, asSpectator: boolean) => {
    setLoading(true);
    setHubError(null);
    try {
      const joined = await joinAstraCampaign({
        inviteCode: code,
        playerId,
        playerName: playerName || 'Petualang',
        asSpectator,
      });
      await enterCampaignRoom(joined.id);
    } catch (err) {
      setHubError(err instanceof Error ? err.message : 'Gagal bergabung ke campaign.');
      setLoading(false);
    }
  };

  const handleDeleteCampaign = async (campaignId: string) => {
    setHubError(null);
    try {
      await deleteAstraCampaign(campaignId, playerId);
      await refreshCampaigns();
    } catch (err) {
      setHubError(err instanceof Error ? err.message : 'Gagal menghapus campaign.');
    }
  };

  const handleExitToHub = async () => {
    if (roomRef.current) {
      await roomRef.current.leave(true);
      roomRef.current = null;
    }
    setActiveCampaign(null);
    setTableError(null);
    await refreshCampaigns();
  };

  const handleSend = (type: string, payload?: Record<string, unknown>) => {
    setTableError(null);
    if (!roomRef.current) {
      setTableError('Koneksi room ASTRA terputus.');
      return;
    }
    roomRef.current.send(type, payload ?? {});
  };

  if (activeCampaign) {
    return (
      <AstraTabletop
        campaign={activeCampaign}
        catalog={catalog}
        pings={pings}
        actionError={tableError}
        onDismissError={() => setTableError(null)}
        onExitToHub={() => void handleExitToHub()}
        onSend={handleSend}
      />
    );
  }

  return (
    <AstraCampaignHub
      playerName={playerName}
      onChangePlayerName={handleChangePlayerName}
      campaigns={campaigns}
      catalog={catalog}
      loading={loading}
      error={hubError}
      onBackToHome={onBackToHome}
      onEnterCampaign={(id) => void enterCampaignRoom(id)}
      onCreateCampaign={handleCreateCampaign}
      onJoinByCode={handleJoinByCode}
      onDeleteCampaign={handleDeleteCampaign}
    />
  );
}
