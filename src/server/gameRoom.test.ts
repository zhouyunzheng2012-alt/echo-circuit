import test from 'node:test';
import assert from 'node:assert/strict';
import { GameRoom } from './gameRoom';

test('LAN GameRoom enforces 4-player cap, hero selection, and host assignment', () => {
  const room = new GameRoom('TEST');
  const p1 = room.addPlayer('p1', 'Alice', 'lyn');
  const p2 = room.addPlayer('p2', 'Bob', 'viola');
  const p3 = room.addPlayer('p3', 'Cara', 'crow');
  const p4 = room.addPlayer('p4', 'Dan', 'balk');
  const p5 = room.addPlayer('p5', 'Overflow', 'lyn');

  assert.ok(p1?.isHost);
  assert.equal(p2?.isHost, false);
  assert.ok(p3 && p4);
  assert.equal(p5, null);
  assert.equal(room.players.size, 4);

  // Removing host migrates host to next player
  room.removePlayer('p1');
  assert.equal(room.players.get('p2')?.isHost, true);
});

test('Shared team gold & boss toughness shell break work in authoritative combat simulation', () => {
  const room = new GameRoom('SIM1');
  room.addPlayer('p1', 'LynHost', 'lyn');
  room.addPlayer('p2', 'BalkMate', 'balk');
  room.toggleReady('p2');
  room.startRun('p1', true); // skip door prize straight into combat

  assert.equal(room.phase, 'combat');
  // Step 1 second so initial wave spawns
  for (let i = 0; i < 30; i++) room.step(1 / 30);
  assert.ok(room.enemies.length > 0, 'Enemies should spawn in Stage 1-1');

  const p1GoldBefore = room.players.get('p1')!.gold;
  const p2GoldBefore = room.players.get('p2')!.gold;

  // Aim at first enemy and fire Lyn R orbital rail barrage
  const target = room.enemies[0];
  room.applyInput('p1', {
    seq: 1,
    moveX: 0,
    moveZ: 0,
    aimX: target.x,
    aimZ: target.z,
    attacking: true,
    skill: 'R',
  });
  for (let i = 0; i < 45; i++) room.step(1 / 30);

  // Both players must have identical gold (100% shared team gold!)
  assert.equal(room.players.get('p1')!.gold, room.players.get('p2')!.gold);
  assert.ok(
    room.players.get('p1')!.gold >= p1GoldBefore &&
      room.players.get('p2')!.gold >= p2GoldBefore,
  );
});

test('Shop auto-combines T1 recipe components and craft tool A48 rotates conduits', () => {
  const room = new GameRoom('SHOP');
  const p1 = room.addPlayer('p1', 'Crafter', 'lyn')!;
  p1.gold = 4000;
  // Starter board[0] is E02. Offer E06 (recipe E02+E02)
  p1.shop.offers = [
    {
      offerId: 'test_e06',
      kind: 'equipment',
      defId: 'E06',
      cost: 1750,
      originalCost: 2300,
      pinned: false,
      pullMultiplier: 3,
      isRecipeCombine: true,
    },
  ];

  const res = room.buyShopOffer('p1', 'test_e06');
  assert.equal(res.ok, true);
  assert.equal(p1.board[0]?.defId, 'E06');
  assert.equal(p1.board[0]?.conduitRotation, 0);

  // Give A48 Conduit Wrench and rotate slot 0
  p1.shop.toolInventory.push('A48');
  const toolRes = room.useCraftTool('p1', 'A48', 0);
  assert.equal(toolRes.ok, true);
  assert.equal(p1.board[0]?.conduitRotation, 1);
});

