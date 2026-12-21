import React from 'react';
import {
  CHAMPION_STATUS_DESCRIPTIONS,
  resolveCardDamageType,
  type ChampionRole,
  type ChampionSkillCard,
} from '@aetherboard/shared';

function formatVarTerm(expr: string): { text: string; color: string }[] {
  const parts: { text: string; color: string }[] = [];
  const cleaned = expr.trim();

  // Detect (MAX_HP - HP) * k
  const missingMatch = cleaned.match(/\(\s*MAX_HP\s*-\s*HP\s*\)\s*\*\s*([\d.]+)/);
  if (missingMatch) {
    const pct = Math.round(Number(missingMatch[1]) * 100);
    parts.push({ text: `(+${pct}% HP yang Hilang)`, color: '#4ADE80' });
  }

  const atkMatch = cleaned.match(/\bATK\b\s*\*\s*([\d.]+)/);
  if (atkMatch) {
    parts.push({ text: `(+${atkMatch[1]} Total Physical Attack)`, color: '#FDBA74' });
  } else if (/\bATK\b/.test(cleaned)) {
    parts.push({ text: '(+1.0 Total Physical Attack)', color: '#FDBA74' });
  }

  const magMatch = cleaned.match(/\bMAG\b\s*\*\s*([\d.]+)/);
  if (magMatch) {
    parts.push({ text: `(+${magMatch[1]} Total Magic Power)`, color: '#60A5FA' });
  } else if (/\bMAG\b/.test(cleaned)) {
    parts.push({ text: '(+1.0 Total Magic Power)', color: '#60A5FA' });
  }

  const armMatch = cleaned.match(/\bARM(?:OR)?\b\s*\*\s*([\d.]+)/);
  if (armMatch) {
    parts.push({ text: `(+${armMatch[1]} Armor)`, color: '#93C5FD' });
  } else if (/\bARM(?:OR)?\b/.test(cleaned)) {
    parts.push({ text: '(+1.0 Armor)', color: '#93C5FD' });
  }

  const maxHpMatch = cleaned.match(/(?<!-\s*)\bMAX_HP\b\s*\*\s*([\d.]+)/);
  if (maxHpMatch) {
    const pct = Math.round(Number(maxHpMatch[1]) * 100);
    parts.push({ text: `(+${pct}% Max HP)`, color: '#4ADE80' });
  }

  const pwrMatch = cleaned.match(/\bPWR\b\s*\*\s*([\d.]+)/);
  if (pwrMatch) {
    parts.push({ text: `(+${pwrMatch[1]} Power Kartu)`, color: '#FDE047' });
  }

  const diceMatch = cleaned.match(/(\d+d\d+)\s*\*\s*([\d.]+)/);
  if (diceMatch) {
    parts.push({ text: `(+${diceMatch[1]} × ${diceMatch[2]} Bonus)`, color: '#E5E7EB' });
  }

  const flatMatch = cleaned.match(/(?:^|\+\s*)(\d{2,5})(?!\s*\*|\s*d\d)/);
  if (flatMatch) {
    parts.push({ text: `${Number(flatMatch[1]).toLocaleString('id-ID')}`, color: '#FFFDF7' });
  }

  if (parts.length === 0 && cleaned) {
    parts.push({ text: `(${cleaned})`, color: '#F4D98B' });
  }

  return parts;
}

function describeTarget(target: ChampionSkillCard['target']): string {
  switch (target) {
    case 'single_enemy':
      return 'ke 1 musuh target';
    case 'front_enemy':
      return 'ke musuh di Baris Depan';
    case 'enemy_front_row':
      return 'ke seluruh musuh di Baris Depan';
    case 'enemy_back_row':
      return 'ke seluruh musuh di Baris Belakang';
    case 'enemy_chosen_row':
      return 'ke seluruh musuh pada 1 baris pilihan (Depan atau Belakang)';
    case 'all_enemies':
      return 'ke seluruh musuh yang masih hidup';
    case 'self':
      return 'untuk diri sendiri';
    case 'single_ally':
      return 'untuk 1 rekan tim pilihan';
    case 'all_allies':
      return 'untuk seluruh rekan tim';
    default:
      return '';
  }
}

