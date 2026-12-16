import React from 'react';
import type { AvatarSigil, ChipDef, EquipmentDef, HeroId, Quadrant } from '../shared/types';

const QUAD_PALETTE: Record<
  Quadrant,
  { main: string; light: string; dark: string; glow: string }
> = {
  kinetic: { main: '#f5b342', light: '#fef08a', dark: '#5e3911', glow: '#f59e0b' },
  arcane: { main: '#6ea8fe', light: '#dbeafe', dark: '#1e3a6e', glow: '#3b82f6' },
  reactor: { main: '#4fd1a5', light: '#a7f3d0', dark: '#13473a', glow: '#10b981' },
  bastion: { main: '#e86f58', light: '#fecaca', dark: '#611d17', glow: '#ef4444' },
};

/**
 * Rich multi-layered SVG artwork for each of the 4 playable heroes.
 */
export const HeroPortraitArt: React.FC<{ heroId: HeroId; size?: number }> = ({
  heroId,
  size = 48,
}) => {
  const uid = `hp_${heroId}`;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      className="shrink-0"
      aria-hidden="true"
    >
      <defs>
        <radialGradient id={`${uid}_bg`} cx="50%" cy="42%" r="55%">
          <stop
            offset="0%"
            stopColor={
              heroId === 'lyn'
                ? '#4c3415'
                : heroId === 'viola'
                  ? '#1a325c'
                  : heroId === 'crow'
                    ? '#113c31'
                    : heroId === 'ares'
                      ? '#5a220c'
                      : heroId === 'seraph'
                        ? '#0d3652'
                        : '#521c18'
            }
          />
          <stop offset="100%" stopColor="#0d1018" />
        </radialGradient>
      </defs>
      <rect
        x="2"
        y="2"
        width="60"
        height="60"
        rx="10"
        fill={`url(#${uid}_bg)`}
        stroke={
          heroId === 'lyn'
            ? '#e8a848'
            : heroId === 'viola'
              ? '#6ea8fe'
              : heroId === 'crow'
                ? '#4fd1a5'
                : heroId === 'ares'
                  ? '#f97316'
                  : heroId === 'seraph'
                    ? '#38bdf8'
                    : '#e06c55'
        }
        strokeWidth="2"
      />

      {heroId === 'lyn' && (
        <g>
          {/* Clockwork Crescent Crossbow */}
          <path
            d="M14 26 Q32 8 50 26"
            fill="none"
            stroke="#f5c969"
            strokeWidth="4"
            strokeLinecap="round"
          />
          <line x1="16" y1="26" x2="32" y2="38" stroke="#fef08a" strokeWidth="1.4" opacity="0.8" />
          <line x1="48" y1="26" x2="32" y2="38" stroke="#fef08a" strokeWidth="1.4" opacity="0.8" />
          <rect x="29.5" y="14" width="5" height="36" rx="2" fill="#b47b2b" stroke="#fde68a" strokeWidth="1.2" />
          <polygon points="32,8 37,19 32,16 27,19" fill="#fef08a" />
          <circle cx="32" cy="34" r="6" fill="#18120c" stroke="#f5b342" strokeWidth="2" />
          <circle cx="32" cy="34" r="2.2" fill="#fef08a" />
        </g>
      )}

      {heroId === 'viola' && (
        <g>
          {/* Astral Astrolabe Staff */}
          <ellipse cx="32" cy="25" rx="18" ry="8" fill="none" stroke="#93c5fd" strokeWidth="1.6" transform="rotate(-24 32 25)" />
          <ellipse cx="32" cy="25" rx="18" ry="8" fill="none" stroke="#60a5fa" strokeWidth="1.6" transform="rotate(24 32 25)" />
          <line x1="32" y1="32" x2="32" y2="56" stroke="#c89e52" strokeWidth="3.5" strokeLinecap="round" />
          <polygon points="32,13 40,25 32,37 24,25" fill="#6ea8fe" stroke="#eef6ff" strokeWidth="1.5" />
          <polygon points="32,18 36,25 32,32 28,25" fill="#ffffff" opacity="0.8" />
          <circle cx="15" cy="18" r="2.2" fill="#fde047" />
          <circle cx="49" cy="19" r="2" fill="#dbeafe" />
        </g>
      )}

      {heroId === 'crow' && (
        <g>
          {/* Twin Reactor Shadow Scythes */}
          <circle cx="32" cy="32" r="17" fill="none" stroke="#4fd1a5" strokeWidth="1.5" strokeDasharray="5 4" opacity="0.7" />
          <path
            d="M16 46 L42 16 C49 18 52 26 46 34 C44 27 40 24 36 25"
            fill="#4fd1a5"
            stroke="#d1fae5"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <path
            d="M48 46 L22 16 C15 18 12 26 18 34 C20 27 24 24 28 25"
            fill="#10b981"
            stroke="#a7f3d0"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <circle cx="32" cy="32" r="5" fill="#0d1715" stroke="#6ee7b7" strokeWidth="2" />
          <circle cx="32" cy="32" r="2" fill="#ecfdf5" />
        </g>
      )}

      {heroId === 'balk' && (
        <g>
          {/* Bastion Tower Shield & Forge Hammer */}
          <path
            d="M16 14 L48 14 L48 34 C48 46 32 54 32 54 C32 54 16 46 16 34 Z"
            fill="#7a251c"
            stroke="#f59e0b"
            strokeWidth="2.4"
          />
          <path
            d="M21 19 L43 19 L43 33 C43 42 32 48 32 48 C32 48 21 42 21 33 Z"
            fill="#b83b2c"
            stroke="#fecaca"
            strokeWidth="1.2"
          />
          <rect x="24" y="23" width="16" height="7" rx="1.5" fill="#fde68a" />
          <rect x="30" y="30" width="4" height="14" rx="1" fill="#fde68a" />
        </g>
      )}

      {heroId === 'ares' && (
        <g>
          {/* Blazing Molten Greatsword */}
          <path
            d="M18 44 Q32 10 46 44"
            fill="none"
            stroke="#f97316"
            strokeWidth="2"
            strokeDasharray="4 3"
            opacity="0.7"
          />
          <polygon
            points="32,8 39,22 36,42 28,42 25,22"
            fill="#f97316"
            stroke="#fed7aa"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <polygon points="32,12 35,24 33,38 31,38 29,24" fill="#fef08a" opacity="0.9" />
          <rect x="21" y="40" width="22" height="5" rx="2" fill="#dc2626" stroke="#fde68a" strokeWidth="1.2" />
          <rect x="29.5" y="45" width="5" height="10" rx="1.5" fill="#7c2d12" stroke="#fdba74" strokeWidth="1.2" />
          <circle cx="32" cy="55" r="2.8" fill="#fbbf24" />
        </g>
      )}

      {heroId === 'seraph' && (
        <g>
          {/* Frost-Light Paladin Halberd & Radiant Halo */}
          <circle cx="32" cy="24" r="15" fill="none" stroke="#f5c969" strokeWidth="1.8" strokeDasharray="6 3" opacity="0.85" />
          <path d="M14 26 Q22 14 32 22 Q42 14 50 26" fill="none" stroke="#bae6fd" strokeWidth="2.4" strokeLinecap="round" />
          <line x1="32" y1="16" x2="32" y2="55" stroke="#f5c969" strokeWidth="3.2" strokeLinecap="round" />
          <polygon points="32,8 38,21 32,31 26,21" fill="#38bdf8" stroke="#e0f2fe" strokeWidth="1.5" />
          <polygon points="32,13 35,21 32,26 29,21" fill="#ffffff" opacity="0.9" />
          <rect x="24" y="34" width="16" height="3.5" rx="1.5" fill="#fbbf24" />
        </g>
      )}
    </svg>
  );
};