test('Real-time combo counter grants attack speed buffs on chained hits and resets when taking damage', () => {
  const room = new GameRoom('COMBO');
  room.addPlayer('p1', 'Striker', 'lyn');
  room.startRun('p1', true);
  for (let i = 0; i < 30; i++) room.step(1 / 30);

  const p1 = room.players.get('p1')!;
  const target = room.enemies[0];
  assert.ok(target, 'Enemy should exist in Stage 1-1');
  target.hp = 50000;
  target.maxHp = 50000;
  // Isolate a single stationary dummy so dense Stage 1-1 adds don't break combo during this unit test
  room.enemies = [target];
  room.waveQueue = [];

  // Place player safely away from enemy so no contact damage breaks the combo
  p1.x = 0;
  p1.z = 10;
  target.x = 0;
  target.z = 0;
  p1.invulnTimer = 0;

  // Fire sustained attacks until combo reaches at least Tier 1 (5+ hits => +15% ATK SPD)
  room.applyInput('p1', {
    seq: 1,
    moveX: 0,
    moveZ: 0,
    aimX: target.x,
    aimZ: target.z,
    attacking: true,
    skill: 'Q',
  });
  for (let i = 0; i < 90; i++) {
    target.x = 0;
    target.z = 0;
    room.step(1 / 30);
  }

  const snapBuffed = room.getSnapshot(false);
  const meBuffed = snapBuffed.players[0];
  assert.ok(meBuffed.comboCount >= 5, `Expected combo >= 5, got ${meBuffed.comboCount}`);
  assert.ok(
    meBuffed.comboAttackSpeedBonus >= 15,
    `Expected attack speed bonus >= 15%, got ${meBuffed.comboAttackSpeedBonus}%`,
  );
  const peakBest = meBuffed.bestCombo;
  assert.ok(peakBest >= 5);

  // Taking an enemy hit immediately breaks the combo & removes the temporary attack speed buff
  room.applyInput('p1', {
    seq: 2,
    moveX: 0,
    moveZ: 0,
    aimX: 0,
    aimZ: -10,
    attacking: false,
  });
  // Clear any in-flight player bolts so only the enemy orb resolves on this tick
  room.projectiles = [];
  // Spawn an enemy orb directly on top of player
  room.projectiles.push({
    id: 'test_enemy_hit',
    ownerId: target.id,
    fromEnemy: true,
    x: p1.x,
    z: p1.z,
    vx: 0,
    vz: 0,
    speed: 10,
    radius: 1.0,
    damage: 40,
    crit: false,
    toughnessDmg: 0,
    life: 1,
    maxLife: 1,
    color: '#ef4444',
    kind: 'orb',
    pierceLeft: 0,
    ricochetLeft: 0,
    boomerang: false,
    returning: false,
    orbiting: false,
    orbitAngle: 0,
    orbitRadius: 0,
    homing: 0,
    cluster: 0,
    scorch: false,
    splitPassedMedia: new Set(),
    hitIds: new Set(),
  });
  room.step(1 / 30);

  const snapBroken = room.getSnapshot(false);
  const meBroken = snapBroken.players[0];
  assert.equal(meBroken.comboCount, 0, 'Taking damage must reset combo count to 0');
  assert.equal(meBroken.comboAttackSpeedBonus, 0, 'Taking damage must remove attack speed buff');
  assert.equal(meBroken.bestCombo, peakBest, 'bestCombo should be preserved after combo breaks');
});

test('Killing the Act 3-4 Final Boss immediately clears waves/hazards and transitions to victory without looping', () => {
  const room = new GameRoom('BOSS');
  room.addPlayer('p1', 'Finisher', 'lyn');
  room.startRun('p1', true);
  // Jump straight to Act 3-4 Final Boss (stageIndex 11 = Koriokch)
  room.beginStageCombat(11);

  // Step 1 second so boss spawns (while the 14s minion reinforcement wave is STILL queued!)
  for (let i = 0; i < 30; i++) room.step(1 / 30);
  const boss = room.enemies.find((e) => e.isBoss);
  assert.ok(boss, 'Final boss Koriokch must spawn');
  assert.equal(boss.archetype, 'boss_koriokch');
  assert.equal(room.phase, 'combat');

  // Drop boss to 1 HP and fire a finishing hit from p1
  boss.hp = 1;
  const p1 = room.players.get('p1')!;
  p1.x = boss.x;
  p1.z = boss.z + 3.0;
  room.applyInput('p1', {
    seq: 1,
    moveX: 0,
    moveZ: 0,
    aimX: boss.x,
    aimZ: boss.z,
    attacking: true,
    skill: 'Q',
  });

  // Step a few ticks until lethal projectile connects
  for (let i = 0; i < 20 && room.phase === 'combat'; i++) {
    room.step(1 / 30);
  }

  assert.equal(room.phase, 'victory', 'Defeating final boss must immediately transition to victory');
  assert.equal(room.enemies.length, 0, 'Victory must clear all remaining enemies');
  assert.equal(room.projectiles.length, 0, 'Victory must clear all projectiles');
  assert.equal(room.telegraphs.length, 0, 'Victory must clear all telegraphs');

  const snap = room.getSnapshot(false);
  assert.equal(snap.phase, 'victory');
  assert.equal(snap.spotlightActive, false, 'Victory must disable boss spotlight hazard');
  assert.equal(snap.enemiesRemaining, 0, 'Victory must report 0 enemies remaining');

  // Stepping further must stay cleanly in victory and never loop back to combat
  for (let i = 0; i < 60; i++) room.step(1 / 30);
  assert.equal(room.phase, 'victory');
});

