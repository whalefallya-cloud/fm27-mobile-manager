import React, { useId, useState } from 'react';
import { Trophy } from 'lucide-react';
import type { Club } from '../types/game';
import { displayClubName, useLang, useNameMode } from '../i18n';
import { fictionalClubName } from '../utils/fictionalNames';
import { assetUrl } from '../utils/assetUrl';

interface ClubBadgeProps {
  club: Pick<
    Club,
    'shortName' | 'primaryColor' | 'secondaryColor' | 'crestStyle' | 'crestPattern' | 'reputation'
  > & { id?: string };
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
}

export const ClubBadge: React.FC<ClubBadgeProps> = ({ club, size = 'md' }) => {
  const lang = useLang();
  const nameMode = useNameMode();
  const fictional = nameMode === 'fictional';
  const uid = useId().replace(/:/g, '');
  const [imgFailed, setImgFailed] = useState(false);
  const dims =
    size === 'xs'
      ? 'w-6 h-6'
      : size === 'sm'
        ? 'w-8 h-8'
        : size === 'md'
          ? 'w-11 h-11'
          : size === 'lg'
            ? 'w-14 h-14'
            : 'w-20 h-20';

  if (club.id && !imgFailed && !fictional) {
    return (
      <img
        src={assetUrl(`/assets/badges/${club.id}.png`)}
        alt={displayClubName({ id: club.id, name: club.shortName, shortName: club.shortName }, true, lang)}
        onError={() => setImgFailed(true)}
        className={`${dims} shrink-0 object-contain drop-shadow-md select-none`}
        loading="lazy"
      />
    );
  }

  const clipId = `crest_clip_${uid}`;
  const shapePath =
    club.crestStyle === 'circle'
      ? 'M 50 6 A 44 44 0 1 1 49.9 6 Z'
      : club.crestStyle === 'diamond'
        ? 'M 50 4 L 94 50 L 50 96 L 6 50 Z'
        : club.crestStyle === 'banner'
          ? 'M 14 8 H 86 V 62 L 50 94 L 14 62 Z'
          : 'M 14 8 H 86 V 48 C 86 73 68 88 50 94 C 32 88 14 73 14 48 Z';

  const stars = club.reputation >= 90 ? 3 : club.reputation >= 84 ? 2 : club.reputation >= 78 ? 1 : 0;

  return (
    <svg
      viewBox="0 0 100 100"
      className={`${dims} shrink-0 drop-shadow-md select-none`}
      aria-label={club.shortName}
    >
      <defs>
        <clipPath id={clipId}>
          <path d={shapePath} />
        </clipPath>
      </defs>

      <g clipPath={`url(#${clipId})`}>
        <rect x="0" y="0" width="100" height="100" fill={club.primaryColor} />

        {club.crestPattern === 'stripes' && (
          <g fill={club.secondaryColor} opacity="0.88">
            <rect x="18" y="0" width="14" height="100" />
            <rect x="44" y="0" width="14" height="100" />
            <rect x="70" y="0" width="14" height="100" />
          </g>
        )}

        {club.crestPattern === 'halves' && (
          <rect x="50" y="0" width="50" height="100" fill={club.secondaryColor} opacity="0.88" />
        )}

        {club.crestPattern === 'sash' && (
          <polygon points="0,78 78,0 100,0 100,22 22,100 0,100" fill={club.secondaryColor} opacity="0.88" />
        )}

        {club.crestPattern === 'hoops' && (
          <g fill={club.secondaryColor} opacity="0.88">
            <rect x="0" y="20" width="100" height="14" />
            <rect x="0" y="48" width="100" height="14" />
            <rect x="0" y="76" width="100" height="14" />
          </g>
        )}

        {/* Glossy overlay */}
        <path
          d="M 0 0 L 100 0 L 100 45 Q 50 62 0 42 Z"
          fill="rgba(255,255,255,0.16)"
        />

        {/* Center ribbon band for readability */}
        <rect x="6" y="36" width="88" height="28" rx="4" fill="rgba(10,15,30,0.72)" />
      </g>

      {/* Outer metallic border */}
      <path
        d={shapePath}
        fill="none"
        stroke={club.secondaryColor === '#ffffff' ? '#e2e8f0' : club.secondaryColor}
        strokeWidth="4.5"
      />

      {/* Reputation Stars at top */}
      {stars > 0 && size !== 'xs' && (
        <g fill="#fbbf24">
          {Array.from({ length: stars }).map((_, i) => {
            const cx = 50 + (i - (stars - 1) / 2) * 14;
            return <circle key={i} cx={cx} cy="21" r="3.2" />;
          })}
        </g>
      )}

      {/* Club short label */}
      <text
        x="50"
        y="53"
        textAnchor="middle"
        dominantBaseline="middle"
        fontSize={club.shortName.length >= 4 ? '18' : club.shortName.length === 3 ? '21' : '25'}
        fontWeight="900"
        fill="#ffffff"
      >
        {fictional
          ? lang === 'en'
            ? fictionalClubName(club.id || club.shortName).shortEn
            : fictionalClubName(club.id || club.shortName).shortZh
          : club.shortName.slice(0, 4)}
      </text>
    </svg>
  );
};

interface LeagueBadgeProps {
  leagueId?: string;
  name?: string;
  size?: 'xs' | 'sm' | 'md';
}

const KNOWN_LEAGUE_BADGE_IDS = new Set([
  'premier_league',
  'championship',
  'la_liga',
  'segunda',
  'serie_a',
  'serie_b',
  'bundesliga',
  'bundesliga_2',
  'ligue_1',
  'ligue_2',
  'eredivisie',
  'eerste_divisie',
  'primeira_liga',
  'liga_portugal_2',
  'super_lig',
  'pro_league',
  'scottish_prem',
  'austrian_bl',
  'swiss_super',
  'saudi_pro_league',
  'ucl',
  'uel',
  'uecl'
]);

export const LeagueBadge: React.FC<LeagueBadgeProps> = ({ leagueId, name, size = 'xs' }) => {
  const nameMode = useNameMode();
  const [failed, setFailed] = useState(false);
  const dims = size === 'xs' ? 'w-5 h-5' : size === 'sm' ? 'w-6 h-6' : 'w-8 h-8';

  if (leagueId && KNOWN_LEAGUE_BADGE_IDS.has(leagueId) && !failed && nameMode !== 'fictional') {
    return (
      <span
        className={`${dims} shrink-0 rounded-md bg-white/95 border border-slate-300/60 p-0.5 inline-flex items-center justify-center shadow-sm overflow-hidden`}
      >
        <img
          src={assetUrl(`/assets/badges/leagues/${leagueId}.png`)}
          alt={name ?? leagueId}
          onError={() => setFailed(true)}
          className="w-full h-full object-contain select-none"
          loading="lazy"
        />
      </span>
    );
  }

  return <Trophy className={`${dims} shrink-0 text-amber-400 p-0.5`} />;
};
