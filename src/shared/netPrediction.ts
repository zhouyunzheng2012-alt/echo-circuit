import type {
  NetEnemyState,
  NetPlayerState,
  NetRoomSnapshot,
  PlayerInputPacket,
} from './types';

export const SHARED_ARENA_RADIUS = 17.5;
export const PLAYER_BOUND_RADIUS = SHARED_ARENA_RADIUS - 0.8;
export const MAX_LAG_COMPENSATION_MS = 250;

export interface KinematicState {
  x: number;
  z: number;
  vx: number;
  vz: number;
  dashTimer: number;
  dashDirX: number;
  dashDirZ: number;
}

/**
 * Deterministic player movement step shared identically by both
 * the authoritative server (GameRoom) and client-side prediction.
 */
export function stepPlayerKinematics(
  state: KinematicState,
  moveX: number,
  moveZ: number,
  moveSpeed: number,
  dt: number,
): KinematicState {
  const clampedX = Math.max(-1, Math.min(1, Number.isFinite(moveX) ? moveX : 0));
  const clampedZ = Math.max(-1, Math.min(1, Number.isFinite(moveZ) ? moveZ : 0));

  let vx = state.vx;
  let vz = state.vz;
  let dashTimer = state.dashTimer;

  if (dashTimer > 0) {
    dashTimer = Math.max(0, dashTimer - dt);
    const dashSpeed = 24;
    vx = state.dashDirX * dashSpeed;
    vz = state.dashDirZ * dashSpeed;
  } else {
    const mag = Math.hypot(clampedX, clampedZ);
    if (mag > 0.05) {
      vx = (clampedX / mag) * moveSpeed;
      vz = (clampedZ / mag) * moveSpeed;
    } else {
      vx *= 0.6;
      vz *= 0.6;
      if (Math.abs(vx) < 0.01) vx = 0;
      if (Math.abs(vz) < 0.01) vz = 0;
    }
  }

  let x = state.x + vx * dt;
  let z = state.z + vz * dt;

  const r = Math.hypot(x, z);
  if (r > PLAYER_BOUND_RADIUS) {
    x = (x / r) * PLAYER_BOUND_RADIUS;
    z = (z / r) * PLAYER_BOUND_RADIUS;
  }

  return {
    x,
    z,
    vx,
    vz,
    dashTimer,
    dashDirX: state.dashDirX,
    dashDirZ: state.dashDirZ,
  };
}

// ============================================================================
// CLIENT-SIDE PREDICTION + SERVER RECONCILIATION
// ============================================================================

export interface PendingInput {
  seq: number;
  moveX: number;
  moveZ: number;
  moveSpeed: number;
  dt: number;
  dashStarted?: boolean;
  dashDirX?: number;
  dashDirZ?: number;
}

export class ClientPredictor {
  private initialized = false;
  private state: KinematicState = {
    x: 0,
    z: 0,
    vx: 0,
    vz: 0,
    dashTimer: 0,
    dashDirX: 0,
    dashDirZ: -1,
  };
  private pending: PendingInput[] = [];
  // Smooth reconciliation visual offset so minor corrections never snap harshly
  private smoothOffsetX = 0;
  private smoothOffsetZ = 0;
  private lastAckSeq = 0;
  public lastReconcileError = 0;

  public reset(x = 0, z = 0): void {
    this.initialized = true;
    this.state = {
      x,
      z,
      vx: 0,
      vz: 0,
      dashTimer: 0,
      dashDirX: 0,
      dashDirZ: -1,
    };
    this.pending = [];
    this.smoothOffsetX = 0;
    this.smoothOffsetZ = 0;
    this.lastAckSeq = 0;
    this.lastReconcileError = 0;
  }

  /** Apply a local input immediately before server confirmation. */
  public predictInput(input: PendingInput): { x: number; z: number } {
    if (!this.initialized) {
      this.initialized = true;
    }
    if (input.dashStarted) {
      this.state.dashTimer = 0.22;
      this.state.dashDirX = input.dashDirX ?? 0;
      this.state.dashDirZ = input.dashDirZ ?? -1;
    }
    this.state = stepPlayerKinematics(
      this.state,
      input.moveX,
      input.moveZ,
      input.moveSpeed,
      input.dt,
    );
    this.pending.push(input);
    if (this.pending.length > 90) {
      this.pending.shift();
    }
    return this.getRenderPosition(0);
  }

