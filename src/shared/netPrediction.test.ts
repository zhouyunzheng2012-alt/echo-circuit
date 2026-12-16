import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ClientPredictor,
  LagCompensationHistory,
  MAX_LAG_COMPENSATION_MS,
  PLAYER_BOUND_RADIUS,
  SnapshotInterpolator,
  stepPlayerKinematics,
} from './netPrediction';
import { GameRoom } from '../server/gameRoom';
import type { NetPlayerState, NetRoomSnapshot } from './types';

function makeMockNetPlayer(overrides: Partial<NetPlayerState>): NetPlayerState {
  return {
    id: 'p1',
    name: 'Host',
    heroId: 'lyn',
    buildPresetId: 'lyn_crit_barrage',
    avatarSigil: 'gear',
    ready: true,
    isHost: true,
    connected: true,
    lastProcessedSeq: 0,
    dashTimer: 0,
    x: 0,
    z: 0,
    vx: 0,
    vz: 0,
    aimAngle: 0,
    hp: 800,
    maxHp: 800,
    shield: 0,
    maxShield: 0,
    mana: 300,
    maxMana: 300,
    alive: true,
    revivesLeft: 2,
    curseStacks: 0,
    cooldowns: [0, 0, 0, 0, 0],
    maxCooldowns: [4, 7, 10, 22, 3],
    itemCooldowns: [0, 0, 0, 0, 0, 0],
    itemMaxCooldowns: [14, 14, 14, 14, 14, 14],
    gold: 650,
    level: 1,
    xp: 0,
    souvenirs: [],
    board: [null, null, null, null, null, null],
    shop: {
      offers: [],
      rerollCost: 25,
      freeRerolls: 1,
      bannedIds: [],
      bansRemaining: 2,
      chipBench: [],
      toolInventory: [],
      absorbedPassives: [],
    },
    stats: {} as NetPlayerState['stats'],
    damageDealt: 0,
    kills: 0,
    attackFlash: 0,
    hurtFlash: 0,
    comboCount: 0,
    comboTimer: 0,
    comboMaxTimer: 4,
    comboStyle: 'none',
    comboTier: 0,
    comboRank: '',
    comboAttackSpeedBonus: 0,
    bestCombo: 0,
    ...overrides,
  };
}

test('ClientPredictor predicts immediately and reconciles cleanly with server lastProcessedSeq', () => {
  const predictor = new ClientPredictor();
  predictor.reset(0, 0);

  const dt = 1 / 30;
  const speed = 7.5;
  // Client sends 4 ticks of rightward movement before server acks tick 2
  for (let seq = 1; seq <= 4; seq++) {
    predictor.predictInput({ seq, moveX: 1, moveZ: 0, moveSpeed: speed, dt });
  }
  assert.equal(predictor.getPendingCount(), 4);
  const predictedBeforeAck = predictor.getPredictedState();
  assert.ok(predictedBeforeAck.x > 0.95 && predictedBeforeAck.x < 1.05);

  // Simulate authoritative server position after processing seq 1 & 2
  let auth = { x: 0, z: 0, vx: 0, vz: 0, dashTimer: 0, dashDirX: 0, dashDirZ: -1 };
  auth = stepPlayerKinematics(auth, 1, 0, speed, dt);
  auth = stepPlayerKinematics(auth, 1, 0, speed, dt);

  predictor.reconcile(
    makeMockNetPlayer({
      x: auth.x,
      z: auth.z,
      vx: auth.vx,
      vz: auth.vz,
      lastProcessedSeq: 2,
    }),
  );

  // Inputs 1 & 2 dropped; inputs 3 & 4 replayed -> zero reconciliation error!
  assert.equal(predictor.getPendingCount(), 2);
  assert.ok(predictor.lastReconcileError < 0.001);
  const predictedAfterAck = predictor.getPredictedState();
  assert.ok(Math.abs(predictedAfterAck.x - predictedBeforeAck.x) < 0.001);

  // Out-of-order stale UDP packet (seq 1 < acked 2) must be ignored
  predictor.reconcile(makeMockNetPlayer({ x: 0.1, z: 0, lastProcessedSeq: 1 }));
  assert.equal(predictor.getPendingCount(), 2);
});

test('stepPlayerKinematics clamps position cleanly inside arena radius', () => {
  const state = stepPlayerKinematics(
    { x: 16.5, z: 0, vx: 0, vz: 0, dashTimer: 0, dashDirX: 1, dashDirZ: 0 },
    1,
    0,
    40,
    0.1,
  );
  const dist = Math.hypot(state.x, state.z);
  assert.ok(Math.abs(dist - PLAYER_BOUND_RADIUS) < 0.001);
});