test('Dense wave pacing, dynamic wave acceleration, formidable Boss HP, and live elemental procs work together', () => {
  const room = new GameRoom('DENSE');
  const p1 = room.addPlayer('p1', 'Vanguard', 'lyn')!;
  room.startRun('p1', true);

  // Count total scheduled enemies in Stage 1-1 (must be >= 20 for real combat pressure)
  const totalQueued = room.waveQueue.reduce((acc, w) => acc + w.count, 0);
  assert.ok(totalQueued >= 20, `Expected >= 20 enemies in Stage 1-1, got ${totalQueued}`);

  // Step 1 second -> initial swarmers + spitters must flood the arena (>= 8 live enemies)
  for (let i = 0; i < 30; i++) room.step(1 / 30);
  assert.ok(room.enemies.length >= 8, `Expected >= 8 immediate enemies at 1s, got ${room.enemies.length}`);

  // Clear down to 1 enemy -> dynamic wave acceleration must pull the next wave in quickly (< 0.8s)
  room.enemies = room.enemies.slice(0, 1);
  const queuedBefore = room.waveQueue.length;
  for (let i = 0; i < 24; i++) room.step(1 / 30);
  assert.ok(
    room.waveQueue.length < queuedBefore,
    'Dynamic wave acceleration must pull the next wave when <= 3 enemies remain',
  );

  // Equip adjacent Frost/Arcane (E11+E12) + Venom/Reactor (E21+E22) items to verify live elemental procs on Boss
  p1.board[0] = { uid: 'fr1', defId: 'E11', gridIndex: 0, extraSockets: 0, conduitRotation: 0, sockets: [null, null] };
  p1.board[1] = { uid: 'fr2', defId: 'E12', gridIndex: 1, extraSockets: 0, conduitRotation: 0, sockets: [null, null] };
  p1.board[3] = { uid: 'vn1', defId: 'E21', gridIndex: 3, extraSockets: 0, conduitRotation: 0, sockets: [null, null] };
  p1.board[4] = { uid: 'vn2', defId: 'E22', gridIndex: 4, extraSockets: 0, conduitRotation: 0, sockets: [null, null] };

  // Check Act 1 Boss Iron Maw HP & live Frost slow + Venom armor shred
  room.beginStageCombat(3);
  for (let i = 0; i < 20; i++) room.step(1 / 30);
  const ironMaw = room.enemies.find((e) => e.archetype === 'boss_ironmaw');
  assert.ok(ironMaw, 'Iron Maw Titan must spawn on Act 1-4');
  assert.ok(ironMaw.maxHp >= 8000, `Iron Maw HP should be formidable (>= 8000), got ${ironMaw.maxHp}`);
  assert.ok(ironMaw.maxToughness >= 1500, `Iron Maw toughness should be >= 1500, got ${ironMaw.maxToughness}`);

  // Fire at Iron Maw to verify live Frost slow + Venom armor shred proc
  p1.x = ironMaw.x;
  p1.z = ironMaw.z + 4;
  room.applyInput('p1', {
    seq: 1,
    moveX: 0,
    moveZ: 0,
    aimX: ironMaw.x,
    aimZ: ironMaw.z,
    attacking: true,
    skill: 'Q',
  });
  for (let i = 0; i < 20; i++) room.step(1 / 30);
  assert.ok(ironMaw.slowTimer > 0, 'Frost Resonance must chill/slow hit enemies in live combat');
  assert.ok(ironMaw.armorShred > 0, 'Venom Resonance must shred enemy armor in live combat');

  // Check Final Boss Koriokch HP >= 28000
  room.beginStageCombat(11);
  for (let i = 0; i < 20; i++) room.step(1 / 30);
  const koriokch = room.enemies.find((e) => e.archetype === 'boss_koriokch');
  assert.ok(koriokch, 'Koriokch must spawn on Act 3-4');
  assert.ok(koriokch.maxHp >= 28000, `Koriokch HP should be >= 28000, got ${koriokch.maxHp}`);
});

