import React from 'react';
import { Coins, Cpu, Pause, Volume2, VolumeX, Wifi, Zap } from 'lucide-react';
import { EQUIPMENT_BY_ID, HEROES } from '../shared/catalog';
import {
  getBossDisplayName,
  getStageDisplayName,
  HERO_I18N,
  UI_TEXT,
  type Lang,
} from '../shared/i18n';
import type { NetRoomSnapshot } from '../shared/types';
import { EquipmentArt } from './GameArtIcons';

interface GameHudProps {
  lang: Lang;
  snapshot: NetRoomSnapshot;
  localPlayerId: string | null;
  pingMs: number;
  muted: boolean;
  onToggleMute: () => void;
  onToggleBoard: () => void;
  onTogglePause: () => void;
  onCastSkill: (
    skill: 'Q' | 'W' | 'E' | 'R' | 'DASH' | 'ITEM_1' | 'ITEM_2' | 'ITEM_3',
  ) => void;
}

const RevivePip: React.FC<{ filled: boolean }> = ({ filled }) => (
  <svg viewBox="0 0 18 18" className="w-3.5 h-3.5" aria-hidden="true">
    <polygon
      points="9,1.5 16.5,9 9,16.5 1.5,9"
      fill={filled ? '#f5c969' : 'rgba(18, 20, 28, 0.85)'}
      stroke="#0a0b0f"
      strokeWidth="2"
    />
    <polygon
      points="9,3.5 14.5,9 9,14.5 3.5,9"
      fill="none"
      stroke={filled ? '#fff7d6' : 'rgba(196, 154, 76, 0.45)'}
      strokeWidth="1"
    />
  </svg>
);

