import React from 'react';
import { Globe, LogOut, Play, RotateCcw } from 'lucide-react';
import { getStageDisplayName, UI_TEXT, type Lang } from '../shared/i18n';
import type { NetRoomSnapshot } from '../shared/types';

interface StatusModalsProps {
  lang: Lang;
  onToggleLang: () => void;
  kind: 'paused' | 'victory' | 'defeat';
  snapshot: NetRoomSnapshot;
  localPlayerId: string | null;
  onResume: () => void;
  onRestart: () => void;
  onExitToLobby: () => void;
}

export const StatusModals: React.FC<StatusModalsProps> = ({
  lang,
  onToggleLang,
  kind,
  snapshot,
  localPlayerId,
  onResume,
  onRestart,
  onExitToLobby,
}) => {
  const t = UI_TEXT[lang];
  const me =
    snapshot.players.find((p) => p.id === localPlayerId) ?? snapshot.players[0];

  const stageLabel = getStageDisplayName(
    snapshot.act,
    snapshot.stage,
    snapshot.roomTitle,
    lang,
  );

  const title =
    kind === 'paused'
      ? t.pausedTitle
      : kind === 'victory'
        ? t.victoryTitle
        : t.defeatTitle;

  const subtitle =
    kind === 'paused'
      ? `${t.lanRoom(snapshot.code)} · ${stageLabel}`
      : kind === 'victory'
        ? t.victorySub
        : t.reachedSub(stageLabel);

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-6"
      style={{
        background:
          'radial-gradient(circle at 50% 45%, rgba(16, 18, 28, 0.8) 0%, rgba(6, 7, 12, 0.92) 100%)',
      }}
    >
      <div className="w-full max-w-md bg-[#121521] border-2 border-[#c49a4c]/45 rounded-xl p-7 shadow-2xl text-center">
        <div className="text-xs text-[#b5ae9e] mb-1.5">{subtitle}</div>
        <h2
          className="font-display text-2xl font-bold mb-6"
          style={{
            color:
              kind === 'victory'
                ? '#fde047'
                : kind === 'defeat'
                  ? '#fca5a5'
                  : '#fbf4e4',
          }}
        >
          {title}
        </h2>

        {/* 4 Clean Tabular Stat Tiles */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mb-6 font-mono-num">
          <div className="p-3 bg-[#0c0f17] border border-white/10 rounded-lg">
            <div className="text-[10px] text-[#8f897e]">{t.stageStat}</div>
            <div className="text-base font-bold text-white mt-0.5">
              {snapshot.act}-{snapshot.stage}
            </div>
          </div>
          <div className="p-3 bg-[#0c0f17] border border-white/10 rounded-lg">
            <div className="text-[10px] text-[#8f897e]">{t.killsStat}</div>
            <div className="text-base font-bold text-[#4fd1a5] mt-0.5">
              {me?.kills ?? 0}
            </div>
          </div>
          <div className="p-3 bg-[#0c0f17] border border-white/10 rounded-lg">
            <div className="text-[10px] text-[#8f897e]">{t.maxComboStat}</div>
            <div className="text-base font-bold text-[#38bdf8] mt-0.5">
              {me?.bestCombo ?? 0}
            </div>
          </div>
          <div className="p-3 bg-[#0c0f17] border border-white/10 rounded-lg">
            <div className="text-[10px] text-[#8f897e]">{t.dmgStat}</div>
            <div className="text-base font-bold text-[#fde047] mt-0.5">
              {me ? Math.round(me.damageDealt).toLocaleString() : '0'}
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-col gap-2.5">
          {kind === 'paused' ? (
            <button
              type="button"
              onClick={onResume}
              className="w-full py-2.5 px-4 bg-[#e0aa40] hover:bg-[#f0be59] text-[#0d0e14] font-bold text-sm rounded-lg inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>{t.resumeBtn}</span>
            </button>
          ) : (
            <button
              type="button"
              data-start="true"
              onClick={onRestart}
              className="w-full py-2.5 px-4 bg-[#e0aa40] hover:bg-[#f0be59] text-[#0d0e14] font-bold text-sm rounded-lg inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>{kind === 'victory' ? t.playAgainBtn : t.tryAgainBtn}</span>
            </button>
          )}

          {kind === 'paused' && (
            <>
              <button
                type="button"
                onClick={onRestart}
                className="w-full py-2.5 px-4 bg-[#1c2133] hover:bg-[#262d45] text-white font-semibold text-sm rounded-lg border border-white/15 inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>{t.restartBtn}</span>
              </button>
              <button
                type="button"
                onClick={onToggleLang}
                className="w-full py-2 px-4 bg-[#141826] hover:bg-[#1e2438] text-[#e8c67a] font-semibold text-xs rounded-lg border border-[#c49a4c]/30 inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Globe className="w-3.5 h-3.5" />
                <span>{lang === 'zh' ? '切换语言：中文 / English' : 'Language: English / 中文'}</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={onExitToLobby}
            className="w-full py-2.5 px-4 bg-[#0d1018] hover:bg-[#171b29] text-[#c7beaa] font-medium text-sm rounded-lg border border-white/10 inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>{t.returnTitleBtn}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