  /**
   * Reconcile against an authoritative server snapshot:
   * 1. Drop inputs with seq <= serverPlayer.lastProcessedSeq.
   * 2. Rewind to authoritative server state.
   * 3. Replay all remaining unacknowledged inputs.
   * 4. Smoothly blend out any small correction delta.
   */
  public reconcile(serverPlayer: NetPlayerState): void {
    const prevVisualX = this.state.x + this.smoothOffsetX;
    const prevVisualZ = this.state.z + this.smoothOffsetZ;

    if (!this.initialized || !serverPlayer.alive) {
      this.reset(serverPlayer.x, serverPlayer.z);
      return;
    }

    const ackSeq = serverPlayer.lastProcessedSeq ?? 0;
    if (ackSeq < this.lastAckSeq) {
      // Out-of-order / stale UDP packet: ignore safely
      return;
    }
    this.lastAckSeq = ackSeq;
    this.pending = this.pending.filter((inp) => inp.seq > ackSeq);

    let replayed: KinematicState = {
      x: serverPlayer.x,
      z: serverPlayer.z,
      vx: serverPlayer.vx,
      vz: serverPlayer.vz,
      dashTimer: serverPlayer.dashTimer ?? 0,
      dashDirX: this.state.dashDirX,
      dashDirZ: this.state.dashDirZ,
    };

    for (const inp of this.pending) {
      if (inp.dashStarted) {
        replayed.dashTimer = 0.22;
        replayed.dashDirX = inp.dashDirX ?? replayed.dashDirX;
        replayed.dashDirZ = inp.dashDirZ ?? replayed.dashDirZ;
      }
      replayed = stepPlayerKinematics(
        replayed,
        inp.moveX,
        inp.moveZ,
        inp.moveSpeed,
        inp.dt,
      );
    }

    const errX = prevVisualX - replayed.x;
    const errZ = prevVisualZ - replayed.z;
    const errDist = Math.hypot(errX, errZ);
    this.lastReconcileError = errDist;

    this.state = replayed;

    // Large divergence (respawn, stage teleport, or heavy desync): snap immediately
    if (errDist > 4.0) {
      this.smoothOffsetX = 0;
      this.smoothOffsetZ = 0;
    } else if (errDist > 0.02) {
      this.smoothOffsetX = errX;
      this.smoothOffsetZ = errZ;
    }
  }

  /** Return smooth visual coordinates, decaying reconciliation error over dt. */
  public getRenderPosition(dt: number): { x: number; z: number } {
    if (dt > 0) {
      const decay = Math.exp(-18 * dt);
      this.smoothOffsetX *= decay;
      this.smoothOffsetZ *= decay;
      if (Math.abs(this.smoothOffsetX) < 0.004) this.smoothOffsetX = 0;
      if (Math.abs(this.smoothOffsetZ) < 0.004) this.smoothOffsetZ = 0;
    }
    return {
      x: this.state.x + this.smoothOffsetX,
      z: this.state.z + this.smoothOffsetZ,
    };
  }

  public getPendingCount(): number {
    return this.pending.length;
  }

  public getPredictedState(): KinematicState {
    return { ...this.state };
  }
}

// ============================================================================
// REMOTE ENTITY SNAPSHOT INTERPOLATION (Smooth 4-Player & Enemy Rendering)
// ============================================================================

interface BufferedFrame {
  serverTime: number;
  receivedAt: number;
  players: Map<string, { x: number; z: number; vx: number; vz: number; aimAngle: number }>;
  enemies: Map<string, { x: number; z: number; facing: number }>;
}

export class SnapshotInterpolator {
  private buffer: BufferedFrame[] = [];
  private clockOffsetMs = 0;
  private hasClockOffset = false;
  public readonly interpolationDelayMs: number;

