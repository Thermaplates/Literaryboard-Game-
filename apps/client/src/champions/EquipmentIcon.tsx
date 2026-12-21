import React from 'react';
import type { ChampionEquipmentItem } from '@aetherboard/shared';

type IconShape =
  | 'sword'
  | 'axe'
  | 'bow'
  | 'dagger'
  | 'spear'
  | 'hammer'
  | 'scythe'
  | 'staff'
  | 'tome'
  | 'orb'
  | 'chalice'
  | 'crown'
  | 'armor'
  | 'shield'
  | 'boots'
  | 'cloak'
  | 'gauntlets'
  | 'ring';

function inferEquipmentShape(item: ChampionEquipmentItem): IconShape {
  const n = item.name.toLowerCase();
  if (/bow|crossbow|ballista|repeater/.test(n)) return 'bow';
  if (/dagger|dirk|stiletto|katar|kunai|shiv|fang/.test(n)) return 'dagger';
  if (/axe|greataxe|hatchet|cleaver|waraxe|halberd/.test(n)) return 'axe';
  if (/spear|pike|lance|harpoon/.test(n)) return 'spear';
  if (/hammer|maul|mace|greatclub/.test(n)) return 'hammer';
  if (/scythe|reaper|harvester/.test(n)) return 'scythe';
  if (/tome|book|grimoire|codex|scroll/.test(n)) return 'tome';
  if (/chalice|goblet|mirror/.test(n)) return 'chalice';
  if (/crown|halo|tiara|helm/.test(n)) return 'crown';
  if (/orb|crystal|singularity|eye|gem|stone/.test(n)) return 'orb';
  if (/staff|wand|rod|scepter/.test(n)) return 'staff';
  if (/shield|aegis|buckler|bastion|bulwark/.test(n)) return 'shield';
  if (/boots|greaves|treads|shoes/.test(n)) return 'boots';
  if (/cloak|mantle|cape|shroud|veil/.test(n)) return 'cloak';
  if (/gauntlet|gloves|wristguard|knuckles|claws/.test(n)) return 'gauntlets';
  if (/ring|band|signet|amulet|pendant|charm/.test(n)) return 'ring';
  if (/armor|plate|mail|carapace|vest|cuirass|monolith|dawnplate|warplate/.test(n))
    return 'armor';
  if (item.category === 'magic') return 'staff';
  if (item.category === 'defense') return 'armor';
  return 'sword';
}

function getCategoryPalette(item: ChampionEquipmentItem): {
  bg1: string;
  bg2: string;
  accent: string;
  metal: string;
} {
  if (item.category === 'attack') {
    return {
      bg1: '#2D1114',
      bg2: '#14090B',
      accent: item.tier === 'legendary' ? '#FACC15' : '#F87171',
      metal: '#E5E7EB',
    };
  }
  if (item.category === 'magic') {
    return {
      bg1: '#141B36',
      bg2: '#0B0E1D',
      accent: item.tier === 'legendary' ? '#FACC15' : '#60A5FA',
      metal: '#C4B5FD',
    };
  }
  return {
    bg1: '#11271C',
    bg2: '#0A150F',
    accent: item.tier === 'legendary' ? '#FACC15' : '#4ADE80',
    metal: '#D1D5DB',
  };
}