/**
 * Tactile, tier-scaled SVG weapon/armor artwork for all 40 equipment items.
 * Visually communicates Quadrant (color & silhouette) and Tier (T1 steel, T2 rune glow, T3 mythic crown halo).
 */
export const EquipmentArt: React.FC<{ def: EquipmentDef; size?: number }> = ({
  def,
  size = 46,
}) => {
  const pal = QUAD_PALETTE[def.quadrant];
  const uid = `eq_${def.id}`;
  const isT3 = def.tier === 3;
  const isT2 = def.tier === 2;
  const variant = Number(def.id.slice(1)) % 4;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      className="shrink-0"
      aria-hidden="true"
    >
      <defs>
        <radialGradient id={`${uid}_glow`} cx="50%" cy="46%" r="54%">
          <stop offset="0%" stopColor={pal.main} stopOpacity={isT3 ? 0.55 : isT2 ? 0.36 : 0.22} />
          <stop offset="100%" stopColor="#0c0e16" stopOpacity="1" />
        </radialGradient>
        <linearGradient id={`${uid}_blade`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="42%" stopColor={pal.light} />
          <stop offset="100%" stopColor={pal.main} />
        </linearGradient>
      </defs>

      {/* Frame */}
      <rect
        x="2"
        y="2"
        width="60"
        height="60"
        rx="10"
        fill={`url(#${uid}_glow)`}
        stroke={isT3 ? '#fde047' : isT2 ? pal.main : 'rgba(255,255,255,0.22)'}
        strokeWidth={isT3 ? 2.5 : isT2 ? 2 : 1.5}
      />

      {/* T3 Mythic Sunburst Halo */}
      {isT3 && (
        <g opacity="0.55" stroke="#fde047" strokeWidth="1.2">
          <circle cx="32" cy="32" r="23" fill="none" strokeDasharray="3 4" />
          <line x1="32" y1="6" x2="32" y2="11" />
          <line x1="32" y1="53" x2="32" y2="58" />
          <line x1="6" y1="32" x2="11" y2="32" />
          <line x1="53" y1="32" x2="58" y2="32" />
        </g>
      )}

      {/* T2 Corner Accents */}
      {isT2 && (
        <g fill={pal.light} opacity="0.75">
          <circle cx="9" cy="9" r="1.8" />
          <circle cx="55" cy="9" r="1.8" />
          <circle cx="9" cy="55" r="1.8" />
          <circle cx="55" cy="55" r="1.8" />
        </g>
      )}

      {/* Quadrant Silhouettes */}
      {def.quadrant === 'kinetic' && (
        variant === 1 || variant === 0 ? (
          // Forged Greatsword / Sawblade
          <g>
            <polygon
              points="46,12 52,18 28,44 20,44 20,36"
              fill={`url(#${uid}_blade)`}
              stroke="#1c140a"
              strokeWidth="1.4"
            />
            <line x1="25" y1="39" x2="45" y2="19" stroke="#ffffff" strokeWidth="1.2" opacity="0.8" />
            <rect x="14" y="34" width="16" height="5" rx="1.5" fill="#d4a246" transform="rotate(45 22 36.5)" />
            <line x1="19" y1="45" x2="12" y2="52" stroke="#b47b2b" strokeWidth="4" strokeLinecap="round" />
            <circle cx="12" cy="52" r="3" fill="#fef08a" />
          </g>
        ) : (
          // Railgun / Prism Crossbow
          <g>
            <path d="M16 20 Q32 10 48 20" fill="none" stroke={pal.main} strokeWidth="4" strokeLinecap="round" />
            <rect x="28" y="16" width="8" height="34" rx="2.5" fill={`url(#${uid}_blade)`} stroke="#2a1b08" strokeWidth="1.4" />
            <polygon points="32,7 38,18 26,18" fill="#fef08a" />
            <circle cx="32" cy="34" r="5" fill={pal.dark} stroke="#fef08a" strokeWidth="1.8" />
          </g>
        )
      )}

      {def.quadrant === 'arcane' && (
        variant === 1 || variant === 3 ? (
          // Faceted Astral Crystal / Focus Prism
          <g>
            <polygon
              points="32,9 48,26 42,51 22,51 16,26"
              fill={`url(#${uid}_blade)`}
              stroke="#10254a"
              strokeWidth="1.5"
            />
            <polygon points="32,14 41,27 32,45 23,27" fill="#ffffff" opacity="0.45" />
            <circle cx="32" cy="28" r="4.5" fill="#ffffff" />
            <circle cx="48" cy="14" r="2.2" fill="#fde047" />
          </g>
        ) : (
          // Runed Grimoire / Crown
          <g>
            <rect x="16" y="15" width="32" height="36" rx="4" fill={pal.dark} stroke={pal.light} strokeWidth="2" />
            <line x1="22" y1="15" x2="22" y2="51" stroke={pal.main} strokeWidth="2.4" />
            <polygon points="35,23 41,33 35,43 29,33" fill={`url(#${uid}_blade)`} />
            <circle cx="35" cy="33" r="2.5" fill="#ffffff" />
          </g>
        )
      )}

      {def.quadrant === 'reactor' && (
        variant === 0 || variant === 2 ? (
          // Interlocking Clockwork Reactor Gear
          <g>
            {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
              <rect
                key={deg}
                x="29"
                y="9"
                width="6"
                height="9"
                rx="1.5"
                fill={pal.main}
                transform={`rotate(${deg} 32 32)`}
              />
            ))}
            <circle cx="32" cy="32" r="16" fill={pal.dark} stroke={pal.light} strokeWidth="2.8" />
            <polygon points="34,19 25,33 32,33 30,45 39,31 32,31" fill="#fef08a" />
          </g>
        ) : (
          // Phase Wings / Pocketwatch Core
          <g>
            <circle cx="32" cy="34" r="17" fill={pal.dark} stroke={`url(#${uid}_blade)`} strokeWidth="3" />
            <rect x="28" y="11" width="8" height="6" rx="2" fill="#fde68a" />
            <line x1="32" y1="34" x2="32" y2="23" stroke="#ffffff" strokeWidth="2.4" strokeLinecap="round" />
            <line x1="32" y1="34" x2="41" y2="34" stroke="#fde047" strokeWidth="2.2" strokeLinecap="round" />
            <circle cx="32" cy="34" r="3" fill="#4fd1a5" />
          </g>
        )
      )}

      {def.quadrant === 'bastion' && (
        variant === 1 || variant === 2 ? (
          // Riveted Tower Aegis Shield
          <g>
            <path
              d="M16 14 L48 14 L48 33 C48 45 32 53 32 53 C32 53 16 45 16 33 Z"
              fill={pal.dark}
              stroke={`url(#${uid}_blade)`}
              strokeWidth="2.8"
            />
            <path
              d="M22 20 L42 20 L42 32 C42 40 32 46 32 46 C32 46 22 40 22 32 Z"
              fill={pal.main}
              opacity="0.85"
            />
            <polygon points="32,23 37,32 32,41 27,32" fill="#fef08a" />
          </g>
        ) : (
          // Dragonblood Core / Armored Mantle
          <g>
            <path
              d="M14 26 L24 14 L40 14 L50 26 L44 50 L20 50 Z"
              fill={pal.dark}
              stroke={pal.light}
              strokeWidth="2.2"
            />
            <circle cx="32" cy="32" r="10" fill={`url(#${uid}_blade)`} />
            <circle cx="32" cy="32" r="4.5" fill="#7f1d1d" />
          </g>
        )
      )}
    </svg>
  );
};

