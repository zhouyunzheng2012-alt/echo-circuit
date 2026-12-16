import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CHIP_CATALOG,
  ECONOMY_BALANCE_SHEET,
  EQUIPMENT_BY_ID,
  EQUIPMENT_CATALOG,
  HERO_BUILD_PRESETS,
  HERO_LIST,
} from './catalog';
import {
  computeBuildPreviewDiff,
  computeBuildStats,
  computeConduitLinks,
  computeEquipmentPullMultiplier,
  createEquippedItem,
  createInitialShopState,
  generateShopOffers,
  getHeroStarterBoard,
  getUpgradeCostForRecipe,
} from './circuitEngine';
import type { EquippedItem } from './types';

test('catalog contains 6 heroes, 12 build presets, 40 active equipment items (E01-E40), and 80 chips (A01-A80)', () => {
  assert.equal(HERO_LIST.length, 6);
  assert.equal(HERO_BUILD_PRESETS.length, 12);
  assert.equal(EQUIPMENT_CATALOG.length, 40);
  assert.equal(CHIP_CATALOG.length, 80);
  assert.equal(EQUIPMENT_CATALOG[0].id, 'E01');
  assert.equal(EQUIPMENT_CATALOG[39].id, 'E40');
  assert.equal(CHIP_CATALOG[0].id, 'A01');
  assert.equal(CHIP_CATALOG[79].id, 'A80');
  // Every equipment item must have a playable Active skill and rebalanced affordable pricing
  for (const eq of EQUIPMENT_CATALOG) {
    assert.ok(eq.activeName && eq.activeName.length > 0, `${eq.id} must have activeName`);
    assert.ok((eq.activeCooldown ?? 0) > 0, `${eq.id} must have activeCooldown`);
    if (eq.tier === 1) assert.ok(eq.cost <= 250, `T1 ${eq.id} cost ${eq.cost} should be <= 250G`);
  }
});

test('A41 Core Amplifier flanked by A42 Horizontal Twin Resonator multiplies E06 Greatsword crit to 100%', () => {
  const board: (EquippedItem | null)[] = [null, null, null, null, null, null];
  const sword = createEquippedItem('E06', 0, 'eq_1');
  // E06 has 35% crit base. Place A42 Lv4 (+100%) on left, A41 Lv4 (+100%) in middle, A42 Lv4 (+100%) on right
  sword.sockets[0] = { uid: 'c1', chipId: 'A42', level: 4 };
  sword.sockets[1] = { uid: 'c2', chipId: 'A41', level: 4 };
  sword.sockets[2] = { uid: 'c3', chipId: 'A42', level: 4 };
  board[0] = sword;

  const stats = computeBuildStats('lyn', 1, board, []);
  // c2 effective power = 1 + 1.0 (left A42) + 1.0 (right A42) = 3.0x
  assert.equal(stats.chipEffectivePower['c2'], 3);
  // item base multiplier = 1 + 1.0 * 3.0 = 4.0x -> 35% * 4 = 140% + 10% base -> clamped 100%
  assert.equal(stats.itemBaseMultiplier['eq_1'], 4);
  assert.equal(stats.critChance, 100);
});

test('2x3 conduit alignment triggers cross-quadrant Spellblade resonance', () => {
  const board: (EquippedItem | null)[] = [null, null, null, null, null, null];
  // E05 Kinetic has [left, right], E15 Arcane has [left, right] -> placed at 0 and 1 aligns right<->left!
  board[0] = createEquippedItem('E05', 0, 'eq_kin');
  board[1] = createEquippedItem('E15', 1, 'eq_arc');

  const links = computeConduitLinks(board, false);
  assert.equal(links.length, 1);
  assert.equal(links[0].resonanceId, 'spellblade');
});

