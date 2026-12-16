import { useCallback, useEffect, useRef, useState } from 'react';
import { ClientPredictor, SnapshotInterpolator } from '../shared/netPrediction';
import type {
  AvatarSigil,
  HeroId,
  LanInfo,
  NetRoomSnapshot,
  PlayerInputPacket,
  RoomSummary,
} from '../shared/types';

export interface LanClientState {
  connected: boolean;
  playerId: string | null;
  roomCode: string | null;
  lanInfo: LanInfo | null;
  rooms: RoomSummary[];
  snapshot: NetRoomSnapshot | null;
  pingMs: number;
  udpPeersConnected: number;
  toast: string | null;
  error: string | null;
}

export function useLanClient() {
  const wsRef = useRef<WebSocket | null>(null);
  const snapshotRef = useRef<NetRoomSnapshot | null>(null);
  const playerIdRef = useRef<string | null>(null);
  const predictorRef = useRef<ClientPredictor>(new ClientPredictor());
  const interpolatorRef = useRef<SnapshotInterpolator>(new SnapshotInterpolator(68));
  const clockOffsetMsRef = useRef<number>(0);
  const hasClockSyncRef = useRef<boolean>(false);
  const lastUiSyncRef = useRef<number>(0);
  const lastPhaseRef = useRef<string | null>(null);
  const ignoringRoomStateRef = useRef<boolean>(false);
  const rtcPeersRef = useRef<Map<string, { pc: RTCPeerConnection; dc: RTCDataChannel | null }>>(
    new Map(),
  );

  const [state, setState] = useState<LanClientState>({
    connected: false,
    playerId: null,
    roomCode: null,
    lanInfo: null,
    rooms: [],
    snapshot: null,
    pingMs: 0,
    udpPeersConnected: 0,
    toast: null,
    error: null,
  });

  const send = useCallback((payload: Record<string, unknown>) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }, []);

  const getEstimatedServerTime = useCallback(() => {
    if (hasClockSyncRef.current) {
      return Date.now() + clockOffsetMsRef.current;
    }
    return interpolatorRef.current.getEstimatedServerTime(performance.now());
  }, []);

  const closeAllRtcPeers = useCallback(() => {
    for (const entry of rtcPeersRef.current.values()) {
      try {
        entry.dc?.close();
        entry.pc.close();
      } catch {
        // ignore close errors
      }
    }
    rtcPeersRef.current.clear();
    setState((s) => (s.udpPeersConnected === 0 ? s : { ...s, udpPeersConnected: 0 }));
  }, []);

  useEffect(() => {
    let disposed = false;
    let reconnectTimer = 0;
    let pingTimer = 0;

    const refreshUdpPeerCount = () => {
      if (disposed) return;
      let openCount = 0;
      for (const entry of rtcPeersRef.current.values()) {
        if (entry.dc && entry.dc.readyState === 'open') openCount++;
      }
      setState((s) =>
        s.udpPeersConnected === openCount ? s : { ...s, udpPeersConnected: openCount },
      );
    };

    const ensureRtcPeer = (remoteId: string, initiator: boolean) => {
      if (typeof RTCPeerConnection === 'undefined') return null;
      const existing = rtcPeersRef.current.get(remoteId);
      if (existing) return existing;

      try {
        // LAN-only ICE (host candidates over local Wi-Fi, zero external STUN needed)
        const pc = new RTCPeerConnection({ iceServers: [] });
        const entry: { pc: RTCPeerConnection; dc: RTCDataChannel | null } = {
          pc,
          dc: null,
        };
        rtcPeersRef.current.set(remoteId, entry);

        const attachChannel = (dc: RTCDataChannel) => {
          entry.dc = dc;
          dc.onopen = () => refreshUdpPeerCount();
          dc.onclose = () => refreshUdpPeerCount();
          dc.onerror = () => refreshUdpPeerCount();
        };

        pc.onicecandidate = (ev) => {
          if (ev.candidate && wsRef.current?.readyState === WebSocket.OPEN) {
            wsRef.current.send(
              JSON.stringify({
                type: 'rtc:signal',
                targetPlayerId: remoteId,
                signal: { kind: 'ice', candidate: ev.candidate.toJSON() },
              }),
            );
          }
        };

        pc.ondatachannel = (ev) => {
          attachChannel(ev.channel);
        };

        if (initiator) {
          // True browser UDP datagram channel: unordered + zero retransmits
          const dc = pc.createDataChannel('aether-udp-sync', {
            ordered: false,
            maxRetransmits: 0,
          });
          attachChannel(dc);
          pc.createOffer()
            .then((offer) => pc.setLocalDescription(offer).then(() => offer))
            .then((offer) => {
              if (wsRef.current?.readyState === WebSocket.OPEN) {
                wsRef.current.send(
                  JSON.stringify({
                    type: 'rtc:signal',
                    targetPlayerId: remoteId,
                    signal: { kind: 'offer', sdp: offer },
                  }),
                );
              }
            })
            .catch(() => {});
        }
        return entry;
      } catch {
        return null;
      }
    };

    // Fetch LAN IP & UDP port info via HTTP as backup
    fetch('/api/lan-info')
      .then((r) => (r.ok ? r.json() : null))
      .then((info: LanInfo | null) => {
        if (info && !disposed) {
          setState((s) => ({ ...s, lanInfo: info }));
        }
      })
      .catch(() => {});

    const connect = () => {
      if (disposed) return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${proto}//${window.location.host}/ws`);
      wsRef.current = ws;

      ws.onopen = () => {
        if (disposed) return;
        setState((s) => ({ ...s, connected: true, error: null }));
        ws.send(JSON.stringify({ type: 'ping', ts: performance.now() }));
        pingTimer = window.setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'ping', ts: performance.now() }));
          }
        }, 2000);
      };

      ws.onmessage = (ev) => {
        if (disposed) return;
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(String(ev.data));
        } catch {
          return;
        }

        const type = String(msg.type ?? '');
        if (type === 'pong') {
          const rtt = Math.max(1, Math.round(performance.now() - Number(msg.ts ?? 0)));
          const srvTime = Number(msg.serverTime ?? 0);
          if (srvTime > 0) {
            const sampleOffset = srvTime + rtt * 0.5 - Date.now();
            if (!hasClockSyncRef.current) {
              clockOffsetMsRef.current = sampleOffset;
              hasClockSyncRef.current = true;
            } else {
              clockOffsetMsRef.current += (sampleOffset - clockOffsetMsRef.current) * 0.2;
            }
          }
          setState((s) => ({ ...s, pingMs: rtt }));
          return;
        }

        if (type === 'welcome') {
          const pid = String(msg.playerId ?? '');
          playerIdRef.current = pid;
          const srvTime = Number(msg.serverTime ?? 0);
          if (srvTime > 0) {
            clockOffsetMsRef.current = srvTime - Date.now();
            hasClockSyncRef.current = true;
          }
          setState((s) => ({
            ...s,
            playerId: pid,
            lanInfo: (msg.lanInfo as LanInfo) ?? s.lanInfo,
            rooms: (msg.rooms as RoomSummary[]) ?? [],
          }));
          return;
        }

        if (type === 'lobby:rooms') {
          setState((s) => ({
            ...s,
            rooms: (msg.rooms as RoomSummary[]) ?? [],
          }));
          return;
        }

        if (type === 'room:joined') {
          ignoringRoomStateRef.current = false;
          predictorRef.current.reset(0, 0);
          interpolatorRef.current.reset();
          setState((s) => ({
            ...s,
            roomCode: String(msg.code ?? ''),
            error: null,
          }));
          return;
        }

        if (type === 'room:left') {
          ignoringRoomStateRef.current = false;
          snapshotRef.current = null;
          lastPhaseRef.current = null;
          predictorRef.current.reset(0, 0);
          interpolatorRef.current.reset();
          closeAllRtcPeers();
          setState((s) => ({ ...s, roomCode: null, snapshot: null }));
          return;
        }

        if (type === 'rtc:signal') {
          const fromId = String(msg.fromPlayerId ?? '');
          const signal = msg.signal as Record<string, unknown> | undefined;
          if (!fromId || !signal) return;
          const peer = ensureRtcPeer(fromId, false);
          if (!peer) return;
          if (signal.kind === 'offer' && signal.sdp) {
            peer.pc
              .setRemoteDescription(new RTCSessionDescription(signal.sdp as RTCSessionDescriptionInit))
              .then(() => peer.pc.createAnswer())
              .then((ans) => peer.pc.setLocalDescription(ans).then(() => ans))
              .then((ans) => {
                if (ws.readyState === WebSocket.OPEN) {
                  ws.send(
                    JSON.stringify({
                      type: 'rtc:signal',
                      targetPlayerId: fromId,
                      signal: { kind: 'answer', sdp: ans },
                    }),
                  );
                }
              })
              .catch(() => {});
          } else if (signal.kind === 'answer' && signal.sdp) {
            peer.pc
              .setRemoteDescription(new RTCSessionDescription(signal.sdp as RTCSessionDescriptionInit))
              .catch(() => {});
          } else if (signal.kind === 'ice' && signal.candidate) {
            peer.pc
              .addIceCandidate(new RTCIceCandidate(signal.candidate as RTCIceCandidateInit))
              .catch(() => {});
          }
          return;
        }

        if (type === 'room:state') {
          if (ignoringRoomStateRef.current) return;
          const snap = msg.snapshot as NetRoomSnapshot;
          snapshotRef.current = snap;
          const nowPerf = performance.now();

          // Feed snapshot into remote entity interpolator & local predictor reconciliation
          interpolatorRef.current.pushSnapshot(snap, nowPerf);
          const myId = playerIdRef.current;
          const me = snap.players.find((p) => p.id === myId);
          if (me) {
            if (lastPhaseRef.current !== snap.phase && snap.phase === 'combat') {
              predictorRef.current.reset(me.x, me.z);
            } else {
              predictorRef.current.reconcile(me);
            }
          }

          // Initiate direct LAN WebRTC UDP DataChannels with teammates (lexicographically ordered)
          if (myId && snap.players.length > 1) {
            const activeIds = new Set(snap.players.map((p) => p.id));
            for (const other of snap.players) {
              if (other.id !== myId && myId < other.id && !rtcPeersRef.current.has(other.id)) {
                ensureRtcPeer(other.id, true);
              }
            }
            for (const [peerId, entry] of rtcPeersRef.current.entries()) {
              if (!activeIds.has(peerId)) {
                try {
                  entry.dc?.close();
                  entry.pc.close();
                } catch {
                  // ignore
                }
                rtcPeersRef.current.delete(peerId);
                refreshUdpPeerCount();
              }
            }
          }

          const phaseChanged = snap.phase !== lastPhaseRef.current;
          // Immediate React update on lobby/shop/phase changes; throttled <=10Hz during 30Hz combat!
          if (phaseChanged || snap.phase !== 'combat' || nowPerf - lastUiSyncRef.current >= 100) {
            lastUiSyncRef.current = nowPerf;
            lastPhaseRef.current = snap.phase;
            setState((s) => ({
              ...s,
              roomCode: snap.code,
              snapshot: snap,
            }));
          }
          return;
        }

        if (type === 'toast') {
          const text = String(msg.message ?? '');
          setState((s) => ({ ...s, toast: text }));
          window.setTimeout(() => {
            setState((s) => (s.toast === text ? { ...s, toast: null } : s));
          }, 2600);
          return;
        }

        if (type === 'error') {
          setState((s) => ({ ...s, error: String(msg.message ?? 'Connection error') }));
        }
      };

      ws.onclose = () => {
        window.clearInterval(pingTimer);
        if (disposed) return;
        setState((s) => ({ ...s, connected: false }));
        reconnectTimer = window.setTimeout(connect, 1500);
      };
    };

    connect();

    return () => {
      disposed = true;
      window.clearTimeout(reconnectTimer);
      window.clearInterval(pingTimer);
      closeAllRtcPeers();
      wsRef.current?.close();
    };
  }, [closeAllRtcPeers]);

  const createRoom = useCallback(
    (opts: {
      playerName: string;
      roomName?: string;
      broadcasting?: boolean;
      heroId?: HeroId;
      buildPresetId?: string;
      avatarSigil?: AvatarSigil;
      difficulty?: number;
      quickStart?: boolean;
      skipDoorPrize?: boolean;
    }) => {
      ignoringRoomStateRef.current = false;
      send({ type: 'room:create', ...opts });
    },
    [send],
  );

  const joinRoom = useCallback(
    (
      code: string,
      playerName: string,
      heroId?: HeroId,
      avatarSigil?: AvatarSigil,
      buildPresetId?: string,
    ) => {
      ignoringRoomStateRef.current = false;
      send({ type: 'room:join', code, playerName, heroId, avatarSigil, buildPresetId });
    },
    [send],
  );

  const leaveRoom = useCallback(() => {
    ignoringRoomStateRef.current = true;
    snapshotRef.current = null;
    lastPhaseRef.current = null;
    predictorRef.current.reset(0, 0);
    interpolatorRef.current.reset();
    closeAllRtcPeers();
    setState((s) => ({ ...s, roomCode: null, snapshot: null }));
    send({ type: 'room:leave' });
  }, [send, closeAllRtcPeers]);
  const refreshRooms = useCallback(() => send({ type: 'lobby:list' }), [send]);
  const scanLanRooms = useCallback(() => send({ type: 'lobby:scan' }), [send]);
  const selectHero = useCallback(
    (heroId: HeroId, buildPresetId?: string) =>
      send({ type: 'lobby:selectHero', heroId, buildPresetId }),
    [send],
  );
  const selectBuildPreset = useCallback(
    (buildPresetId: string) => send({ type: 'lobby:selectPreset', buildPresetId }),
    [send],
  );
  const selectSigil = useCallback(
    (avatarSigil: AvatarSigil) => send({ type: 'lobby:selectSigil', avatarSigil }),
    [send],
  );
  const setRoomSettings = useCallback(
    (opts: { roomName?: string; broadcasting?: boolean }) =>
      send({ type: 'lobby:setSettings', ...opts }),
    [send],
  );
  const setDifficulty = useCallback((difficulty: number) => send({ type: 'lobby:setDifficulty', difficulty }), [send]);
  const toggleReady = useCallback(() => send({ type: 'lobby:toggleReady' }), [send]);
  const startRun = useCallback((skipDoorPrize = false) => send({ type: 'lobby:start', skipDoorPrize }), [send]);
  const pickSouvenir = useCallback((souvenirId: string) => send({ type: 'game:pickSouvenir', souvenirId }), [send]);
  const sendInput = useCallback(
    (input: PlayerInputPacket) => {
      const stamped: PlayerInputPacket = {
        ...input,
        clientTime: input.clientTime ?? Date.now(),
        clientServerTime: input.clientServerTime ?? Math.round(getEstimatedServerTime()),
      };
      send({ type: 'game:input', input: stamped });
    },
    [send, getEstimatedServerTime],
  );
  const restartRun = useCallback(() => send({ type: 'game:restart' }), [send]);
  const buyOffer = useCallback((offerId: string) => send({ type: 'shop:buy', offerId }), [send]);
  const rerollShop = useCallback(() => send({ type: 'shop:reroll' }), [send]);
  const togglePin = useCallback((offerId: string) => send({ type: 'shop:pin', offerId }), [send]);
  const banOffer = useCallback((offerId: string) => send({ type: 'shop:ban', offerId }), [send]);
  const swapBoard = useCallback((fromGrid: number, toGrid: number) => send({ type: 'board:swap', fromGrid, toGrid }), [send]);
  const sellEquipment = useCallback((gridIndex: number) => send({ type: 'board:sell', gridIndex }), [send]);
  const socketChip = useCallback(
    (chipUid: string, targetGrid: number, targetSocket: number) =>
      send({ type: 'board:socket', chipUid, targetGrid, targetSocket }),
    [send],
  );
  const unsocketChip = useCallback(
    (gridIndex: number, socketIndex: number) =>
      send({ type: 'board:unsocket', gridIndex, socketIndex }),
    [send],
  );
  const useTool = useCallback(
    (toolId: string, gridIndex: number, socketIndex?: number) =>
      send({ type: 'board:useTool', toolId, gridIndex, socketIndex }),
    [send],
  );
  const buyRevive = useCallback(() => send({ type: 'shop:buyRevive' }), [send]);

  return {
    ...state,
    snapshotRef,
    playerIdRef,
    predictorRef,
    interpolatorRef,
    getEstimatedServerTime,
    createRoom,
    joinRoom,
    leaveRoom,
    refreshRooms,
    scanLanRooms,
    selectHero,
    selectBuildPreset,
    selectSigil,
    setRoomSettings,
    setDifficulty,
    toggleReady,
    startRun,
    pickSouvenir,
    sendInput,
    restartRun,
    buyOffer,
    rerollShop,
    togglePin,
    banOffer,
    swapBoard,
    sellEquipment,
    socketChip,
    unsocketChip,
    useTool,
    buyRevive,
  };
}