/**
 * Vivid crystal/module artwork for Augment Chips (A01 - A80) & Craft Tools.
 */
export const ChipArt: React.FC<{ def: ChipDef; size?: number }> = ({
  def,
  size = 44,
}) => {
  const color = def.isTool
    ? '#4fd1a5'
    : def.isOverclock
      ? '#fb7185'
      : def.pool === 'geometry'
        ? '#6ea8fe'
        : def.pool === 'cadence'
          ? '#34d399'
          : '#f5b342';

  const bg = def.isOverclock
    ? '#2d1118'
    : def.pool === 'geometry'
      ? '#12223d'
      : def.pool === 'cadence'
        ? '#102b24'
        : '#2b2110';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 56 56"
      className="shrink-0"
      aria-hidden="true"
    >
      {/* Hexagonal Chip Chassis */}
      <polygon
        points="28,3 50,15 50,41 28,53 6,41 6,15"
        fill={bg}
        stroke={color}
        strokeWidth="2.2"
      />
      <polygon
        points="28,9 44,18 44,38 28,47 12,38 12,18"
        fill="none"
        stroke={color}
        strokeOpacity="0.35"
        strokeWidth="1.2"
      />

      {def.isTool ? (
        // Craft Tool Wrench + Spark
        <g stroke="#a7f3d0" strokeWidth="2.4" strokeLinecap="round" fill="none">
          <path d="M20 36 L34 22" />
          <circle cx="36" cy="20" r="5" fill="#10b981" stroke="#ecfdf5" strokeWidth="1.8" />
          <circle cx="19" cy="37" r="3" fill="#fde047" stroke="none" />
        </g>
      ) : def.isOverclock ? (
        // Cracked Crimson Overclock Core
        <g>
          <polygon points="28,13 40,28 28,43 16,28" fill="#e11d48" stroke="#fecdd3" strokeWidth="1.5" />
          <polyline
            points="29,16 25,27 31,29 26,40"
            fill="none"
            stroke="#fef08a"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
        </g>
      ) : def.pool === 'geometry' ? (
        // Multi-Split Prism Beams
        <g>
          <polygon points="28,16 37,34 19,34" fill="#93c5fd" stroke="#ffffff" strokeWidth="1.4" />
          <line x1="12" y1="28" x2="21" y2="28" stroke="#fde047" strokeWidth="2" />
          <line x1="35" y1="25" x2="45" y2="19" stroke="#60a5fa" strokeWidth="2" />
          <line x1="36" y1="29" x2="46" y2="29" stroke="#a7f3d0" strokeWidth="2" />
          <line x1="35" y1="33" x2="45" y2="39" stroke="#f472b6" strokeWidth="2" />
        </g>
      ) : def.pool === 'cadence' ? (
        // Lightning Pulse Core
        <g>
          <circle cx="28" cy="28" r="12" fill="none" stroke="#34d399" strokeWidth="1.6" strokeDasharray="4 3" />
          <polygon points="30,14 20,30 28,30 25,43 36,26 28,26" fill="#fef08a" stroke="#064e3b" strokeWidth="1" />
        </g>
      ) : (
        // Golden Topology Circuit Star
        <g>
          <circle cx="28" cy="28" r="6" fill="#fde047" />
          <line x1="28" y1="13" x2="28" y2="22" stroke="#f5b342" strokeWidth="2.5" />
          <line x1="28" y1="34" x2="28" y2="43" stroke="#f5b342" strokeWidth="2.5" />
          <line x1="14" y1="28" x2="22" y2="28" stroke="#f5b342" strokeWidth="2.5" />
          <line x1="34" y1="28" x2="42" y2="28" stroke="#f5b342" strokeWidth="2.5" />
          <circle cx="28" cy="13" r="2.5" fill="#fef08a" />
          <circle cx="28" cy="43" r="2.5" fill="#fef08a" />
          <circle cx="14" cy="28" r="2.5" fill="#fef08a" />
          <circle cx="42" cy="28" r="2.5" fill="#fef08a" />
        </g>
      )}
    </svg>
  );
};