test('SnapshotInterpolator smoothly interpolates remote teammate positions across server timestamps', () => {
  const interp = new SnapshotInterpolator(50);
  const baseSnap = (t: number, x: number): NetRoomSnapshot => ({
    code: 'TEST',
    roomName: 'Test LAN',
    broadcasting: true,
    phase: 'combat',
    difficulty: 1,
    act: 1,
    stage: 1,
    roomTitle: 'Midway',
    stageTimer: 1,
    stageLimit: 60,
    overtime: false,
    starRating: 3,
    teamGoldEarned: 0,
    enemiesRemaining: 1,
    spotlightActive: false,
    spotlightX: 0,
    spotlightZ: 0,
    spotlightRadius: 5,
    players: [makeMockNetPlayer({ id: 'p2', x, z: 0, vx: 10, vz: 0 })],
    enemies: [],
    projectiles: [],
    telegraphs: [],
    events: [],
    serverTick: t,
    serverTime: t,
  });

  interp.pushSnapshot(baseSnap(1000, 0), 1000);
  interp.pushSnapshot(baseSnap(1100, 10), 1100);

  // Render at localNow=1100 with 50ms delay -> renderServerTime=1050 -> midpoint x=5
  const sample = interp.samplePlayer('p2', 1100);
  assert.ok(sample !== null);
  assert.ok(Math.abs(sample!.x - 5) < 0.25);
});

test('LagCompensationHistory rewinds enemy hitboxes (clamped to 250ms) and resolves aim accurately', () => {
  const history = new LagCompensationHistory(30);
  // Enemy moves along Z from z=0 at t=1000 to z=4 at t=1200
  history.record(1, 1000, [{ id: 'e1', x: 10, z: 0, radius: 0.9, state: 'move' }]);
  history.record(2, 1100, [{ id: 'e1', x: 10, z: 2, radius: 0.9, state: 'move' }]);
  history.record(3, 1200, [{ id: 'e1', x: 10, z: 4, radius: 0.9, state: 'move' }]);

  // Client with 100ms latency aimed straight at (10, 2) (angle ~ 0.197 rad) at clientServerTime=1100
  const aimAtPast = Math.atan2(2 - 0, 10 - 0);
  const liveEnemies = [{ id: 'e1', x: 10, z: 4, radius: 0.9, state: 'move' as const }];
  const res = history.resolveLagCompensatedAimAngle(
    0,
    0,
    aimAtPast,
    20,
    liveEnemies,
    1200,
    1100,
  );
  assert.equal(res.rewindMs, 100);
  assert.equal(res.compensatedEnemyId, 'e1');
  const expectedCurrentAngle = Math.atan2(4, 10);
  assert.ok(Math.abs(res.angle - expectedCurrentAngle) < 0.001);

  // Excessive latency claim (e.g. 900ms) is clamped to MAX_LAG_COMPENSATION_MS (250ms)
  const clamped = history.sampleEnemiesAt(1500, 600);
  assert.equal(clamped.rewindMs, MAX_LAG_COMPENSATION_MS);
});

test('GameRoom enforces multi-player Ready-Up gate and tracks avatarSigil, roomName, and lastProcessedSeq', () => {
  const room = new GameRoom('L4N1', { roomName: 'Clockwork Squad', broadcasting: true, udpSyncPort: 41235 });
  room.addPlayer('host', 'Alice', 'lyn', 'gear');
  room.addPlayer('guest1', 'Bob', 'viola', 'prism');

  // Guest is not ready yet -> host cannot start match!
  assert.equal(room.canStartRun('host').ok, false);
  assert.equal(room.startRun('host', true), false);

  // Guest selects avatar sigil & readies up -> host can launch!
  room.selectAvatarSigil('guest1', 'crescent');
  room.toggleReady('guest1');
  assert.equal(room.canStartRun('host').ok, true);
  assert.equal(room.startRun('host', true), true);
  assert.equal(room.phase, 'combat');

  // Input seq tracking rejects out-of-order stale UDP packets
  room.applyInput('host', { seq: 5, moveX: 1, moveZ: 0, aimX: 5, aimZ: 0, attacking: false });
  room.applyInput('host', { seq: 3, moveX: -1, moveZ: 0, aimX: 0, aimZ: 0, attacking: false });
  room.step(1 / 30);

  const snap = room.getSnapshot(false);
  const hostSnap = snap.players.find((p) => p.id === 'host')!;
  const guestSnap = snap.players.find((p) => p.id === 'guest1')!;
  assert.equal(snap.roomName, 'Clockwork Squad');
  assert.equal(snap.broadcasting, true);
  assert.equal(guestSnap.avatarSigil, 'crescent');
  assert.equal(hostSnap.lastProcessedSeq, 5);
  assert.ok(hostSnap.vx > 0);
});
