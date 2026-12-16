import React from 'react';
import { Globe, Play, Wifi } from 'lucide-react';
import { UI_TEXT, type Lang } from '../shared/i18n';

interface TitleScreenProps {
  lang: Lang;
  onToggleLang: () => void;
  connected: boolean;
  lanUrl: string;
  activeRoomCount: number;
  onQuickStart: () => void;
  onOpenLobby: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  lang,
  onToggleLang,
  connected,
  lanUrl,
  activeRoomCount,
  onQuickStart,
  onOpenLobby,
}) => {
  const t = UI_TEXT[lang];

  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-7 md:p-12">
      {/* Subtle left-side theatrical scrim for crisp typography over live 3D arena */}
      <div
        className="fixed inset-y-0 left-0 w-full md:w-[560px] pointer-events-none"
        style={{
          background:
            'linear-gradient(90deg, rgba(9,10,16,0.9) 0%, rgba(9,10,16,0.6) 68%, rgba(9,10,16,0) 100%)',
        }}
      />

      {/* Top Row: Quiet Network Metadata (Left) + Language Switcher (Right) */}
      <div className="relative z-10 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 text-xs text-[#c7beaa]">
          <span>{t.topTag1}</span>
          <span aria-hidden="true">·</span>
          <span>{t.topTag2}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono-num text-[#f5c969]">
            {connected ? t.roomsActive(activeRoomCount) : t.connecting}
          </span>
        </div>

        <button
          type="button"
          onClick={onToggleLang}
          aria-label="Switch Language"
          className="pointer-events-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#141724]/90 hover:bg-[#1f2438] border border-[#c49a4c]/40 text-xs font-semibold text-[#f3ebd8] cursor-pointer transition-colors"
        >
          <Globe className="w-3.5 h-3.5 text-[#f5c969]" />
          <span>{lang === 'zh' ? '中文 / EN' : 'EN / 中文'}</span>
        </button>
      </div>

      {/* Left-Third Asymmetric Title Lockup & Primary Actions */}
      <div className="relative z-10 max-w-md pointer-events-auto my-auto">
        {/* Bespoke Inline SVG Title Emblem (Bilingual Clockwork Crest) */}
        <svg
          viewBox="0 0 430 138"
          className="w-full max-w-[400px] h-auto mb-5"
          aria-label="Aether Circuit Emblem"
        >
          <defs>
            <linearGradient id="brassStroke" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#fef08a" />
              <stop offset="50%" stopColor="#e3b65a" />
              <stop offset="100%" stopColor="#9c6c24" />
            </linearGradient>
          </defs>
          {/* Clockwork Crest Icon */}
          <g transform="translate(38, 60)">
            <circle cx="0" cy="0" r="30" fill="#10131e" stroke="url(#brassStroke)" strokeWidth="2.6" />
            <circle cx="0" cy="0" r="20" fill="none" stroke="#6ea8fe" strokeWidth="1.4" strokeDasharray="4 4" />
            <polygon points="0,-14 12,0 0,14 -12,0" fill="#f5b342" />
            <circle cx="0" cy="0" r="4.5" fill="#0b0c10" />
            {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
              <rect
                key={deg}
                x="-2.8"
                y="-36"
                width="5.6"
                height="8.5"
                rx="1"
                fill="url(#brassStroke)"
                transform={`rotate(${deg})`}
              />
            ))}
          </g>

          {lang === 'zh' ? (
            <>
              <text
                x="88"
                y="68"
                fill="#fbf5e8"
                fontFamily="'Noto Sans SC', sans-serif"
                fontWeight="800"
                fontSize="48"
                letterSpacing="6"
              >
                以太回路
              </text>
              <text
                x="90"
                y="102"
                fill="#e8be63"
                fontFamily="Cinzel, Georgia, serif"
                fontWeight="600"
                fontSize="18"
                letterSpacing="5.5"
              >
                AETHER CIRCUIT
              </text>
            </>
          ) : (
            <>
              <text
                x="88"
                y="56"
                fill="#fbf5e8"
                fontFamily="Cinzel, Georgia, serif"
                fontWeight="700"
                fontSize="38"
                letterSpacing="3"
              >
                AETHER
              </text>
              <text
                x="90"
                y="94"
                fill="#e8be63"
                fontFamily="Cinzel, Georgia, serif"
                fontWeight="600"
                fontSize="31"
                letterSpacing="6.5"
              >
                CIRCUIT
              </text>
            </>
          )}

          {/* Decorative Circuit Baseline */}
          <line x1="88" y1="116" x2="310" y2="116" stroke="url(#brassStroke)" strokeWidth="1.8" />
          <circle cx="318" cy="116" r="4" fill="#6ea8fe" />
          <line x1="326" y1="116" x2="386" y2="116" stroke="#6ea8fe" strokeOpacity="0.65" strokeWidth="1.4" />
        </svg>

        <p className="text-sm text-[#d9d2c4] leading-relaxed mb-7 max-w-sm">
          {t.titlePitch}
        </p>

        {/* Primary & Secondary Game Actions */}
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            data-start="true"
            onClick={onQuickStart}
            disabled={!connected}
            className="inline-flex items-center gap-2.5 px-7 py-3 bg-[#e0aa40] hover:bg-[#f0be59] disabled:opacity-50 text-[#0d0e14] font-bold text-sm rounded-lg shadow-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>{t.enterArena}</span>
          </button>

          <button
            type="button"
            onClick={onOpenLobby}
            disabled={!connected}
            className="inline-flex items-center gap-2 px-5 py-3 bg-[#171a27] hover:bg-[#23283d] disabled:opacity-50 text-[#f5efe2] border border-[#c49a4c]/45 font-semibold text-sm rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Wifi className="w-4 h-4 text-[#f5c969]" />
            <span>{t.lanLobby}</span>
          </button>
        </div>

        <div className="mt-5 text-xs text-[#9c9689] font-mono-num">
          {t.wifiHost}: <span className="text-[#e2dbc9]">{lanUrl}</span>
        </div>
      </div>

      {/* Bottom Safe-Margin Single Flat Borderless Control Hint */}
      <div className="relative z-10 text-xs text-[#b5ae9e] tracking-wide">
        {t.controlsHint}
      </div>
    </div>
  );
};