/**
 * Large illuminated Relic Medallion artwork for the Opening Door Prize 3-choice tarot cards.
 */
export const SouvenirArt: React.FC<{
  souvenirId: string;
  accentColor: string;
  size?: number;
}> = ({ souvenirId, accentColor, size = 84 }) => {
  const uid = `sv_${souvenirId}`;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 96 96"
      className="shrink-0"
      aria-hidden="true"
    >
      <defs>
        <radialGradient id={`${uid}_halo`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={accentColor} stopOpacity="0.45" />
          <stop offset="68%" stopColor={accentColor} stopOpacity="0.12" />
          <stop offset="100%" stopColor={accentColor} stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${uid}_metal`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="45%" stopColor={accentColor} />
          <stop offset="100%" stopColor="#3b2610" />
        </linearGradient>
      </defs>

      {/* Atmospheric Relic Glow */}
      <circle cx="48" cy="48" r="46" fill={`url(#${uid}_halo)`} />

      {/* Ornate Brass Relic Ring */}
      <circle cx="48" cy="48" r="35" fill="#10131e" stroke={accentColor} strokeWidth="2.5" />
      <circle
        cx="48"
        cy="48"
        r="29"
        fill="none"
        stroke={accentColor}
        strokeOpacity="0.45"
        strokeWidth="1.2"
        strokeDasharray="4 4"
      />
      {[0, 90, 180, 270].map((deg) => (
        <polygon
          key={deg}
          points="48,9 51,15 45,15"
          fill="#fef08a"
          transform={`rotate(${deg} 48 48)`}
        />
      ))}

      {/* Unique Centerpiece Relic Silhouette */}
      {souvenirId.startsWith('S_LYN') && (
        <g>
          <line x1="28" y1="64" x2="64" y2="28" stroke="#fef08a" strokeWidth="3.5" strokeLinecap="round" />
          <polygon points="68,24 55,27 65,37" fill="#fef08a" />
          <line x1="25" y1="48" x2="54" y2="26" stroke={accentColor} strokeWidth="2.4" strokeLinecap="round" />
          <line x1="42" y1="68" x2="66" y2="42" stroke={accentColor} strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="48" cy="48" r="7" fill="#18120c" stroke="#fef08a" strokeWidth="2" />
        </g>
      )}

      {souvenirId.startsWith('S_VIO') && (
        <g>
          <polygon
            points="48,20 55,40 75,48 55,56 48,76 41,56 21,48 41,40"
            fill={`url(#${uid}_metal)`}
            stroke="#eef6ff"
            strokeWidth="1.5"
          />
          <circle cx="48" cy="48" r="6" fill="#ffffff" />
        </g>
      )}

      {souvenirId.startsWith('S_CRO') && (
        <g>
          <path
            d="M32 66 C20 48 28 24 52 22 C40 31 38 45 48 56 Z"
            fill={`url(#${uid}_metal)`}
            stroke="#d1fae5"
            strokeWidth="1.5"
          />
          <path
            d="M64 30 C76 48 68 72 44 74 C56 65 58 51 48 40 Z"
            fill={accentColor}
            stroke="#d1fae5"
            strokeWidth="1.5"
          />
          <circle cx="48" cy="48" r="5" fill="#fef08a" />
        </g>
      )}

      {souvenirId.startsWith('S_BAL') && (
        <g>
          <path
            d="M30 26 L66 26 L66 49 C66 63 48 73 48 73 C48 73 30 63 30 49 Z"
            fill="#692019"
            stroke={`url(#${uid}_metal)`}
            strokeWidth="2.8"
          />
          <rect x="37" y="34" width="22" height="9" rx="2" fill="#fef08a" />
          <rect x="45" y="43" width="6" height="20" rx="1.5" fill="#fef08a" />
        </g>
      )}

      {souvenirId === 'S_SHR_1' && (
        // Golden Merchant Seal Coin
        <g>
          <circle cx="48" cy="48" r="20" fill="#a87424" stroke="#fef08a" strokeWidth="2.6" />
          <polygon points="48,32 58,48 48,64 38,48" fill="#fef08a" />
          <circle cx="48" cy="48" r="4.5" fill="#5e3911" />
        </g>
      )}

      {souvenirId === 'S_SHR_2' && (
        // Aether Siphon Crystal Heart
        <g>
          <path
            d="M48 68 C48 68 26 55 26 39 C26 31 33 26 40 29 C44 31 48 36 48 36 C48 36 52 31 56 29 C63 26 70 31 70 39 C70 55 48 68 48 68 Z"
            fill={`url(#${uid}_metal)`}
            stroke="#f3e8ff"
            strokeWidth="2"
          />
          <polygon points="48,40 53,48 48,56 43,48" fill="#ffffff" />
        </g>
      )}

      {souvenirId === 'S_SHR_3' && (
        // Overclocked Capacitor Bolt
        <g>
          <circle cx="48" cy="48" r="20" fill="#10253a" stroke="#7dd3fc" strokeWidth="2.2" />
          <polygon points="52,25 35,51 47,51 43,71 62,45 50,45" fill="#fef08a" stroke="#ffffff" strokeWidth="1.2" />
        </g>
      )}

      {souvenirId === 'S_SHR_4' && (
        // Golden Spare Clockwork Key
        <g>
          <circle cx="38" cy="38" r="12" fill="none" stroke="#fef08a" strokeWidth="4" />
          <line x1="47" y1="47" x2="67" y2="67" stroke="#f5b342" strokeWidth="5" strokeLinecap="round" />
          <line x1="57" y1="57" x2="63" y2="51" stroke="#fef08a" strokeWidth="3.5" strokeLinecap="round" />
          <line x1="63" y1="63" x2="69" y2="57" stroke="#fef08a" strokeWidth="3.5" strokeLinecap="round" />
        </g>
      )}
    </svg>
  );
};

export const AvatarCrest: React.FC<{
  sigil: AvatarSigil;
  color: string;
  size?: number;
}> = ({ sigil, color, size = 34 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 36 36"
    className="shrink-0"
    aria-hidden="true"
  >
    <rect
      x="2"
      y="2"
      width="32"
      height="32"
      rx="7"
      fill="#0d1018"
      stroke={color}
      strokeWidth="1.8"
    />
    {sigil === 'gear' && (
      <g stroke={color} strokeWidth="2" fill="none">
        <circle cx="18" cy="18" r="6" />
        <line x1="18" y1="6" x2="18" y2="10" />
        <line x1="18" y1="26" x2="18" y2="30" />
        <line x1="6" y1="18" x2="10" y2="18" />
        <line x1="26" y1="18" x2="30" y2="18" />
      </g>
    )}
    {sigil === 'prism' && (
      <polygon
        points="18,7 28,18 18,29 8,18"
        fill="none"
        stroke={color}
        strokeWidth="2"
      />
    )}
    {sigil === 'crescent' && (
      <path d="M22 9 A9.5 9.5 0 1 0 22 27 A7 7 0 1 1 22 9 Z" fill={color} />
    )}
    {sigil === 'bastion' && (
      <path
        d="M10 9 L26 9 L26 19 C26 24 18 28 18 28 C18 28 10 24 10 19 Z"
        fill="none"
        stroke={color}
        strokeWidth="2"
      />
    )}
  </svg>
);
