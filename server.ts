import express from 'express';
import http from 'http';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { GameRoom } from './src/server/gameRoom';
import {
  DEFAULT_UDP_DISCOVERY_PORT,
  DEFAULT_UDP_SYNC_PORT,
  UdpLanService,
} from './src/server/udpLanService';
import type {
  AvatarSigil,
  HeroId,
  LanInfo,
  PlayerInputPacket,
  RoomSummary,
} from './src/shared/types';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

function ipPriority(ip: string): number {
  if (ip.startsWith('192.168.')) return 0;
  if (ip.startsWith('10.')) return 1;
  if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(ip)) return 2;
  if (ip.startsWith('169.254.')) return 4;
  return 3;
}

function getLanAddresses(
  udpDiscoveryPort = DEFAULT_UDP_DISCOVERY_PORT,
  udpSyncPort = DEFAULT_UDP_SYNC_PORT,
  udpActive = false,
): LanInfo {
  const nets = os.networkInterfaces();
  const ips: string[] = [];
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] ?? []) {
      if (net.family === 'IPv4' && !net.internal) {
        ips.push(net.address);
      }
    }
  }
  const uniqueIps = Array.from(new Set(ips)).sort(
    (a, b) => ipPriority(a) - ipPriority(b),
  );
  const urls = uniqueIps.map((ip) => `http://${ip}:${PORT}`);
  if (urls.length === 0) {
    urls.push(`http://localhost:${PORT}`);
  }
  return {
    ips: uniqueIps,
    port: PORT,
    urls,
    udpDiscoveryPort,
    udpSyncPort,
    udpActive,
  };
}

function generateRoomCode(existing: Map<string, GameRoom>): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let attempt = 0; attempt < 40; attempt++) {
    let code = '';
    for (let i = 0; i < 4; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
    if (!existing.has(code)) return code;
  }
  return `R${Date.now().toString().slice(-3)}`;
}

interface ClientSession {
  ws: WebSocket;
  playerId: string;
  roomCode: string | null;
}