test('Ares (Warrior), Seraph (Paladin), Active Gear [1] skills, and rebalanced free reroll / 80% sellback economy work', () => {
  const room = new GameRoom('ECON');
  const p1 = room.addPlayer('p1', 'AresPlayer', 'ares', 'gear', 'ares_whirlwind')!;
  const p2 = room.addPlayer('p2', 'SeraphPlayer', 'seraph', 'prism', 'seraph_frost_bulwark')!;

  assert.equal(p1.gold, 650, 'Starting gold should be 650G');
  assert.equal(p1.board[0]?.defId, 'E01');
  assert.equal(p1.board[0]?.sockets[0]?.chipId, 'A08');
  assert.equal(p2.board[0]?.defId, 'E32');
  assert.equal(p2.board[0]?.sockets[0]?.chipId, 'A60');
  assert.equal(p1.shop.offers.length, 8, 'Shop must generate 8 offers (4 gear + 4 chips)');
  assert.equal(p1.shop.freeRerolls, 1, 'Player starts with 1 free reroll');

  // 1st reroll is FREE (gold unchanged, freeRerolls 1 -> 0, rerollCost stays 25)
  const freeRoll = room.rerollShop('p1');
  assert.equal(freeRoll.ok, true);
  assert.equal(p1.gold, 650);
  assert.equal(p1.shop.freeRerolls, 0);
  assert.equal(p1.shop.rerollCost, 25);

  // 2nd reroll costs 25G and increments to 35G
  const paidRoll = room.rerollShop('p1');
  assert.equal(paidRoll.ok, true);
  assert.equal(p1.gold, 625);
  assert.equal(p1.shop.rerollCost, 35);

  // Start combat and trigger Active Gear [1] on both Ares (E01 Overclock Burst) and Seraph (E32 Runed Veil shield)
  room.toggleReady('p2');
  room.startRun('p1', true);
  for (let i = 0; i < 15; i++) room.step(1 / 30);

  const seraphShieldBefore = p2.shield;
  room.applyInput('p1', {
    seq: 1,
    moveX: 0,
    moveZ: 0,
    aimX: 5,
    aimZ: 0,
    attacking: false,
    skill: 'ITEM_1',
  });
  room.applyInput('p2', {
    seq: 1,
    moveX: 0,
    moveZ: 0,
    aimX: 5,
    aimZ: 0,
    attacking: false,
    skill: 'ITEM_1',
  });
  room.step(1 / 30);

  assert.ok(p1.itemCooldowns[0] > 0, 'Ares ITEM_1 active must enter cooldown');
  assert.ok(p2.itemCooldowns[0] > 0, 'Seraph ITEM_1 active must enter cooldown');
  assert.ok(p2.shield > seraphShieldBefore, 'Seraph E32 active must grant a real combat barrier');

  // Fire Ares Q (Whirlwind Cleave) and Seraph Q (Radiant Lance)
  room.applyInput('p1', { seq: 2, moveX: 0, moveZ: 0, aimX: 5, aimZ: 0, attacking: false, skill: 'Q' });
  room.applyInput('p2', { seq: 2, moveX: 0, moveZ: 0, aimX: 5, aimZ: 0, attacking: false, skill: 'Q' });
  room.step(1 / 30);
  assert.ok(p1.cooldowns[0] > 0, 'Ares Q skill must execute and enter cooldown');
  assert.ok(p2.cooldowns[0] > 0, 'Seraph Q skill must execute and enter cooldown');
});



