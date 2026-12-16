import { useCallback, useEffect, useRef, useState } from 'react';
import { useLanClient } from './client/useLanClient';
import { Arena3D } from './game/Arena3D';
import { soundEngine } from './game/soundEngine';
import { TitleScreen } from './components/TitleScreen';
import { LobbyOverlay } from './components/LobbyOverlay';
import { GameHud } from './components/GameHud';
import { CircuitShopOverlay } from './components/CircuitShopOverlay';
import { StatusModals } from './components/StatusModals';
import { getPresetsForHero } from './shared/catalog';
import { getInitialLang, saveLang, type Lang } from './shared/i18n';
import type { AvatarSigil, HeroId } from './shared/types';

type ShellScreen = 'title' | 'lobby' | 'playing';

export default function App() {
  const lan = useLanClient();
  const [lang, setLang] = useState<Lang>(getInitialLang);
  const [screen, setScreen] = useState<ShellScreen>('title');
  const [selectedHero, setSelectedHero] = useState<HeroId>('lyn');
  const [selectedPresetId, setSelectedPresetId] = useState<string>('lyn_crit_barrage');
  const [paused, setPaused] = useState(false);
  const [boardOpen, setBoardOpen] = useState(false);
  const [muted, setMuted] = useState(false);

  const handleSelectTitleHero = useCallback((heroId: HeroId) => {
    setSelectedHero(heroId);
    const presets = getPresetsForHero(heroId);
    if (presets[0]) {
      setSelectedPresetId(presets[0].id);
    }
  }, []);

  const toggleLang = useCallback(() => {
    setLang((prev) => {
      const next: Lang = prev === 'zh' ? 'en' : 'zh';
      saveLang(next);
      return next;
    });
  }, []);

  const pausedRef = useRef(false);
  pausedRef.current = paused;
  const shopOpenRef = useRef(false);
  const autostartTriggeredRef = useRef(false);

  const snap = lan.snapshot;
  const localPlayer =
    snap?.players.find((p) => p.id === lan.playerId) ?? snap?.players[0] ?? null;

  const isIntermission = snap?.phase === 'intermission';
  const isDoorPrize = snap?.phase === 'door_prize';
  const isVictory = snap?.phase === 'victory';
  const isDefeat = snap?.phase === 'defeat';
  const showShopOverlay =
    screen === 'playing' &&
    Boolean(snap && localPlayer) &&
    (isDoorPrize || isIntermission || boardOpen);

  shopOpenRef.current = showShopOverlay;

  // Mirror state machine to document.body.dataset.state
  useEffect(() => {
    let stateAttr = 'title';
    if (screen === 'playing') {
      if (isVictory || isDefeat) stateAttr = 'gameover';
      else if (paused) stateAttr = 'paused';
      else stateAttr = 'playing';
    }
    document.body.dataset.state = stateAttr;
  }, [screen, paused, isVictory, isDefeat]);

  // Automatically enter playing mode when room transitions into an active run phase
  useEffect(() => {
    if (
      snap &&
      snap.phase !== 'lobby' &&
      snap.phase !== 'victory' &&
      snap.phase !== 'defeat' &&
      screen !== 'playing'
    ) {
      setScreen('playing');
      setPaused(false);
    }
  }, [snap?.phase, screen]);

  // Close overlays cleanly when match ends in Victory or Defeat
  useEffect(() => {
    if (isVictory || isDefeat) {
      setBoardOpen(false);
      setPaused(false);
    }
  }, [isVictory, isDefeat]);

  const handleQuickStart = useCallback(
    (skipDoorPrize = false) => {
      document.body.dataset.state = 'playing';
      (document.activeElement as HTMLElement | null)?.blur?.();
      setScreen('playing');
      setPaused(false);
      setBoardOpen(false);
      lan.createRoom({
        playerName: lang === 'zh' ? '特工 1 号' : 'Agent 1',
        heroId: selectedHero,
        buildPresetId: selectedPresetId,
        difficulty: 1,
        quickStart: true,
        skipDoorPrize,
      });
    },
    [lan.createRoom, lang, selectedHero, selectedPresetId],
  );

  // Support ?autostart=1 and ?room=XXXX Wi-Fi invite links on load
  useEffect(() => {
    if (!lan.connected || autostartTriggeredRef.current) return;
    const params = new URLSearchParams(window.location.search);
    const roomParam = params.get('room');
    if (roomParam) {
      autostartTriggeredRef.current = true;
      setScreen('lobby');
      const savedName =
        window.localStorage.getItem('ac_name') || (lang === 'zh' ? '局域网队友' : 'Wi-Fi Guest');
      lan.joinRoom(roomParam, savedName);
      return;
    }
    if (params.get('autostart') === '1') {
      autostartTriggeredRef.current = true;
      handleQuickStart(true);
    }
  }, [lan.connected, lan.joinRoom, handleQuickStart, lang]);

  // Global keyboard shortcuts (Enter/Space on Title, P/Esc Pause, B Circuit Board, M Mute)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      if (screen === 'title' && (e.code === 'Enter' || e.code === 'Space')) {
        e.preventDefault();
        if (lan.connected) handleQuickStart(false);
        return;
      }
      if (screen === 'playing' && !isVictory && !isDefeat) {
        if (e.code === 'KeyP' || e.code === 'Escape') {
          if (boardOpen && !isIntermission) {
            setBoardOpen(false);
          } else {
            setPaused((prev) => !prev);
          }
        } else if (e.code === 'KeyB' && !isDoorPrize && !isIntermission) {
          setBoardOpen((prev) => !prev);
        } else if (e.code === 'KeyM') {
          setMuted((prev) => {
            soundEngine.muted = !prev;
            return !prev;
          });
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    screen,
    lan.connected,
    handleQuickStart,
    boardOpen,
    isDoorPrize,
    isIntermission,
    isVictory,
    isDefeat,
  ]);

  const handleToggleMute = () => {
    setMuted((prev) => {
      soundEngine.muted = !prev;
      return !prev;
    });
  };

  const handleCastSkillFromHud = (
    skill: 'Q' | 'W' | 'E' | 'R' | 'DASH' | 'ITEM_1' | 'ITEM_2' | 'ITEM_3',
  ) => {
    if (!localPlayer) return;
    lan.sendInput({
      seq: Date.now() % 100000,
      moveX: 0,
      moveZ: 0,
      aimX: localPlayer.x + Math.cos(localPlayer.aimAngle) * 6,
      aimZ: localPlayer.z + Math.sin(localPlayer.aimAngle) * 6,
      attacking: false,
      skill,
    });
  };

  const handleExitToTitle = () => {
    lan.leaveRoom();
    setPaused(false);
    setBoardOpen(false);
    setScreen('title');
  };

  const primaryLanUrl = lan.lanInfo?.urls?.[0] ?? window.location.origin;

  return (
    <main className="relative w-full h-full overflow-hidden bg-[#0b0c10]">
      {/* Persistent Full-Bleed Three.js 3D Arena Viewport */}
      <Arena3D
        mode={screen === 'playing' ? 'playing' : 'title'}
        snapshotRef={lan.snapshotRef}
        localPlayerIdRef={lan.playerIdRef}
        predictorRef={lan.predictorRef}
        interpolatorRef={lan.interpolatorRef}
        getEstimatedServerTime={lan.getEstimatedServerTime}
        pausedRef={pausedRef}
        shopOpenRef={shopOpenRef}
        onSendInput={lan.sendInput}
      />

      {/* Toast Feedback Banner */}
      {lan.toast && (
        <div
          role="status"
          className="fixed top-16 left-1/2 -translate-x-1/2 z-50 px-4 py-2 bg-[#1c1f2e] border border-[#e8b954]/60 text-[#fde68a] text-xs font-semibold rounded-lg shadow-lg"
        >
          {lan.toast}
        </div>
      )}

      {/* Title Screen */}
      {screen === 'title' && (
        <TitleScreen
          lang={lang}
          onToggleLang={toggleLang}
          connected={lan.connected}
          lanUrl={primaryLanUrl}
          activeRoomCount={lan.rooms.length}
          selectedHero={selectedHero}
          selectedPresetId={selectedPresetId}
          onSelectHero={handleSelectTitleHero}
          onSelectPreset={setSelectedPresetId}
          onQuickStart={() => handleQuickStart(false)}
          onOpenLobby={() => {
            lan.refreshRooms();
            setScreen('lobby');
          }}
        />
      )}

      {/* Built-in LAN Multiplayer Lobby */}
      {screen === 'lobby' && (
        <LobbyOverlay
          lang={lang}
          onToggleLang={toggleLang}
          playerId={lan.playerId}
          lanInfo={lan.lanInfo}
          rooms={lan.rooms}
          snapshot={snap && snap.phase === 'lobby' ? snap : null}
          pingMs={lan.pingMs}
          error={lan.error}
          onBack={() => setScreen('title')}
          onCreateRoom={(opts: {
            playerName: string;
            roomName: string;
            broadcasting: boolean;
            heroId: HeroId;
            buildPresetId?: string;
            avatarSigil: AvatarSigil;
            difficulty: number;
          }) => lan.createRoom(opts)}
          onJoinRoom={(
            code: string,
            playerName: string,
            heroId: HeroId,
            avatarSigil: AvatarSigil,
            buildPresetId?: string,
          ) => lan.joinRoom(code, playerName, heroId, avatarSigil, buildPresetId)}
          onLeaveRoom={lan.leaveRoom}
          onScanRooms={lan.scanLanRooms}
          onSelectHero={lan.selectHero}
          onSelectPreset={lan.selectBuildPreset}
          onSelectSigil={lan.selectSigil}
          onSetBroadcast={(broadcasting: boolean) => lan.setRoomSettings({ broadcasting })}
          onSetDifficulty={lan.setDifficulty}
          onToggleReady={lan.toggleReady}
          onStartMatch={() => {
            document.body.dataset.state = 'playing';
            lan.startRun(false);
          }}
        />
      )}

      {/* Active Gameplay HUD */}
      {screen === 'playing' && snap && (
        <GameHud
          lang={lang}
          snapshot={snap}
          localPlayerId={lan.playerId}
          pingMs={lan.pingMs}
          muted={muted}
          onToggleMute={handleToggleMute}
          onToggleBoard={() => setBoardOpen((prev) => !prev)}
          onTogglePause={() => setPaused((prev) => !prev)}
          onCastSkill={handleCastSkillFromHud}
        />
      )}

      {/* Door Prize Souvenir & 2x3 Circuit Board / Black Market Shop */}
      {showShopOverlay && snap && localPlayer && (
        <CircuitShopOverlay
          lang={lang}
          snapshot={snap}
          player={localPlayer}
          isIntermission={isIntermission}
          onClose={!isIntermission && !isDoorPrize ? () => setBoardOpen(false) : undefined}
          onPickSouvenir={lan.pickSouvenir}
          onBuyOffer={lan.buyOffer}
          onReroll={lan.rerollShop}
          onTogglePin={lan.togglePin}
          onBanOffer={lan.banOffer}
          onSwapBoard={lan.swapBoard}
          onSellEquipment={lan.sellEquipment}
          onSocketChip={lan.socketChip}
          onUnsocketChip={lan.unsocketChip}
          onUseTool={lan.useTool}
          onBuyRevive={lan.buyRevive}
          onReadyNext={lan.toggleReady}
        />
      )}

      {/* Pause / Victory / Defeat Modals */}
      {screen === 'playing' && snap && (paused || isVictory || isDefeat) && (
        <StatusModals
          lang={lang}
          onToggleLang={toggleLang}
          kind={isVictory ? 'victory' : isDefeat ? 'defeat' : 'paused'}
          snapshot={snap}
          localPlayerId={lan.playerId}
          onResume={() => setPaused(false)}
          onRestart={() => {
            setPaused(false);
            setBoardOpen(false);
            lan.restartRun();
          }}
          onExitToLobby={handleExitToTitle}
        />
      )}
    </main>
  );
}
