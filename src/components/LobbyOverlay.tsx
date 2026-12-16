import React, { useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  Globe,
  Play,
  Radio,
  RefreshCw,
  Shield,
  Users,
  Wifi,
} from 'lucide-react';
import {
  BUILD_PRESET_BY_ID,
  CHIP_BY_ID,
  EQUIPMENT_BY_ID,
  getPresetsForHero,
  HERO_LIST,
} from '../shared/catalog';
import {
  DIFFICULTIES_I18N,
  HERO_I18N,
  QUADRANT_LABEL,
  SIGIL_LABEL,
  UI_TEXT,
  type Lang,
} from '../shared/i18n';
import type {
  AvatarSigil,
  HeroId,
  LanInfo,
  NetRoomSnapshot,
  RoomSummary,
} from '../shared/types';
import { AvatarCrest, HeroPortraitArt } from './GameArtIcons';

interface LobbyOverlayProps {
  lang: Lang;
  onToggleLang: () => void;
  playerId: string | null;
  lanInfo: LanInfo | null;
  rooms: RoomSummary[];
  snapshot: NetRoomSnapshot | null;
  pingMs: number;
  error: string | null;
  onBack: () => void;
  onCreateRoom: (opts: {
    playerName: string;
    roomName: string;
    broadcasting: boolean;
    heroId: HeroId;
    buildPresetId?: string;
    avatarSigil: AvatarSigil;
    difficulty: number;
  }) => void;
  onJoinRoom: (
    code: string,
    playerName: string,
    heroId: HeroId,
    avatarSigil: AvatarSigil,
    buildPresetId?: string,
  ) => void;
  onLeaveRoom: () => void;
  onScanRooms: () => void;
  onSelectHero: (heroId: HeroId) => void;
  onSelectPreset: (presetId: string) => void;
  onSelectSigil: (sigil: AvatarSigil) => void;
  onSetBroadcast: (broadcasting: boolean) => void;
  onSetDifficulty: (diff: number) => void;
  onToggleReady: () => void;
  onStartMatch: () => void;
}

const SIGIL_IDS: AvatarSigil[] = ['gear', 'prism', 'crescent', 'bastion'];