export const SkillDescriptionRich: React.FC<{
  card: ChampionSkillCard;
  role?: ChampionRole;
  className?: string;
}> = ({ card, role = 'fighter', className = 'text-[11px] leading-relaxed text-[#EFE6D5]/90' }) => {
  const hasDamage = Boolean(card.damageFormula?.trim() || card.magicDamageFormula?.trim());
  const dmgType = hasDamage ? resolveCardDamageType(card, role) : null;
  const targetText = describeTarget(card.target);

  const dmgTypeMeta =
    dmgType === 'true'
      ? { label: 'True Damage', color: '#FDE047' }
      : dmgType === 'magic'
        ? { label: 'Magic Damage', color: '#C084FC' }
        : { label: 'Physical Damage', color: '#EF4444' };

  const dmgTerms = card.damageFormula ? formatVarTerm(card.damageFormula) : [];
  const magTerms = card.magicDamageFormula ? formatVarTerm(card.magicDamageFormula) : [];
  const blkTerms = card.blockFormula ? formatVarTerm(card.blockFormula) : [];
  const healTerms = card.healFormula ? formatVarTerm(card.healFormula) : [];

  const statusMeta = card.applyStatus ? CHAMPION_STATUS_DESCRIPTIONS[card.applyStatus] : null;

  return (
    <div className={className}>
      {hasDamage && (
        <span>
          Memberikan{' '}
          {dmgTerms.map((t, i) => (
            <React.Fragment key={`d_${i}`}>
              <span className="font-semibold" style={{ color: t.color }}>
                {t.text}
              </span>{' '}
            </React.Fragment>
          ))}
          {magTerms.length > 0 && (
            <>
              {card.convertMagicToPhysical ? 'ditambah ' : 'serta '}
              {magTerms.map((t, i) => (
                <React.Fragment key={`m_${i}`}>
                  <span className="font-semibold" style={{ color: t.color }}>
                    {t.text}
                  </span>{' '}
                </React.Fragment>
              ))}
            </>
          )}
          <span className="font-bold" style={{ color: dmgTypeMeta.color }}>
            {dmgTypeMeta.label}
          </span>{' '}
          {targetText}.
          {card.convertMagicToPhysical && (
            <>
              {' '}
              <span className="text-[#FDBA74]">
                (Seluruh Magic Damage dikonversi menjadi Physical Damage)
              </span>
              .
            </>
          )}
          {card.pierceFrontRow && (
            <>
              {' '}
              <span className="text-[#93C5FD]">Dapat menembus Garda Depan</span>.
            </>
          )}{' '}
        </span>
      )}

      {blkTerms.length > 0 && (
        <span>
          Memperoleh{' '}
          {blkTerms.map((t, i) => (
            <React.Fragment key={`b_${i}`}>
              <span className="font-semibold" style={{ color: t.color }}>
                {t.text}
              </span>{' '}
            </React.Fragment>
          ))}
          <span className="font-bold text-[#38BDF8]">Shield / Block</span>{' '}
          {hasDamage ? '' : targetText}.{' '}
        </span>
      )}

      {healTerms.length > 0 && (
        <span>
          Memulihkan{' '}
          {healTerms.map((t, i) => (
            <React.Fragment key={`h_${i}`}>
              <span className="font-semibold" style={{ color: t.color }}>
                {t.text}
              </span>{' '}
            </React.Fragment>
          ))}
          <span className="font-bold text-[#4ADE80]">HP</span>{' '}
          {hasDamage || blkTerms.length > 0 ? '' : targetText}.{' '}
        </span>
      )}

      {statusMeta && (
        <span>
          Menerapkan efek{' '}
          <span className="font-semibold text-[#A78BFA]">
            {statusMeta.label} ({card.statusDuration ?? 1} giliran)
          </span>
          .{' '}
        </span>
      )}

      {(card.drawCards ?? 0) > 0 && (
        <span>
          Menarik <span className="font-semibold text-[#34D399]">+{card.drawCards} kartu</span>.{' '}
        </span>
      )}
      {(card.gainEnergy ?? 0) > 0 && (
        <span>
          Memulihkan <span className="font-semibold text-[#FDE047]">+{card.gainEnergy} Energy</span>.{' '}
        </span>
      )}
      {(card.gainEssence ?? 0) > 0 && (
        <span>
          Menambah <span className="font-semibold text-[#34D399]">+{card.gainEssence} Earth Essence</span>.{' '}
        </span>
      )}
      {card.isXCost && (
        <span className="text-[#FDE047]">
          (X-Cost: menghabiskan seluruh sisa sumber daya untuk melipatgandakan efek).{' '}
        </span>
      )}
      {card.burnAfterPlay && (
        <span className="text-[#FDA4AF]">(Terbakar setelah dimainkan).</span>
      )}
    </div>
  );
};
