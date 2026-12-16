import dgram from 'node:dgram';
import os from 'node:os';
import { isNewerSequence, sanitizeInputPacket } from '../shared/netPrediction';
import type {
  GamePhase,
  HeroId,
  NetRoomSnapshot,
  PlayerInputPacket,
  RoomSummary,
} from '../shared/types';

export const DEFAULT_UDP_DISCOVERY_PORT = Number(process.env.LAN_UDP_DISCOVERY_PORT) || 41234;
export const DEFAULT_UDP_SYNC_PORT = Number(process.env.LAN_UDP_SYNC_PORT) || 41235;
const LAN_MAGIC = 'AETHER_CIRCUIT_LAN_V1';
const REMOTE_SESSION_TTL_MS = 6500;
const UDP_PEER_TTL_MS = 15000;

export interface UdpBeaconPacket {
  magic: typeof LAN_MAGIC;
  op: 'BEACON';
  instanceId: string;
  code: string;
  roomName: string;
  hostName: string;
  hostUrl: string;
  udpSyncPort: number;
  playerCount: number;
  maxPlayers: number;
  difficulty: number;
  phase: GamePhase;
  act: number;
  stage: number;
  ts: number;
}

interface UdpPeerEndpoint {
  address: string;
  port: number;
  roomCode: string;
  playerId: string;
  lastSeq: number;
  lastHeardAt: number;
}

export interface UdpLanCallbacks {
  getHostedSummaries: () => RoomSummary[];
  getPrimaryHostUrl: () => string;
  onUdpJoin?: (
    code: string,
    playerId: string,
    name: string,
    heroId?: HeroId,
  ) => boolean;
  onUdpInput: (code: string, playerId: string, input: PlayerInputPacket) => void;
  onUdpLeave?: (code: string, playerId: string) => void;
  onDiscoveredRoomsChanged?: () => void;
}

/**
 * Compute all IPv4 directed broadcast addresses for local Wi-Fi/LAN interfaces
 * (plus global 255.255.255.255) so UDP discovery crosses router/NIC masks cleanly.
 */
export function getSubnetBroadcastAddresses(): string[] {
  const targets = new Set<string>(['255.255.255.255']);
  const nets = os.networkInterfaces();
  for (const list of Object.values(nets)) {
    for (const net of list ?? []) {
      if (net.family !== 'IPv4' || net.internal || !net.netmask) continue;
      const ipParts = net.address.split('.').map(Number);
      const maskParts = net.netmask.split('.').map(Number);
      if (ipParts.length === 4 && maskParts.length === 4) {
        const bcast = ipParts
          .map((octet, idx) => (octet | (~maskParts[idx] & 255)) & 255)
          .join('.');
        targets.add(bcast);
      }
    }
  }
  return Array.from(targets);
}

/**
 * Real Node.js `dgram` UDP service handling:
 *  1. Local Wi-Fi UDP broadcast discovery beacons & probe responses (default UDP :41234)
 *  2. Low-latency sequenced UDP state sync & input datagrams (default UDP :41235)
 */
export class UdpLanService {
  public readonly instanceId: string;
  public discoveryPort: number;
  public syncPort: number;
  public active = false;

  private discoverySocket: dgram.Socket | null = null;
  private syncSocket: dgram.Socket | null = null;
  private beaconTimer: ReturnType<typeof setInterval> | null = null;
  private cleanupTimer: ReturnType<typeof setInterval> | null = null;
  private callbacks: UdpLanCallbacks;

  private remoteDiscovered = new Map<string, RoomSummary>();
  private udpPeers = new Map<string, UdpPeerEndpoint>(); // key = `${address}:${port}`
  private syncPacketSeq = 0;

  constructor(
    callbacks: UdpLanCallbacks,
    opts?: { discoveryPort?: number; syncPort?: number; instanceId?: string },
  ) {
    this.callbacks = callbacks;
    this.discoveryPort = opts?.discoveryPort ?? DEFAULT_UDP_DISCOVERY_PORT;
    this.syncPort = opts?.syncPort ?? DEFAULT_UDP_SYNC_PORT;
    this.instanceId =
      opts?.instanceId ?? `inst_${process.pid}_${Math.random().toString(36).slice(2, 7)}`;
  }