  constructor(interpolationDelayMs = 68) {
    this.interpolationDelayMs = interpolationDelayMs;
  }

  public reset(): void {
    this.buffer = [];
    this.hasClockOffset = false;
  }

  public pushSnapshot(snap: NetRoomSnapshot, localNowMs: number): void {
    // Drop out-of-order older snapshots (UDP resilience)
    if (
      this.buffer.length > 0 &&
      snap.serverTime < this.buffer[this.buffer.length - 1].serverTime
    ) {
      return;
    }

    const rawOffset = snap.serverTime - localNowMs;
    if (!this.hasClockOffset) {
      this.clockOffsetMs = rawOffset;
      this.hasClockOffset = true;
    } else {
      // Smoothly converge clock offset to filter Wi-Fi jitter
      this.clockOffsetMs += (rawOffset - this.clockOffsetMs) * 0.12;
    }

    const players = new Map<
      string,
      { x: number; z: number; vx: number; vz: number; aimAngle: number }
    >();
    for (const p of snap.players) {
      players.set(p.id, {
        x: p.x,
        z: p.z,
        vx: p.vx,
        vz: p.vz,
        aimAngle: p.aimAngle,
      });
    }

    const enemies = new Map<string, { x: number; z: number; facing: number }>();
    for (const e of snap.enemies) {
      enemies.set(e.id, { x: e.x, z: e.z, facing: e.facing });
    }

    this.buffer.push({
      serverTime: snap.serverTime,
      receivedAt: localNowMs,
      players,
      enemies,
    });
    if (this.buffer.length > 24) {
      this.buffer.shift();
    }
  }

  public getEstimatedServerTime(localNowMs: number): number {
    return localNowMs + this.clockOffsetMs;
  }

  public samplePlayer(
    playerId: string,
    localNowMs: number,
  ): { x: number; z: number; aimAngle: number } | null {
    if (this.buffer.length === 0) return null;
    const renderServerTime =
      this.getEstimatedServerTime(localNowMs) - this.interpolationDelayMs;

    const { a, b, t } = this.findBracketingFrames(renderServerTime);
    const pa = a.players.get(playerId);
    const pb = b.players.get(playerId);
    if (!pa && !pb) return null;
    if (!pa) return { x: pb!.x, z: pb!.z, aimAngle: pb!.aimAngle };
    if (!pb) return { x: pa.x, z: pa.z, aimAngle: pa.aimAngle };

    // Bounded short extrapolation if packet arrived slightly late (max 60ms)
    if (a === b && renderServerTime > b.serverTime) {
      const extraSec = Math.min(0.06, (renderServerTime - b.serverTime) / 1000);
      return {
        x: pb.x + pb.vx * extraSec,
        z: pb.z + pb.vz * extraSec,
        aimAngle: pb.aimAngle,
      };
    }

    return {
      x: pa.x + (pb.x - pa.x) * t,
      z: pa.z + (pb.z - pa.z) * t,
      aimAngle: lerpAngle(pa.aimAngle, pb.aimAngle, t),
    };
  }

  public sampleEnemy(
    enemyId: string,
    localNowMs: number,
  ): { x: number; z: number; facing: number } | null {
    if (this.buffer.length === 0) return null;
    const renderServerTime =
      this.getEstimatedServerTime(localNowMs) - this.interpolationDelayMs;

    const { a, b, t } = this.findBracketingFrames(renderServerTime);
    const ea = a.enemies.get(enemyId);
    const eb = b.enemies.get(enemyId);
    if (!ea && !eb) return null;
    if (!ea) return eb!;
    if (!eb) return ea;

    return {
      x: ea.x + (eb.x - ea.x) * t,
      z: ea.z + (eb.z - ea.z) * t,
      facing: lerpAngle(ea.facing, eb.facing, t),
    };
  }

