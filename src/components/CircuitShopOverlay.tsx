import React, { useMemo, useState } from 'react';
import {
  Ban,
  BookOpen,
  Check,
  Coins,
  Flame,
  Heart,
  Pin,
  RefreshCw,
  Shield,
  Sparkles,
  Swords,
  Trash2,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import {
  CHIP_BY_ID,
  ECONOMY_BALANCE_SHEET,
  EQUIPMENT_BY_ID,
  SOUVENIRS,
  STAGE_CONFIGS,
} from '../shared/catalog';
import {
  computeBuildPreviewDiff,
  getChipElement,
  getEquipmentElement,
  getRotatedConduits,
  type BuildPreviewAction,
} from '../shared/circuitEngine';
import {
  getChipTags,
  getEquipmentStatTags,
  getRecipeNames,
  getResonanceDisplayName,
  getSouvenirTags,
  getStageDisplayName,
  POOL_LABEL,
  QUADRANT_LABEL,
  SOUVENIR_I18N,
  UI_TEXT,
  type Lang,
  type StatTag,
} from '../shared/i18n';
import type {
  ElementalCircuitType,
  NetPlayerState,
  NetRoomSnapshot,
  Quadrant,
} from '../shared/types';
import { soundEngine } from '../game/soundEngine';
import { ChipArt, EquipmentArt, SouvenirArt } from './GameArtIcons';

interface CircuitShopOverlayProps {
  lang: Lang;
  snapshot: NetRoomSnapshot;
  player: NetPlayerState;
  isIntermission: boolean;
  onClose?: () => void;
  onPickSouvenir: (souvenirId: string) => void;
  onBuyOffer: (offerId: string) => void;
  onReroll: () => void;
  onTogglePin: (offerId: string) => void;
  onBanOffer: (offerId: string) => void;
  onSwapBoard: (fromGrid: number, toGrid: number) => void;
  onSellEquipment: (gridIndex: number) => void;
  onSocketChip: (chipUid: string, targetGrid: number, targetSocket: number) => void;
  onUnsocketChip: (gridIndex: number, socketIndex: number) => void;
  onUseTool: (toolId: string, gridIndex: number, socketIndex?: number) => void;
  onBuyRevive: () => void;
  onReadyNext: () => void;
}

const QUAD_COLOR: Record<Quadrant, string> = {
  kinetic: '#f5b342',
  arcane: '#6ea8fe',
  reactor: '#4fd1a5',
  bastion: '#e86f58',
};

const ELEM_META: Record<
  ElementalCircuitType,
  { hex: string; glyph: string; bg: string; border: string }
> = {
  volt: { hex: '#f5b342', glyph: '⚡', bg: '#2b200e', border: '#f5b34270' },
  frost: { hex: '#6ea8fe', glyph: '❄', bg: '#11213d', border: '#6ea8fe70' },
  venom: { hex: '#4fd1a5', glyph: '☣', bg: '#0e2921', border: '#4fd1a570' },
  pyro: { hex: '#e86f58', glyph: '🔥', bg: '#301513', border: '#e86f5870' },
};

const TAG_STYLE: Record<StatTag['tone'], string> = {
  buff: 'bg-[#122d24] text-[#6ee7b7] border-[#34d399]/40',
  curse: 'bg-[#33141c] text-[#fda4af] border-[#f43f5e]/45',
  gold: 'bg-[#2e2411] text-[#fde047] border-[#eab308]/45',
  kinetic: 'bg-[#2d2110] text-[#fcd34d] border-[#f59e0b]/40',
  arcane: 'bg-[#132340] text-[#93c5fd] border-[#60a5fa]/40',
  reactor: 'bg-[#102b24] text-[#5eead4] border-[#2dd4bf]/40',
  bastion: 'bg-[#331917] text-[#fca5a5] border-[#ef4444]/40',
};

const stripStar = (s: string) => s.replace(/^★\s*/, '');

export const CircuitShopOverlay: React.FC<CircuitShopOverlayProps> = ({
  lang,
  snapshot,
  player,
  isIntermission,
  onClose,
  onPickSouvenir,
  onBuyOffer,
  onReroll,
  onTogglePin,
  onBanOffer,
  onSwapBoard,
  onSellEquipment,
  onSocketChip,
  onUnsocketChip,
  onUseTool,
  onBuyRevive,
  onReadyNext,
}) => {
  const t = UI_TEXT[lang];
  const [selectedGrid, setSelectedGrid] = useState<number | null>(null);
  const [selectedChipUid, setSelectedChipUid] = useState<string | null>(null);
  const [activeTool, setActiveTool] = useState<string | null>(null);
  const [shopFilter, setShopFilter] = useState<'all' | 'equipment' | 'chip'>('all');
  const [guideOpen, setGuideOpen] = useState(false);
  const [guideTab, setGuideTab] = useState<'circuit' | 'economy'>('circuit');
  const [previewAction, setPreviewAction] = useState<BuildPreviewAction | null>(null);
  const [hoverDetail, setHoverDetail] = useState<{
    title: string;
    subtitle: string;
    accent: string;
  } | null>(null);

  const previewDiff = useMemo(() => {
    if (!previewAction) return null;
    return computeBuildPreviewDiff({
      heroId: player.heroId,
      level: player.level,
      gold: player.gold,
      board: player.board,
      souvenirs: player.souvenirs,
      absorbedPassives: player.shop.absorbedPassives,
      action: previewAction,
    });
  }, [
    previewAction,
    player.heroId,
    player.level,
    player.gold,
    player.board,
    player.souvenirs,
    player.shop.absorbedPassives,
  ]);

  // =========================================================================
  // 1. DOOR PRIZE: FLOATING ROGUELIKE TAROT RELIC CARDS (ZERO BOX WORKBENCH!)
  // =========================================================================
  if (snapshot.phase === 'door_prize') {
    const choices = (player.doorPrizeChoices ?? [])
      .map((id) => SOUVENIRS.find((s) => s.id === id))
      .filter((s): s is NonNullable<typeof s> => Boolean(s));

    return (
      <div
        className="fixed inset-0 z-30 flex flex-col items-center justify-center p-5 md:p-8"
        style={{
          background:
            'radial-gradient(circle at 50% 44%, rgba(20, 22, 36, 0.72) 0%, rgba(7, 8, 13, 0.92) 100%)',
        }}
      >
        {/* Floating Ornate Header — Directly over dimmed 3D Arena */}
        <div className="text-center mb-7">
          <div className="inline-flex items-center gap-2 text-xs font-semibold tracking-[0.2em] uppercase text-[#e8c67a] mb-2">
            <Sparkles className="w-3.5 h-3.5" />
            <span>{t.doorPrizeEyebrow}</span>
            <Sparkles className="w-3.5 h-3.5" />
          </div>
          <h2 className="font-display text-3xl md:text-4xl font-bold text-[#fbf6ea] hud-text-shadow">
            {t.doorPrizeTitle}
          </h2>
        </div>

        {choices.length === 0 ? (
          <div className="px-8 py-6 bg-[#131622]/95 border border-[#d4a246]/40 rounded-xl text-sm text-[#d9d2c3]">
            {t.doorPrizeWaiting}
          </div>
        ) : (
          <div className="w-full max-w-4xl grid grid-cols-1 md:grid-cols-3 gap-5 md:gap-6">
            {choices.map((s, idx) => {
              const tags = getSouvenirTags(s.id, lang);
              const shortDesc =
                lang === 'zh' ? SOUVENIR_I18N[s.id]?.zhShort ?? s.tagline : s.tagline;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    soundEngine.playShopBuy();
                    onPickSouvenir(s.id);
                  }}
                  style={{
                    animationDelay: `${idx * 75}ms`,
                    borderColor: `${s.accentColor}66`,
                    background: `linear-gradient(180deg, rgba(25,29,44,0.97) 0%, rgba(14,16,25,0.98) 100%)`,
                  }}
                  className="roguelike-card-enter group relative text-center rounded-xl border-2 p-6 flex flex-col items-center justify-between min-h-[340px] shadow-2xl transition-transform duration-200 hover:-translate-y-2.5 hover:scale-[1.02] cursor-pointer overflow-hidden"
                >
                  {/* Top Ambient Color Glow */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 top-0 h-32 opacity-30 group-hover:opacity-55 transition-opacity"
                    style={{
                      background: `radial-gradient(ellipse at 50% 0%, ${s.accentColor} 0%, transparent 72%)`,
                    }}
                  />

                  {/* Ornate Corner Filigree Marks */}
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute top-2.5 left-2.5 w-3 h-3 border-t-2 border-l-2"
                    style={{ borderColor: `${s.accentColor}88` }}
                  />
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute top-2.5 right-2.5 w-3 h-3 border-t-2 border-r-2"
                    style={{ borderColor: `${s.accentColor}88` }}
                  />

                  {/* Top Eyebrow */}
                  <div
                    className="relative z-10 text-[11px] font-semibold tracking-widest uppercase"
                    style={{ color: s.accentColor }}
                  >
                    {s.heroId === 'shared' ? t.sharedRelic : t.heroKeystone}
                  </div>

                  {/* Centerpiece Relic Medallion Art */}
                  <div className="relative z-10 my-3 transition-transform duration-200 group-hover:scale-110">
                    <SouvenirArt
                      souvenirId={s.id}
                      accentColor={s.accentColor}
                      size={92}
                    />
                  </div>

                  {/* Bold Name + Punchy Stat Tags */}
                  <div className="relative z-10 w-full flex flex-col items-center">
                    <h3 className="font-display text-xl font-bold text-white leading-snug">
                      {lang === 'zh' ? s.cnName : s.name}
                    </h3>
                    <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5">
                      {tags.map((tg, i) => (
                        <span
                          key={i}
                          className={`px-2.5 py-1 text-xs font-bold rounded border ${TAG_STYLE[tg.tone]}`}
                        >
                          {tg.label}
                        </span>
                      ))}
                    </div>
                    <p className="mt-3 text-xs text-[#c7beaa] leading-relaxed">
                      {shortDesc}
                    </p>
                  </div>

                  {/* Bottom CTA Bar */}
                  <div
                    className="relative z-10 mt-5 w-full py-2.5 rounded-lg text-xs font-bold tracking-wider uppercase transition-colors"
                    style={{
                      backgroundColor: `${s.accentColor}26`,
                      color: '#fff8e7',
                      border: `1px solid ${s.accentColor}66`,
                    }}
                  >
                    {t.pickRelic}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // 2. VIVID ROGUELIKE 2x3 CIRCUIT FORGE & BLACK MARKET SHOP
  // =========================================================================
  const nextStageIdx = Math.min(
    STAGE_CONFIGS.length - 1,
    (snapshot.act - 1) * 4 + snapshot.stage,
  );
  const nextCfg = STAGE_CONFIGS[nextStageIdx];
  const reviveCost =
    ECONOMY_BALANCE_SHEET.reviveBaseCost +
    (snapshot.difficulty - 1) * ECONOMY_BALANCE_SHEET.reviveDifficultyStep;
  const freeRerolls = player.shop.freeRerolls ?? 0;
  const canReroll = freeRerolls > 0 || player.gold >= player.shop.rerollCost;

  // Map board gridIndex -> active hotkey [1]/[2]/[3]
  const activeHotkeyByGrid = new Map<number, number>();
  let activeOrdinal = 0;
  for (let i = 0; i < player.board.length; i++) {
    const it = player.board[i];
    if (it && EQUIPMENT_BY_ID[it.defId]?.activeName && activeOrdinal < 3) {
      activeOrdinal += 1;
      activeHotkeyByGrid.set(i, activeOrdinal);
    }
  }

  const gearOffersCount = player.shop.offers.filter((o) => o.kind === 'equipment').length;
  const chipOffersCount = player.shop.offers.filter((o) => o.kind !== 'equipment').length;
  const visibleOffers = player.shop.offers.filter((o) =>
    shopFilter === 'all'
      ? true
      : shopFilter === 'equipment'
        ? o.kind === 'equipment'
        : o.kind !== 'equipment',
  );

  const isLinkBetween = (a: number, b: number) =>
    player.stats.conduitLinks.some(
      (l) =>
        (l.fromGrid === a && l.toGrid === b) ||
        (l.fromGrid === b && l.toGrid === a),
    );

  const getElemLinkBetween = (a: number, b: number) =>
    (player.stats.elementalLinks ?? []).find(
      (l) =>
        (l.fromGrid === a && l.toGrid === b) ||
        (l.fromGrid === b && l.toGrid === a),
    );

  const getElemLabel = (el: ElementalCircuitType) =>
    el === 'volt'
      ? t.elemVolt
      : el === 'frost'
        ? t.elemFrost
        : el === 'venom'
          ? t.elemVenom
          : t.elemPyro;

  const handleGridClick = (gIdx: number) => {
    if (activeTool) {
      if (activeTool === 'A48' || activeTool === 'A47' || activeTool === 'A50') {
        onUseTool(activeTool, gIdx);
        setActiveTool(null);
        soundEngine.playShopBuy();
        return;
      }
    }
    if (selectedGrid === null) {
      setSelectedGrid(gIdx);
    } else if (selectedGrid === gIdx) {
      setSelectedGrid(null);
    } else {
      onSwapBoard(selectedGrid, gIdx);
      setSelectedGrid(null);
    }
  };

  const handleSocketClick = (
    e: React.MouseEvent,
    gIdx: number,
    sIdx: number,
    existingChipUid: string | null,
  ) => {
    e.stopPropagation();
    if (activeTool && (activeTool === 'A45' || activeTool === 'A46' || activeTool === 'A49')) {
      onUseTool(activeTool, gIdx, sIdx);
      setActiveTool(null);
      soundEngine.playShopBuy();
      return;
    }
    if (selectedChipUid) {
      onSocketChip(selectedChipUid, gIdx, sIdx);
      setSelectedChipUid(null);
      return;
    }
    if (existingChipUid) {
      onUnsocketChip(gIdx, sIdx);
    }
  };

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-2.5 md:p-4"
      style={{
        background:
          'radial-gradient(circle at 50% 45%, rgba(16, 18, 28, 0.84) 0%, rgba(6, 7, 12, 0.94) 100%)',
      }}
    >
      <div className="w-full max-w-[1360px] max-h-[95vh] bg-[#10131d] border-2 border-[#c49a4c]/45 rounded-xl flex flex-col overflow-hidden shadow-2xl">
        {/* TOP ORNATE HEADER BAR */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 border-b border-[#c49a4c]/25 bg-[#0b0d14]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[#231d10] border border-[#e3b65a]/60 flex items-center justify-center shrink-0">
              <Sparkles className="w-5 h-5 text-[#f5c969]" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-lg md:text-xl font-bold text-[#fbf4e4] leading-tight truncate">
                {isIntermission
                  ? t.forgeCleared('★'.repeat(snapshot.starRating))
                  : t.forgeTitle}
              </h2>
              <div className="text-xs text-[#b5ae9e] flex items-center gap-2 truncate">
                <span>
                  {t.nextStagePrefix}
                  {getStageDisplayName(nextCfg.act, nextCfg.stage, nextCfg.title, lang)}
                </span>
                {nextCfg.isBoss && (
                  <span className="text-[#fca5a5] font-semibold">· {t.bossBadge}</span>
                )}
              </div>
            </div>
          </div>

          {/* Compact Icon-Driven Combat Power Bar (Instant Visual Feedback) */}
          <div className="hidden xl:flex items-center gap-4 px-4 py-1.5 rounded-lg bg-[#141826] border border-white/10 font-mono-num text-xs">
            <div className="flex items-center gap-1.5" title={t.statDps}>
              <Flame className="w-3.5 h-3.5 text-[#f5b342]" />
              <span className="text-[#9c9689]">{t.statDps}</span>
              <span className="font-bold text-[#fde047] text-sm">{player.stats.estimatedDps}</span>
            </div>
            <div className="flex items-center gap-1.5" title={t.statAtk}>
              <Swords className="w-3.5 h-3.5 text-[#fcd34d]" />
              <span className="font-bold text-white">{player.stats.attackDamage}</span>
            </div>
            <div className="flex items-center gap-1.5" title={t.statCrit}>
              <Sparkles className="w-3.5 h-3.5 text-[#fbbf24]" />
              <span className="font-bold text-[#fbbf24]">{player.stats.critChance}%</span>
            </div>
            <div className="flex items-center gap-1.5" title={t.statCdr}>
              <Zap className="w-3.5 h-3.5 text-[#6ea8fe]" />
              <span className="font-bold text-[#93c5fd]">{player.stats.cdr}%</span>
            </div>
            <div className="flex items-center gap-1.5" title={t.statArmor}>
              <Shield className="w-3.5 h-3.5 text-[#4fd1a5]" />
              <span className="font-bold text-[#6ee7b7]">{player.stats.armor}</span>
            </div>
            <div className="flex items-center gap-1.5" title={t.statEhp}>
              <Heart className="w-3.5 h-3.5 text-[#f87171]" />
              <span className="font-bold text-[#fca5a5]">{player.stats.effectiveHp}</span>
            </div>
          </div>

          {/* Guide Button + Gold Counter + Primary Proceed/Close Action */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              data-testid="open-guide-btn"
              onClick={() => setGuideOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#162135] hover:bg-[#1f2e4a] border border-[#6ea8fe]/45 text-xs font-bold text-[#93c5fd] cursor-pointer transition-colors whitespace-nowrap"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>{t.guideBtn}</span>
            </button>

            <div className="flex items-center gap-2 px-3.5 py-1.5 rounded-lg bg-[#221b0d] border border-[#e8b954]/50 font-mono-num">
              <Coins className="w-4 h-4 text-[#fbbf24]" />
              <span className="text-lg font-extrabold text-[#fde047] leading-none">
                {player.gold}
              </span>
              <span className="text-[11px] text-[#c49a4c]">G</span>
            </div>

            {isIntermission ? (
              <button
                type="button"
                onClick={onReadyNext}
                className={`inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                  player.ready
                    ? 'bg-[#1c3830] text-[#5eead4] border border-[#4fd1a5]/55'
                    : 'bg-[#e0aa40] hover:bg-[#f0be59] text-[#0d0e14]'
                }`}
              >
                <Check className="w-4 h-4" />
                <span>
                  {player.ready
                    ? t.readyCount(
                        snapshot.players.filter((p) => p.ready).length,
                        snapshot.players.length,
                      )
                    : t.nextStageBtn}
                </span>
              </button>
            ) : (
              onClose && (
                <button
                  type="button"
                  onClick={onClose}
                  aria-label={t.closeBoard}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#1c2133] hover:bg-[#272e47] text-sm font-semibold text-[#f0ede6] rounded-lg border border-white/15 cursor-pointer whitespace-nowrap"
                >
                  <X className="w-4 h-4" />
                  <span>{t.closeBoard}</span>
                </button>
              )
            )}
          </div>
        </div>

        {/* MAIN 2-COLUMN GAME ARENA FORGE */}
        <div className="flex-1 overflow-y-auto panel-scroll p-4 grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* LEFT 7 COLS: TACTILE 2×3 CIRCUIT BOARD */}
          <div className="lg:col-span-7 flex flex-col gap-3">
            {/* Compact Stat Bar on < XL viewports */}
            <div className="grid grid-cols-6 gap-2 xl:hidden px-3 py-2 bg-[#0c0e16] border border-white/10 rounded-lg font-mono-num text-xs text-center">
              <div>
                <div className="text-[10px] text-[#8f897e]">{t.statDps}</div>
                <div className="font-bold text-[#fde047]">{player.stats.estimatedDps}</div>
              </div>
              <div>
                <div className="text-[10px] text-[#8f897e]">{t.statAtk}</div>
                <div className="font-bold text-white">{player.stats.attackDamage}</div>
              </div>
              <div>
                <div className="text-[10px] text-[#8f897e]">{t.statCrit}</div>
                <div className="font-bold text-[#fbbf24]">{player.stats.critChance}%</div>
              </div>
              <div>
                <div className="text-[10px] text-[#8f897e]">{t.statCdr}</div>
                <div className="font-bold text-[#93c5fd]">{player.stats.cdr}%</div>
              </div>
              <div>
                <div className="text-[10px] text-[#8f897e]">{t.statArmor}</div>
                <div className="font-bold text-[#6ee7b7]">{player.stats.armor}</div>
              </div>
              <div>
                <div className="text-[10px] text-[#8f897e]">{t.statEhp}</div>
                <div className="font-bold text-[#fca5a5]">{player.stats.effectiveHp}</div>
              </div>
            </div>

            {/* Selection Action Hint */}
            <div className="flex items-center justify-between text-xs text-[#c7beaa] px-1">
              <span>
                {activeTool
                  ? t.hintTool(
                      lang === 'zh'
                        ? CHIP_BY_ID[activeTool]?.cnName ?? activeTool
                        : CHIP_BY_ID[activeTool]?.name ?? activeTool,
                    )
                  : selectedChipUid
                    ? t.hintSocket
                    : selectedGrid !== null
                      ? t.hintSwap
                      : t.hintDefault}
              </span>
              {(activeTool || selectedChipUid || selectedGrid !== null) && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveTool(null);
                    setSelectedChipUid(null);
                    setSelectedGrid(null);
                  }}
                  className="text-[#fde047] font-semibold hover:underline cursor-pointer shrink-0 ml-2"
                >
                  {t.cancelSel}
                </button>
              )}
            </div>

            {/* 2×3 VISUAL EQUIPMENT TILES */}
            <div className="grid grid-cols-3 gap-3.5 relative">
              {[0, 1, 2, 3, 4, 5].map((gIdx) => {
                const item = player.board[gIdx];
                const def = item ? EQUIPMENT_BY_ID[item.defId] : null;
                const locked = player.stats.lockedRightSlots && (gIdx === 2 || gIdx === 5);
                const isSelected = selectedGrid === gIdx;
                const conduits =
                  item && def ? getRotatedConduits(def.conduits, item.conduitRotation) : [];
                const baseMult = item ? player.stats.itemBaseMultiplier[item.uid] ?? 1 : 1;
                const statTags = def ? getEquipmentStatTags(def, lang).slice(0, 2) : [];

                const linkedRight =
                  (gIdx === 0 || gIdx === 1 || gIdx === 3 || gIdx === 4) &&
                  isLinkBetween(gIdx, gIdx + 1);
                const linkedBottom = gIdx < 3 && isLinkBetween(gIdx, gIdx + 3);
                const elemRight =
                  gIdx === 0 || gIdx === 1 || gIdx === 3 || gIdx === 4
                    ? getElemLinkBetween(gIdx, gIdx + 1)
                    : undefined;
                const elemBottom = gIdx < 3 ? getElemLinkBetween(gIdx, gIdx + 3) : undefined;
                const quadHex = def ? QUAD_COLOR[def.quadrant] : '#c49a4c';
                const itemElem = def ? getEquipmentElement(def.id) : null;
                const activeHotkey = activeHotkeyByGrid.get(gIdx);

                return (
                  <div
                    key={gIdx}
                    onMouseEnter={() => {
                      if (selectedGrid !== null && selectedGrid !== gIdx) {
                        setPreviewAction({
                          kind: 'swap_slots',
                          fromGrid: selectedGrid,
                          toGrid: gIdx,
                        });
                      } else {
                        setPreviewAction(null);
                      }
                      if (def) {
                        const recipe = getRecipeNames(def, lang);
                        const activeStr = def.activeName
                          ? `⚡ ${t.activeGearBadge} [${activeHotkey ?? '-'}] ${def.activeName} (${def.activeCooldown ?? 14}s): ${def.activeDesc ?? ''}`
                          : '';
                        setHoverDetail({
                          title: `${lang === 'zh' ? stripStar(def.cnName) : def.name} (T${def.tier} · ${QUADRANT_LABEL[lang][def.quadrant]})`,
                          subtitle: `${activeStr}${activeStr ? ' · ' : ''}${def.passiveDesc}${recipe ? ` · ${recipe}` : ''}`,
                          accent: quadHex,
                        });
                      }
                    }}
                    onMouseLeave={() => setPreviewAction(null)}
                    className={`relative p-2.5 rounded-xl border-2 min-h-[166px] flex flex-col justify-between transition-all ${
                      locked
                        ? 'bg-[#0b0c12] border-[#ef4444]/35 opacity-45'
                        : isSelected
                          ? 'bg-[#22283d] border-[#fde047] shadow-lg'
                          : def
                            ? 'bg-[#161a28] hover:bg-[#1b2032]'
                            : 'bg-[#0e111a] border-dashed border-white/15 hover:border-[#e8b954]/50'
                    }`}
                    style={
                      def && !isSelected && !locked
                        ? {
                            borderColor:
                              def.tier === 3
                                ? 'rgba(253, 224, 71, 0.72)'
                                : def.tier === 2
                                  ? `${quadHex}80`
                                  : 'rgba(255, 255, 255, 0.16)',
                          }
                        : undefined
                    }
                  >
                    {/* Glowing Brass Conduit Ports */}
                    {conduits.includes('top') && (
                      <span className="absolute -top-1.5 left-1/2 -translate-x-1/2 w-6 h-2 rounded-xs bg-[#f5c969] border border-[#0b0d14]" />
                    )}
                    {conduits.includes('bottom') && (
                      <span className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 w-6 h-2 rounded-xs bg-[#f5c969] border border-[#0b0d14]" />
                    )}
                    {conduits.includes('left') && (
                      <span className="absolute top-1/2 -left-1.5 -translate-y-1/2 w-2 h-6 rounded-xs bg-[#f5c969] border border-[#0b0d14]" />
                    )}
                    {conduits.includes('right') && (
                      <span className="absolute top-1/2 -right-1.5 -translate-y-1/2 w-2 h-6 rounded-xs bg-[#f5c969] border border-[#0b0d14]" />
                    )}

                    {/* Animated Powered Emerald Conduit Pipes */}
                    {linkedRight && (
                      <span
                        aria-hidden="true"
                        className="conduit-pulse absolute top-1/2 -right-4 -translate-y-1/2 w-4.5 h-2 rounded-xs bg-[#4fd1a5] z-10 shadow-[0_0_10px_#4fd1a5]"
                      />
                    )}
                    {linkedBottom && (
                      <span
                        aria-hidden="true"
                        className="conduit-pulse absolute -bottom-4 left-1/2 -translate-x-1/2 w-2 h-4.5 rounded-xs bg-[#4fd1a5] z-10 shadow-[0_0_10px_#4fd1a5]"
                      />
                    )}

                    {/* Elemental Resonance Bridges between adjacent matching circuits */}
                    {elemRight && (
                      <span
                        aria-hidden="true"
                        style={{
                          backgroundColor: ELEM_META[elemRight.element].hex,
                          boxShadow: `0 0 8px ${ELEM_META[elemRight.element].hex}`,
                        }}
                        className={`conduit-pulse absolute ${linkedRight ? 'top-[32%]' : 'top-1/2'} -right-4 -translate-y-1/2 w-4 h-1.5 rounded-full z-10`}
                      />
                    )}
                    {elemBottom && (
                      <span
                        aria-hidden="true"
                        style={{
                          backgroundColor: ELEM_META[elemBottom.element].hex,
                          boxShadow: `0 0 8px ${ELEM_META[elemBottom.element].hex}`,
                        }}
                        className={`conduit-pulse absolute -bottom-4 ${linkedBottom ? 'left-[32%]' : 'left-1/2'} -translate-x-1/2 w-1.5 h-4 rounded-full z-10`}
                      />
                    )}

                    {locked ? (
                      <div className="my-auto text-center text-xs font-semibold text-[#fca5a5]">
                        {t.lockedSlot}
                      </div>
                    ) : !item || !def ? (
                      <button
                        type="button"
                        onClick={() => handleGridClick(gIdx)}
                        className="w-full h-full min-h-[140px] flex flex-col items-center justify-center gap-1 text-xs text-[#7c776e] hover:text-[#fde047] cursor-pointer transition-colors"
                      >
                        <span className="text-lg font-mono-num opacity-45">+</span>
                        <span>
                          {selectedGrid !== null ? t.moveHere(gIdx + 1) : t.emptySlot(gIdx + 1)}
                        </span>
                      </button>
                    ) : (
                      <>
                        {/* Top Visual Header: Big Weapon Art + Stars + Element Badge + Title + Sell */}
                        <div className="flex items-start gap-2">
                          <button
                            type="button"
                            onClick={() => handleGridClick(gIdx)}
                            className="flex items-start gap-2 min-w-0 flex-1 text-left cursor-pointer group"
                          >
                            <EquipmentArt def={def} size={46} />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1 text-[10px] font-mono-num">
                                <span style={{ color: quadHex }}>
                                  {'★'.repeat(def.tier)}
                                </span>
                                {itemElem && (
                                  <span
                                    style={{
                                      color: ELEM_META[itemElem].hex,
                                      backgroundColor: ELEM_META[itemElem].bg,
                                      borderColor: ELEM_META[itemElem].border,
                                    }}
                                    className="px-1 py-0.5 text-[9px] font-bold rounded border leading-none"
                                  >
                                    {ELEM_META[itemElem].glyph} {getElemLabel(itemElem)}
                                  </span>
                                )}
                                {baseMult > 1 && (
                                  <span className="px-1 rounded bg-[#362a0f] text-[#fde047] font-bold">
                                    ×{baseMult}
                                  </span>
                                )}
                              </div>
                              <div className="text-xs font-bold text-white truncate group-hover:text-[#fde68a]">
                                {lang === 'zh' ? stripStar(def.cnName) : def.name}
                              </div>
                              <div className="mt-1 flex flex-wrap gap-1">
                                {statTags.map((tg, idx) => (
                                  <span
                                    key={idx}
                                    className={`px-1.5 py-0.5 text-[10px] font-semibold rounded border leading-none ${TAG_STYLE[tg.tone]}`}
                                  >
                                    {tg.label}
                                  </span>
                                ))}
                              </div>
                              {def.activeName && (
                                <div className="mt-1 inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#2a210f] border border-[#f5c969]/50 text-[10px] font-bold text-[#fde047] max-w-full truncate">
                                  <Zap className="w-2.5 h-2.5 shrink-0" />
                                  <span className="truncate">
                                    {activeHotkey ? `[${activeHotkey}] ` : ''}
                                    {def.activeName}
                                  </span>
                                </div>
                              )}
                            </div>
                          </button>
                          <button
                            type="button"
                            aria-label={t.sellFor(
                              Math.round(def.cost * ECONOMY_BALANCE_SHEET.sellRefundRate),
                            )}
                            title={t.sellFor(
                              Math.round(def.cost * ECONOMY_BALANCE_SHEET.sellRefundRate),
                            )}
                            onMouseEnter={(e) => {
                              e.stopPropagation();
                              setPreviewAction({ kind: 'sell_slot', gridIndex: gIdx });
                            }}
                            onMouseLeave={() => setPreviewAction(null)}
                            onClick={() => onSellEquipment(gIdx)}
                            className="p-1 text-[#7f7a70] hover:text-[#f87171] cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        {/* Tactile Gem Sockets Row (2 / 4 / 6) */}
                        <div className="mt-2 grid grid-cols-2 gap-1.5">
                          {item.sockets.map((chip, sIdx) => {
                            const cDef = chip ? CHIP_BY_ID[chip.chipId] : null;
                            const mult = chip ? player.stats.chipEffectivePower[chip.uid] ?? 1 : 1;
                            const isChipSel = chip && selectedChipUid === chip.uid;
                            const chipElem = cDef ? getChipElement(cDef.id) : null;
                            const gemDotColor = chipElem
                              ? ELEM_META[chipElem].hex
                              : cDef?.isOverclock
                                ? '#e86f58'
                                : '#6ea8fe';
                            return (
                              <button
                                key={sIdx}
                                type="button"
                                onMouseEnter={(e) => {
                                  e.stopPropagation();
                                  if (selectedChipUid) {
                                    const benchCh = player.shop.chipBench.find(
                                      (b) => b.uid === selectedChipUid,
                                    );
                                    if (benchCh) {
                                      setPreviewAction({
                                        kind: 'socket_chip',
                                        chipId: benchCh.chipId,
                                        level: benchCh.level,
                                        targetGrid: gIdx,
                                        targetSocket: sIdx,
                                      });
                                    }
                                  } else if (cDef && chip) {
                                    setPreviewAction({
                                      kind: 'unsocket_chip',
                                      gridIndex: gIdx,
                                      socketIndex: sIdx,
                                    });
                                    const tags = getChipTags(cDef, lang);
                                    setHoverDetail({
                                      title: `${lang === 'zh' ? cDef.cnName : cDef.name} Lv.${chip.level}${mult > 1 ? ` (×${mult})` : ''}`,
                                      subtitle: tags.map((x) => x.label).join(' · '),
                                      accent: gemDotColor,
                                    });
                                  }
                                }}
                                onMouseLeave={() => setPreviewAction(null)}
                                onClick={(e) =>
                                  handleSocketClick(e, gIdx, sIdx, chip?.uid ?? null)
                                }
                                className={`flex items-center gap-1.5 px-2 py-1 rounded-md text-left text-[10px] border truncate transition-colors cursor-pointer ${
                                  !chip
                                    ? 'bg-[#0b0d14] border-dashed border-white/15 text-[#646058] hover:border-[#fde047]'
                                    : isChipSel
                                      ? 'bg-[#2f2642] border-[#fde047] text-white'
                                      : cDef?.isOverclock
                                        ? 'bg-[#2f131b] border-[#f43f5e]/55 text-[#fecdd3]'
                                        : cDef?.pool === 'topology'
                                          ? 'bg-[#262011] border-[#e8b954]/55 text-[#fef08a]'
                                          : 'bg-[#132234] border-[#6ea8fe]/45 text-[#dbeafe]'
                                }`}
                              >
                                <span
                                  aria-hidden="true"
                                  className="w-2 h-2 rounded-full shrink-0"
                                  style={{
                                    backgroundColor: chip ? gemDotColor : 'rgba(255,255,255,0.14)',
                                  }}
                                />
                                {chip && cDef ? (
                                  <span className="truncate font-medium">
                                    <span className="font-mono-num text-[#fde047] mr-1">
                                      L{chip.level}
                                    </span>
                                    {lang === 'zh' ? cDef.cnName : cDef.name}
                                  </span>
                                ) : (
                                  <span>+</span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Active Conduits + Chip Bench + Hover Inspector */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {/* Active Elemental Resonances & Conduit Links */}
              <div className="p-3 bg-[#0c0f17] border border-white/10 rounded-xl flex flex-col gap-2">
                {/* Elemental Resonance & Dual Reactions */}
                <div>
                  <div className="text-xs font-bold text-[#fde68a] mb-1.5 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-[#f5b342]" />
                    <span>
                      {t.elementalTitle} ({(player.stats.elementalLinks ?? []).length})
                    </span>
                  </div>
                  {(player.stats.elementalResonances ?? []).length === 0 ? (
                    <p className="text-[11px] text-[#8f897e] leading-snug">{t.elementalEmpty}</p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {(player.stats.elementalResonances ?? []).map((res) => {
                        const meta = ELEM_META[res.element];
                        return (
                          <span
                            key={res.element}
                            onMouseEnter={() =>
                              setHoverDetail({
                                title: `${meta.glyph} ${lang === 'zh' ? res.cnName : res.name} Lv.${res.tier} (${res.links}×)`,
                                subtitle: lang === 'zh' ? res.cnSummary : res.summary,
                                accent: meta.hex,
                              })
                            }
                            style={{
                              backgroundColor: meta.bg,
                              borderColor: meta.border,
                              color: meta.hex,
                            }}
                            className="px-2 py-1 text-[11px] font-bold rounded-md border inline-flex items-center gap-1 cursor-default"
                          >
                            <span>{meta.glyph}</span>
                            <span>{lang === 'zh' ? res.cnName : res.name}</span>
                            <span className="font-mono-num text-[10px] opacity-90">
                              Lv.{res.tier}
                            </span>
                          </span>
                        );
                      })}
                      {(player.stats.elementalReactions ?? []).map((rx) => (
                        <span
                          key={rx.id}
                          onMouseEnter={() =>
                            setHoverDetail({
                              title: `✦ ${lang === 'zh' ? rx.cnName : rx.name} (${t.elemReactionBadge})`,
                              subtitle: lang === 'zh' ? rx.cnSummary : rx.summary,
                              accent: '#fde047',
                            })
                          }
                          className="px-2 py-1 text-[11px] font-bold rounded-md border bg-[#261f10] border-[#fde047]/65 text-[#fef08a] inline-flex items-center gap-1 cursor-default"
                        >
                          <span>✦</span>
                          <span>{lang === 'zh' ? rx.cnName : rx.name}</span>
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Conduit Links */}
                <div className="pt-1.5 border-t border-white/10">
                  <div className="text-xs font-bold text-[#5eead4] mb-1.5 flex items-center gap-1.5">
                    <Zap className="w-3.5 h-3.5" />
                    <span>
                      {t.conduitsTitle} ({player.stats.conduitLinks.length})
                    </span>
                  </div>
                  {player.stats.conduitLinks.length === 0 ? (
                    <p className="text-[11px] text-[#8f897e] leading-snug">{t.conduitsEmpty}</p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {player.stats.conduitLinks.map((lk, i) => {
                        const loc = getResonanceDisplayName(
                          lk.resonanceId,
                          lk.resonanceName,
                          lk.description,
                          lang,
                        );
                        return (
                          <span
                            key={i}
                            onMouseEnter={() =>
                              setHoverDetail({
                                title: loc.name,
                                subtitle: loc.desc,
                                accent: '#4fd1a5',
                              })
                            }
                            className="px-2 py-1 text-[11px] font-semibold rounded-md bg-[#112a24] border border-[#4fd1a5]/45 text-[#a7f3d0]"
                          >
                            ⚡ {loc.name}
                          </span>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* Chip Bench & Tools */}
              <div className="p-3 bg-[#0c0f17] border border-white/10 rounded-xl">
                <div className="text-xs font-bold text-[#fde68a] mb-1.5">
                  {t.benchTitle} ({player.shop.chipBench.length + player.shop.toolInventory.length})
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {player.shop.chipBench.map((ch) => {
                    const def = CHIP_BY_ID[ch.chipId];
                    const active = selectedChipUid === ch.uid;
                    return (
                      <button
                        key={ch.uid}
                        type="button"
                        onClick={() => setSelectedChipUid(active ? null : ch.uid)}
                        onMouseEnter={() => {
                          if (def) {
                            setPreviewAction({
                              kind: 'socket_chip',
                              chipId: def.id,
                              level: ch.level,
                            });
                            setHoverDetail({
                              title: `${lang === 'zh' ? def.cnName : def.name} Lv.${ch.level}`,
                              subtitle: getChipTags(def, lang)
                                .map((x) => x.label)
                                .join(' · '),
                              accent: '#6ea8fe',
                            });
                          }
                        }}
                        onMouseLeave={() => setPreviewAction(null)}
                        className={`px-2.5 py-1 text-[11px] rounded-md border cursor-pointer font-medium transition-colors ${
                          active
                            ? 'bg-[#e0aa40] text-[#0d0e14] border-[#fef08a] font-bold'
                            : 'bg-[#192033] text-[#e8e3d8] border-white/15 hover:border-[#fde047]'
                        }`}
                      >
                        <span className="font-mono-num mr-1">L{ch.level}</span>
                        {lang === 'zh' ? def?.cnName : def?.name}
                      </button>
                    );
                  })}
                  {player.shop.toolInventory.map((tId, idx) => {
                    const def = CHIP_BY_ID[tId];
                    const active = activeTool === tId;
                    return (
                      <button
                        key={`${tId}_${idx}`}
                        type="button"
                        onClick={() => setActiveTool(active ? null : tId)}
                        onMouseEnter={() => {
                          if (def) {
                            setHoverDetail({
                              title: lang === 'zh' ? def.cnName : def.name,
                              subtitle: getChipTags(def, lang)[0]?.label ?? def.summary,
                              accent: '#4fd1a5',
                            });
                          }
                        }}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] rounded-md border cursor-pointer font-semibold ${
                          active
                            ? 'bg-[#4fd1a5] text-[#0d0e14] border-white'
                            : 'bg-[#142b26] text-[#6ee7b7] border-[#4fd1a5]/50 hover:border-white'
                        }`}
                      >
                        <Wrench className="w-3 h-3" />
                        <span>{lang === 'zh' ? def?.cnName.replace(/^🔧\s*/, '') : def?.name}</span>
                      </button>
                    );
                  })}
                  {player.shop.chipBench.length === 0 &&
                    player.shop.toolInventory.length === 0 && (
                      <span className="text-[11px] text-[#7c776e]">{t.benchEmpty}</span>
                    )}
                </div>
              </div>
            </div>

            {/* Live Stat (+/-) & Effect (+/-) Diff Inspector */}
            <div
              data-testid="live-diff-inspector"
              className="px-3.5 py-2.5 rounded-xl bg-[#0b0d14] border border-[#c49a4c]/35 text-xs min-h-[78px] flex flex-col justify-center gap-1.5"
            >
              {previewDiff ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-[#fde68a]">
                      {lang === 'zh' ? previewDiff.cnTitle : previewDiff.title}
                    </span>
                    <span className="text-[11px] text-[#9c9689] truncate">
                      {lang === 'zh' ? previewDiff.cnSubtitle : previewDiff.subtitle}
                    </span>
                  </div>

                  {/* Numeric Stat (+/-) Delta Chips */}
                  <div className="flex flex-wrap items-center gap-1.5 font-mono-num">
                    {previewDiff.statDeltas.length > 0 ? (
                      previewDiff.statDeltas.map((sd) => {
                        const pos = sd.delta > 0;
                        const fmtVal = (v: number) =>
                          sd.decimals ? v.toFixed(sd.decimals) : String(Math.round(v));
                        return (
                          <span
                            key={sd.key}
                            className={`px-2 py-0.5 rounded border text-[11px] font-bold ${
                              pos
                                ? 'bg-[#0f2b20] border-[#34d399]/50 text-[#6ee7b7]'
                                : 'bg-[#33131b] border-[#f43f5e]/55 text-[#fda4af]'
                            }`}
                          >
                            {lang === 'zh' ? sd.cnLabel : sd.label}{' '}
                            {pos ? '+' : ''}
                            {fmtVal(sd.delta)}
                            {sd.suffix ?? ''}
                          </span>
                        );
                      })
                    ) : (
                      <span className="text-[11px] text-[#8f897e]">
                        {t.previewNoStatDelta}
                      </span>
                    )}
                  </div>

                  {/* Effect (+/-) Synergy, Active & Curse Deltas */}
                  {(previewDiff.addedEffects.length > 0 ||
                    previewDiff.removedEffects.length > 0) && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {previewDiff.addedEffects.map((ef, idx) => (
                        <span
                          key={`add_${idx}`}
                          className={`px-2 py-0.5 rounded border text-[11px] font-semibold ${
                            ef.tone === 'active'
                              ? 'bg-[#2c210d] border-[#f5c969]/55 text-[#fde047]'
                              : ef.tone === 'synergy'
                                ? 'bg-[#122640] border-[#60a5fa]/55 text-[#93c5fd]'
                                : 'bg-[#102c22] border-[#34d399]/45 text-[#6ee7b7]'
                          }`}
                        >
                          + {lang === 'zh' ? ef.cnText : ef.text}
                        </span>
                      ))}
                      {previewDiff.removedEffects.map((ef, idx) => (
                        <span
                          key={`rem_${idx}`}
                          className="px-2 py-0.5 rounded border text-[11px] font-semibold bg-[#33131b] border-[#f43f5e]/55 text-[#fda4af]"
                        >
                          - {lang === 'zh' ? ef.cnText : ef.text}
                        </span>
                      ))}
                    </div>
                  )}
                </>
              ) : hoverDetail ? (
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className="font-bold shrink-0"
                    style={{ color: hoverDetail.accent }}
                  >
                    {hoverDetail.title}
                  </span>
                  <span className="text-white/25">·</span>
                  <span className="text-[#c7beaa] leading-snug">{hoverDetail.subtitle}</span>
                </div>
              ) : (
                <span className="text-[#7c776e]">{t.hoverTipDefault}</span>
              )}
            </div>
          </div>

          {/* RIGHT 5 COLS: VIVID ROGUELIKE BLACK MARKET SHOP (8 OFFERS + FILTERS) */}
          <div className="lg:col-span-5 flex flex-col gap-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="font-display text-base font-bold text-[#fbf4e4]">
                  {t.shopTitle}
                </h3>
                <div className="text-[11px] text-[#a59f93]">
                  {t.shopSub(player.shop.bansRemaining)}
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playShopBuy();
                    onBuyRevive();
                  }}
                  disabled={player.gold < reviveCost}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-[#24161b] hover:bg-[#331e24] disabled:opacity-35 text-xs font-semibold text-[#fca5a5] border border-[#e86f58]/45 rounded-lg cursor-pointer font-mono-num whitespace-nowrap shrink-0"
                >
                  <Heart className="w-3.5 h-3.5 shrink-0" />
                  <span>{t.buyLife(reviveCost)}</span>
                </button>
                <button
                  type="button"
                  data-testid="reroll-btn"
                  onClick={onReroll}
                  disabled={!canReroll}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 disabled:opacity-35 text-xs font-bold rounded-lg cursor-pointer font-mono-num whitespace-nowrap shrink-0 transition-colors ${
                    freeRerolls > 0
                      ? 'bg-[#34d399] hover:bg-[#6ee7b7] text-[#071612]'
                      : 'bg-[#e0aa40] hover:bg-[#f0be59] text-[#0d0e14]'
                  }`}
                >
                  <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {freeRerolls > 0
                      ? t.freeReroll(freeRerolls)
                      : t.reroll(player.shop.rerollCost)}
                  </span>
                </button>
              </div>
            </div>

            {/* Shop Filter Tabs (All / Gear / Chips) */}
            <div className="flex items-center gap-1.5">
              {(
                [
                  { id: 'all', label: t.filterAll(player.shop.offers.length) },
                  { id: 'equipment', label: t.filterGear(gearOffersCount) },
                  { id: 'chip', label: t.filterChips(chipOffersCount) },
                ] as const
              ).map((tab) => {
                const active = shopFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setShopFilter(tab.id)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-bold border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#262b40] border-[#f5c969] text-[#fde68a]'
                        : 'bg-[#0e111a] border-white/10 text-[#9c9689] hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {/* Vivid Minimal-Text Roguelike Offer Cards */}
            <div className="space-y-2 max-h-[560px] overflow-y-auto panel-scroll pr-1">
              {visibleOffers.length === 0 ? (
                <div className="p-8 bg-[#0c0f17] border border-white/10 rounded-xl text-center text-xs text-[#8f897e]">
                  {t.shopEmpty}
                </div>
              ) : (
                visibleOffers.map((offer) => {
                  const isEq = offer.kind === 'equipment';
                  const eq = isEq ? EQUIPMENT_BY_ID[offer.defId] : null;
                  const ch = !isEq ? CHIP_BY_ID[offer.defId] : null;
                  const canAfford = player.gold >= offer.cost;

                  const accent =
                    isEq && eq
                      ? eq.tier === 3
                        ? '#fde047'
                        : QUAD_COLOR[eq.quadrant]
                      : ch?.isOverclock
                        ? '#fb7185'
                        : ch?.isTool
                          ? '#4fd1a5'
                          : ch?.pool === 'topology'
                            ? '#f5b342'
                            : '#6ea8fe';

                  const statTags =
                    isEq && eq
                      ? getEquipmentStatTags(eq, lang)
                      : ch
                        ? getChipTags(ch, lang)
                        : [];

                  const itemName = isEq
                    ? lang === 'zh'
                      ? stripStar(eq?.cnName ?? '')
                      : eq?.name
                    : lang === 'zh'
                      ? ch?.cnName.replace(/^🔧\s*/, '')
                      : ch?.name;

                  const offerElem =
                    isEq && eq
                      ? getEquipmentElement(eq.id)
                      : ch && !ch.isTool
                        ? getChipElement(ch.id)
                        : null;

                  return (
                    <div
                      key={offer.offerId}
                      data-shop-offer={offer.defId}
                      onMouseEnter={() => {
                        if (eq) {
                          setPreviewAction({ kind: 'equip_offer', defId: eq.id });
                          const rec = getRecipeNames(eq, lang);
                          setHoverDetail({
                            title: `${itemName} · ${QUADRANT_LABEL[lang][eq.quadrant]} T${eq.tier}`,
                            subtitle: `${eq.activeName ? `⚡ ${eq.activeName} (${eq.activeCooldown ?? 14}s) · ` : ''}${eq.passiveDesc}${rec ? ` · ${rec}` : ''}`,
                            accent,
                          });
                        } else if (ch) {
                          setPreviewAction({ kind: 'socket_chip', chipId: ch.id, level: 1 });
                          setHoverDetail({
                            title: `${itemName} (${ch.id})`,
                            subtitle: ch.isOverclock
                              ? `${statTags.map((x) => x.label).join(' | ')}`
                              : lang === 'zh'
                                ? statTags[0]?.label ?? ch.summary
                                : ch.summary,
                            accent,
                          });
                        }
                      }}
                      onMouseLeave={() => setPreviewAction(null)}
                      className="p-2.5 rounded-xl border-2 bg-[#161a28] hover:bg-[#1c2134] transition-colors flex items-center gap-3"
                      style={{ borderColor: `${accent}55` }}
                    >
                      {/* Big Vivid Game Artwork */}
                      {isEq && eq ? (
                        <EquipmentArt def={eq} size={50} />
                      ) : ch ? (
                        <ChipArt def={ch} size={48} />
                      ) : null}

                      {/* Center: Name + Visual Tags (Zero Paragraphs!) */}
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-sm font-bold text-white truncate">
                            {itemName}
                          </span>
                          <span
                            className="text-[11px] font-mono-num font-bold shrink-0"
                            style={{ color: accent }}
                          >
                            {isEq && eq
                              ? '★'.repeat(eq.tier)
                              : ch?.isTool
                                ? t.toolBadge
                                : ch?.isOverclock
                                  ? t.overclockBadge
                                  : ch
                                    ? POOL_LABEL[lang][ch.pool]
                                    : ''}
                          </span>
                          {offerElem && (
                            <span
                              style={{
                                color: ELEM_META[offerElem].hex,
                                backgroundColor: ELEM_META[offerElem].bg,
                                borderColor: ELEM_META[offerElem].border,
                              }}
                              className="px-1.5 py-0.5 text-[10px] font-bold rounded border leading-none shrink-0"
                            >
                              {ELEM_META[offerElem].glyph} {getElemLabel(offerElem)}
                            </span>
                          )}
                          {offer.pullMultiplier > 1 && (
                            <span className="px-1.5 py-0.5 text-[10px] font-bold rounded bg-[#102d24] text-[#5eead4] border border-[#34d399]/40">
                              {t.pullTag(offer.pullMultiplier)}
                            </span>
                          )}
                          {offer.isRecipeCombine && (
                            <span className="px-1.5 py-0.5 text-[10px] font-bold rounded bg-[#33270d] text-[#fde047] border border-[#eab308]/50">
                              {t.autoCombine}
                            </span>
                          )}
                          {offer.isUpgradeMerge && (
                            <span className="px-1.5 py-0.5 text-[10px] font-bold rounded bg-[#142544] text-[#93c5fd] border border-[#60a5fa]/50">
                              {t.upgradeMerge}
                            </span>
                          )}
                        </div>

                        {/* Color-Coded Minimal-Text Stat Tags + Active Skill Badge */}
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          {statTags.map((tg, i) => (
                            <span
                              key={i}
                              className={`px-2 py-0.5 text-[11px] font-semibold rounded border leading-tight ${TAG_STYLE[tg.tone]}`}
                            >
                              {tg.label}
                            </span>
                          ))}
                          {isEq && eq?.activeName && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-bold rounded border bg-[#2c210e] border-[#f5c969]/55 text-[#fde047] leading-tight">
                              <Zap className="w-2.5 h-2.5 shrink-0" />
                              <span>
                                {t.activeGearBadge}: {eq.activeName} ({eq.activeCooldown ?? 14}s)
                              </span>
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Right: Buy Gold Button + Compact Pin/Ban */}
                      <div className="flex flex-col items-end gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={!canAfford}
                          onClick={() => {
                            soundEngine.playShopBuy();
                            onBuyOffer(offer.offerId);
                          }}
                          className="min-w-[68px] px-3 py-1.5 bg-[#e0aa40] hover:bg-[#f0be59] disabled:opacity-30 text-[#0d0e14] font-mono-num font-extrabold text-xs rounded-lg cursor-pointer whitespace-nowrap shadow-sm"
                        >
                          {t.buyBtn(offer.cost)}
                        </button>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onTogglePin(offer.offerId)}
                            className={`inline-flex items-center gap-0.5 px-2 py-0.5 text-[10px] font-semibold rounded border cursor-pointer ${
                              offer.pinned
                                ? 'bg-[#2f2511] text-[#fde047] border-[#e8b954]/60'
                                : 'bg-[#0e1018] text-[#9c9689] border-white/10 hover:text-white'
                            }`}
                          >
                            <Pin className="w-2.5 h-2.5" />
                            <span>{offer.pinned ? t.pinned : t.pin}</span>
                          </button>

                          {isEq && player.shop.bansRemaining > 0 && (
                            <button
                              type="button"
                              onClick={() => onBanOffer(offer.offerId)}
                              className="inline-flex items-center gap-0.5 px-2 py-0.5 text-[10px] font-semibold rounded border bg-[#0e1018] text-[#fca5a5] border-white/10 hover:border-[#ef4444]/60 cursor-pointer"
                            >
                              <Ban className="w-2.5 h-2.5" />
                              <span>{t.ban}</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>

      {/* IN-FORGE CIRCUIT MECHANICS & BUILD/PRICE BALANCE SHEET MODAL */}
      {guideOpen && (
        <div
          data-testid="circuit-guide-modal"
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(6, 8, 13, 0.88)' }}
          onClick={() => setGuideOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-4xl max-h-[88vh] bg-[#111522] border-2 border-[#c49a4c]/60 rounded-xl flex flex-col overflow-hidden shadow-2xl"
          >
            <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-white/12 bg-[#0b0d14]">
              <div className="flex items-center gap-2.5">
                <BookOpen className="w-5 h-5 text-[#f5c969]" />
                <h3 className="font-display text-lg font-bold text-[#fbf4e4]">
                  {t.guideTitle}
                </h3>
              </div>
              <button
                type="button"
                aria-label="Close Guide"
                onClick={() => setGuideOpen(false)}
                className="p-1.5 rounded-lg bg-[#1c2133] hover:bg-[#2a314b] text-[#e2ddd0] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Guide Tabs */}
            <div className="flex items-center gap-2 px-5 pt-3 border-b border-white/10 bg-[#0e111b]">
              <button
                type="button"
                data-guide-tab="circuit"
                onClick={() => setGuideTab('circuit')}
                className={`px-4 py-2 text-xs font-bold border-b-2 transition-colors cursor-pointer ${
                  guideTab === 'circuit'
                    ? 'border-[#f5c969] text-[#fde68a]'
                    : 'border-transparent text-[#9c9689] hover:text-white'
                }`}
              >
                {t.guideTabCircuit}
              </button>
              <button
                type="button"
                data-guide-tab="economy"
                onClick={() => setGuideTab('economy')}
                className={`px-4 py-2 text-xs font-bold border-b-2 transition-colors cursor-pointer ${
                  guideTab === 'economy'
                    ? 'border-[#f5c969] text-[#fde68a]'
                    : 'border-transparent text-[#9c9689] hover:text-white'
                }`}
              >
                {t.guideTabEconomy}
              </button>
            </div>

            <div className="flex-1 overflow-y-auto panel-scroll p-5">
              {guideTab === 'circuit' ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  <div className="p-4 rounded-xl bg-[#151a2a] border border-[#f5c969]/35 space-y-2">
                    <div className="font-display text-sm font-bold text-[#fde047] flex items-center gap-2">
                      <Zap className="w-4 h-4" />
                      <span>
                        {lang === 'zh'
                          ? '1. 装备主动技 [1] [2] [3]'
                          : '1. Active Gear Hotkeys [1] [2] [3]'}
                      </span>
                    </div>
                    <p className="text-[#d6cfc0] leading-relaxed">
                      {lang === 'zh'
                        ? '每件 T1 / T2 / T3 装备都拥有独立的主动战斗技能（如闪电斩、陨石轰击、磁暴护盾、全队治疗）。装备后，前 3 件主动装备会自动绑定到屏幕下方快捷栏 [1] / [2] / [3]，按数字键或鼠标点击即可瞬间释放！'
                        : 'Every T1, T2, and T3 item carries a real combat Active Skill (dash bursts, shields, meteor novas, heals). The first 3 equipped items automatically bind to [1], [2], and [3] on your HUD action dock — press 1/2/3 or click to trigger!'}
                    </p>
                  </div>

                  <div className="p-4 rounded-xl bg-[#151a2a] border border-[#4fd1a5]/35 space-y-2">
                    <div className="font-display text-sm font-bold text-[#5eead4] flex items-center gap-2">
                      <Sparkles className="w-4 h-4" />
                      <span>
                        {lang === 'zh'
                          ? '2. 2×3 黄铜导管对齐共鸣'
                          : '2. 2×3 Brass Conduit Alignment'}
                      </span>
                    </div>
                    <p className="text-[#d6cfc0] leading-relaxed">
                      {lang === 'zh'
                        ? 'T2 装备带 2 个金边导管口，T3 装备带四向全导管。点击两格即可自由互换位置，当相邻装备的金边接口面对面相连时，会亮起翡翠导管并激活跨系共鸣（魔剑士、重装引擎、星界涌动等）。可用【导管扳手】顺时针旋转接口方向。'
                        : 'T2 gear has 2 brass edge ports and T3 gear has all 4. Click any two slots to swap positions; when adjacent brass ports touch, an emerald conduit lights up and activates cross-quadrant synergies. Use the Conduit Wrench tool to rotate ports 90°.'}
                    </p>
                  </div>

                  <div className="p-4 rounded-xl bg-[#151a2a] border border-[#6ea8fe]/35 space-y-2">
                    <div className="font-display text-sm font-bold text-[#93c5fd] flex items-center gap-2">
                      <Flame className="w-4 h-4" />
                      <span>
                        {lang === 'zh'
                          ? '3. 四元素共鸣 & 双元素反应'
                          : '3. Elemental Resonance & Dual Reactions'}
                      </span>
                    </div>
                    <p className="text-[#d6cfc0] leading-relaxed">
                      {lang === 'zh'
                        ? '所有装备与芯片都归属 ⚡雷弧 / ❄霜寒 / ☣剧毒 / 🔥炽焰 之一。相邻槽位存在同元素装备或芯片即激活 Lv.1 / Lv.2 / Lv.3 元素共鸣；同时激活两种元素还会触发强力双元素反应（超导、超载、融化、瘟疫之火等）！'
                        : 'All gear and chips carry ⚡Volt, ❄Frost, ☣Venom, or 🔥Pyro affinity. Adjacent matching circuits unlock Lv.1/2/3 Elemental Resonance, and pairing two active elements triggers Dual Reactions (Superconduct, Overload, Meltdown, Biosurge, etc.).'}
                    </p>
                  </div>

                  <div className="p-4 rounded-xl bg-[#151a2a] border border-[#e86f58]/35 space-y-2">
                    <div className="font-display text-sm font-bold text-[#fca5a5] flex items-center gap-2">
                      <Wrench className="w-4 h-4" />
                      <span>
                        {lang === 'zh'
                          ? '4. 芯片自动融合 & 实时 +/- 预览'
                          : '4. Chip Auto-Merge & Live +/- Diffs'}
                      </span>
                    </div>
                    <p className="text-[#d6cfc0] leading-relaxed">
                      {lang === 'zh'
                        ? '购买同名芯片会自动 2 合 1 升星（最高 Lv.4，工坊锤可破限 Lv.5）。拓扑芯片（超频增压/并联/纵向电容）能成倍放大所在装备或相邻格位。鼠标悬停任何商品、芯片或槽位，底部预览栏会实时算出精确的绿色 + 与红色 - 面板变化！'
                        : 'Buying a duplicate chip automatically merges 2→1 up to Lv.4 (Lv.5 via Mythic Hammer). Topology chips amplify item stats or neighboring sockets. Hover any offer, chip, slot, or Sell button to inspect exact green + and red - stat & synergy deltas!'}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="space-y-4 text-xs">
                  {/* Top Summary Strip */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 font-mono-num">
                    <div className="p-3 rounded-lg bg-[#151a2a] border border-white/10">
                      <div className="text-[10px] text-[#9c9689]">
                        {lang === 'zh' ? '初始启动资金' : 'Starting Gold'}
                      </div>
                      <div className="text-base font-extrabold text-[#fde047] mt-0.5">
                        {ECONOMY_BALANCE_SHEET.startingGold}G
                      </div>
                    </div>
                    <div className="p-3 rounded-lg bg-[#151a2a] border border-white/10">
                      <div className="text-[10px] text-[#9c9689]">
                        {lang === 'zh' ? '每次刷新货架' : 'Offers / Roll'}
                      </div>
                      <div className="text-base font-extrabold text-[#93c5fd] mt-0.5">
                        {ECONOMY_BALANCE_SHEET.offersPerRoll} (
                        {ECONOMY_BALANCE_SHEET.equipmentOffersPerRoll}+
                        {ECONOMY_BALANCE_SHEET.chipOffersPerRoll})
                      </div>
                    </div>
                    <div className="p-3 rounded-lg bg-[#151a2a] border border-white/10">
                      <div className="text-[10px] text-[#9c9689]">
                        {lang === 'zh' ? '每关首刷 & 递增' : 'Reroll Curve'}
                      </div>
                      <div className="text-base font-extrabold text-[#6ee7b7] mt-0.5">
                        0G → {ECONOMY_BALANCE_SHEET.baseRerollCost}G
                      </div>
                    </div>
                    <div className="p-3 rounded-lg bg-[#151a2a] border border-white/10">
                      <div className="text-[10px] text-[#9c9689]">
                        {lang === 'zh' ? '装备出售返还' : 'Sell Refund'}
                      </div>
                      <div className="text-base font-extrabold text-[#fca5a5] mt-0.5">
                        {Math.round(ECONOMY_BALANCE_SHEET.sellRefundRate * 100)}%
                      </div>
                    </div>
                  </div>

                  {/* Build & Price Balance Sheet Table */}
                  <div className="overflow-x-auto rounded-xl border border-white/12">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-[#0b0d14] text-[11px] text-[#c7beaa] border-b border-white/10">
                          <th className="py-2.5 px-3 font-bold">
                            {lang === 'zh' ? '构筑档位' : 'Build Tier'}
                          </th>
                          <th className="py-2.5 px-3 font-bold">
                            {lang === 'zh' ? '价格区间' : 'Price Range'}
                          </th>
                          <th className="py-2.5 px-3 font-bold">
                            {lang === 'zh' ? '孔位 / 规格' : 'Sockets / Spec'}
                          </th>
                          <th className="py-2.5 px-3 font-bold">
                            {lang === 'zh' ? '核心定位与机制' : 'Role & Value'}
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/8 bg-[#141826]">
                        {ECONOMY_BALANCE_SHEET.tiers.map((row) => (
                          <tr key={row.tier}>
                            <td className="py-2.5 px-3 font-bold text-[#fbf4e4] whitespace-nowrap">
                              {lang === 'zh' ? row.cnTier : row.tier}
                            </td>
                            <td className="py-2.5 px-3 font-mono-num font-bold text-[#fde047] whitespace-nowrap">
                              {row.priceRange}
                            </td>
                            <td className="py-2.5 px-3 font-mono-num text-[#93c5fd] whitespace-nowrap">
                              {row.sockets}
                            </td>
                            <td className="py-2.5 px-3 text-[#d6cfc0]">
                              {lang === 'zh' ? row.cnRole : row.role}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Stage Income & Power Curve */}
                  <div className="rounded-xl border border-white/12 overflow-hidden">
                    <div className="px-3 py-2 bg-[#0b0d14] text-[11px] font-bold text-[#e8be63] border-b border-white/10">
                      {lang === 'zh'
                        ? '三幕经济产出与成型节奏（轻松每关刷新 3~5 次）'
                        : 'Act Gold Income & Target Power Curve (3–5 Rerolls per Stage)'}
                    </div>
                    <div className="divide-y divide-white/8 bg-[#141826]">
                      {ECONOMY_BALANCE_SHEET.stageIncome.map((st) => (
                        <div
                          key={st.act}
                          className="px-3 py-2 flex flex-wrap items-center justify-between gap-2"
                        >
                          <span className="font-bold text-white">
                            {lang === 'zh' ? st.cnAct : st.act}
                          </span>
                          <span className="font-mono-num font-bold text-[#6ee7b7]">
                            {st.income}
                          </span>
                          <span className="text-[#c7beaa]">
                            {lang === 'zh' ? st.cnTarget : st.target}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
