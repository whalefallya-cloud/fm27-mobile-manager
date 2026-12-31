import React, { useEffect, useState } from 'react';
import type { PlayerAvatarConfig } from '../types/game';
import { getFacepackUrl, useFacepackVersion } from '../utils/facepackStore';

interface PlayerAvatarProps {
  avatar: PlayerAvatarConfig;
  primaryColor?: string;
  secondaryColor?: string;
  size?: 'sm' | 'md' | 'lg';
  playerKey?: string;
  playerId?: string;
}

export const PlayerAvatar: React.FC<PlayerAvatarProps> = ({
  avatar,
  primaryColor = '#10b981',
  secondaryColor = '#ffffff',
  size = 'md',
  playerKey,
  playerId
}) => {
  const fpVersion = useFacepackVersion();
  const [imgFailed, setImgFailed] = useState(false);

  const faceUrl = playerKey || playerId ? getFacepackUrl(playerKey, playerId) : null;

  useEffect(() => {
    setImgFailed(false);
  }, [faceUrl, fpVersion]);

  const dims =
    size === 'sm' ? 'w-9 h-9' : size === 'lg' ? 'w-16 h-16' : 'w-12 h-12';

  if (faceUrl && !imgFailed) {
    return (
      <span
        className={`${dims} rounded-full shrink-0 bg-slate-800 border border-slate-600/80 shadow-md overflow-hidden inline-flex items-center justify-center`}
        aria-hidden="true"
      >
        <img
          src={faceUrl}
          alt=""
          loading="eager"
          decoding="sync"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover object-center"
        />
      </span>
    );
  }

  return (
    <svg
      viewBox="0 0 100 100"
      className={`${dims} rounded-full shrink-0 bg-slate-800 border border-slate-600/80 shadow-md overflow-hidden`}
      aria-hidden="true"
    >
      {/* Background radial halo */}
      <defs>
        <radialGradient id="avBg" cx="50%" cy="35%" r="65%">
          <stop offset="0%" stopColor="#334155" />
          <stop offset="100%" stopColor="#0f172a" />
        </radialGradient>
      </defs>
      <rect width="100" height="100" fill="url(#avBg)" />

      {/* Jersey Shoulders */}
      <path d="M 14 100 C 16 76 32 70 50 70 C 68 70 84 76 86 100 Z" fill={primaryColor} />
      {/* Jersey Collar */}
      <path d="M 38 71 L 50 82 L 62 71" fill="none" stroke={secondaryColor} strokeWidth="4" />

      {/* Neck */}
      <rect x="41" y="58" width="18" height="16" rx="6" fill={avatar.skinTone} />

      {/* Ears */}
      <circle cx="27" cy="46" r="5.5" fill={avatar.skinTone} />
      <circle cx="73" cy="46" r="5.5" fill={avatar.skinTone} />

      {/* Head */}
      <ellipse cx="50" cy="44" rx="22" ry="25" fill={avatar.skinTone} />

      {/* Hair Styles */}
      {avatar.hairStyle === 0 && (
        <path d="M 28 38 C 28 16 72 16 72 38 C 65 26 35 26 28 38 Z" fill={avatar.hairColor} />
      )}
      {avatar.hairStyle === 1 && (
        <path d="M 27 40 C 26 14 74 14 73 40 C 70 28 60 22 50 24 C 40 22 30 28 27 40 Z" fill={avatar.hairColor} />
      )}
      {avatar.hairStyle === 2 && (
        <path d="M 28 35 Q 50 10 72 35 Q 60 24 34 29 Z" fill={avatar.hairColor} />
      )}
      {avatar.hairStyle === 3 && (
        <path d="M 26 42 C 22 14 78 14 74 42 C 68 23 32 23 26 42 Z" fill={avatar.hairColor} />
      )}
      {avatar.hairStyle === 4 && (
        <ellipse cx="50" cy="24" rx="20" ry="11" fill={avatar.hairColor} />
      )}
      {avatar.hairStyle === 5 && (
        <path d="M 32 24 L 40 16 L 50 22 L 60 16 L 68 24 L 72 36 C 60 26 40 26 28 36 Z" fill={avatar.hairColor} />
      )}
      {/* hairStyle === 6: shaved/bald clean look */}

      {/* Eyebrows */}
      <path d="M 35 37 Q 40 34 45 37" stroke={avatar.hairColor} strokeWidth="2.2" fill="none" strokeLinecap="round" />
      <path d="M 55 37 Q 60 34 65 37" stroke={avatar.hairColor} strokeWidth="2.2" fill="none" strokeLinecap="round" />

      {/* Eyes */}
      <circle cx="40" cy="43" r="2.6" fill="#0f172a" />
      <circle cx="60" cy="43" r="2.6" fill="#0f172a" />
      <circle cx="40.8" cy="42.2" r="0.8" fill="#ffffff" />
      <circle cx="60.8" cy="42.2" r="0.8" fill="#ffffff" />

      {/* Nose & Mouth */}
      <path d="M 50 44 L 48.5 51 L 51.5 51" stroke="rgba(0,0,0,0.22)" strokeWidth="1.4" fill="none" />
      <path d="M 43 56 Q 50 60 57 56" stroke="#8c4a43" strokeWidth="2" fill="none" strokeLinecap="round" />

      {/* Facial Hair */}
      {avatar.beardStyle === 1 && (
        <path d="M 33 54 Q 50 70 67 54 Q 50 64 33 54 Z" fill={avatar.hairColor} opacity="0.65" />
      )}
      {avatar.beardStyle === 2 && (
        <path d="M 43 60 Q 50 66 57 60 L 54 67 Q 50 69 46 67 Z" fill={avatar.hairColor} opacity="0.75" />
      )}
    </svg>
  );
};
