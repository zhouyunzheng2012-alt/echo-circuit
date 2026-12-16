import React from 'react';
import { Globe, Play, Sparkles, Wifi, Zap } from 'lucide-react';
import {
  CHIP_BY_ID,
  EQUIPMENT_BY_ID,
  getPresetsForHero,
  HERO_LIST,
  HEROES,
} from '../shared/catalog';
import { HERO_I18N, UI_TEXT, type Lang } from '../shared/i18n';
import type { HeroId } from '../shared/types';
import { HeroPortraitArt } from './GameArtIcons';

interface TitleScreenProps {
  lang: Lang;
  onToggleLang: () => void;
  connected: boolean;
  lanUrl: string;
  activeRoomCount: number;
  selectedHero: HeroId;
  selectedPresetId: string;
  onSelectHero: (heroId: HeroId) => void;
  onSelectPreset: (presetId: string) => void;
  onQuickStart: () => void;
  onOpenLobby: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  lang,
  onToggleLang,
  connected,
  lanUrl,
  activeRoomCount,
  selectedHero,
  selectedPresetId,
  onSelectHero,
  onSelectPreset,
  onQuickStart,
  onOpenLobby,
}) => {
  const t = UI_TEXT[lang];
  const heroDef = HEROES[selectedHero];
  const heroLoc = HERO_I18N[selectedHero];
  const presets = getPresetsForHero(selectedHero);
  const activePreset =
    presets.find((p) => p.id === selectedPresetId) ?? presets[0];

  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-5 md:p-9">
      {/* Subtle left-side theatrical scrim for crisp typography over live 3D arena */}
      <div
        className="fixed inset-y-0 left-0 w-full md:w-[680px] pointer-events-none"
        style={{
          background:
            'linear-gradient(90deg, rgba(9,10,16,0.94) 0%, rgba(9,10,16,0.74) 74%, rgba(9,10,16,0) 100%)',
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
          className="pointer-events-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#141724] hover:bg-[#1f2438] border border-[#c49a4c]/40 text-xs font-semibold text-[#f3ebd8] cursor-pointer transition-colors"
        >
          <Globe className="w-3.5 h-3.5 text-[#f5c969]" />
          <span>{lang === 'zh' ? '中文 / EN' : 'EN / 中文'}</span>
        </button>
      </div>

      {/* Left-Side Asymmetric Title Lockup + 6-Class & 12-Build Picker */}
      <div className="relative z-10 max-w-[560px] pointer-events-auto my-auto">
        {/* Bespoke Inline SVG Title Emblem (Bilingual Clockwork Crest) */}
        <svg
          viewBox="0 0 430 124"
          className="w-full max-w-[360px] h-auto mb-2.5"
          aria-label="Aether Circuit Emblem"
        >
          <defs>
            <linearGradient id="brassStroke" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#fef08a" />
              <stop offset="50%" stopColor="#e3b65a" />
              <stop offset="100%" stopColor="#9c6c24" />
            </linearGradient>
          </defs>
          <g transform="translate(38, 56)">
            <circle cx="0" cy="0" r="28" fill="#10131e" stroke="url(#brassStroke)" strokeWidth="2.6" />
            <circle cx="0" cy="0" r="19" fill="none" stroke="#6ea8fe" strokeWidth="1.4" strokeDasharray="4 4" />
            <polygon points="0,-13 11,0 0,13 -11,0" fill="#f5b342" />
            <circle cx="0" cy="0" r="4" fill="#0b0c10" />
            {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
              <rect
                key={deg}
                x="-2.6"
                y="-34"
                width="5.2"
                height="8"
                rx="1"
                fill="url(#brassStroke)"
                transform={`rotate(${deg})`}
              />
            ))}
          </g>

          {lang === 'zh' ? (
            <>
              <text
                x="84"
                y="62"
                fill="#fbf5e8"
                fontFamily="'Noto Sans SC', sans-serif"
                fontWeight="800"
                fontSize="44"
                letterSpacing="5"
              >
                以太回路
              </text>
              <text
                x="86"
                y="93"
                fill="#e8be63"
                fontFamily="Cinzel, Georgia, serif"
                fontWeight="600"
                fontSize="16"
                letterSpacing="5"
              >
                AETHER CIRCUIT
              </text>
            </>
          ) : (
            <>
              <text
                x="84"
                y="52"
                fill="#fbf5e8"
                fontFamily="Cinzel, Georgia, serif"
                fontWeight="700"
                fontSize="36"
                letterSpacing="3"
              >
                AETHER
              </text>
              <text
                x="86"
                y="88"
                fill="#e8be63"
                fontFamily="Cinzel, Georgia, serif"
                fontWeight="600"
                fontSize="29"
                letterSpacing="6"
              >
                CIRCUIT
              </text>
            </>
          )}

          <line x1="84" y1="106" x2="302" y2="106" stroke="url(#brassStroke)" strokeWidth="1.8" />
          <circle cx="310" cy="106" r="3.8" fill="#6ea8fe" />
          <line x1="318" y1="106" x2="378" y2="106" stroke="#6ea8fe" strokeOpacity="0.65" strokeWidth="1.4" />
        </svg>

        <p className="text-xs text-[#d6cfc0] leading-relaxed mb-4 max-w-[490px]">
          {t.titlePitch}
        </p>

        {/* 6-Class Hero Roster Selector */}
        <div className="mb-3" data-testid="title-hero-picker">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#e8be63] inline-flex items-center gap-1.5">
              <Sparkles className="w-3 h-3" />
              <span>{t.chooseHeroBuild}</span>
            </span>
            <span
              className="text-xs font-bold"
              style={{ color: heroDef.accentHex }}
            >
              {lang === 'zh'
                ? `${heroDef.cnName} · ${heroLoc.zhTitle}`
                : `${heroDef.name} · ${heroDef.title}`}
            </span>
          </div>

          <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
            {HERO_LIST.map((h) => {
              const active = h.id === selectedHero;
              const hLoc = HERO_I18N[h.id];
              return (
                <button
                  key={h.id}
                  type="button"
                  data-hero-id={h.id}
                  onClick={() => onSelectHero(h.id)}
                  className={`p-1.5 rounded-lg border text-center flex flex-col items-center gap-1 transition-all cursor-pointer ${
                    active
                      ? 'bg-[#21273d] border-[#f5c969] shadow-md'
                      : 'bg-[#121520] border-white/12 hover:border-white/30'
                  }`}
                >
                  <HeroPortraitArt heroId={h.id} size={38} />
                  <div className="text-[11px] font-bold text-white leading-tight truncate w-full">
                    {lang === 'zh' ? h.cnName.split('·')[1] ?? h.cnName : h.name}
                  </div>
                  <div
                    className="text-[9px] font-semibold leading-none truncate w-full"
                    style={{ color: h.accentHex }}
                  >
                    {lang === 'zh' ? hLoc.zhTitle : h.title.split(' ')[1] ?? h.title}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* 2 Skill Build Presets for Selected Class */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mb-4" data-testid="title-build-picker">
          {presets.map((preset) => {
            const active = activePreset?.id === preset.id;
            const eq = EQUIPMENT_BY_ID[preset.starterEquipId];
            const ch = CHIP_BY_ID[preset.starterChipId];
            return (
              <button
                key={preset.id}
                type="button"
                data-preset-id={preset.id}
                onClick={() => onSelectPreset(preset.id)}
                className={`text-left p-2.5 rounded-lg border transition-all cursor-pointer ${
                  active
                    ? 'bg-[#1d2338] border-[#f5c969]'
                    : 'bg-[#11141f] border-white/12 hover:border-white/28'
                }`}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span className="text-xs font-bold text-[#fbf6ea] truncate">
                    {lang === 'zh' ? preset.cnName : preset.name}
                  </span>
                  <span
                    className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#0c0e15] border border-white/10 shrink-0"
                    style={{ color: heroDef.accentHex }}
                  >
                    {lang === 'zh' ? preset.cnPlaystyleTag : preset.playstyleTag}
                  </span>
                </div>
                <div className="mt-1 text-[11px] text-[#b9b2a4] leading-snug line-clamp-2">
                  {lang === 'zh' ? preset.cnTagline : preset.tagline}
                </div>
                {eq && ch && (
                  <div className="mt-1.5 flex items-center gap-1.5 text-[10px] font-mono-num text-[#fde68a]">
                    <Zap className="w-3 h-3 text-[#f5c969] shrink-0" />
                    <span className="truncate">
                      [1] {lang === 'zh' ? eq.cnName.replace(/^★\s*/, '') : eq.name} + {lang === 'zh' ? ch.cnName : ch.name}
                    </span>
                  </div>
                )}
              </button>
            );
          })}
        </div>

        {/* Primary & Secondary Game Actions */}
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            data-start="true"
            onClick={onQuickStart}
            disabled={!connected}
            className="inline-flex items-center gap-2.5 px-7 py-2.5 bg-[#e0aa40] hover:bg-[#f0be59] disabled:opacity-50 text-[#0d0e14] font-bold text-sm rounded-lg shadow-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>{t.enterArena}</span>
          </button>

          <button
            type="button"
            onClick={onOpenLobby}
            disabled={!connected}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#171a27] hover:bg-[#23283d] disabled:opacity-50 text-[#f5efe2] border border-[#c49a4c]/45 font-semibold text-sm rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Wifi className="w-4 h-4 text-[#f5c969]" />
            <span>{t.lanLobby}</span>
          </button>

          <span className="text-[11px] text-[#9c9689] font-mono-num ml-1">
            {t.wifiHost}: <span className="text-[#e2dbc9]">{lanUrl}</span>
          </span>
        </div>
      </div>

      {/* Bottom Safe-Margin Single Flat Borderless Control Hint */}
      <div className="relative z-10 text-xs text-[#b5ae9e] tracking-wide">
        {t.controlsHint}
      </div>
    </div>
  );
};