async function startServer() {
  const app = express();
  app.use(express.json());

  const rooms = new Map<string, GameRoom>();
  const clients = new Map<WebSocket, ClientSession>();
  let clientSeq = 1;

  function getPrimaryHostUrl(): string {
    return getLanAddresses().urls[0];
  }

  function getLocalRoomSummaries(): RoomSummary[] {
    const hostUrl = getPrimaryHostUrl();
    return Array.from(rooms.values())
      .filter((r) => r.players.size > 0)
      .map((r) => r.getSummary(hostUrl));
  }

  const udpLan = new UdpLanService({
    getHostedSummaries: () => getLocalRoomSummaries(),
    getPrimaryHostUrl,
    onUdpJoin: (code, playerId, name, heroId) => {
      const room = rooms.get(code);
      if (!room || room.players.size >= 4) return false;
      if (!room.players.has(playerId)) {
        room.addPlayer(playerId, name, heroId);
      }
      broadcastRoomState(room, false);
      broadcastRoomList();
      return true;
    },
    onUdpInput: (code, playerId, input) => {
      const room = rooms.get(code);
      if (!room) return;
      room.applyInput(playerId, input);
    },
    onUdpLeave: (code, playerId) => {
      const room = rooms.get(code);
      if (!room) return;
      room.removePlayer(playerId);
      if (room.players.size === 0) {
        rooms.delete(code);
      } else {
        broadcastRoomState(room, false);
      }
      broadcastRoomList();
    },
    onDiscoveredRoomsChanged: () => {
      broadcastRoomList();
    },
  });

  let udpStatus = {
    discoveryPort: DEFAULT_UDP_DISCOVERY_PORT,
    syncPort: DEFAULT_UDP_SYNC_PORT,
    active: false,
  };

  // Start UDP discovery & sync in parallel without ever blocking HTTP port 3000
  const udpStartPromise = udpLan
    .start()
    .then((status) => {
      udpStatus = status;
      return status;
    })
    .catch((err) => {
      console.warn('UDP LAN service unavailable, continuing with WebSocket sync:', err);
      return udpStatus;
    });

  function getMergedRooms(): RoomSummary[] {
    const local = getLocalRoomSummaries();
    const localCodes = new Set(local.map((r) => r.code));
    const remote = udpLan
      .getRemoteDiscoveredRooms()
      .filter((r) => !localCodes.has(r.code));
    return [...local, ...remote];
  }

  function getCurrentLanInfo(): LanInfo {
    return getLanAddresses(
      udpStatus.discoveryPort,
      udpStatus.syncPort,
      udpStatus.active,
    );
  }

  // API Routes
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, udpActive: udpStatus.active });
  });

  app.get('/api/lan-info', (_req, res) => {
    res.json(getCurrentLanInfo());
  });

  app.get('/api/rooms', (_req, res) => {
    res.json({ rooms: getMergedRooms() });
  });

  app.post('/api/lan-scan', (_req, res) => {
    udpLan.sendDiscoveryProbe();
    res.json({ ok: true, rooms: getMergedRooms() });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  function sendJson(ws: WebSocket, payload: unknown) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }

  function broadcastRoomList() {
    const list = getMergedRooms();
    const msg = JSON.stringify({ type: 'lobby:rooms', rooms: list });
    for (const session of clients.values()) {
      if (!session.roomCode && session.ws.readyState === WebSocket.OPEN) {
        session.ws.send(msg);
      }
    }
  }

  function broadcastRoomState(room: GameRoom, consumeEvents = true) {
    const snapshot = room.getSnapshot(consumeEvents);
    const payload = JSON.stringify({ type: 'room:state', snapshot });
    for (const session of clients.values()) {
      if (session.roomCode === room.code && session.ws.readyState === WebSocket.OPEN) {
        session.ws.send(payload);
      }
    }
    udpLan.broadcastSnapshotUdp(room.code, snapshot);
  }

  function leaveCurrentRoom(session: ClientSession) {
    if (!session.roomCode) return;
    const room = rooms.get(session.roomCode);
    session.roomCode = null;
    if (!room) return;
    room.removePlayer(session.playerId);
    if (room.players.size === 0) {
      rooms.delete(room.code);
    } else {
      broadcastRoomState(room, false);
    }
    broadcastRoomList();
  }

  wss.on('connection', (ws) => {
    const playerId = `p_${clientSeq++}_${Math.random().toString(36).slice(2, 6)}`;
    const session: ClientSession = { ws, playerId, roomCode: null };
    clients.set(ws, session);

    sendJson(ws, {
      type: 'welcome',
      playerId,
      lanInfo: getCurrentLanInfo(),
      rooms: getMergedRooms(),
      serverTime: Date.now(),
    });

    ws.on('message', (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(raw.toString());
      } catch {
        return;
      }

      const type = String(msg.type ?? '');

      if (type === 'ping') {
        sendJson(ws, { type: 'pong', ts: msg.ts, serverTime: Date.now() });
        return;
      }

      if (type === 'lobby:list') {
        sendJson(ws, {
          type: 'lobby:rooms',
          rooms: getMergedRooms(),
        });
        return;
      }

      if (type === 'lobby:scan') {
        udpLan.sendDiscoveryProbe();
        sendJson(ws, {
          type: 'lobby:rooms',
          rooms: getMergedRooms(),
        });
        return;
      }

      if (type === 'room:create') {
        leaveCurrentRoom(session);
        const code = generateRoomCode(rooms);
        const name = String(msg.playerName ?? 'Host');
        const roomName = String(msg.roomName ?? `${name.trim() || 'Host'}'s Squad`);
        const broadcasting = msg.broadcasting !== false;
        const room = new GameRoom(code, {
          roomName,
          broadcasting,
          udpSyncPort: udpStatus.syncPort,
        });
        const heroId = msg.heroId as HeroId | undefined;
        const avatarSigil = msg.avatarSigil as AvatarSigil | undefined;
        const buildPresetId =
          typeof msg.buildPresetId === 'string' ? msg.buildPresetId : undefined;
        room.addPlayer(session.playerId, name, heroId, avatarSigil, buildPresetId);
        if (typeof msg.difficulty === 'number') {
          room.setDifficulty(session.playerId, msg.difficulty);
        }
        rooms.set(code, room);
        session.roomCode = code;

        if (msg.quickStart) {
          room.startRun(session.playerId, Boolean(msg.skipDoorPrize));
        } else if (room.broadcasting) {
          udpLan.broadcastHostedRooms();
        }

        sendJson(ws, { type: 'room:joined', code, playerId: session.playerId });
        broadcastRoomState(room, false);
        broadcastRoomList();
        return;
      }

      if (type === 'room:join') {
        const code = String(msg.code ?? '').trim().toUpperCase();
        const room = rooms.get(code);
        if (!room) {
          sendJson(ws, { type: 'error', message: `Room ${code} not found on local network.` });
          return;
        }
        if (room.players.size >= 4) {
          sendJson(ws, { type: 'error', message: `Room ${code} is full (4/4).` });
          return;
        }
        leaveCurrentRoom(session);
        const name = String(msg.playerName ?? 'Player');
        const heroId = msg.heroId as HeroId | undefined;
        const avatarSigil = msg.avatarSigil as AvatarSigil | undefined;
        const buildPresetId =
          typeof msg.buildPresetId === 'string' ? msg.buildPresetId : undefined;
        room.addPlayer(session.playerId, name, heroId, avatarSigil, buildPresetId);
        session.roomCode = code;
        sendJson(ws, { type: 'room:joined', code, playerId: session.playerId });
        broadcastRoomState(room, false);
        broadcastRoomList();
        return;
      }

      if (type === 'room:leave') {
        leaveCurrentRoom(session);
        sendJson(ws, { type: 'room:left' });
        return;
      }

      // All subsequent actions require an active room
      if (!session.roomCode) return;
      const room = rooms.get(session.roomCode);
      if (!room) return;

      switch (type) {
        case 'lobby:selectHero':
          room.selectHero(
            session.playerId,
            msg.heroId as HeroId,
            typeof msg.buildPresetId === 'string' ? msg.buildPresetId : undefined,
          );
          broadcastRoomState(room, false);
          break;
        case 'lobby:selectPreset':
          room.selectBuildPreset(session.playerId, String(msg.buildPresetId ?? ''));
          broadcastRoomState(room, false);
          break;
        case 'lobby:selectSigil':
          room.selectAvatarSigil(session.playerId, msg.avatarSigil as AvatarSigil);
          broadcastRoomState(room, false);
          break;
        case 'lobby:setSettings':
          room.setRoomSettings(session.playerId, {
            roomName: typeof msg.roomName === 'string' ? msg.roomName : undefined,
            broadcasting:
              typeof msg.broadcasting === 'boolean' ? msg.broadcasting : undefined,
          });
          if (room.broadcasting) {
            udpLan.broadcastHostedRooms();
          }
          broadcastRoomState(room, false);
          broadcastRoomList();
          break;
        case 'lobby:setDifficulty':
          room.setDifficulty(session.playerId, Number(msg.difficulty ?? 1));
          broadcastRoomState(room, false);
          broadcastRoomList();
          break;
        case 'lobby:toggleReady':
          room.toggleReady(session.playerId);
          broadcastRoomState(room, false);
          break;
        case 'lobby:start': {
          const check = room.canStartRun(session.playerId);
          if (!check.ok) {
            sendJson(ws, {
              type: 'toast',
              message: check.reason ?? 'All squad members must ready up before launch.',
            });
            return;
          }
          room.startRun(session.playerId, Boolean(msg.skipDoorPrize));
          broadcastRoomState(room, false);
          broadcastRoomList();
          break;
        }
        case 'rtc:signal': {
          // Relay WebRTC SDP offer/answer/ICE candidates between LAN room peers for UDP DataChannels
          const targetId = String(msg.targetPlayerId ?? '');
          if (!targetId) break;
          for (const other of clients.values()) {
            if (other.roomCode === room.code && other.playerId === targetId) {
              sendJson(other.ws, {
                type: 'rtc:signal',
                fromPlayerId: session.playerId,
                signal: msg.signal,
              });
              break;
            }
          }
          break;
        }
        case 'game:pickSouvenir':
          room.pickDoorPrize(session.playerId, String(msg.souvenirId ?? ''));
          broadcastRoomState(room, false);
          break;
        case 'game:input':
          room.applyInput(session.playerId, msg.input as PlayerInputPacket);
          break;
        case 'game:restart':
          room.startRun(session.playerId, false);
          broadcastRoomState(room, false);
          break;
        case 'shop:buy': {
          const res = room.buyShopOffer(session.playerId, String(msg.offerId ?? ''));
          if (!res.ok && res.msg) sendJson(ws, { type: 'toast', message: res.msg });
          broadcastRoomState(room, false);
          break;
        }
        case 'shop:reroll': {
          const res = room.rerollShop(session.playerId);
          if (!res.ok && res.msg) sendJson(ws, { type: 'toast', message: res.msg });
          broadcastRoomState(room, false);
          break;
        }
        case 'shop:pin':
          room.togglePinOffer(session.playerId, String(msg.offerId ?? ''));
          broadcastRoomState(room, false);
          break;
        case 'shop:ban': {
          const res = room.banEquipmentOffer(session.playerId, String(msg.offerId ?? ''));
          if (!res.ok && res.msg) sendJson(ws, { type: 'toast', message: res.msg });
          broadcastRoomState(room, false);
          break;
        }
        case 'board:swap':
          room.swapBoardSlots(
            session.playerId,
            Number(msg.fromGrid),
            Number(msg.toGrid),
          );
          broadcastRoomState(room, false);
          break;
        case 'board:sell':
          room.sellEquipment(session.playerId, Number(msg.gridIndex));
          broadcastRoomState(room, false);
          break;
        case 'board:socket':
          room.socketChip(
            session.playerId,
            String(msg.chipUid ?? ''),
            Number(msg.targetGrid),
            Number(msg.targetSocket),
          );
          broadcastRoomState(room, false);
          break;
        case 'board:unsocket':
          room.unsocketChip(
            session.playerId,
            Number(msg.gridIndex),
            Number(msg.socketIndex),
          );
          broadcastRoomState(room, false);
          break;
        case 'board:useTool': {
          const res = room.useCraftTool(
            session.playerId,
            String(msg.toolId ?? ''),
            Number(msg.gridIndex),
            msg.socketIndex !== undefined ? Number(msg.socketIndex) : undefined,
          );
          if (!res.ok && res.msg) sendJson(ws, { type: 'toast', message: res.msg });
          broadcastRoomState(room, false);
          break;
        }
        case 'shop:buyRevive': {
          const res = room.buyRevive(session.playerId);
          if (!res.ok && res.msg) sendJson(ws, { type: 'toast', message: res.msg });
          broadcastRoomState(room, false);
          break;
        }
      }
    });

    ws.on('close', () => {
      leaveCurrentRoom(session);
      clients.delete(ws);
    });
  });

  // Authoritative 30 Hz Game Loop across all active combat rooms
  const TICK_MS = 1000 / 30;
  const tickTimer = setInterval(() => {
    for (const room of rooms.values()) {
      if (room.phase === 'combat' && room.players.size > 0) {
        room.step(1 / 30);
        broadcastRoomState(room, true);
      }
    }
  }, TICK_MS);

  // Mount Vite middleware in dev or static dist in production
  let viteServer: { close: () => Promise<void> } | null = null;
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    viteServer = vite;
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  // Wait briefly for UDP init (already running in parallel with Vite), never blocking longer than 300ms
  await Promise.race([
    udpStartPromise,
    new Promise((resolve) => setTimeout(resolve, 300)),
  ]);

  server.listen(PORT, '0.0.0.0', () => {
    const info = getCurrentLanInfo();
    console.log(`Aether Circuit LAN Server listening on http://0.0.0.0:${PORT}`);
    console.log(
      `Wi-Fi LAN URLs: ${info.urls.join(', ')} | UDP Discovery :${info.udpDiscoveryPort} | UDP Sync :${info.udpSyncPort}`,
    );
  });

  // Cleanly release TCP/UDP ports on SIGTERM/SIGINT so restarts never hit EADDRINUSE
  let shuttingDown = false;
  const shutdown = async () => {
    if (shuttingDown) return;
    shuttingDown = true;
    clearInterval(tickTimer);
    try {
      wss.close();
    } catch {
      // ignore
    }
    await Promise.allSettled([
      udpLan.stop(),
      viteServer ? viteServer.close() : Promise.resolve(),
      new Promise<void>((resolve) => server.close(() => resolve())),
    ]);
    process.exit(0);
  };
  process.once('SIGTERM', () => void shutdown());
  process.once('SIGINT', () => void shutdown());
}

startServer().catch((err) => {
  console.error('Failed to start Aether Circuit server:', err);
  process.exit(1);
});