test('Overclock chips A62 Glass God, A63 Minimalist Cannon, and A73 Single-Key Pianist apply rules accurately', () => {
  const board: (EquippedItem | null)[] = [null, null, null, null, null, null];
  const item = createEquippedItem('E25', 0, 'eq_core');
  item.sockets[0] = { uid: 'o1', chipId: 'A62', level: 1 }; // Glass God: 1 HP, 300% Shield
  item.sockets[1] = { uid: 'o2', chipId: 'A63', level: 1 }; // Minimalist Cannon: lock right cols, +2 chip levels
  item.sockets[2] = { uid: 'o3', chipId: 'A73', level: 1 }; // Single-Key Pianist
  board[0] = item;

  const stats = computeBuildStats('viola', 1, board, []);
  assert.equal(stats.maxHp, 1);
  assert.ok(stats.maxShield >= 2500);
  assert.equal(stats.lockedRightSlots, true);
  assert.equal(stats.singleKeyPianist, true);
});

test('Transparent shop computes x3/x4 component pull multipliers, 8 offers, free first roll, and respects Bans', () => {
  assert.equal(computeEquipmentPullMultiplier('E06', ['E02']), 3);
  assert.equal(computeEquipmentPullMultiplier('E06', ['E02', 'E02']), 4);

  const upgrade = getUpgradeCostForRecipe('E06', ['E02', 'E02']);
  assert.equal(upgrade.consumes.length, 2);
  assert.equal(
    upgrade.cost,
    Math.max(120, EQUIPMENT_BY_ID['E06'].cost - EQUIPMENT_BY_ID['E02'].cost * 2),
  );

  const board: (EquippedItem | null)[] = [createEquippedItem('E02', 0, 'eq_s'), null, null, null, null, null];
  const shop = createInitialShopState();
  assert.equal(shop.freeRerolls, ECONOMY_BALANCE_SHEET.freeRerollsPerStage);
  assert.equal(shop.rerollCost, ECONOMY_BALANCE_SHEET.baseRerollCost);
  shop.bannedIds.push('E01', 'E03');
  const offers = generateShopOffers({
    heroId: 'lyn',
    act: 1,
    board,
    shop,
    souvenirs: [],
  });
  assert.equal(offers.length, ECONOMY_BALANCE_SHEET.offersPerRoll);
  assert.equal(
    offers.filter((o) => o.kind === 'equipment').length,
    ECONOMY_BALANCE_SHEET.equipmentOffersPerRoll,
  );
  assert.equal(
    offers.filter((o) => o.kind !== 'equipment').length,
    ECONOMY_BALANCE_SHEET.chipOffersPerRoll,
  );
  assert.equal(
    offers.some((o) => o.defId === 'E01' || o.defId === 'E03'),
    false,
  );
});