export const EquipmentIcon: React.FC<{
  item: ChampionEquipmentItem;
  className?: string;
}> = ({ item, className = 'w-10 h-10' }) => {
  if (item.iconUrl) {
    return (
      <img
        src={item.iconUrl}
        alt={item.name}
        className={`${className} object-cover`}
        style={{ imageRendering: 'pixelated' }}
      />
    );
  }
  const shape = inferEquipmentShape(item);
  const pal = getCategoryPalette(item);
  const uid = item.id.replace(/[^a-zA-Z0-9]/g, '');

  return (
    <svg
      viewBox="0 0 64 64"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <radialGradient id={`bg_${uid}`} cx="50%" cy="35%" r="70%">
          <stop offset="0%" stopColor={pal.bg1} />
          <stop offset="100%" stopColor={pal.bg2} />
        </radialGradient>
        <linearGradient id={`blade_${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="55%" stopColor={pal.metal} />
          <stop offset="100%" stopColor={pal.accent} />
        </linearGradient>
      </defs>

      <rect width="64" height="64" rx="6" fill={`url(#bg_${uid})`} />
      <circle cx="32" cy="32" r="22" fill={pal.accent} opacity="0.12" />

      {shape === 'sword' && (
        <g stroke="#0D0A0B" strokeWidth="1.5" strokeLinejoin="round">
          <path d="M49 11 L53 15 L29 39 L25 35 Z" fill={`url(#blade_${uid})`} />
          <path d="M21 31 L33 43 L30 46 L18 34 Z" fill={pal.accent} />
          <path d="M19 41 L23 45 L14 54 L10 50 Z" fill="#8B5E34" />
          <circle cx="12" cy="52" r="3" fill={pal.accent} />
        </g>
      )}

      {shape === 'dagger' && (
        <g stroke="#0D0A0B" strokeWidth="1.5" strokeLinejoin="round">
          <path d="M46 14 L30 38 L26 34 Z" fill={`url(#blade_${uid})`} />
          <path d="M22 32 L32 42 L29 44 L19 34 Z" fill={pal.accent} />
          <path d="M20 39 L25 44 L17 51 L13 47 Z" fill="#6B4423" />
        </g>
      )}

      {shape === 'axe' && (
        <g stroke="#0D0A0B" strokeWidth="1.5" strokeLinejoin="round">
          <path d="M14 50 L44 16 L47 19 L17 53 Z" fill="#7C4D2B" />
          <path d="M36 14 C47 12 54 20 50 32 L40 26 Z" fill={`url(#blade_${uid})`} />
          <path d="M28 22 C20 22 18 30 24 35 L33 27 Z" fill={pal.accent} />
        </g>
      )}

      {shape === 'bow' && (
        <g strokeLinecap="round">
          <path
            d="M20 12 C44 16 48 44 20 52"
            fill="none"
            stroke={pal.accent}
            strokeWidth="4"
          />
          <line x1="20" y1="12" x2="20" y2="52" stroke="#E5E7EB" strokeWidth="1.4" />
          <line x1="16" y1="32" x2="48" y2="32" stroke={pal.metal} strokeWidth="2.5" />
          <polygon points="48,28 55,32 48,36" fill={pal.accent} />
        </g>
      )}

      {shape === 'spear' && (
        <g stroke="#0D0A0B" strokeWidth="1.5">
          <line x1="12" y1="52" x2="42" y2="22" stroke="#8B5E34" strokeWidth="4" />
          <polygon points="53,11 45,27 37,19" fill={`url(#blade_${uid})`} />
          <circle cx="40" cy="24" r="3" fill={pal.accent} />
        </g>
      )}

      {shape === 'hammer' && (
        <g stroke="#0D0A0B" strokeWidth="1.5" strokeLinejoin="round">
          <line x1="14" y1="50" x2="40" y2="24" stroke="#7C4D2B" strokeWidth="4.5" />
          <rect
            x="33"
            y="11"
            width="20"
            height="14"
            rx="2"
            transform="rotate(45 43 18)"
            fill={`url(#blade_${uid})`}
          />
          <circle cx="43" cy="18" r="3.5" fill={pal.accent} />
        </g>
      )}

      {shape === 'scythe' && (
        <g stroke="#0D0A0B" strokeWidth="1.5" strokeLinejoin="round">
          <line x1="15" y1="52" x2="44" y2="16" stroke="#6B4423" strokeWidth="4" />
          <path d="M44 16 C32 10 18 14 13 26 C22 20 33 21 41 26 Z" fill={`url(#blade_${uid})`} />
        </g>
      )}

      {shape === 'staff' && (
        <g stroke="#0D0A0B" strokeWidth="1.5">
          <line x1="16" y1="52" x2="43" y2="21" stroke="#8B5E34" strokeWidth="4" />
          <circle cx="46" cy="18" r="8" fill={pal.accent} />
          <circle cx="46" cy="18" r="4" fill="#FFFFFF" opacity="0.85" />
        </g>
      )}

      {shape === 'tome' && (
        <g stroke="#0D0A0B" strokeWidth="1.5" strokeLinejoin="round">
          <rect x="16" y="13" width="32" height="38" rx="3" fill={pal.bg1} stroke={pal.accent} strokeWidth="2.5" />
          <line x1="22" y1="13" x2="22" y2="51" stroke={pal.accent} strokeWidth="2" />
          <polygon points="35,23 38,30 45,30 39,34 41,41 35,37 29,41 31,34 25,30 32,30" fill={pal.accent} />
        </g>
      )}

      {shape === 'orb' && (
        <g>
          <circle cx="32" cy="30" r="15" fill={pal.accent} stroke="#FFFFFF" strokeWidth="1.5" />
          <circle cx="27" cy="24" r="5" fill="#FFFFFF" opacity="0.65" />
          <path d="M20 48 L44 48 L40 42 L24 42 Z" fill={pal.metal} />
        </g>
      )}

      {shape === 'chalice' && (
        <g stroke="#0D0A0B" strokeWidth="1.5" strokeLinejoin="round">
          <path d="M20 14 L44 14 L40 31 C38 36 26 36 24 31 Z" fill={`url(#blade_${uid})`} />
          <rect x="30" y="34" width="4" height="12" fill={pal.accent} />
          <path d="M22 48 L42 48 L39 44 L25 44 Z" fill={pal.accent} />
        </g>
      )}

      {shape === 'crown' && (
        <g stroke="#0D0A0B" strokeWidth="1.5" strokeLinejoin="round">
          <path d="M13 44 L16 22 L25 32 L32 16 L39 32 L48 22 L51 44 Z" fill={`url(#blade_${uid})`} />
          <rect x="13" y="42" width="38" height="6" rx="2" fill={pal.accent} />
        </g>
      )}

      {shape === 'armor' && (
        <g stroke="#0D0A0B" strokeWidth="1.5" strokeLinejoin="round">
          <path d="M22 14 L42 14 L50 22 L45 30 L42 28 L42 50 L22 50 L22 28 L19 30 L14 22 Z" fill={`url(#blade_${uid})`} />
          <path d="M32 22 L37 30 L32 39 L27 30 Z" fill={pal.accent} />
        </g>
      )}

      {shape === 'shield' && (
        <g stroke="#0D0A0B" strokeWidth="1.5" strokeLinejoin="round">
          <path d="M16 14 L48 14 L46 34 C44 43 32 51 32 51 C32 51 20 43 18 34 Z" fill={`url(#blade_${uid})`} />
          <path d="M22 20 L42 20 L40 33 C39 39 32 45 32 45 C32 45 25 39 24 33 Z" fill={pal.bg1} stroke={pal.accent} strokeWidth="2" />
        </g>
      )}

      {shape === 'boots' && (
        <g stroke="#0D0A0B" strokeWidth="1.5" strokeLinejoin="round">
          <path d="M20 15 L33 15 L33 37 L47 41 L47 49 L18 49 Z" fill={`url(#blade_${uid})`} />
          <rect x="18" y="45" width="29" height="4" fill={pal.accent} />
        </g>
      )}

      {shape === 'cloak' && (
        <g stroke="#0D0A0B" strokeWidth="1.5" strokeLinejoin="round">
          <path d="M24 13 L40 13 L50 49 L32 44 L14 49 Z" fill={pal.accent} />
          <path d="M25 14 Q32 21 39 14" fill="none" stroke="#FFFFFF" strokeWidth="2" />
        </g>
      )}

      {shape === 'gauntlets' && (
        <g stroke="#0D0A0B" strokeWidth="1.5" strokeLinejoin="round">
          <rect x="20" y="16" width="24" height="22" rx="4" fill={`url(#blade_${uid})`} />
          <rect x="22" y="37" width="20" height="12" rx="2" fill={pal.accent} />
        </g>
      )}

      {shape === 'ring' && (
        <g>
          <circle cx="32" cy="34" r="14" fill="none" stroke={pal.metal} strokeWidth="5.5" />
          <polygon points="32,12 39,19 32,26 25,19" fill={pal.accent} stroke="#FFFFFF" strokeWidth="1" />
        </g>
      )}

      {item.tier === 'legendary' && (
        <rect
          x="1.5"
          y="1.5"
          width="61"
          height="61"
          rx="5"
          fill="none"
          stroke="#FACC15"
          strokeWidth="2"
          opacity="0.85"
        />
      )}
    </svg>
  );
};