  private findBracketingFrames(targetTime: number): {
    a: BufferedFrame;
    b: BufferedFrame;
    t: number;
  } {
    const lastIdx = this.buffer.length - 1;
    if (targetTime <= this.buffer[0].serverTime) {
      return { a: this.buffer[0], b: this.buffer[0], t: 0 };
    }
    if (targetTime >= this.buffer[lastIdx].serverTime) {
      return { a: this.buffer[lastIdx], b: this.buffer[lastIdx], t: 1 };
    }
    for (let i = lastIdx - 1; i >= 0; i--) {
      const a = this.buffer[i];
      const b = this.buffer[i + 1];
      if (targetTime >= a.serverTime && targetTime <= b.serverTime) {
        const span = Math.max(1, b.serverTime - a.serverTime);
        return {
          a,
          b,
          t: Math.max(0, Math.min(1, (targetTime - a.serverTime) / span)),
        };
      }
    }
    return { a: this.buffer[lastIdx], b: this.buffer[lastIdx], t: 1 };
  }
}

export function lerpAngle(a: number, b: number, t: number): number {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

// ============================================================================
// SERVER-SIDE LAG COMPENSATION (Hitbox History Ring Buffer + Rewind)
// ============================================================================

export interface HistoricalEnemyHitbox {
  id: string;
  x: number;
  z: number;
  radius: number;
}

export interface LagCompFrame {
  serverTick: number;
  serverTime: number;
  enemies: HistoricalEnemyHitbox[];
}

export class LagCompensationHistory {
  private frames: LagCompFrame[] = [];
  private readonly maxFrames: number;

  constructor(maxFrames = 36) {
    this.maxFrames = maxFrames;
  }

  public clear(): void {
    this.frames = [];
  }

  public record(
    serverTick: number,
    serverTime: number,
    enemies: Pick<NetEnemyState, 'id' | 'x' | 'z' | 'radius' | 'state'>[],
  ): void {
    const alive: HistoricalEnemyHitbox[] = [];
    for (const e of enemies) {
      if (e.state !== 'dying') {
        alive.push({ id: e.id, x: e.x, z: e.z, radius: e.radius });
      }
    }
    this.frames.push({ serverTick, serverTime, enemies: alive });
    if (this.frames.length > this.maxFrames) {
      this.frames.shift();
    }
  }

  /**
   * Reconstruct enemy hitbox positions at a past timestamp (clamped to MAX_LAG_COMPENSATION_MS)
   * so high-latency players' shots register fairly against what they saw on screen.
   */
  public sampleEnemiesAt(
    nowServerTime: number,
    clientViewServerTime?: number,
  ): { rewindMs: number; hitboxes: Map<string, HistoricalEnemyHitbox> } {
    const result = new Map<string, HistoricalEnemyHitbox>();
    if (this.frames.length === 0) {
      return { rewindMs: 0, hitboxes: result };
    }

    const rawRewind =
      clientViewServerTime !== undefined && Number.isFinite(clientViewServerTime)
        ? nowServerTime - clientViewServerTime
        : 0;
    const rewindMs = Math.max(0, Math.min(MAX_LAG_COMPENSATION_MS, rawRewind));
    const targetTime = nowServerTime - rewindMs;

    const lastIdx = this.frames.length - 1;
    let frameA = this.frames[lastIdx];
    let frameB = this.frames[lastIdx];
    let t = 0;

    if (targetTime <= this.frames[0].serverTime) {
      frameA = this.frames[0];
      frameB = this.frames[0];
    } else if (targetTime < this.frames[lastIdx].serverTime) {
      for (let i = lastIdx - 1; i >= 0; i--) {
        if (
          targetTime >= this.frames[i].serverTime &&
          targetTime <= this.frames[i + 1].serverTime
        ) {
          frameA = this.frames[i];
          frameB = this.frames[i + 1];
          const span = Math.max(1, frameB.serverTime - frameA.serverTime);
          t = (targetTime - frameA.serverTime) / span;
          break;
        }
      }
    }

    const mapB = new Map(frameB.enemies.map((e) => [e.id, e]));
    for (const ea of frameA.enemies) {
      const eb = mapB.get(ea.id);
      if (eb) {
        result.set(ea.id, {
          id: ea.id,
          x: ea.x + (eb.x - ea.x) * t,
          z: ea.z + (eb.z - ea.z) * t,
          radius: ea.radius,
        });
      } else {
        result.set(ea.id, { ...ea });
      }
    }

    return { rewindMs, hitboxes: result };
  }

  /**
   * Given a shooter's position, aim ray, and lag-rewound hitboxes, compute an adjusted
   * projectile spawn aim angle if the player was aiming directly at an enemy's rewound
   * hitbox that has since moved during their RTT window.
   */
  public resolveLagCompensatedAimAngle(
    shooterX: number,
    shooterZ: number,
    aimAngle: number,
    maxRange: number,
    liveEnemies: Pick<NetEnemyState, 'id' | 'x' | 'z' | 'radius' | 'state'>[],
    nowServerTime: number,
    clientViewServerTime?: number,
  ): { angle: number; rewindMs: number; compensatedEnemyId: string | null } {
    const { rewindMs, hitboxes } = this.sampleEnemiesAt(
      nowServerTime,
      clientViewServerTime,
    );
    if (rewindMs < 55 || hitboxes.size === 0) {
      return { angle: aimAngle, rewindMs, compensatedEnemyId: null };
    }

    const dirX = Math.cos(aimAngle);
    const dirZ = Math.sin(aimAngle);
    let bestEnemy: Pick<NetEnemyState, 'id' | 'x' | 'z' | 'radius' | 'state'> | null = null;
    let bestDist = Infinity;

    for (const live of liveEnemies) {
      if (live.state === 'dying') continue;
      const past = hitboxes.get(live.id);
      if (!past) continue;

      const relX = past.x - shooterX;
      const relZ = past.z - shooterZ;
      const proj = relX * dirX + relZ * dirZ;
      if (proj < 0 || proj > maxRange) continue;

      const perpDist = Math.abs(relX * -dirZ + relZ * dirX);
      if (perpDist <= past.radius + 0.45 && proj < bestDist) {
        bestDist = proj;
        bestEnemy = live;
      }
    }

    if (!bestEnemy) {
      return { angle: aimAngle, rewindMs, compensatedEnemyId: null };
    }

    // Re-align the shot smoothly toward the enemy's current authoritative position
    // (capped to a max angular adjustment so it strictly compensates real latency motion)
    const targetAngle = Math.atan2(bestEnemy.z - shooterZ, bestEnemy.x - shooterX);
    let delta = ((targetAngle - aimAngle + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (delta < -Math.PI) delta += Math.PI * 2;
    const maxCorrection = 0.22; // ~12.5 deg max lag compensation cone
    if (Math.abs(delta) <= maxCorrection) {
      return {
        angle: targetAngle,
        rewindMs,
        compensatedEnemyId: bestEnemy.id,
      };
    }

    return { angle: aimAngle, rewindMs, compensatedEnemyId: null };
  }
}

export function isNewerSequence(incomingSeq: number, lastSeq: number): boolean {
  return incomingSeq > lastSeq;
}

export function sanitizeInputPacket(raw: PlayerInputPacket): PlayerInputPacket {
  return {
    seq: Math.max(0, Math.floor(Number(raw.seq) || 0)),
    clientTime: Number.isFinite(raw.clientTime) ? Number(raw.clientTime) : undefined,
    clientServerTime: Number.isFinite(raw.clientServerTime)
      ? Number(raw.clientServerTime)
      : undefined,
    dt: Number.isFinite(raw.dt)
      ? Math.max(0.005, Math.min(0.1, Number(raw.dt)))
      : 1 / 30,
    moveX: Math.max(-1, Math.min(1, Number(raw.moveX) || 0)),
    moveZ: Math.max(-1, Math.min(1, Number(raw.moveZ) || 0)),
    aimX: Number.isFinite(raw.aimX) ? Number(raw.aimX) : 0,
    aimZ: Number.isFinite(raw.aimZ) ? Number(raw.aimZ) : 0,
    attacking: Boolean(raw.attacking),
    skill: raw.skill,
  };
}