export const LobbyOverlay: React.FC<LobbyOverlayProps> = ({
  lang,
  onToggleLang,
  playerId,
  lanInfo,
  rooms,
  snapshot,
  pingMs,
  error,
  onBack,
  onCreateRoom,
  onJoinRoom,
  onLeaveRoom,
  onScanRooms,
  onSelectHero,
  onSelectPreset,
  onSelectSigil,
  onSetBroadcast,
  onSetDifficulty,
  onToggleReady,
  onStartMatch,
}) => {
  const t = UI_TEXT[lang];
  const difficulties = DIFFICULTIES_I18N[lang];

  const [playerName, setPlayerName] = useState(() => {
    const saved = typeof window !== 'undefined' ? window.localStorage.getItem('ac_name') : null;
    return saved || (lang === 'zh' ? `特工 ${Math.floor(10 + Math.random() * 89)}` : `Agent ${Math.floor(10 + Math.random() * 89)}`);
  });
  const [roomName, setRoomName] = useState(lang === 'zh' ? '发条共斗小队' : 'Clockwork Squad');
  const [broadcastWifi, setBroadcastWifi] = useState(true);
  const [joinCode, setJoinCode] = useState('');
  const [selectedHero, setSelectedHero] = useState<HeroId>('lyn');
  const [selectedPresetId, setSelectedPresetId] = useState<string>('lyn_crit_barrage');
  const [selectedSigil, setSelectedSigil] = useState<AvatarSigil>('gear');
  const [createDiff, setCreateDiff] = useState(1);
  const [copied, setCopied] = useState(false);
  const [scanning, setScanning] = useState(false);

  const handleLocalHeroPick = (heroId: HeroId) => {
    setSelectedHero(heroId);
    const list = getPresetsForHero(heroId);
    if (list[0]) setSelectedPresetId(list[0].id);
  };

  const primaryLanUrl = lanInfo?.urls?.[0] ?? window.location.origin;
  const shareUrl = snapshot
    ? `${primaryLanUrl}/?room=${snapshot.code}`
    : primaryLanUrl;

  const handleCopy = () => {
    navigator.clipboard?.writeText(shareUrl).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handleScan = () => {
    setScanning(true);
    onScanRooms();
    window.setTimeout(() => setScanning(false), 750);
  };

  const persistName = (val: string) => {
    setPlayerName(val);
    try {
      window.localStorage.setItem('ac_name', val);
    } catch {
      // ignore storage errors
    }
  };

  const me = snapshot?.players.find((p) => p.id === playerId) ?? null;
  const totalPlayers = snapshot?.players.length ?? 0;
  const readyCount = snapshot?.players.filter((p) => p.ready || p.isHost).length ?? 0;
  const allGuestsReady = snapshot
    ? snapshot.players.every((p) => p.isHost || p.ready)
    : false;
  const hostCanLaunch = Boolean(
    snapshot && (me?.isHost || totalPlayers === 1) && (totalPlayers === 1 || allGuestsReady),
  );

  const udpDiscPort = lanInfo?.udpDiscoveryPort ?? 41234;
  const udpSyncPort = snapshot?.udpSyncPort ?? lanInfo?.udpSyncPort ?? 41235;

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-4 md:p-7"
      style={{
        background:
          'radial-gradient(circle at 50% 45%, rgba(18, 20, 32, 0.85) 0%, rgba(7, 8, 13, 0.94) 100%)',
      }}
    >
      <div className="w-full max-w-5xl max-h-[92vh] bg-[#11141f] border-2 border-[#c49a4c]/45 rounded-xl flex flex-col overflow-hidden shadow-2xl">
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-b border-[#c49a4c]/25 bg-[#0c0e16]">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={snapshot ? onLeaveRoom : onBack}
              className="inline-flex items-center gap-1.5 text-sm text-[#c7beaa] hover:text-white transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{snapshot ? t.leaveRoom : t.backTitle}</span>
            </button>
            <div>
              <h2 className="font-display text-xl font-bold text-[#fbf4e4] tracking-wide leading-tight">
                {snapshot ? t.lanRoom(snapshot.code) : t.lanLobbyTitle}
              </h2>
              {snapshot && (
                <div className="text-xs text-[#9c9689]">{snapshot.roomName}</div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2.5 text-xs text-[#b5ae9e] font-mono-num">
            <span className="inline-flex items-center gap-1.5">
              <Wifi className="w-3.5 h-3.5 text-[#4fd1a5]" />
              <span>{pingMs > 0 ? `${pingMs}ms` : 'LAN'}</span>
              <span className="text-white/25">·</span>
              <span>UDP :{udpSyncPort}</span>
            </span>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#1a1e2e] hover:bg-[#252b40] text-[#f5c969] border border-[#c49a4c]/35 rounded-lg text-xs cursor-pointer transition-colors"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? t.copiedUrl : shareUrl}</span>
            </button>
            <button
              type="button"
              onClick={onToggleLang}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-[#1a1e2e] hover:bg-[#252b40] text-[#f0ede6] border border-white/15 rounded-lg text-xs cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5 text-[#f5c969]" />
              <span>{lang === 'zh' ? '中/EN' : 'EN/中'}</span>
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto panel-scroll p-6">
          {error && (
            <div className="mb-4 px-4 py-2.5 bg-[#3b181c] border border-[#e06c55]/50 text-[#fca5a5] text-sm rounded-lg">
              {error}
            </div>
          )}

          {!snapshot ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Left: Host Match + Join by Code */}
              <div className="lg:col-span-5 space-y-4">
                <div>
                  <label
                    htmlFor="player-name-input"
                    className="block text-xs text-[#b5ae9e] mb-1.5"
                  >
                    {t.callsign}
                  </label>
                  <input
                    id="player-name-input"
                    type="text"
                    value={playerName}
                    onChange={(e) => persistName(e.target.value)}
                    maxLength={18}
                    className="w-full px-3.5 py-2 bg-[#0c0e14] border border-[#c49a4c]/35 rounded-lg text-sm text-white focus:outline-none focus:border-[#f5c969]"
                  />
                </div>

                {/* Host New Room */}
                <div className="p-4 bg-[#161a28] border border-[#c49a4c]/30 rounded-xl space-y-3.5">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-base font-bold text-[#fbf4e4]">
                      {t.hostMatch}
                    </h3>
                    <span className="text-xs text-[#a59f93]">{t.players14}</span>
                  </div>

                  <div>
                    <label
                      htmlFor="room-name-input"
                      className="block text-xs text-[#b5ae9e] mb-1"
                    >
                      {t.sessionName}
                    </label>
                    <input
                      id="room-name-input"
                      type="text"
                      value={roomName}
                      onChange={(e) => setRoomName(e.target.value)}
                      maxLength={28}
                      className="w-full px-3 py-2 bg-[#0c0e14] border border-white/15 rounded-lg text-sm text-white focus:outline-none focus:border-[#f5c969]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="difficulty-select"
                      className="block text-xs text-[#b5ae9e] mb-1"
                    >
                      {t.diffTier}
                    </label>
                    <select
                      id="difficulty-select"
                      value={createDiff}
                      onChange={(e) => setCreateDiff(Number(e.target.value))}
                      className="w-full px-3 py-2 bg-[#0c0e14] border border-[#c49a4c]/35 rounded-lg text-sm text-[#f0ede6]"
                    >
                      {difficulties.map((d) => (
                        <option key={d.level} value={d.level}>
                          T{d.level} · {d.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <label className="flex items-center justify-between gap-3 pt-1 cursor-pointer select-none">
                    <span className="text-xs text-[#d6cfc0] inline-flex items-center gap-2">
                      <Radio className="w-3.5 h-3.5 text-[#4fd1a5]" />
                      <span>{t.broadcastWifi(udpDiscPort)}</span>
                    </span>
                    <input
                      type="checkbox"
                      checked={broadcastWifi}
                      onChange={(e) => setBroadcastWifi(e.target.checked)}
                      className="w-4 h-4 accent-[#e0aa40] cursor-pointer"
                    />
                  </label>

                  <button
                    type="button"
                    onClick={() =>
                      onCreateRoom({
                        playerName,
                        roomName,
                        broadcasting: broadcastWifi,
                        heroId: selectedHero,
                        buildPresetId: selectedPresetId,
                        avatarSigil: selectedSigil,
                        difficulty: createDiff,
                      })
                    }
                    className="w-full py-2.5 px-4 bg-[#e0aa40] hover:bg-[#f0be59] text-[#0d0e14] font-bold text-sm rounded-lg transition-colors cursor-pointer"
                  >
                    {broadcastWifi ? t.createBroadcast : t.createPrivate}
                  </button>
                </div>

                {/* Join by Code */}
                <div className="p-4 bg-[#161a28] border border-white/12 rounded-xl space-y-3">
                  <h3 className="font-display text-base font-bold text-[#fbf4e4]">
                    {t.joinByCode}
                  </h3>
                  <div className="flex gap-2">
                    <input
                      aria-label={t.joinByCode}
                      type="text"
                      value={joinCode}
                      onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                      maxLength={5}
                      placeholder="A7K2"
                      className="flex-1 px-3 py-2 bg-[#0c0e14] border border-white/15 rounded-lg text-sm font-mono-num uppercase text-white tracking-widest"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (joinCode.trim()) {
                          onJoinRoom(
                            joinCode.trim(),
                            playerName,
                            selectedHero,
                            selectedSigil,
                            selectedPresetId,
                          );
                        }
                      }}
                      className="px-4 py-2 bg-[#23293f] hover:bg-[#303854] text-white text-sm font-semibold rounded-lg border border-white/15 cursor-pointer"
                    >
                      {t.joinBtn}
                    </button>
                  </div>
                </div>
              </div>

              {/* Right: Live Local Wi-Fi Discovery + Visual Hero Avatar Selector */}
              <div className="lg:col-span-7 flex flex-col gap-5">
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <div>
                      <h3 className="font-display text-base font-bold text-[#fbf4e4]">
                        {t.discoveredTitle}
                      </h3>
                      <div className="text-[11px] text-[#9c9689] font-mono-num">
                        {t.listeningUdp(udpDiscPort, udpSyncPort)}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleScan}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#1b2032] hover:bg-[#262d45] text-xs font-semibold text-[#f5c969] border border-[#c49a4c]/35 rounded-lg cursor-pointer transition-colors"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${scanning ? 'animate-spin' : ''}`} />
                      <span>{scanning ? t.scanningWifi : t.scanWifi}</span>
                    </button>
                  </div>

                  {rooms.length === 0 ? (
                    <div className="p-5 bg-[#0d1018] border border-white/10 rounded-xl text-center text-xs text-[#9c9689]">
                      {t.noRooms}
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {rooms.map((rm) => (
                        <div
                          key={`${rm.source}_${rm.code}`}
                          className="flex items-center justify-between gap-3 px-4 py-3 bg-[#161a28] border border-white/12 rounded-xl"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 text-sm font-bold text-[#fbf4e4]">
                              <span className="font-mono-num text-[#f5c969]">{rm.code}</span>
                              <span className="truncate">{rm.roomName}</span>
                              <span className="text-[11px] font-semibold text-[#4fd1a5] shrink-0">
                                {rm.source === 'udp-lan' ? t.udpWifiTag : t.localHostTag}
                              </span>
                            </div>
                            <div className="text-xs text-[#a59f93] mt-0.5 font-mono-num">
                              {rm.hostName} · T{rm.difficulty} · {rm.playerCount}/{rm.maxPlayers}
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={rm.playerCount >= rm.maxPlayers}
                            onClick={() => {
                              if (rm.source === 'udp-lan' && rm.hostUrl) {
                                window.location.href = `${rm.hostUrl}/?room=${rm.code}`;
                              } else {
                                onJoinRoom(
                                  rm.code,
                                  playerName,
                                  selectedHero,
                                  selectedSigil,
                                  selectedPresetId,
                                );
                              }
                            }}
                            className="px-4 py-1.5 bg-[#e0aa40] hover:bg-[#f0be59] disabled:opacity-40 text-[#0d0e14] font-bold text-xs rounded-lg cursor-pointer shrink-0"
                          >
                            {rm.playerCount >= rm.maxPlayers ? t.fullBtn : t.joinBtn}
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Preferred Hero Avatar & Sigil */}
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                    <h3 className="font-display text-base font-bold text-[#fbf4e4]">
                      {t.selectAvatar}
                    </h3>
                    <div className="flex items-center gap-1.5">
                      {SIGIL_IDS.map((sg) => {
                        const active = selectedSigil === sg;
                        return (
                          <button
                            key={sg}
                            type="button"
                            onClick={() => setSelectedSigil(sg)}
                            className={`px-2.5 py-1 text-xs rounded-md border cursor-pointer transition-colors ${
                              active
                                ? 'bg-[#262c42] border-[#f5c969] text-[#fef08a] font-semibold'
                                : 'bg-[#12151f] border-white/10 text-[#9c9689] hover:text-white'
                            }`}
                          >
                            {SIGIL_LABEL[lang][sg]}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    {HERO_LIST.map((h) => {
                      const active = selectedHero === h.id;
                      const hLoc = HERO_I18N[h.id];
                      return (
                        <button
                          key={h.id}
                          type="button"
                          onClick={() => handleLocalHeroPick(h.id)}
                          className={`text-left p-2.5 rounded-xl border-2 transition-all cursor-pointer flex items-center gap-2.5 ${
                            active
                              ? 'bg-[#20263b] border-[#f5c969]'
                              : 'bg-[#151824] border-white/10 hover:border-white/25'
                          }`}
                        >
                          <HeroPortraitArt heroId={h.id} size={42} />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-1">
                              <span className="font-display font-bold text-xs text-white truncate">
                                {lang === 'zh' ? h.cnName : h.name}
                              </span>
                            </div>
                            <div
                              className="text-[11px] font-semibold mt-0.5 truncate"
                              style={{ color: h.accentHex }}
                            >
                              {lang === 'zh' ? hLoc.zhTitle : h.title}
                            </div>
                            <div className="text-[10px] text-[#8f897e] mt-0.5 font-mono-num">
                              HP {h.baseHp} · ATK {h.baseAttack}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Starter Skill Build Preset Selector */}
                  <div className="mt-3">
                    <div className="text-xs font-bold text-[#e8be63] mb-1.5">
                      {t.starterBuildLabel}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {getPresetsForHero(selectedHero).map((pr) => {
                        const active = selectedPresetId === pr.id;
                        const eq = EQUIPMENT_BY_ID[pr.starterEquipId];
                        const ch = CHIP_BY_ID[pr.starterChipId];
                        return (
                          <button
                            key={pr.id}
                            type="button"
                            onClick={() => setSelectedPresetId(pr.id)}
                            className={`text-left p-2.5 rounded-lg border transition-colors cursor-pointer ${
                              active
                                ? 'bg-[#20263b] border-[#f5c969]'
                                : 'bg-[#131622] border-white/10 hover:border-white/25'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-xs font-bold text-white truncate">
                                {lang === 'zh' ? pr.cnName : pr.name}
                              </span>
                              <span className="text-[10px] font-bold text-[#fde68a] shrink-0">
                                {lang === 'zh' ? pr.cnPlaystyleTag : pr.playstyleTag}
                              </span>
                            </div>
                            <div className="text-[11px] text-[#b5ae9e] mt-0.5 truncate">
                              {lang === 'zh' ? pr.cnTagline : pr.tagline}
                            </div>
                            {eq && ch && (
                              <div className="text-[10px] font-mono-num text-[#6ee7b7] mt-1 truncate">
                                [1] {lang === 'zh' ? eq.cnName.replace(/^★\s*/, '') : eq.name} + {lang === 'zh' ? ch.cnName : ch.name}
                              </div>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            /* INSIDE LAN ROOM LOBBY */
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Left: Broadcast + 4-Player Squad + Difficulty */}
              <div className="lg:col-span-5 space-y-4">
                <div className="p-4 bg-[#0d1018] border border-[#c49a4c]/35 rounded-xl space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-[#d6cfc0] inline-flex items-center gap-1.5">
                      <Radio
                        className={`w-3.5 h-3.5 ${
                          snapshot.broadcasting ? 'text-[#4fd1a5]' : 'text-[#8f897e]'
                        }`}
                      />
                      <span>
                        {snapshot.broadcasting
                          ? t.broadcastingOn(udpDiscPort)
                          : t.broadcastingOff}
                      </span>
                    </span>
                    {me?.isHost && (
                      <button
                        type="button"
                        onClick={() => onSetBroadcast(!snapshot.broadcasting)}
                        className={`px-2.5 py-1 text-[11px] font-semibold rounded-md border cursor-pointer transition-colors ${
                          snapshot.broadcasting
                            ? 'bg-[#17302a] text-[#5eead4] border-[#4fd1a5]/45'
                            : 'bg-[#1e2230] text-[#b5ae9e] border-white/15'
                        }`}
                      >
                        {snapshot.broadcasting ? t.bcastOnBtn : t.bcastOffBtn}
                      </button>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/10">
                    <span className="font-mono-num text-xs text-[#f5c969] truncate">
                      {shareUrl}
                    </span>
                    <button
                      type="button"
                      onClick={handleCopy}
                      className="px-2.5 py-1 bg-[#22273a] hover:bg-[#2d334c] text-xs text-white rounded-md cursor-pointer shrink-0"
                    >
                      {copied ? t.copiedBtn : t.copyBtn}
                    </button>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-2.5">
                    <h3 className="font-display text-base font-bold text-[#fbf4e4] inline-flex items-center gap-2">
                      <Users className="w-4 h-4 text-[#f5c969]" />
                      {t.squadLabel(totalPlayers)}
                    </h3>
                    <span className="text-xs font-mono-num text-[#4fd1a5]">
                      {t.readyProgress(readyCount, totalPlayers)}
                    </span>
                  </div>
                  <div className="space-y-2">
                    {[0, 1, 2, 3].map((slotIdx) => {
                      const pl = snapshot.players[slotIdx];
                      if (!pl) {
                        return (
                          <div
                            key={slotIdx}
                            className="px-4 py-3 bg-[#0d1018] border border-dashed border-white/12 rounded-xl text-xs text-[#7c776e]"
                          >
                            {t.openSlot(slotIdx + 1)}
                          </div>
                        );
                      }
                      const hero = HERO_LIST.find((h) => h.id === pl.heroId) ?? HERO_LIST[0];
                      const preset = pl.buildPresetId ? BUILD_PRESET_BY_ID[pl.buildPresetId] : undefined;
                      const isReady = pl.ready || pl.isHost;
                      return (
                        <div
                          key={pl.id}
                          className="flex items-center justify-between gap-3 px-3.5 py-2.5 bg-[#181c2b] border border-white/15 rounded-xl"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <AvatarCrest
                              sigil={pl.avatarSigil ?? 'gear'}
                              color={hero.accentHex}
                              size={36}
                            />
                            <div className="min-w-0">
                              <div className="text-sm font-bold text-white truncate">
                                {pl.name} {pl.id === playerId ? t.youTag : ''}
                                {pl.isHost ? ` · ${t.hostTag}` : ''}
                              </div>
                              <div className="text-xs mt-0.5 truncate" style={{ color: hero.accentHex }}>
                                {lang === 'zh'
                                  ? `${hero.cnName} · ${preset ? preset.cnName : HERO_I18N[hero.id].zhTitle}`
                                  : `${hero.name} — ${preset ? preset.name : hero.title}`}
                              </div>
                            </div>
                          </div>
                          <span
                            className={`text-xs font-bold shrink-0 ${
                              isReady ? 'text-[#4fd1a5]' : 'text-[#fbbf24]'
                            }`}
                          >
                            {pl.isHost ? t.hostReady : pl.ready ? t.readyYes : t.readyNo}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="room-diff-select"
                    className="block text-xs text-[#b5ae9e] mb-1.5"
                  >
                    {t.matchDiff(Boolean(me?.isHost))}
                  </label>
                  <select
                    id="room-diff-select"
                    disabled={!me?.isHost}
                    value={snapshot.difficulty}
                    onChange={(e) => onSetDifficulty(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-[#0c0e14] border border-[#c49a4c]/35 rounded-lg text-sm text-[#f0ede6] disabled:opacity-60"
                  >
                    {difficulties.map((d) => (
                      <option key={d.level} value={d.level}>
                        T{d.level} · {d.name}
                      </option>
                    ))}
                  </select>
                  <div className="mt-1.5 text-xs text-[#9c9689]">
                    {difficulties.find((d) => d.level === snapshot.difficulty)?.desc}
                  </div>
                </div>
              </div>

              {/* Right: Hero Roster + Sigil + Ready/Launch */}
              <div className="lg:col-span-7 flex flex-col justify-between gap-5">
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <h3 className="font-display text-base font-bold text-[#fbf4e4]">
                      {t.chooseAvatar}
                    </h3>
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs text-[#9c9689] mr-1">{t.sigilLabel}:</span>
                      {SIGIL_IDS.map((sg) => {
                        const active = (me?.avatarSigil ?? 'gear') === sg;
                        return (
                          <button
                            key={sg}
                            type="button"
                            onClick={() => onSelectSigil(sg)}
                            className={`px-2.5 py-1 text-xs rounded-md border cursor-pointer transition-colors ${
                              active
                                ? 'bg-[#262c42] border-[#f5c969] text-[#fef08a] font-semibold'
                                : 'bg-[#12151f] border-white/10 text-[#9c9689] hover:text-white'
                            }`}
                          >
                            {SIGIL_LABEL[lang][sg]}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {HERO_LIST.map((h) => {
                      const isMine = me?.heroId === h.id;
                      const hLoc = HERO_I18N[h.id];
                      return (
                        <button
                          key={h.id}
                          type="button"
                          onClick={() => onSelectHero(h.id)}
                          className={`text-left p-3 rounded-xl border-2 transition-all cursor-pointer ${
                            isMine
                              ? 'bg-[#20263b] border-[#f5c969]'
                              : 'bg-[#161a27] border-white/10 hover:border-white/25'
                          }`}
                        >
                          <div className="flex items-center gap-2.5">
                            <HeroPortraitArt heroId={h.id} size={40} />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-1">
                                <span className="font-display text-xs font-bold text-white truncate">
                                  {lang === 'zh' ? h.cnName : h.name}
                                </span>
                                <span
                                  className="text-[10px] font-bold shrink-0"
                                  style={{ color: h.accentHex }}
                                >
                                  {QUADRANT_LABEL[lang][h.quadrant]}
                                </span>
                              </div>
                              <p className="text-[11px] text-[#c7beaa] mt-0.5 truncate">
                                {lang === 'zh' ? hLoc.zhTitle : h.title}
                              </p>
                            </div>
                          </div>

                          <div className="mt-2 grid grid-cols-2 gap-1 border-t border-white/10 pt-1.5 text-[10px]">
                            {h.skills.map((sk, idx) => {
                              const liveKey = ['Q', 'E', 'F', 'R'][idx] ?? sk.key;
                              const skName = lang === 'zh' ? hLoc.zhSkills[idx].name : sk.name;
                              return (
                                <div key={sk.key} className="truncate text-[#d9d2c3]">
                                  <span className="font-mono-num text-[#f5c969] font-bold mr-1">
                                    {liveKey}
                                  </span>
                                  <span>{skName}</span>
                                </div>
                              );
                            })}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* In-Room Skill Build Preset Selector */}
                  {me && (
                    <div className="mt-3">
                      <div className="text-xs font-bold text-[#e8be63] mb-1.5">
                        {t.starterBuildLabel}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {getPresetsForHero(me.heroId).map((pr) => {
                          const active = (me.buildPresetId || getPresetsForHero(me.heroId)[0]?.id) === pr.id;
                          const eq = EQUIPMENT_BY_ID[pr.starterEquipId];
                          const ch = CHIP_BY_ID[pr.starterChipId];
                          return (
                            <button
                              key={pr.id}
                              type="button"
                              onClick={() => onSelectPreset(pr.id)}
                              className={`text-left p-2.5 rounded-lg border transition-colors cursor-pointer ${
                                active
                                  ? 'bg-[#20263b] border-[#f5c969]'
                                  : 'bg-[#131622] border-white/10 hover:border-white/25'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1">
                                <span className="text-xs font-bold text-white truncate">
                                  {lang === 'zh' ? pr.cnName : pr.name}
                                </span>
                                <span className="text-[10px] font-bold text-[#fde68a] shrink-0">
                                  {lang === 'zh' ? pr.cnPlaystyleTag : pr.playstyleTag}
                                </span>
                              </div>
                              <div className="text-[11px] text-[#b5ae9e] mt-0.5 truncate">
                                {lang === 'zh' ? pr.cnTagline : pr.tagline}
                              </div>
                              {eq && ch && (
                                <div className="text-[10px] font-mono-num text-[#6ee7b7] mt-1 truncate">
                                  [1] {lang === 'zh' ? eq.cnName.replace(/^★\s*/, '') : eq.name} + {lang === 'zh' ? ch.cnName : ch.name}
                                </div>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                {/* Footer Ready & Launch */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-white/10">
                  <div className="text-xs text-[#a59f93] inline-flex items-center gap-1.5">
                    <Shield className="w-3.5 h-3.5 text-[#c49a4c]" />
                    <span>{t.netFooter}</span>
                  </div>

                  <div className="flex items-center gap-3">
                    {!me?.isHost && (
                      <button
                        type="button"
                        onClick={onToggleReady}
                        className={`px-5 py-2.5 text-sm font-bold rounded-lg cursor-pointer transition-colors whitespace-nowrap ${
                          me?.ready
                            ? 'bg-[#1c3830] text-[#5eead4] border border-[#4fd1a5]/50'
                            : 'bg-[#e0aa40] hover:bg-[#f0be59] text-[#0d0e14]'
                        }`}
                      >
                        {me?.ready ? t.unreadyBtn : t.readyUpBtn}
                      </button>
                    )}

                    {(me?.isHost || totalPlayers === 1) && (
                      <button
                        type="button"
                        data-start="true"
                        disabled={!hostCanLaunch}
                        onClick={onStartMatch}
                        className="inline-flex items-center gap-2 px-6 py-2.5 bg-[#e0aa40] hover:bg-[#f0be59] disabled:opacity-45 disabled:cursor-not-allowed text-[#0d0e14] font-bold text-sm rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <Play className="w-4 h-4 fill-current" />
                        <span>
                          {hostCanLaunch
                            ? t.launchBtn
                            : t.waitingReady(readyCount, totalPlayers)}
                        </span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
