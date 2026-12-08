import { Trophy } from 'lucide-react';
import { getPlayerRankProgress, loadPlayerProfile } from '../utils/playerProfile';
import { useUiSettings } from '../contexts/UiSettingsContext';

interface PlayerRankBadgeProps {
  size?: 'xs' | 'sm';
  showLabel?: boolean;
  className?: string;
}

export function PlayerRankBadge({
  size = 'xs',
  showLabel = false,
  className = '',
}: PlayerRankBadgeProps) {
  const profile = loadPlayerProfile();
  const { rank } = getPlayerRankProgress(profile.wins);
  const { rankBadgeUrls } = useUiSettings();
  const badgeUrl = rankBadgeUrls?.[rank.id];
  const iconCls = size === 'sm' ? 'w-5 h-5' : 'w-4 h-4';

  return (
    <span
      className={`inline-flex items-center gap-1 shrink-0 ${className}`}
      title={`Rank ${rank.label} (${profile.wins} Menang)`}
    >
      {badgeUrl ? (
        <img
          src={badgeUrl}
          alt={rank.label}
          className={`${iconCls} object-contain shrink-0 drop-shadow-[0_1px_4px_rgba(0,0,0,0.85)]`}
          draggable={false}
        />
      ) : (
        <Trophy
          className={`${iconCls} shrink-0`}
          style={{ color: rank.color }}
        />
      )}
      {showLabel && (
        <span
          className="text-[10px] font-bold tracking-wide"
          style={{ color: rank.color }}
        >
          {rank.label}
        </span>
      )}
    </span>
  );
}