export const GameHud: React.FC<GameHudProps> = ({
  lang,
  snapshot,
  localPlayerId,
  pingMs,
  muted,
  onToggleMute,
  onToggleBoard,
  onTogglePause,
  onCastSkill,
}) => {
  const t = UI_TEXT[lang];
  const me =
    snapshot.players.find((p) => p.id === localPlayerId) ?? snapshot.players[0];
  if (!me) return null;

  const hero = HEROES[me.heroId];
  const heroLoc = HERO_I18N[me.heroId];
  const boss = snapshot.enemies.find((e) => e.isBoss && e.state !== 'dying') ?? null;
  const remainingSec = Math.max(0, Math.round(snapshot.stageLimit - snapshot.stageTimer));
  const keyBindings: { skill: 'Q' | 'W' | 'E' | 'R'; hint: string }[] = [
    { skill: 'Q', hint: 'Q' },
    { skill: 'W', hint: 'E' },
    { skill: 'E', hint: 'F' },
    { skill: 'R', hint: 'R' },
  ];

  const hpPct = Math.max(0, Math.min(100, (me.hp / Math.max(1, me.maxHp)) * 100));
  const shieldPct = Math.max(
    0,
    Math.min(100, (me.shield / Math.max(1, me.maxHp + me.maxShield)) * 100),
  );
  const manaPct =
    me.maxMana > 0 ? Math.max(0, Math.min(100, (me.mana / me.maxMana) * 100)) : 0;

  const activeGearSlots = me.board
    .map((item, gridIdx) => {
      if (!item) return null;
      const def = EQUIPMENT_BY_ID[item.defId];
      if (!def?.activeName) return null;
      return {
        gridIdx,
        def,
        cd: me.itemCooldowns?.[gridIdx] ?? 0,
      };
    })
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null)
    .slice(0, 3);
  const activeSkillKeys: ('ITEM_1' | 'ITEM_2' | 'ITEM_3')[] = [
    'ITEM_1',
    'ITEM_2',
    'ITEM_3',
  ];

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-4">
      {/* Low-HP Peripheral Warning Vignette */}
      {me.alive && hpPct < 28 && !me.stats.glassGod && (
        <div
          className="fixed inset-0 pointer-events-none"
          style={{
            boxShadow: 'inset 0 0 90px rgba(220, 38, 38, 0.42)',
          }}
        />
      )}

      {/* TOP ROW: Squad Vitality (Left) · Stage & Boss Bar (Center) · Utility Controls (Right) */}
      <div className="flex items-start justify-between gap-4">
        {/* Top-Left: Compact Squad Vitality Stack */}
        <div className="space-y-2 max-w-[268px]">
          {snapshot.players.map((pl) => {
            const pHero = HEROES[pl.heroId];
            const isSelf = pl.id === me.id;
            const pHp = Math.max(0, Math.min(100, (pl.hp / Math.max(1, pl.maxHp)) * 100));
            return (
              <div
                key={pl.id}
                className="px-3 py-2 rounded-lg border"
                style={{
                  backgroundColor: 'rgba(13, 15, 22, 0.88)',
                  borderColor: isSelf
                    ? 'rgba(224, 170, 64, 0.65)'
                    : 'rgba(255, 255, 255, 0.14)',
                }}
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className="text-xs font-bold truncate"
                      style={{ color: pHero.accentHex }}
                    >
                      {lang === 'zh' ? pHero.cnName : pHero.name}
                    </span>
                    <span className="text-[11px] text-[#c7beaa] truncate">
                      {pl.name}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {[0, 1, 2].map((i) => (
                      <RevivePip key={i} filled={i < pl.revivesLeft} />
                    ))}
                  </div>
                </div>

                {/* HP + Shield Bar */}
                <div className="mt-1.5 h-2.5 w-full bg-[#090a0f] border border-white/15 rounded-xs overflow-hidden relative">
                  <div
                    className="h-full transition-all duration-150"
                    style={{
                      width: `${pHp}%`,
                      backgroundColor: pl.alive ? '#d94444' : '#4b5563',
                    }}
                  />
                  {pl.shield > 0 && (
                    <div
                      className="absolute inset-y-0 left-0 opacity-85"
                      style={{
                        width: `${Math.min(100, (pl.shield / Math.max(1, pl.maxHp)) * 100)}%`,
                        backgroundColor: '#6ea8fe',
                      }}
                    />
                  )}
                </div>

                <div className="mt-1 flex items-center justify-between text-[11px] font-mono-num text-[#c7beaa]">
                  <span>
                    {pl.hp}/{pl.maxHp}
                    {pl.shield > 0 ? ` (+${pl.shield})` : ''}
                  </span>
                  <span>
                    Lv.{pl.level}
                    {pl.curseStacks > 0 ? ` · ${t.curseLabel(pl.curseStacks)}` : ''}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Top-Center: Stage Progress + Active Boss Health & Toughness Shell Bar */}
        <div className="flex flex-col items-center gap-2 max-w-md w-full">
          <div
            className="px-4 py-1.5 rounded-lg border border-[#c49a4c]/45 flex items-center gap-3.5 text-xs shadow-lg"
            style={{ backgroundColor: 'rgba(13, 15, 22, 0.9)' }}
          >
            <span className="font-display font-bold text-[#fbf4e4] tracking-wide">
              {getStageDisplayName(snapshot.act, snapshot.stage, snapshot.roomTitle, lang)}
            </span>
            <span aria-hidden="true" className="text-white/25">|</span>
            <span className="font-mono-num text-[#fde047]">
              {'★'.repeat(snapshot.starRating)}
              {'☆'.repeat(3 - snapshot.starRating)}
            </span>
            <span aria-hidden="true" className="text-white/25">|</span>
            <span
              className={`font-mono-num font-bold ${
                snapshot.overtime ? 'text-[#f87171]' : 'text-[#f0ede6]'
              }`}
            >
              {snapshot.overtime ? t.overtime : `${remainingSec}s`}
            </span>
            <span aria-hidden="true" className="text-white/25">|</span>
            <span className="font-mono-num text-[#c7beaa]">
              {t.foesLeft(snapshot.enemiesRemaining)}
            </span>
          </div>

          {boss && (
            <div
              className="w-full px-4 py-2.5 rounded-lg border-2 border-[#e06c55]/65 shadow-xl"
              style={{ backgroundColor: 'rgba(18, 11, 15, 0.94)' }}
            >
              <div className="flex items-center justify-between text-xs mb-1">
                <span className="font-display font-bold text-[#fca5a5]">
                  {getBossDisplayName(boss.name, lang)} {boss.phase === 2 ? '· II' : ''}
                </span>
                <span className="font-mono-num text-[#fde047] font-semibold">
                  {t.armorLabel} {boss.armor}{' '}
                  {boss.shellBroken ? `· ${t.shellBroken}` : ''}
                </span>
              </div>
              <div className="h-3 bg-[#0a080b] border border-white/15 rounded-xs overflow-hidden">
                <div
                  className="h-full bg-[#dc2626] transition-all duration-100"
                  style={{
                    width: `${Math.max(0, Math.min(100, (boss.hp / Math.max(1, boss.maxHp)) * 100))}%`,
                  }}
                />
              </div>
              {boss.maxToughness > 0 && (
                <div className="mt-1.5 flex items-center gap-2">
                  <span className="text-[10px] font-bold text-[#fbbf24] shrink-0">
                    {t.shellLabel}
                  </span>
                  <div className="h-1.5 flex-1 bg-[#0a080b] rounded-xs overflow-hidden">
                    <div
                      className="h-full transition-all duration-100"
                      style={{
                        width: `${boss.shellBroken ? 0 : Math.max(0, Math.min(100, (boss.toughness / boss.maxToughness) * 100))}%`,
                        backgroundColor: '#f5b342',
                      }}
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {snapshot.spotlightActive && (
            <div className="text-xs font-bold text-[#fde047] hud-text-shadow">
              {t.spotlightWarn}
            </div>
          )}
        </div>

        {/* Top-Right: LAN Room Code + Utility Buttons */}
        <div className="flex items-center gap-2 pointer-events-auto">
          <div
            className="px-3 py-1.5 rounded-lg border border-white/15 text-xs font-mono-num text-[#c7beaa] flex items-center gap-2"
            style={{ backgroundColor: 'rgba(13, 15, 22, 0.88)' }}
          >
            <Wifi className="w-3.5 h-3.5 text-[#4fd1a5]" />
            <span>{snapshot.code}</span>
            <span aria-hidden="true">·</span>
            <span>{pingMs > 0 ? `${pingMs}ms` : 'LAN'}</span>
          </div>

          <button
            type="button"
            tabIndex={-1}
            aria-label={t.forgeTitle}
            title={`${t.forgeTitle} (B)`}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleBoard();
            }}
            className="h-9 px-3 rounded-lg border border-[#e0aa40]/60 flex items-center gap-1.5 text-xs font-bold text-[#fde047] hover:bg-[#242014] cursor-pointer transition-colors"
            style={{ backgroundColor: 'rgba(24, 20, 14, 0.92)' }}
          >
            <Cpu className="w-4 h-4" />
            <span className="hidden sm:inline">{lang === 'zh' ? '工坊 (B)' : 'Forge (B)'}</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label={muted ? 'Unmute' : 'Mute'}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            className="w-9 h-9 rounded-lg border border-white/15 flex items-center justify-center text-[#e2ddd0] hover:bg-[#232738] cursor-pointer transition-colors"
            style={{ backgroundColor: 'rgba(13, 15, 22, 0.9)' }}
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label="Pause (P)"
            onClick={(e) => {
              e.currentTarget.blur();
              onTogglePause();
            }}
            className="w-9 h-9 rounded-lg border border-white/15 flex items-center justify-center text-[#e2ddd0] hover:bg-[#232738] cursor-pointer transition-colors"
            style={{ backgroundColor: 'rgba(13, 15, 22, 0.9)' }}
          >
            <Pause className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* RIGHT-MID: Real-Time Melee & Ranged Combo Strike Counter */}
      {snapshot.phase === 'combat' && me.comboCount > 0 && (() => {
        const tierColor =
          me.comboTier >= 4
            ? '#fde047'
            : me.comboTier === 3
              ? '#fb7185'
              : me.comboTier === 2
                ? '#f59e0b'
                : me.comboTier === 1
                  ? '#38bdf8'
                  : '#d4c39b';
        const styleText =
          me.comboStyle === 'hybrid'
            ? t.comboStyleHybrid
            : me.comboStyle === 'melee'
              ? t.comboStyleMelee
              : t.comboStyleRanged;
        const timerPct = Math.max(
          0,
          Math.min(100, (me.comboTimer / Math.max(0.1, me.comboMaxTimer)) * 100),
        );
        return (
          <div
            data-testid="combo-hud"
            className="fixed right-5 top-1/2 -translate-y-1/2 pointer-events-none w-[164px] px-3.5 py-2.5 rounded-xl border shadow-2xl"
            style={{
              backgroundColor: 'rgba(13, 15, 22, 0.9)',
              borderColor: `${tierColor}99`,
            }}
          >
            <div className="flex items-center justify-between gap-2 mb-1">
              <span
                className="text-[10px] font-bold tracking-wider uppercase"
                style={{ color: me.comboStyle === 'hybrid' ? '#38bdf8' : '#c7beaa' }}
              >
                {styleText}
              </span>
              {me.comboRank ? (
                <span
                  className="font-display text-xs font-extrabold px-1.5 py-0.5 rounded-sm leading-none text-[#0b0c10]"
                  style={{ backgroundColor: tierColor }}
                >
                  {me.comboRank}
                </span>
              ) : (
                <span className="text-[10px] text-[#8f897e]">{t.comboNoHitHint}</span>
              )}
            </div>

            <div className="flex items-baseline gap-1.5 leading-none">
              <span
                className="font-mono-num text-3xl font-black tracking-tight"
                style={{ color: tierColor }}
              >
                {me.comboCount}
              </span>
              <span className="text-xs font-bold text-[#e2ddd0]">
                {t.comboHitsLabel}
              </span>
            </div>

            <div className="mt-1.5 flex items-center gap-1 text-[11px] font-mono-num font-bold">
              {me.comboAttackSpeedBonus > 0 ? (
                <>
                  <Zap className="w-3.5 h-3.5 shrink-0" style={{ color: tierColor }} />
                  <span style={{ color: tierColor }}>
                    {t.comboAtkSpdBuff(me.comboAttackSpeedBonus)}
                  </span>
                </>
              ) : (
                <span className="text-[10px] font-normal text-[#a59f93]">
                  {t.comboNextHint(Math.max(1, 5 - me.comboCount))}
                </span>
              )}
            </div>

            {/* Smooth Combo Decay Window Bar */}
            <div className="mt-2 h-1.5 w-full bg-[#090a0f] rounded-xs overflow-hidden">
              <div
                className="h-full transition-all duration-100"
                style={{
                  width: `${timerPct}%`,
                  backgroundColor: tierColor,
                }}
              />
            </div>
          </div>
        );
      })()}

      {/* BOTTOM-CENTER: Vivid Hero Action Dock */}
      <div className="flex flex-col items-center gap-2 pointer-events-auto">
        <div
          className="px-4 py-2.5 rounded-xl border-2 border-[#c49a4c]/45 flex flex-wrap items-center gap-3 shadow-2xl"
          style={{ backgroundColor: 'rgba(13, 15, 22, 0.92)' }}
        >
          {/* Gold & DPS */}
          <div className="pr-3 border-r border-white/12 min-w-[96px]">
            <div className="flex items-center gap-1 text-[10px] text-[#b5ae9e]">
              <Coins className="w-3 h-3 text-[#fbbf24]" />
              <span>{t.goldLabel}</span>
            </div>
            <div className="font-mono-num text-lg font-extrabold text-[#fde047] leading-tight">
              {me.gold}
            </div>
            <div className="font-mono-num text-[10px] text-[#a59f93]">
              {t.statDps} {me.stats.estimatedDps}
            </div>
          </div>

          {/* 4 Hero Skills + Space Dash */}
          <div className="flex items-center gap-2">
            {hero.skills.map((sk, idx) => {
              const cd = me.cooldowns[idx] ?? 0;
              const disabledByPianist =
                me.stats.singleKeyPianist && (sk.key === 'W' || sk.key === 'E');
              const binding = keyBindings[idx];
              const skName = lang === 'zh' ? heroLoc.zhSkills[idx].name : sk.name;
              const skDesc = lang === 'zh' ? heroLoc.zhSkills[idx].desc : sk.description;
              return (
                <button
                  key={sk.key}
                  type="button"
                  tabIndex={-1}
                  disabled={disabledByPianist}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onCastSkill(binding.skill);
                  }}
                  title={`${skName} — ${skDesc}`}
                  className="relative w-[104px] h-[54px] rounded-lg border text-left px-2.5 py-1.5 flex flex-col justify-between transition-colors cursor-pointer disabled:opacity-35"
                  style={{
                    backgroundColor: cd > 0 ? '#11131b' : '#1b2032',
                    borderColor:
                      cd > 0 ? 'rgba(255,255,255,0.12)' : `${hero.accentHex}99`,
                  }}
                >
                  <div className="flex items-center justify-between text-[10px] font-mono-num">
                    <span className="text-[#fde047] font-bold">{binding.hint}</span>
                    <span className="text-[#93c5fd]">
                      {me.stats.bloodReactor ? '6%HP' : `${sk.manaCost}m`}
                    </span>
                  </div>
                  <div className="text-xs font-semibold text-[#fbf6ea] truncate">
                    {skName}
                  </div>
                  {cd > 0 && (
                    <div
                      className="absolute inset-0 rounded-lg flex items-center justify-center font-mono-num text-sm font-bold text-white"
                      style={{ backgroundColor: 'rgba(8, 10, 14, 0.78)' }}
                    >
                      {cd.toFixed(1)}
                    </div>
                  )}
                </button>
              );
            })}

            {/* Space Dash */}
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onCastSkill('DASH');
              }}
              className="relative w-[64px] h-[54px] rounded-lg border border-[#4fd1a5]/45 bg-[#152424] hover:bg-[#1d3230] px-2 py-1.5 flex flex-col justify-between text-left cursor-pointer"
            >
              <span className="text-[10px] font-mono-num text-[#5eead4] font-bold">
                SPACE
              </span>
              <span className="text-xs font-semibold text-[#f0ede6]">{t.dashLabel}</span>
              {me.cooldowns[4] > 0 && (
                <div
                  className="absolute inset-0 rounded-lg flex items-center justify-center font-mono-num text-sm font-bold text-white"
                  style={{ backgroundColor: 'rgba(8, 10, 14, 0.78)' }}
                >
                  {me.cooldowns[4].toFixed(1)}
                </div>
              )}
            </button>
          </div>

          {/* Active Gear Bar ([1] [2] [3]) */}
          <div
            data-testid="active-gear-hud"
            className="pl-3 border-l border-white/12 flex items-center gap-1.5"
          >
            {[0, 1, 2].map((ordinal) => {
              const entry = activeGearSlots[ordinal];
              const hotkey = String(ordinal + 1);
              if (!entry) {
                return (
                  <div
                    key={ordinal}
                    className="w-[54px] h-[54px] rounded-lg border border-dashed border-white/12 bg-[#0c0e15] flex flex-col items-center justify-center text-[#5c5850]"
                    title={t.activeSlotEmpty}
                  >
                    <span className="text-[10px] font-mono-num font-bold">[{hotkey}]</span>
                    <span className="text-[9px] mt-0.5">—</span>
                  </div>
                );
              }
              const ready = entry.cd <= 0.05;
              const itemTitle = lang === 'zh' ? entry.def.cnName.replace(/^★\s*/, '') : entry.def.name;
              return (
                <button
                  key={entry.gridIdx}
                  type="button"
                  tabIndex={-1}
                  data-active-slot={hotkey}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onCastSkill(activeSkillKeys[ordinal]);
                  }}
                  title={`[${hotkey}] ${entry.def.activeName} (${itemTitle}) — ${entry.def.activeDesc ?? ''}`}
                  className="relative w-[84px] h-[54px] rounded-lg border text-left px-2 py-1 flex flex-col justify-between transition-colors cursor-pointer overflow-hidden"
                  style={{
                    backgroundColor: ready ? '#211c12' : '#11131b',
                    borderColor: ready ? 'rgba(245, 201, 105, 0.75)' : 'rgba(255,255,255,0.14)',
                  }}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[10px] font-mono-num font-extrabold text-[#fde047]">
                      [{hotkey}]
                    </span>
                    <EquipmentArt def={entry.def} size={20} />
                  </div>
                  <div className="text-[10px] font-bold text-[#fbf4e4] truncate leading-tight">
                    {entry.def.activeName}
                  </div>
                  {!ready && (
                    <div
                      className="absolute inset-0 rounded-lg flex items-center justify-center font-mono-num text-sm font-bold text-white"
                      style={{ backgroundColor: 'rgba(8, 10, 14, 0.8)' }}
                    >
                      {entry.cd.toFixed(1)}
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          {/* Local Vitality Mini Bars */}
          <div className="pl-3 border-l border-white/12 w-[124px] space-y-1.5">
            <div>
              <div className="flex justify-between text-[10px] font-mono-num text-[#c7beaa]">
                <span>HP</span>
                <span>{me.hp}/{me.maxHp}</span>
              </div>
              <div className="h-2 bg-[#090a0f] rounded-xs overflow-hidden relative">
                <div className="h-full bg-[#d94444]" style={{ width: `${hpPct}%` }} />
                {shieldPct > 0 && (
                  <div
                    className="absolute inset-y-0 left-0 bg-[#6ea8fe]/85"
                    style={{ width: `${shieldPct}%` }}
                  />
                )}
              </div>
            </div>
            <div>
              <div className="flex justify-between text-[10px] font-mono-num text-[#93c5fd]">
                <span>{me.stats.bloodReactor ? t.bloodLabel : t.manaLabel}</span>
                <span>{me.stats.bloodReactor ? '0' : `${me.mana}/${me.maxMana}`}</span>
              </div>
              <div className="h-1.5 bg-[#090a0f] rounded-xs overflow-hidden">
                <div className="h-full bg-[#3b82f6]" style={{ width: `${manaPct}%` }} />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