  public async start(): Promise<{ discoveryPort: number; syncPort: number; active: boolean }> {
    const discOk = await this.bindDiscoverySocket();
    const syncOk = await this.bindSyncSocket();
    this.active = discOk || syncOk;

    if (this.active) {
      this.beaconTimer = setInterval(() => {
        this.broadcastHostedRooms();
      }, 1200);

      this.cleanupTimer = setInterval(() => {
        this.pruneStaleSessions();
        this.pruneStalePeers();
      }, 2000);
    }

    return {
      discoveryPort: this.discoveryPort,
      syncPort: this.syncPort,
      active: this.active,
    };
  }

  private bindDiscoverySocket(): Promise<boolean> {
    return new Promise((resolve) => {
      let settled = false;
      const finish = (ok: boolean) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(ok);
      };
      const timer = setTimeout(() => finish(false), 1500);

      let sock: dgram.Socket;
      try {
        sock = dgram.createSocket({ type: 'udp4', reuseAddr: true });
      } catch {
        finish(false);
        return;
      }

      sock.on('error', () => {
        if (!settled) {
          try {
            sock.close();
          } catch {
            // ignore close errors
          }
          finish(false);
        }
      });

      sock.on('message', (buf, rinfo) => {
        this.handleDiscoveryDatagram(buf, rinfo);
      });

      try {
        sock.bind(this.discoveryPort, '0.0.0.0', () => {
          try {
            sock.setBroadcast(true);
          } catch {
            // Some sandboxed containers disallow SO_BROADCAST on default route; unicast still works
          }
          try {
            const addr = sock.address();
            this.discoveryPort = addr.port;
          } catch {
            // keep configured port
          }
          this.discoverySocket = sock;
          finish(true);
        });
      } catch {
        try {
          sock.close();
        } catch {
          // ignore
        }
        finish(false);
      }
    });
  }

  private bindSyncSocket(): Promise<boolean> {
    return new Promise((resolve) => {
      let settled = false;
      const finish = (ok: boolean) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(ok);
      };
      const timer = setTimeout(() => finish(false), 1500);

      let sock: dgram.Socket;
      try {
        sock = dgram.createSocket({ type: 'udp4', reuseAddr: true });
      } catch {
        finish(false);
        return;
      }

      sock.on('error', () => {
        if (!settled) {
          try {
            sock.close();
          } catch {
            // ignore close errors
          }
          finish(false);
        }
      });

      sock.on('message', (buf, rinfo) => {
        this.handleSyncDatagram(buf, rinfo);
      });

      try {
        sock.bind(this.syncPort, '0.0.0.0', () => {
          try {
            const addr = sock.address();
            this.syncPort = addr.port;
          } catch {
            // keep configured port
          }
          this.syncSocket = sock;
          finish(true);
        });
      } catch {
        try {
          sock.close();
        } catch {
          // ignore
        }
        finish(false);
      }
    });
  }

  /** Broadcast UDP beacon datagrams for every hosted room with Wi-Fi broadcast enabled. */
  public broadcastHostedRooms(unicastTarget?: { address: string; port: number }): void {
    const sock = this.discoverySocket;
    if (!sock) return;

    const rooms = this.callbacks.getHostedSummaries().filter((r) => r.broadcasting);
    if (rooms.length === 0) return;

    const hostUrl = this.callbacks.getPrimaryHostUrl();
    const targets = unicastTarget
      ? [unicastTarget]
      : getSubnetBroadcastAddresses().map((address) => ({
          address,
          port: this.discoveryPort,
        }));

    for (const room of rooms) {
      const packet: UdpBeaconPacket = {
        magic: LAN_MAGIC,
        op: 'BEACON',
        instanceId: this.instanceId,
        code: room.code,
        roomName: room.roomName,
        hostName: room.hostName,
        hostUrl,
        udpSyncPort: this.syncPort,
        playerCount: room.playerCount,
        maxPlayers: room.maxPlayers,
        difficulty: room.difficulty,
        phase: room.phase,
        act: room.act,
        stage: room.stage,
        ts: Date.now(),
      };
      const payload = Buffer.from(JSON.stringify(packet), 'utf8');
      for (const target of targets) {
        sock.send(payload, target.port, target.address, () => {
          // Ignore individual interface EACCES/ENETUNREACH errors on virtual interfaces
        });
      }
    }
  }

  /** Send a UDP discovery probe across the local Wi-Fi subnet to wake up nearby hosts. */
  public sendDiscoveryProbe(targetPort?: number, targetHost?: string): void {
    const sock = this.discoverySocket;
    if (!sock) return;
    const probe = Buffer.from(
      JSON.stringify({
        magic: LAN_MAGIC,
        op: 'PROBE',
        instanceId: this.instanceId,
        ts: Date.now(),
      }),
      'utf8',
    );
    const port = targetPort ?? this.discoveryPort;
    const hosts = targetHost ? [targetHost] : getSubnetBroadcastAddresses();
    for (const h of hosts) {
      sock.send(probe, port, h, () => {});
    }
  }

  private handleDiscoveryDatagram(buf: Buffer, rinfo: dgram.RemoteInfo): void {
    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(buf.toString('utf8'));
    } catch {
      return;
    }
    if (msg.magic !== LAN_MAGIC) return;
    if (msg.instanceId === this.instanceId) return;

    if (msg.op === 'PROBE') {
      // Reply directly to the prober with our active hosted rooms
      this.broadcastHostedRooms({ address: rinfo.address, port: rinfo.port });
      return;
    }

    if (msg.op === 'BEACON') {
      const code = String(msg.code ?? '').trim().toUpperCase();
      if (!code) return;
      const summary: RoomSummary = {
        code,
        roomName: String(msg.roomName ?? `${msg.hostName ?? 'LAN'}'s Match`).slice(0, 28),
        hostName: String(msg.hostName ?? 'LAN Host').slice(0, 18),
        hostUrl: String(msg.hostUrl ?? `http://${rinfo.address}:3000`),
        source: 'udp-lan',
        broadcasting: true,
        udpSyncPort: Number(msg.udpSyncPort) || DEFAULT_UDP_SYNC_PORT,
        playerCount: Math.max(1, Math.min(4, Number(msg.playerCount) || 1)),
        maxPlayers: 4,
        difficulty: Math.max(1, Math.min(5, Number(msg.difficulty) || 1)),
        phase: (msg.phase as GamePhase) ?? 'lobby',
        act: Number(msg.act) || 1,
        stage: Number(msg.stage) || 1,
        lastSeenAt: Date.now(),
      };
      this.remoteDiscovered.set(`${msg.instanceId}:${code}`, summary);
      this.callbacks.onDiscoveredRoomsChanged?.();
    }
  }

  private handleSyncDatagram(buf: Buffer, rinfo: dgram.RemoteInfo): void {
    const sock = this.syncSocket;
    if (!sock) return;

    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(buf.toString('utf8'));
    } catch {
      return;
    }

    const peerKey = `${rinfo.address}:${rinfo.port}`;
    const op = String(msg.op ?? '');

    if (op === 'PING') {
      const pong = Buffer.from(
        JSON.stringify({ op: 'PONG', ts: msg.ts, serverTime: Date.now() }),
        'utf8',
      );
      sock.send(pong, rinfo.port, rinfo.address, () => {});
      return;
    }

    if (op === 'JOIN') {
      const code = String(msg.code ?? '').trim().toUpperCase();
      const playerId = String(msg.playerId ?? `udp_${rinfo.port}`);
      const name = String(msg.name ?? 'UDP Player');
      const heroId = msg.heroId as HeroId | undefined;
      const joined = this.callbacks.onUdpJoin
        ? this.callbacks.onUdpJoin(code, playerId, name, heroId)
        : true;
      if (joined) {
        this.udpPeers.set(peerKey, {
          address: rinfo.address,
          port: rinfo.port,
          roomCode: code,
          playerId,
          lastSeq: 0,
          lastHeardAt: Date.now(),
        });
        const ack = Buffer.from(
          JSON.stringify({
            op: 'JOINED',
            code,
            playerId,
            serverTime: Date.now(),
          }),
          'utf8',
        );
        sock.send(ack, rinfo.port, rinfo.address, () => {});
      }
      return;
    }

    if (op === 'INPUT') {
      const code = String(msg.code ?? '').trim().toUpperCase();
      const playerId = String(msg.playerId ?? '');
      if (!code || !playerId || !msg.input || typeof msg.input !== 'object') return;

      const cleanInput = sanitizeInputPacket(msg.input as PlayerInputPacket);
      let peer = this.udpPeers.get(peerKey);
      if (!peer) {
        peer = {
          address: rinfo.address,
          port: rinfo.port,
          roomCode: code,
          playerId,
          lastSeq: 0,
          lastHeardAt: Date.now(),
        };
        this.udpPeers.set(peerKey, peer);
      }
      peer.lastHeardAt = Date.now();

      // Drop out-of-order / duplicate UDP datagrams
      if (cleanInput.seq > 0 && !isNewerSequence(cleanInput.seq, peer.lastSeq)) {
        return;
      }
      if (cleanInput.seq > 0) {
        peer.lastSeq = cleanInput.seq;
      }

      this.callbacks.onUdpInput(code, playerId, cleanInput);
      return;
    }

    if (op === 'LEAVE') {
      const peer = this.udpPeers.get(peerKey);
      if (peer) {
        this.udpPeers.delete(peerKey);
        this.callbacks.onUdpLeave?.(peer.roomCode, peer.playerId);
      }
    }
  }

  /**
   * Broadcast a compact authoritative state snapshot to all UDP-connected peers in a room.
   */
  public broadcastSnapshotUdp(roomCode: string, snapshot: NetRoomSnapshot): void {
    const sock = this.syncSocket;
    if (!sock || this.udpPeers.size === 0) return;

    const roomPeers: UdpPeerEndpoint[] = [];
    for (const peer of this.udpPeers.values()) {
      if (peer.roomCode === roomCode) {
        roomPeers.push(peer);
      }
    }
    if (roomPeers.length === 0) return;

    const compactState = {
      op: 'STATE',
      seq: ++this.syncPacketSeq,
      code: snapshot.code,
      phase: snapshot.phase,
      serverTick: snapshot.serverTick,
      serverTime: snapshot.serverTime,
      players: snapshot.players.map((p) => ({
        id: p.id,
        x: p.x,
        z: p.z,
        vx: p.vx,
        vz: p.vz,
        aimAngle: p.aimAngle,
        hp: p.hp,
        alive: p.alive,
        lastProcessedSeq: p.lastProcessedSeq,
      })),
      enemies: snapshot.enemies.map((e) => ({
        id: e.id,
        x: e.x,
        z: e.z,
        hp: e.hp,
        state: e.state,
      })),
      projectiles: snapshot.projectiles.map((pr) => ({
        id: pr.id,
        x: pr.x,
        z: pr.z,
        vx: pr.vx,
        vz: pr.vz,
      })),
    };

    const buf = Buffer.from(JSON.stringify(compactState), 'utf8');
    for (const peer of roomPeers) {
      sock.send(buf, peer.port, peer.address, () => {});
    }
  }

  public getRemoteDiscoveredRooms(): RoomSummary[] {
    this.pruneStaleSessions();
    return Array.from(this.remoteDiscovered.values());
  }

  public getUdpPeerCount(roomCode?: string): number {
    if (!roomCode) return this.udpPeers.size;
    let count = 0;
    for (const p of this.udpPeers.values()) {
      if (p.roomCode === roomCode) count++;
    }
    return count;
  }

  private pruneStaleSessions(): void {
    const now = Date.now();
    let changed = false;
    for (const [key, summary] of this.remoteDiscovered.entries()) {
      if (now - (summary.lastSeenAt ?? 0) > REMOTE_SESSION_TTL_MS) {
        this.remoteDiscovered.delete(key);
        changed = true;
      }
    }
    if (changed) {
      this.callbacks.onDiscoveredRoomsChanged?.();
    }
  }

  private pruneStalePeers(): void {
    const now = Date.now();
    for (const [key, peer] of this.udpPeers.entries()) {
      if (now - peer.lastHeardAt > UDP_PEER_TTL_MS) {
        this.udpPeers.delete(key);
      }
    }
  }

  public async stop(): Promise<void> {
    if (this.beaconTimer) clearInterval(this.beaconTimer);
    if (this.cleanupTimer) clearInterval(this.cleanupTimer);
    this.beaconTimer = null;
    this.cleanupTimer = null;

    const closeSock = (sock: dgram.Socket | null) =>
      new Promise<void>((resolve) => {
        if (!sock) return resolve();
        try {
          sock.close(() => resolve());
        } catch {
          resolve();
        }
      });

    await Promise.all([
      closeSock(this.discoverySocket),
      closeSock(this.syncSocket),
    ]);
    this.discoverySocket = null;
    this.syncSocket = null;
    this.active = false;
  }
}