test('Elemental resonance synergies activate on adjacent matching 2x3 equipment and 80-chip circuit types', () => {
  // 1. Place two adjacent T1 Kinetic (Volt) items at slots 0 & 1 + two adjacent Cadence (Volt) chips inside slot 0
  const board: (EquippedItem | null)[] = [null, null, null, null, null, null];
  const e0 = createEquippedItem('E01', 0, 'volt_0');
  const e1 = createEquippedItem('E02', 1, 'volt_1');
  e0.sockets[0] = { uid: 'vc1', chipId: 'A21', level: 1 }; // cadence -> volt
  e0.sockets[1] = { uid: 'vc2', chipId: 'A22', level: 1 }; // cadence -> volt (adjacent horizontal socket!)
  board[0] = e0;
  board[1] = e1;

  const statsVolt = computeBuildStats('lyn', 1, board, []);
  const voltRes = statsVolt.elementalResonances.find((r) => r.element === 'volt');
  assert.ok(voltRes, 'Adjacent Volt equipment + Volt chips must trigger Volt resonance');
  assert.equal(voltRes.links, 2); // 1 equipment pair + 1 intra-item chip pair
  assert.equal(voltRes.tier, 2);
  assert.ok(statsVolt.ricochetBounces >= 1, 'Volt Tier 2 grants +1 Ricochet Bounce');

  // 2. Add two adjacent Arcane (Frost) items at slots 3 & 4 to also activate Frost + Superconduct reaction!
  board[3] = createEquippedItem('E11', 3, 'frost_3');
  board[4] = createEquippedItem('E12', 4, 'frost_4');
  const statsDual = computeBuildStats('lyn', 1, board, []);
  assert.ok(
    statsDual.elementalResonances.some((r) => r.element === 'frost'),
    'Adjacent Frost items at slots 3 & 4 must trigger Frost resonance',
  );
  assert.ok(
    statsDual.elementalReactions.some((r) => r.id === 'superconduct'),
    'Active Volt + Frost must trigger Superconduct reaction',
  );
  assert.ok(
    statsDual.critDamage >= statsVolt.critDamage + 25,
    'Superconduct reaction must add +25% Crit Damage',
  );
  assert.ok(
    statsDual.toughnessMult >= statsVolt.toughnessMult + 35,
    'Superconduct reaction must add +35% Boss Toughness Shred',
  );

  // 3. Verify non-adjacent matching items (slot 0 and slot 2 only) do NOT create an equipment elemental link
  const nonAdjBoard: (EquippedItem | null)[] = [
    createEquippedItem('E01', 0, 'na_0'),
    null,
    createEquippedItem('E02', 2, 'na_2'),
    null,
    null,
    null,
  ];
  const statsNonAdj = computeBuildStats('lyn', 1, nonAdjBoard, []);
  assert.equal(statsNonAdj.elementalResonances.length, 0);
});

test('Starter build presets equip hero-specific starter gear and pre-socketed chips, and preview diff computes +/- stat & synergy deltas', () => {
  const aresBoard = getHeroStarterBoard('ares', 'ares_whirlwind');
  assert.equal(aresBoard[0]?.defId, 'E01');
  assert.equal(aresBoard[0]?.sockets[0]?.chipId, 'A08');

  const seraphBoard = getHeroStarterBoard('seraph', 'seraph_smite_lance');
  assert.equal(seraphBoard[0]?.defId, 'E11');
  assert.equal(seraphBoard[0]?.sockets[0]?.chipId, 'A02');

  // Preview equipping E02 (Volt/Kinetic) adjacent to Ares's E01 (Volt/Kinetic) in slot 1
  const equipDiff = computeBuildPreviewDiff({
    heroId: 'ares',
    level: 1,
    gold: 650,
    board: aresBoard,
    souvenirs: [],
    absorbedPassives: [],
    action: { kind: 'equip_offer', defId: 'E02' },
  });
  assert.ok(equipDiff, 'equip_offer preview diff should be non-null');
  assert.ok(
    equipDiff.statDeltas.some((d) => d.key === 'estimatedDps' && d.delta > 0),
    'Equipping E02 must increase estimatedDps (+)',
  );
  assert.ok(
    equipDiff.addedEffects.some((e) => e.tone === 'active'),
    'Equipping E02 must show added Active skill effect',
  );
  assert.ok(
    equipDiff.addedEffects.some((e) => e.tone === 'synergy'),
    'Equipping E02 adjacent to E01 must preview newly activated Volt Resonance',
  );

  // Preview selling slot 0 -> negative DPS delta & lost active skill
  const sellDiff = computeBuildPreviewDiff({
    heroId: 'ares',
    level: 1,
    gold: 650,
    board: aresBoard,
    souvenirs: [],
    absorbedPassives: [],
    action: { kind: 'sell_slot', gridIndex: 0 },
  });
  assert.ok(sellDiff);
  assert.ok(
    sellDiff.statDeltas.some((d) => d.key === 'estimatedDps' && d.delta < 0),
    'Selling starter gear must show negative DPS delta (-)',
  );
  assert.ok(
    sellDiff.removedEffects.some((e) => e.tone === 'curse'),
    'Selling starter gear must show removed Active skill effect',
  );
});


