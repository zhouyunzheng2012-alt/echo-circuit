import {
  BUILD_PRESET_BY_ID,
  CHIP_BY_ID,
  CHIP_CATALOG,
  ECONOMY_BALANCE_SHEET,
  EQUIPMENT_BY_ID,
  EQUIPMENT_CATALOG,
  getPresetsForHero,
  HEROES,
} from './catalog';
import type {
  ActiveConduitLink,
  BuildPreviewDiff,
  BuildPreviewEffectDelta,
  BuildPreviewStatDelta,
  ChipPool,
  ComputedBuildStats,
  ConduitDir,
  ElementalCircuitType,
  ElementalReactionSynergy,
  ElementalResonanceLink,
  ElementalResonanceSynergy,
  EquippedItem,
  HeroId,
  PlayerShopState,
  Quadrant,
  ShopOffer,
  SocketedChip,
} from './types';

const DIR_ORDER: ConduitDir[] = ['top', 'right', 'bottom', 'left'];

export function getRotatedConduits(
  conduits: ConduitDir[],
  rotationSteps: number,
): ConduitDir[] {
  const step = ((rotationSteps % 4) + 4) % 4;
  if (step === 0) return conduits;
  return conduits.map((dir) => {
    const idx = DIR_ORDER.indexOf(dir);
    return DIR_ORDER[(idx + step) % 4];
  });
}

const RESONANCE_TABLE: Record<
  string,
  { id: string; name: string; desc: string }
> = {
  'arcane+kinetic': {
    id: 'spellblade',
    name: 'Spellblade Conduit',
    desc: 'Crits restore 3% Mana; casting empowers attacks by +25% Spell Amp.',
  },
  'bastion+reactor': {
    id: 'heavy_engine',
    name: 'Heavy Engine',
    desc: '+10% CDR and taking hits shaves 0.3s off active cooldowns.',
  },
  'kinetic+reactor': {
    id: 'overdrive_velocity',
    name: 'Overdrive Velocity',
    desc: '+18% Attack Speed & +0.6m/s Move Speed.',
  },
  'arcane+bastion': {
    id: 'aegis_matrix',
    name: 'Aegis Matrix',
    desc: '+180 Max Shield and +15% Spell Lifesteal.',
  },
  'arcane+reactor': {
    id: 'astral_flux',
    name: 'Astral Flux',
    desc: '+14% CDR and +18% AOE Radius.',
  },
  'bastion+kinetic': {
    id: 'juggernaut_steel',
    name: 'Juggernaut Steel',
    desc: '+12 Armor and +30% Boss Toughness Shred.',
  },
  'kinetic+kinetic': {
    id: 'kinetic_harmony',
    name: 'Kinetic Overclock',
    desc: '+12% Crit Chance & +25% Crit Damage.',
  },
  'arcane+arcane': {
    id: 'arcane_harmony',
    name: 'Arcane Overclock',
    desc: '+22% Spell Amp & +8 Mana/s.',
  },
  'reactor+reactor': {
    id: 'reactor_harmony',
    name: 'Reactor Overclock',
    desc: '+12% CDR & +0.5m/s Move Speed.',
  },
  'bastion+bastion': {
    id: 'bastion_harmony',
    name: 'Bastion Overclock',
    desc: '+320 Max HP & +10 Armor.',
  },
};

export function computeConduitLinks(
  board: (EquippedItem | null)[],
  lockedRightSlots: boolean,
): ActiveConduitLink[] {
  const links: ActiveConduitLink[] = [];
  const isEnabled = (idx: number) =>
    !(lockedRightSlots && (idx === 2 || idx === 5));

  // 2x3 grid:
  // [0] [1] [2]
  // [3] [4] [5]
  const pairs: [number, number, ConduitDir, ConduitDir][] = [
    [0, 1, 'right', 'left'],
    [1, 2, 'right', 'left'],
    [3, 4, 'right', 'left'],
    [4, 5, 'right', 'left'],
    [0, 3, 'bottom', 'top'],
    [1, 4, 'bottom', 'top'],
    [2, 5, 'bottom', 'top'],
  ];

  for (const [aIdx, bIdx, dirA, dirB] of pairs) {
    if (!isEnabled(aIdx) || !isEnabled(bIdx)) continue;
    const itemA = board[aIdx];
    const itemB = board[bIdx];
    if (!itemA || !itemB) continue;
    const defA = EQUIPMENT_BY_ID[itemA.defId];
    const defB = EQUIPMENT_BY_ID[itemB.defId];
    if (!defA || !defB) continue;

    const portsA = getRotatedConduits(defA.conduits, itemA.conduitRotation);
    const portsB = getRotatedConduits(defB.conduits, itemB.conduitRotation);
    if (portsA.includes(dirA) && portsB.includes(dirB)) {
      const sorted = [defA.quadrant, defB.quadrant].sort().join('+');
      const res = RESONANCE_TABLE[sorted];
      if (res) {
        links.push({
          fromGrid: aIdx,
          toGrid: bIdx,
          quadrantA: defA.quadrant,
          quadrantB: defB.quadrant,
          resonanceId: res.id,
          resonanceName: res.name,
          description: res.desc,
        });
      }
    }
  }
  return links;
}

// ============================================================================
// ELEMENTAL RESONANCE SYNERGY ENGINE (Adjacent 2x3 Equipment & 80-Chip Matching)
// ============================================================================

export const QUADRANT_TO_ELEMENT: Record<Quadrant, ElementalCircuitType> = {
  kinetic: 'volt',
  arcane: 'frost',
  reactor: 'venom',
  bastion: 'pyro',
};

export const CHIP_POOL_TO_ELEMENT: Record<ChipPool, ElementalCircuitType> = {
  cadence: 'volt',
  geometry: 'frost',
  topology: 'venom',
  overclock: 'pyro',
};

export function getEquipmentElement(defId: string): ElementalCircuitType | null {
  const def = EQUIPMENT_BY_ID[defId];
  return def ? QUADRANT_TO_ELEMENT[def.quadrant] : null;
}

export function getChipElement(chipId: string): ElementalCircuitType | null {
  const def = CHIP_BY_ID[chipId];
  return def ? CHIP_POOL_TO_ELEMENT[def.pool] : null;
}

const ELEMENTAL_META: Record<
  ElementalCircuitType,
  {
    color: string;
    name: string;
    cnName: string;
    tierSummary: [string, string, string];
    tierCnSummary: [string, string, string];
  }
> = {
  volt: {
    color: '#f5b342',
    name: 'Volt Circuit',
    cnName: '雷霆共鸣',
    tierSummary: [
      '+12% Atk Spd, +8% Crit & Chain Lightning on crit',
      '+24% Atk Spd, +16% Crit, +1 Ricochet & Chain Lightning',
      '+38% Atk Spd, +25% Crit, +2 Ricochet, +15% Move Spd',
    ],
    tierCnSummary: [
      '攻速+12% · 暴击+8% · 暴击触发连锁闪电',
      '攻速+24% · 暴击+16% · 弹射+1 · 连锁闪电',
      '攻速+38% · 暴击+25% · 弹射+2 · 移速+15%',
    ],
  },
  frost: {
    color: '#6ea8fe',
    name: 'Frost Circuit',
    cnName: '冰霜共鸣',
    tierSummary: [
      '+18% Spell Amp, +12% AOE & Chilling Slow on hit',
      '+36% Spell Amp, +22% AOE, +1 Pierce & Chill',
      '+60% Spell Amp, +35% AOE, +2 Pierce, +1 Projectile',
    ],
    tierCnSummary: [
      '法强+18% · 范围+12% · 命中施加冰霜减速',
      '法强+36% · 范围+22% · 穿透+1 · 冰霜减速',
      '法强+60% · 范围+35% · 穿透+2 · 额外弹体+1',
    ],
  },
  venom: {
    color: '#4fd1a5',
    name: 'Venom Circuit',
    cnName: '蚀毒共鸣',
    tierSummary: [
      '+10% CDR, +8% Lifesteal & Corrosive Armor Shred',
      '+20% CDR, +15% Lifesteal, +20% Boss Shell Shred',
      '+30% CDR, +22% Lifesteal, +45% Shell Shred, +12% Kill CDR',
    ],
    tierCnSummary: [
      '冷却-10% · 吸血+8% · 命中腐蚀护甲',
      '冷却-20% · 吸血+15% · 首领破壳+20%',
      '冷却-30% · 吸血+22% · 破壳+45% · 击杀刷冷却',
    ],
  },
  pyro: {
    color: '#f97316',
    name: 'Pyro Circuit',
    cnName: '烈焰共鸣',
    tierSummary: [
      '+220 Max HP, +10% ATK & Ignite Thermal Burst',
      '+480 Max HP, +22% ATK, +10 Armor, +120 Shield',
      '+820 Max HP, +38% ATK, +20 Armor, +260 Shield & Scorch',
    ],
    tierCnSummary: [
      '生命+220 · 攻击+10% · 暴击引爆灼烧烈焰',
      '生命+480 · 攻击+22% · 护甲+10 · 护盾+120',
      '生命+820 · 攻击+38% · 护甲+20 · 护盾+260 · 焦土',
    ],
  },
};

const ELEMENTAL_REACTION_DEFS: Record<
  string,
  Omit<ElementalReactionSynergy, 'elements'> & {
    elements: [ElementalCircuitType, ElementalCircuitType];
  }
> = {
  'frost+volt': {
    id: 'superconduct',
    elements: ['frost', 'volt'],
    name: 'Superconduct',
    cnName: '超导击穿',
    summary: '+25% Crit Damage & +35% Boss Toughness Shred',
    cnSummary: '爆伤+25% · 首领破壳效率+35%',
    color: '#38bdf8',
  },
  'pyro+volt': {
    id: 'overload',
    elements: ['pyro', 'volt'],
    name: 'Overload',
    cnName: '过载爆轰',
    summary: '+18% Attack Damage & +18% AOE Radius',
    cnSummary: '攻击+18% · 爆炸范围+18%',
    color: '#fb923c',
  },
  'frost+pyro': {
    id: 'meltdown',
    elements: ['frost', 'pyro'],
    name: 'Meltdown',
    cnName: '热熔增幅',
    summary: '+30% Spell Amp & +15% Crit Chance',
    cnSummary: '法强+30% · 暴击率+15%',
    color: '#f472b6',
  },
  'pyro+venom': {
    id: 'plaguefire',
    elements: ['pyro', 'venom'],
    name: 'Plaguefire',
    cnName: '毒焰灼烧',
    summary: '+12% Spell Lifesteal & Scorch Trail Ignition',
    cnSummary: '法术吸血+12% · 攻击附带焦土灼烧',
    color: '#a3e635',
  },
  'venom+volt': {
    id: 'biosurge',
    elements: ['venom', 'volt'],
    name: 'Bio-Surge',
    cnName: '生物脉冲',
    summary: '+14% Attack Speed & +10% CDR',
    cnSummary: '攻速+14% · 技能冷却-10%',
    color: '#2dd4bf',
  },
  'frost+venom': {
    id: 'cryoblight',
    elements: ['frost', 'venom'],
    name: 'Cryo-Blight',
    cnName: '霜蚀斩杀',
    summary: '+12 Armor & 12% Low-HP Execute Threshold',
    cnSummary: '护甲+12 · 斩杀12%以下残血非首领敌人',
    color: '#818cf8',
  },
};

export function computeElementalResonances(
  board: (EquippedItem | null)[],
  lockedRightSlots: boolean,
): {
  links: ElementalResonanceLink[];
  resonances: ElementalResonanceSynergy[];
  reactions: ElementalReactionSynergy[];
} {
  const isEnabled = (idx: number) =>
    !(lockedRightSlots && (idx === 2 || idx === 5));

  const links: ElementalResonanceLink[] = [];
  const counts: Record<ElementalCircuitType, number> = {
    volt: 0,
    frost: 0,
    venom: 0,
    pyro: 0,
  };

  // 1. Adjacent 2x3 board equipment slots + cross-slot adjacent matching chips
  const boardPairs: [number, number][] = [
    [0, 1],
    [1, 2],
    [3, 4],
    [4, 5],
    [0, 3],
    [1, 4],
    [2, 5],
  ];

  for (const [aIdx, bIdx] of boardPairs) {
    if (!isEnabled(aIdx) || !isEnabled(bIdx)) continue;
    const itemA = board[aIdx];
    const itemB = board[bIdx];
    if (!itemA || !itemB) continue;

    const elA = getEquipmentElement(itemA.defId);
    const elB = getEquipmentElement(itemB.defId);
    if (elA && elA === elB) {
      counts[elA] += 1;
      links.push({
        fromGrid: aIdx,
        toGrid: bIdx,
        element: elA,
        source: 'equipment',
      });
    }

    // Cross-slot matching chip sockets between adjacent items on the 2x3 grid
    const sharedLen = Math.min(itemA.sockets.length, itemB.sockets.length);
    for (let sIdx = 0; sIdx < sharedLen; sIdx++) {
      const chipA = itemA.sockets[sIdx];
      const chipB = itemB.sockets[sIdx];
      if (!chipA || !chipB) continue;
      const cElA = getChipElement(chipA.chipId);
      const cElB = getChipElement(chipB.chipId);
      if (cElA && cElA === cElB) {
        counts[cElA] += 1;
        links.push({
          fromGrid: aIdx,
          toGrid: bIdx,
          element: cElA,
          source: 'chip',
        });
      }
    }
  }

  // 2. Intra-item adjacent chip sockets (2-column socket layout: [0,1], [2,3], [4,5], [0,2], [1,3], [2,4], [3,5])
  const socketPairs: [number, number][] = [
    [0, 1],
    [2, 3],
    [4, 5],
    [0, 2],
    [1, 3],
    [2, 4],
    [3, 5],
  ];
  for (let g = 0; g < 6; g++) {
    if (!isEnabled(g)) continue;
    const item = board[g];
    if (!item) continue;
    for (const [sA, sB] of socketPairs) {
      if (sA >= item.sockets.length || sB >= item.sockets.length) continue;
      const chipA = item.sockets[sA];
      const chipB = item.sockets[sB];
      if (!chipA || !chipB) continue;
      const cElA = getChipElement(chipA.chipId);
      const cElB = getChipElement(chipB.chipId);
      if (cElA && cElA === cElB) {
        counts[cElA] += 1;
        links.push({
          fromGrid: g,
          toGrid: g,
          element: cElA,
          source: 'chip',
        });
      }
    }
  }

  const elementOrder: ElementalCircuitType[] = ['volt', 'frost', 'venom', 'pyro'];
  const resonances: ElementalResonanceSynergy[] = [];

  for (const el of elementOrder) {
    const n = counts[el];
    if (n <= 0) continue;
    const tier: 1 | 2 | 3 = n >= 4 ? 3 : n >= 2 ? 2 : 1;
    const meta = ELEMENTAL_META[el];
    resonances.push({
      element: el,
      links: n,
      tier,
      name: meta.name,
      cnName: meta.cnName,
      summary: meta.tierSummary[tier - 1],
      cnSummary: meta.tierCnSummary[tier - 1],
      color: meta.color,
    });
  }

  // 3. Cross-elemental reactions whenever 2+ distinct elements are active
  const activeEls = resonances.map((r) => r.element);
  const reactions: ElementalReactionSynergy[] = [];
  for (let i = 0; i < activeEls.length; i++) {
    for (let j = i + 1; j < activeEls.length; j++) {
      const key = [activeEls[i], activeEls[j]].sort().join('+');
      const rDef = ELEMENTAL_REACTION_DEFS[key];
      if (rDef) {
        reactions.push({ ...rDef });
      }
    }
  }

  return { links, resonances, reactions };
}

export function getChipValue(chipId: string, level: number): number {
  const def = CHIP_BY_ID[chipId];
  if (!def) return 0;
  const clamped = Math.max(1, Math.min(5, Math.round(level)));
  return def.values[clamped - 1];
}

export function computeBuildStats(
  heroId: HeroId,
  level: number,
  board: (EquippedItem | null)[],
  souvenirs: string[],
  absorbedPassives: string[] = [],
  unspentGold = 0,
): ComputedBuildStats {
  const hero = HEROES[heroId];

  // Check A63 Minimalist Cannon first (disables slots 2 and 5, +2 levels to all chips in 0,1,3,4)
  let lockedRightSlots = false;
  for (let i = 0; i < 6; i++) {
    const item = board[i];
    if (!item) continue;
    for (const s of item.sockets) {
      if (s?.chipId === 'A63') lockedRightSlots = true;
    }
  }
  const bonusChipLevels = lockedRightSlots ? 2 : 0;

  const isSlotActive = (gridIdx: number) =>
    !(lockedRightSlots && (gridIdx === 2 || gridIdx === 5));

  // Pass 1: Compute per-chip effective topology multipliers (A42 horizontal, A43 vertical, A44 whole-board, A56 lone pedestal)
  const chipEffectivePower: Record<string, number> = {};
  const itemBaseMultiplier: Record<string, number> = {};

  for (let g = 0; g < 6; g++) {
    const item = board[g];
    if (!item || !isSlotActive(g)) continue;

    // Count occupied non-null sockets on this item
    const filledSockets = item.sockets
      .map((s, idx) => ({ s, idx }))
      .filter((x): x is { s: SocketedChip; idx: number } => x.s !== null);

    // Whole-board A44 bonus
    let boardWideBoost = 0;
    for (const { s } of filledSockets) {
      if (s.chipId === 'A44') {
        boardWideBoost += getChipValue('A44', s.level + bonusChipLevels) / 100;
      }
    }

    // Lone pedestal A56 bonus (exactly 2 chips on this item: A56 + 1 target)
    let loneBoostTargetUid: string | null = null;
    let loneBoostAmount = 0;
    if (filledSockets.length === 2) {
      const a56 = filledSockets.find((x) => x.s.chipId === 'A56');
      const other = filledSockets.find((x) => x.s.chipId !== 'A56');
      if (a56 && other) {
        loneBoostTargetUid = other.s.uid;
        loneBoostAmount =
          getChipValue('A56', a56.s.level + bonusChipLevels) / 100;
      }
    }

    // Check vertical neighbor item in 2x3 grid (0<->3, 1<->4, 2<->5)
    const verticalPartnerIdx = g < 3 ? g + 3 : g - 3;
    const verticalPartner = isSlotActive(verticalPartnerIdx)
      ? board[verticalPartnerIdx]
      : null;

    for (let sIdx = 0; sIdx < item.sockets.length; sIdx++) {
      const chip = item.sockets[sIdx];
      if (!chip) continue;

      let mult = 1.0;

      // A42 Horizontal Twin Resonator from left or right neighbor
      const leftChip = sIdx > 0 ? item.sockets[sIdx - 1] : null;
      const rightChip =
        sIdx < item.sockets.length - 1 ? item.sockets[sIdx + 1] : null;
      if (leftChip?.chipId === 'A42' && chip.chipId !== 'A42') {
        mult += getChipValue('A42', leftChip.level + bonusChipLevels) / 100;
      }
      if (rightChip?.chipId === 'A42' && chip.chipId !== 'A42') {
        mult += getChipValue('A42', rightChip.level + bonusChipLevels) / 100;
      }

      // A43 Vertical Capacitor from partner item at same socket column
      if (verticalPartner && chip.chipId !== 'A43') {
        const partnerChip = verticalPartner.sockets[sIdx] ?? null;
        if (partnerChip?.chipId === 'A43') {
          mult += getChipValue('A43', partnerChip.level + bonusChipLevels) / 100;
        }
      }

      // A44 Whole-Board Overclock
      if (chip.chipId !== 'A44') {
        mult += boardWideBoost;
      }

      // A56 Lone Pedestal
      if (chip.uid === loneBoostTargetUid) {
        mult += loneBoostAmount;
      }

      chipEffectivePower[chip.uid] = Number(mult.toFixed(2));
    }

    // Compute A41 Core Amplifier multiplier for this item's own base stats & passives
    let baseMult = 1.0;
    for (const { s } of filledSockets) {
      if (s.chipId === 'A41') {
        const effMult = chipEffectivePower[s.uid] ?? 1;
        baseMult +=
          (getChipValue('A41', s.level + bonusChipLevels) / 100) * effMult;
      }
    }
    itemBaseMultiplier[item.uid] = Number(baseMult.toFixed(2));
  }

  // Base hero scaling per level
  const lvlBonus = Math.max(0, level - 1);
  let maxHp = hero.baseHp + lvlBonus * 55;
  let maxShield = 0;
  let maxMana = hero.baseMana + lvlBonus * 25;
  let manaRegen = 10 + lvlBonus * 1.2;
  let hpRegen = 4 + lvlBonus * 0.6;
  let attackDamage = hero.baseAttack + lvlBonus * 7;
  let attackSpeedPct = lvlBonus * 4;
  let critChance = 10;
  let critDamage = 165;
  let armor = hero.baseArmor + lvlBonus * 1.2;
  let magicResist = 15;
  let moveSpeed = hero.baseMoveSpeed;
  let cdr = 0;
  let spellAmp = lvlBonus * 5;
  let aoeBonus = 0;
  let lifeSteal = 0;
  let spellLifesteal = 0;
  let toughnessMult = 100;

  let extraProjectiles = 0;
  let ricochetBounces = 0;
  let orbitingProjectiles = false;
  let focusLaser = false;
  let boomerangReturn = false;
  let homingStrength = 0;
  let pierceCount = 0;
  let clusterCount = 0;
  let scorchTrail = false;
  let gravityPull = 0;
  let mirrorRear = false;
  let tacticalSplitBonus = 0;
  let castOnCritChance = 0;
  let dodgeCounterCast = false;
  let killCdRefund = 0;
  let executeThreshold = 0;

  let bloodReactor = false;
  let glassGod = false;
  let singleKeyPianist = false;
  let antimatterHeart = false;
  let loneWolf = false;
  let closeRangeBrawler = false;
  let noCritBlunt = false;
  let highVoltageStep = false;
  let hasMiserIdol = false;
  let hasLeadfoot = false;
  let hasSwarmMicro = false;
  let hasLastStand = false;
  let hasArcaneTransmuter = 0;
  let hasHeavyGovernor = 0;
  let hasIroncladSpiker = 0;

  // Apply Souvenir bonuses
  for (const sid of souvenirs) {
    if (sid === 'S_LYN_1') extraProjectiles += 1;
    if (sid === 'S_LYN_2') {
      attackSpeedPct += 25;
      scorchTrail = true;
    }
    if (sid === 'S_VIO_1') spellAmp += 25;
    if (sid === 'S_VIO_2') {
      aoeBonus += 20;
      clusterCount += 4;
    }
    if (sid === 'S_CRO_1') {
      orbitingProjectiles = true;
      cdr += 15;
    }
    if (sid === 'S_CRO_2') {
      cdr += 20;
      killCdRefund = Math.max(killCdRefund, 40);
    }
    if (sid === 'S_BAL_1') toughnessMult += 30;
    if (sid === 'S_BAL_2') {
      maxHp += 250;
      tacticalSplitBonus += 2;
    }
    if (sid === 'S_ARE_1') {
      aoeBonus += 35;
      attackSpeedPct += 20;
    }
    if (sid === 'S_ARE_2') {
      lifeSteal += 18;
      critDamage += 30;
    }
    if (sid === 'S_SER_1') {
      maxShield += 160;
      spellAmp += 20;
    }
    if (sid === 'S_SER_2') {
      cdr += 18;
      extraProjectiles += 1;
    }
    if (sid === 'S_SHR_2') {
      lifeSteal += 15;
      spellLifesteal += 15;
      maxHp = Math.round(maxHp * 1.2);
    }
    if (sid === 'S_SHR_3') {
      cdr += 18;
      critChance += 20;
    }
    if (sid === 'S_SHR_4') {
      armor += 10;
    }
  }

  // Apply absorbed T1 passives (A50) at 50% power
  for (const defId of absorbedPassives) {
    const def = EQUIPMENT_BY_ID[defId];
    if (!def) continue;
    const s = def.stats;
    maxHp += (s.maxHp ?? 0) * 0.5;
    maxMana += (s.maxMana ?? 0) * 0.5;
    manaRegen += (s.manaRegen ?? 0) * 0.5;
    hpRegen += (s.hpRegen ?? 0) * 0.5;
    attackDamage += (s.attackDamage ?? 0) * 0.5;
    attackSpeedPct += (s.attackSpeed ?? 0) * 0.5;
    critChance += (s.critChance ?? 0) * 0.5;
    critDamage += (s.critDamage ?? 0) * 0.5;
    armor += (s.armor ?? 0) * 0.5;
    magicResist += (s.magicResist ?? 0) * 0.5;
    moveSpeed += (s.moveSpeed ?? 0) * 0.5;
    cdr += (s.cdr ?? 0) * 0.5;
    spellAmp += (s.spellAmp ?? 0) * 0.5;
    aoeBonus += (s.aoeBonus ?? 0) * 0.5;
    lifeSteal += (s.lifeSteal ?? 0) * 0.5;
    spellLifesteal += (s.spellLifesteal ?? 0) * 0.5;
    toughnessMult += (s.toughnessMult ?? 0) * 0.5;
  }

  // Pass 2: Sum equipped items * A41 base multiplier + socketed chips * topology multiplier
  for (let g = 0; g < 6; g++) {
    const item = board[g];
    if (!item || !isSlotActive(g)) continue;
    const def = EQUIPMENT_BY_ID[item.defId];
    if (!def) continue;

    const m = itemBaseMultiplier[item.uid] ?? 1.0;
    const s = def.stats;
    maxHp += (s.maxHp ?? 0) * m;
    maxMana += (s.maxMana ?? 0) * m;
    manaRegen += (s.manaRegen ?? 0) * m;
    hpRegen += (s.hpRegen ?? 0) * m;
    attackDamage += (s.attackDamage ?? 0) * m;
    attackSpeedPct += (s.attackSpeed ?? 0) * m;
    critChance += (s.critChance ?? 0) * m;
    critDamage += (s.critDamage ?? 0) * m;
    armor += (s.armor ?? 0) * m;
    magicResist += (s.magicResist ?? 0) * m;
    moveSpeed += (s.moveSpeed ?? 0) * m;
    cdr += (s.cdr ?? 0) * m;
    spellAmp += (s.spellAmp ?? 0) * m;
    aoeBonus += (s.aoeBonus ?? 0) * m;
    lifeSteal += (s.lifeSteal ?? 0) * m;
    spellLifesteal += (s.spellLifesteal ?? 0) * m;
    toughnessMult += (s.toughnessMult ?? 0) * m;

    if (def.id === 'E05') extraProjectiles += Math.round(2 * m);

    for (const chip of item.sockets) {
      if (!chip) continue;
      const effLv = chip.level + bonusChipLevels;
      const effMult = chipEffectivePower[chip.uid] ?? 1.0;
      const val = getChipValue(chip.chipId, effLv) * effMult;

      switch (chip.chipId) {
        case 'A01': extraProjectiles += Math.round(val); break;
        case 'A02': ricochetBounces += Math.round(val); break;
        case 'A03': orbitingProjectiles = true; break;
        case 'A04': focusLaser = true; break;
        case 'A05': boomerangReturn = true; break;
        case 'A06': aoeBonus += val; break;
        case 'A07': clusterCount += Math.round(val); break;
        case 'A08': scorchTrail = true; break;
        case 'A09': homingStrength += val; break;
        case 'A10': pierceCount += Math.round(val); break;
        case 'A11': gravityPull = Math.max(gravityPull, val); break;
        case 'A15': mirrorRear = true; break;
        case 'A17': attackDamage += val * 0.25; break;
        case 'A19':
          aoeBonus -= 30;
          spellAmp += val;
          break;
        case 'A20': tacticalSplitBonus += Math.round(val); break;
        case 'A21': castOnCritChance = Math.min(100, castOnCritChance + val); break;
        case 'A22': dodgeCounterCast = true; break;
        case 'A28': killCdRefund = Math.min(100, Math.max(killCdRefund, val)); break;
        case 'A36': spellAmp += val * 0.25; break;
        case 'A39': executeThreshold = Math.max(executeThreshold, val); break;
        case 'A57': hasArcaneTransmuter += val / 100; break;
        case 'A58': hasHeavyGovernor += val; break;
        case 'A59': hasIroncladSpiker += val; break;
        case 'A61':
          bloodReactor = true;
          cdr += 30;
          lifeSteal += 25;
          spellLifesteal += 25;
          break;
        case 'A62': glassGod = true; break;
        case 'A64':
          spellAmp += 140;
          aoeBonus += 40;
          break;
        case 'A67': hasMiserIdol = true; break;
        case 'A68':
          hasLeadfoot = true;
          maxHp *= 1.6;
          armor += 18;
          break;
        case 'A69':
          hasSwarmMicro = true;
          moveSpeed *= 1.4;
          attackSpeedPct += 80;
          maxHp *= 0.75;
          break;
        case 'A71': loneWolf = true; break;
        case 'A72': closeRangeBrawler = true; break;
        case 'A73':
          singleKeyPianist = true;
          spellAmp += 70;
          break;
        case 'A74': antimatterHeart = true; break;
        case 'A75':
          critChance += 50;
          critDamage += 150;
          moveSpeed *= 1.3;
          break;
        case 'A77':
          hasLastStand = true;
          attackDamage *= 1.5;
          spellAmp += 50;
          break;
        case 'A78': noCritBlunt = true; break;
        case 'A79': highVoltageStep = true; break;
        default:
          break;
      }
    }
  }

  // Pass 3: Conduit Links on 2x3 grid
  const conduitLinks = computeConduitLinks(board, lockedRightSlots);
  for (const link of conduitLinks) {
    switch (link.resonanceId) {
      case 'spellblade':
        attackDamage += spellAmp * 0.6;
        manaRegen += 6;
        break;
      case 'heavy_engine':
        cdr += 10;
        armor += 8;
        break;
      case 'overdrive_velocity':
        attackSpeedPct += 18;
        moveSpeed += 0.6;
        break;
      case 'aegis_matrix':
        maxShield += 180;
        spellLifesteal += 15;
        break;
      case 'astral_flux':
        cdr += 14;
        aoeBonus += 18;
        break;
      case 'juggernaut_steel':
        armor += 12;
        toughnessMult += 30;
        break;
      case 'kinetic_harmony':
        critChance += 12;
        critDamage += 25;
        break;
      case 'arcane_harmony':
        spellAmp += 22;
        manaRegen += 8;
        break;
      case 'reactor_harmony':
        cdr += 12;
        moveSpeed += 0.5;
        break;
      case 'bastion_harmony':
        maxHp += 320;
        armor += 10;
        break;
    }
  }

  // Pass 3B: Elemental Resonance Synergy Bonuses (Adjacent 2x3 Equipment & 80-Chip Matching)
  const {
    links: elementalLinks,
    resonances: elementalResonances,
    reactions: elementalReactions,
  } = computeElementalResonances(board, lockedRightSlots);

  for (const res of elementalResonances) {
    if (res.element === 'volt') {
      attackSpeedPct += res.tier === 3 ? 38 : res.tier === 2 ? 24 : 12;
      critChance += res.tier === 3 ? 25 : res.tier === 2 ? 16 : 8;
      if (res.tier >= 2) ricochetBounces += res.tier === 3 ? 2 : 1;
      if (res.tier === 3) moveSpeed *= 1.15;
    } else if (res.element === 'frost') {
      spellAmp += res.tier === 3 ? 60 : res.tier === 2 ? 36 : 18;
      aoeBonus += res.tier === 3 ? 35 : res.tier === 2 ? 22 : 12;
      if (res.tier >= 2) pierceCount += res.tier === 3 ? 2 : 1;
      if (res.tier === 3) extraProjectiles += 1;
    } else if (res.element === 'venom') {
      cdr += res.tier === 3 ? 30 : res.tier === 2 ? 20 : 10;
      lifeSteal += res.tier === 3 ? 22 : res.tier === 2 ? 15 : 8;
      if (res.tier >= 2) toughnessMult += res.tier === 3 ? 45 : 20;
      if (res.tier === 3) killCdRefund = Math.min(100, Math.max(killCdRefund, 12));
    } else if (res.element === 'pyro') {
      maxHp += res.tier === 3 ? 820 : res.tier === 2 ? 480 : 220;
      attackDamage *= res.tier === 3 ? 1.38 : res.tier === 2 ? 1.22 : 1.1;
      if (res.tier >= 2) {
        armor += res.tier === 3 ? 20 : 10;
        maxShield += res.tier === 3 ? 260 : 120;
      }
      if (res.tier === 3) scorchTrail = true;
    }
  }

  for (const react of elementalReactions) {
    switch (react.id) {
      case 'superconduct':
        critDamage += 25;
        toughnessMult += 35;
        break;
      case 'overload':
        attackDamage *= 1.18;
        aoeBonus += 18;
        break;
      case 'meltdown':
        spellAmp += 30;
        critChance += 15;
        break;
      case 'plaguefire':
        spellLifesteal += 12;
        scorchTrail = true;
        break;
      case 'biosurge':
        attackSpeedPct += 14;
        cdr += 10;
        break;
      case 'cryoblight':
        armor += 12;
        executeThreshold = Math.max(executeThreshold, 12);
        break;
    }
  }

  // Pass 4: Conversions & Overclock rules
  if (hasMiserIdol) {
    const hundreds = Math.floor(unspentGold / 100);
    spellAmp += hundreds * 4;
    attackDamage += hundreds * 2.5;
    armor += hundreds;
  }
  if (hasArcaneTransmuter > 0) {
    spellAmp += (attackDamage * 0.4 + critChance * 0.8) * hasArcaneTransmuter;
  }
  if (hasHeavyGovernor > 0 && attackSpeedPct > 40) {
    const excess = attackSpeedPct - 40;
    attackDamage += excess * hasHeavyGovernor;
    attackSpeedPct = 40;
  }
  if (hasIroncladSpiker > 0) {
    attackDamage += armor * hasIroncladSpiker;
  }
  if (noCritBlunt) {
    const converted = Math.max(0, critChance) * 2.5;
    spellAmp += converted;
    attackDamage *= 1 + converted / 100;
    toughnessMult *= 2;
    critChance = 0;
  }
  if (hasSwarmMicro) {
    attackDamage *= 0.65;
  }
  if (hasLeadfoot) {
    moveSpeed = Math.min(moveSpeed, 5.2);
  }
  if (bloodReactor) {
    maxMana = 0;
  }
  if (glassGod) {
    maxShield += Math.round(maxHp * 3);
    maxHp = 1;
  }

  const finalCdr = Math.max(0, Math.min(75, Math.round(cdr)));
  const finalMr = Math.max(0, Math.min(82, Math.round(magicResist)));
  const finalAtkSpeed = Number(
    (hero.baseAttackSpeed * (1 + attackSpeedPct / 100)).toFixed(2),
  );
  const clampedCrit = Math.max(0, Math.min(100, Math.round(critChance)));
  const critFactor =
    1 + (clampedCrit / 100) * ((critDamage - 100) / 100);
  const projMult = 1 + Math.min(6, extraProjectiles) * 0.35;
  const estimatedDps = Math.round(
    (attackDamage * finalAtkSpeed * critFactor * projMult +
      (attackDamage * 1.4 * (1 + spellAmp / 100)) /
        Math.max(1.2, 4 * (1 - finalCdr / 100))) *
      (hasLastStand ? 1.25 : 1),
  );
  const physMit = 1 + armor * 0.06;
  const effectiveHp = Math.round((maxHp + maxShield) * physMit);

  return {
    maxHp: Math.max(1, Math.round(maxHp)),
    maxShield: Math.max(0, Math.round(maxShield)),
    maxMana: Math.max(0, Math.round(maxMana)),
    manaRegen: Number(manaRegen.toFixed(1)),
    hpRegen: Number(hpRegen.toFixed(1)),
    attackDamage: Math.max(10, Math.round(attackDamage)),
    attackSpeed: finalAtkSpeed,
    critChance: clampedCrit,
    critDamage: Math.round(critDamage),
    armor: Math.round(armor),
    magicResist: finalMr,
    moveSpeed: Number(Math.max(4.0, Math.min(13.5, moveSpeed)).toFixed(2)),
    cdr: finalCdr,
    spellAmp: Math.round(spellAmp),
    aoeScale: Number(Math.max(0.65, 1 + aoeBonus / 100).toFixed(2)),
    lifeSteal: Math.round(lifeSteal),
    spellLifesteal: Math.round(spellLifesteal),
    toughnessMult: Math.round(toughnessMult),
    extraProjectiles,
    ricochetBounces,
    orbitingProjectiles,
    focusLaser,
    boomerangReturn,
    homingStrength,
    pierceCount,
    clusterCount,
    scorchTrail,
    gravityPull,
    mirrorRear,
    tacticalSplitBonus,
    castOnCritChance,
    dodgeCounterCast,
    killCdRefund,
    executeThreshold,
    bloodReactor,
    glassGod,
    lockedRightSlots,
    singleKeyPianist,
    antimatterHeart,
    loneWolf,
    closeRangeBrawler,
    noCritBlunt,
    highVoltageStep,
    estimatedDps,
    effectiveHp,
    conduitLinks,
    elementalLinks,
    elementalResonances,
    elementalReactions,
    chipEffectivePower,
    itemBaseMultiplier,
  };
}

// ============================================================================
// TRANSPARENT PROBABILITY SHOP ENGINE (Component Pull x3/x4 + No Pin Penalty + Ban)
// ============================================================================

export function computeEquipmentPullMultiplier(
  defId: string,
  ownedDefIds: string[],
): number {
  const def = EQUIPMENT_BY_ID[defId];
  if (!def || !def.recipe) return 1;
  const [compA, compB] = def.recipe;
  let heldCount = 0;
  const pool = [...ownedDefIds];
  const idxA = pool.indexOf(compA);
  if (idxA !== -1) {
    heldCount++;
    pool.splice(idxA, 1);
  }
  const idxB = pool.indexOf(compB);
  if (idxB !== -1) {
    heldCount++;
    pool.splice(idxB, 1);
  }
  if (heldCount >= 2) return 4;
  if (heldCount === 1) return 3;
  return 1;
}

export function getUpgradeCostForRecipe(
  defId: string,
  ownedDefIds: string[],
): { cost: number; consumes: string[] } {
  const def = EQUIPMENT_BY_ID[defId];
  if (!def) return { cost: 9999, consumes: [] };
  if (!def.recipe) return { cost: def.cost, consumes: [] };

  const pool = [...ownedDefIds];
  const consumes: string[] = [];
  let discount = 0;

  for (const comp of def.recipe) {
    const idx = pool.indexOf(comp);
    if (idx !== -1) {
      pool.splice(idx, 1);
      consumes.push(comp);
      discount += EQUIPMENT_BY_ID[comp]?.cost ?? 0;
    }
  }
  return {
    cost: Math.max(120, def.cost - discount),
    consumes,
  };
}

export function generateShopOffers(params: {
  heroId: HeroId;
  act: number;
  board: (EquippedItem | null)[];
  shop: PlayerShopState;
  souvenirs: string[];
  rng?: () => number;
}): ShopOffer[] {
  const { heroId, act, board, shop, souvenirs } = params;
  const rng = params.rng ?? Math.random;
  const heroQuadrant = HEROES[heroId].quadrant;

  const ownedDefIds = board
    .filter((i): i is EquippedItem => i !== null)
    .map((i) => i.defId);

  const ownedChipIds = new Set<string>();
  for (const item of board) {
    if (!item) continue;
    for (const s of item.sockets) {
      if (s) ownedChipIds.add(s.chipId);
    }
  }
  for (const b of shop.chipBench) ownedChipIds.add(b.chipId);

  // Discount from merchant souvenir or A55 compass
  let discountPct = souvenirs.includes('S_SHR_1') ? 0.15 : 0;
  for (const item of board) {
    if (!item) continue;
    for (const s of item.sockets) {
      if (s?.chipId === 'A55') {
        discountPct += getChipValue('A55', s.level) / 100;
      }
      if (s?.chipId === 'A67') {
        discountPct -= 0.25;
      }
    }
  }
  const priceMult = Math.max(0.55, 1 - discountPct);

  const totalOffersTarget = ECONOMY_BALANCE_SHEET.offersPerRoll; // 8 offers
  const equipCountTarget = ECONOMY_BALANCE_SHEET.equipmentOffersPerRoll; // 4 equipment offers

  // Keep pinned offers (NO pin penalty!)
  const pinned = shop.offers.filter((o) => o.pinned).slice(0, totalOffersTarget);
  const offers: ShopOffer[] = [...pinned];

  const usedIds = new Set<string>(pinned.map((o) => o.defId));
  const banned = new Set<string>(shop.bannedIds);

  // Weighted equipment pool (4 equipment offers unless pinned fills them)
  const currentEquipCount = offers.filter((o) => o.kind === 'equipment').length;
  const neededEquips = Math.max(0, equipCountTarget - currentEquipCount);

  const candidateEquips = EQUIPMENT_CATALOG.filter((e) => {
    if (banned.has(e.id) || usedIds.has(e.id)) return false;
    if (e.tier === 3 && act < 2) return false;
    return true;
  });

  for (let i = 0; i < neededEquips && candidateEquips.length > 0; i++) {
    const weights = candidateEquips.map((e) => {
      let w = e.quadrant === heroQuadrant ? 3.2 : 1.0;
      if (act === 1 && e.tier === 1) w *= 2.4;
      if (act === 1 && e.tier === 2) w *= 1.45;
      if (act >= 2 && e.tier === 2) w *= 2.2;
      if (act >= 2 && e.tier === 3) w *= act === 3 ? 2.2 : 1.0;
      const pull = computeEquipmentPullMultiplier(e.id, ownedDefIds);
      return w * pull;
    });
    const totalW = weights.reduce((a, b) => a + b, 0);
    let pick = rng() * totalW;
    let chosenIdx = 0;
    for (let j = 0; j < weights.length; j++) {
      pick -= weights[j];
      if (pick <= 0) {
        chosenIdx = j;
        break;
      }
    }
    const eq = candidateEquips.splice(chosenIdx, 1)[0];
    usedIds.add(eq.id);
    const pull = computeEquipmentPullMultiplier(eq.id, ownedDefIds);
    const recipeCalc = getUpgradeCostForRecipe(eq.id, ownedDefIds);
    offers.push({
      offerId: `eq_${eq.id}_${Math.floor(rng() * 1e6)}`,
      kind: 'equipment',
      defId: eq.id,
      cost: Math.round(recipeCalc.cost * priceMult),
      originalCost: eq.cost,
      pinned: false,
      pullMultiplier: pull,
      isRecipeCombine: recipeCalc.consumes.length > 0,
    });
  }

  // Fill remaining slots (up to 8 total) with Augment Chips (Geometry, Cadence, Topology/Tools, Overclock)
  const neededChips = Math.max(0, totalOffersTarget - offers.length);
  const candidateChips = CHIP_CATALOG.filter((c) => !usedIds.has(c.id));

  for (let i = 0; i < neededChips && candidateChips.length > 0; i++) {
    const weights = candidateChips.map((c) => {
      let w = 1.0;
      if (ownedChipIds.has(c.id) && !c.isTool && !c.isOverclock) w *= 3.0; // easier 2-into-1 upgrades
      if (c.pool === 'topology' && !c.isTool) w *= 1.6;
      if (c.isTool) w *= act >= 2 ? 1.1 : 0.7;
      if (c.isOverclock) w *= act >= 2 ? 1.05 : 0.55;
      return w;
    });
    const totalW = weights.reduce((a, b) => a + b, 0);
    let pick = rng() * totalW;
    let chosenIdx = 0;
    for (let j = 0; j < weights.length; j++) {
      pick -= weights[j];
      if (pick <= 0) {
        chosenIdx = j;
        break;
      }
    }
    const chip = candidateChips.splice(chosenIdx, 1)[0];
    usedIds.add(chip.id);
    offers.push({
      offerId: `ch_${chip.id}_${Math.floor(rng() * 1e6)}`,
      kind: 'chip',
      defId: chip.id,
      cost: Math.round(chip.cost * priceMult),
      originalCost: chip.cost,
      pinned: false,
      pullMultiplier: ownedChipIds.has(chip.id) && !chip.isTool && !chip.isOverclock ? 3 : 1,
      isUpgradeMerge: ownedChipIds.has(chip.id) && !chip.isTool && !chip.isOverclock,
    });
  }

  return offers;
}

export function createInitialShopState(): PlayerShopState {
  return {
    offers: [],
    rerollCost: ECONOMY_BALANCE_SHEET.baseRerollCost,
    freeRerolls: ECONOMY_BALANCE_SHEET.freeRerollsPerStage,
    bannedIds: [],
    bansRemaining: 2,
    chipBench: [],
    toolInventory: [],
    absorbedPassives: [],
  };
}

export function createEquippedItem(
  defId: string,
  gridIndex: number,
  uid: string,
): EquippedItem {
  const def = EQUIPMENT_BY_ID[defId];
  const socketCount = def?.sockets ?? 2;
  return {
    uid,
    defId,
    gridIndex,
    extraSockets: 0,
    conduitRotation: 0,
    sockets: Array.from({ length: socketCount }, () => null),
  };
}

export function getHeroStarterBoard(
  heroId: HeroId,
  buildPresetId?: string,
): (EquippedItem | null)[] {
  const board: (EquippedItem | null)[] = [null, null, null, null, null, null];
  const preset =
    (buildPresetId && BUILD_PRESET_BY_ID[buildPresetId]?.heroId === heroId
      ? BUILD_PRESET_BY_ID[buildPresetId]
      : getPresetsForHero(heroId)[0]) ?? null;

  const fallbackByHero: Record<HeroId, string> = {
    lyn: 'E02',
    viola: 'E12',
    crow: 'E21',
    balk: 'E31',
    ares: 'E01',
    seraph: 'E32',
  };
  const equipId = preset?.starterEquipId ?? fallbackByHero[heroId];
  const item = createEquippedItem(equipId, 0, `starter_${heroId}_0`);
  if (preset?.starterChipId && CHIP_BY_ID[preset.starterChipId] && item.sockets.length > 0) {
    item.sockets[0] = {
      uid: `starter_chip_${heroId}_0`,
      chipId: preset.starterChipId,
      level: 1,
    };
  }
  board[0] = item;
  return board;
}

// ============================================================================
// LIVE STAT (+/-) & EFFECT (+/-) DIFF PREVIEW ENGINE FOR FORGE TOOLTIPS
// ============================================================================

export type BuildPreviewAction =
  | { kind: 'equip_offer'; defId: string }
  | { kind: 'socket_chip'; chipId: string; level?: number; targetGrid?: number; targetSocket?: number }
  | { kind: 'unsocket_chip'; gridIndex: number; socketIndex: number }
  | { kind: 'swap_slots'; fromGrid: number; toGrid: number }
  | { kind: 'sell_slot'; gridIndex: number };

function cloneBoard(board: (EquippedItem | null)[]): (EquippedItem | null)[] {
  return board.map((item) =>
    item
      ? {
          ...item,
          sockets: item.sockets.map((s) => (s ? { ...s } : null)),
        }
      : null,
  );
}

export function computeBuildPreviewDiff(params: {
  heroId: HeroId;
  level: number;
  gold: number;
  board: (EquippedItem | null)[];
  souvenirs: string[];
  absorbedPassives: string[];
  action: BuildPreviewAction;
}): BuildPreviewDiff | null {
  const { heroId, level, gold, board, souvenirs, absorbedPassives, action } = params;

  const beforeStats = computeBuildStats(
    heroId,
    level,
    board,
    souvenirs,
    absorbedPassives,
    gold,
  );

  const nextBoard = cloneBoard(board);
  let title = '';
  let cnTitle = '';
  let subtitle = '';
  let cnSubtitle = '';
  const extraAdded: BuildPreviewEffectDelta[] = [];
  const extraRemoved: BuildPreviewEffectDelta[] = [];

  if (action.kind === 'equip_offer') {
    const def = EQUIPMENT_BY_ID[action.defId];
    if (!def) return null;
    title = `Equip ${def.name}`;
    cnTitle = `装备 ${def.cnName}`;

    const ownedDefIds = nextBoard
      .filter((i): i is EquippedItem => i !== null)
      .map((i) => i.defId);
    const recipeCalc = getUpgradeCostForRecipe(def.id, ownedDefIds);

    let placeIdx = -1;
    const salvaged: SocketedChip[] = [];

    if (recipeCalc.consumes.length > 0) {
      subtitle = `Upgrades from ${recipeCalc.consumes.map((id) => EQUIPMENT_BY_ID[id]?.name ?? id).join(' + ')}`;
      cnSubtitle = `自动合成升级（消耗 ${recipeCalc.consumes.map((id) => EQUIPMENT_BY_ID[id]?.cnName ?? id).join(' + ')}）`;
      for (const compId of recipeCalc.consumes) {
        const idx = nextBoard.findIndex((i) => i?.defId === compId);
        if (idx !== -1) {
          if (placeIdx === -1) placeIdx = idx;
          const old = nextBoard[idx]!;
          for (const s of old.sockets) if (s) salvaged.push(s);
          nextBoard[idx] = null;
        }
      }
    } else {
      placeIdx = nextBoard.findIndex((i) => i === null);
      if (placeIdx === -1) {
        placeIdx = 0;
        subtitle = 'Board full — previewing Slot #1 replacement';
        cnSubtitle = '格位已满 · 预览替换 #1 槽位效果';
      } else {
        subtitle = `Auto-places into Slot #${placeIdx + 1}`;
        cnSubtitle = `自动装配至 #${placeIdx + 1} 号位`;
      }
    }

    const newItem = createEquippedItem(def.id, placeIdx, `preview_${def.id}`);
    for (let s = 0; s < salvaged.length && s < newItem.sockets.length; s++) {
      newItem.sockets[s] = salvaged[s];
    }
    nextBoard[placeIdx] = newItem;

    if (def.activeName) {
      extraAdded.push({
        text: `Active [${def.activeName}] (${def.activeCooldown ?? 14}s CD)`,
        cnText: `获得主动技【${def.activeName}】(${def.activeCooldown ?? 14}s)`,
        tone: 'active',
      });
    }
  } else if (action.kind === 'socket_chip') {
    const cDef = CHIP_BY_ID[action.chipId];
    if (!cDef) return null;
    const chipLv = action.level ?? 1;
    title = `Socket ${cDef.name} Lv.${chipLv}`;
    cnTitle = `镶嵌 ${cDef.cnName} Lv.${chipLv}`;

    // If tool, just describe effect cleanly
    if (cDef.isTool) {
      return {
        title: cDef.name,
        cnTitle: cDef.cnName,
        subtitle: 'Forge Craft Tool',
        cnSubtitle: '锻造消耗工具',
        statDeltas: [],
        addedEffects: [
          { text: cDef.summary, cnText: cDef.summary, tone: 'buff' },
        ],
        removedEffects: [],
      };
    }

    let placed = false;
    if (
      action.targetGrid !== undefined &&
      action.targetSocket !== undefined &&
      nextBoard[action.targetGrid] &&
      action.targetSocket < nextBoard[action.targetGrid]!.sockets.length
    ) {
      const targetItem = nextBoard[action.targetGrid]!;
      const existing = targetItem.sockets[action.targetSocket];
      if (existing) {
        const oldDef = CHIP_BY_ID[existing.chipId];
        extraRemoved.push({
          text: `Replaces ${oldDef?.name ?? existing.chipId} Lv.${existing.level}`,
          cnText: `替换原芯片 ${oldDef?.cnName ?? existing.chipId} Lv.${existing.level}`,
          tone: 'curse',
        });
      }
      targetItem.sockets[action.targetSocket] = {
        uid: `preview_chip_${cDef.id}`,
        chipId: cDef.id,
        level: chipLv,
      };
      subtitle = `Into Slot #${action.targetGrid + 1} · Socket #${action.targetSocket + 1}`;
      cnSubtitle = `镶嵌至 #${action.targetGrid + 1} 装备 · 插槽 ${action.targetSocket + 1}`;
      placed = true;
    }

    // Check if buying merges an existing socketed chip
    if (!placed) {
      for (let g = 0; g < nextBoard.length; g++) {
        const item = nextBoard[g];
        if (!item) continue;
        const mergeIdx = item.sockets.findIndex(
          (s) => s && s.chipId === cDef.id && s.level < 4 && !cDef.isOverclock,
        );
        if (mergeIdx !== -1) {
          const oldLv = item.sockets[mergeIdx]!.level;
          item.sockets[mergeIdx] = {
            ...item.sockets[mergeIdx]!,
            level: oldLv + 1,
          };
          subtitle = `Auto-merges in Slot #${g + 1} (Lv.${oldLv} → Lv.${oldLv + 1})`;
          cnSubtitle = `自动融合升级至 Lv.${oldLv + 1}（#${g + 1} 装备）`;
          placed = true;
          break;
        }
      }
    }

    // Otherwise socket into first open socket on board
    if (!placed) {
      for (let g = 0; g < nextBoard.length; g++) {
        const item = nextBoard[g];
        if (!item) continue;
        const emptyIdx = item.sockets.findIndex((s) => s === null);
        if (emptyIdx !== -1) {
          item.sockets[emptyIdx] = {
            uid: `preview_chip_${cDef.id}`,
            chipId: cDef.id,
            level: chipLv,
          };
          subtitle = `Preview socketed into Slot #${g + 1}`;
          cnSubtitle = `预览镶嵌至 #${g + 1} 号装备空槽`;
          placed = true;
          break;
        }
      }
    }

    if (!placed) {
      subtitle = 'No open sockets on board (goes to Bench)';
      cnSubtitle = '当前无空插槽（购买后进入芯片暂存台）';
    }

    if (cDef.isOverclock) {
      if (cDef.kissSummary) {
        extraAdded.push({ text: cDef.kissSummary, cnText: cDef.kissSummary, tone: 'buff' });
      }
      if (cDef.curseSummary) {
        extraRemoved.push({ text: cDef.curseSummary, cnText: cDef.curseSummary, tone: 'curse' });
      }
    }
  } else if (action.kind === 'unsocket_chip') {
    const item = nextBoard[action.gridIndex];
    const chip = item?.sockets[action.socketIndex];
    if (!item || !chip) return null;
    const cDef = CHIP_BY_ID[chip.chipId];
    title = `Unsocket ${cDef?.name ?? chip.chipId} Lv.${chip.level}`;
    cnTitle = `卸下 ${cDef?.cnName ?? chip.chipId} Lv.${chip.level}`;
    subtitle = 'Returns chip to Bench (0G)';
    cnSubtitle = '无损卸回芯片暂存台';
    item.sockets[action.socketIndex] = null;
  } else if (action.kind === 'swap_slots') {
    const itemA = nextBoard[action.fromGrid];
    const itemB = nextBoard[action.toGrid];
    if (!itemA && !itemB) return null;
    title = `Swap Slot #${action.fromGrid + 1} ⇄ #${action.toGrid + 1}`;
    cnTitle = `调换 #${action.fromGrid + 1} ⇄ #${action.toGrid + 1} 格位`;
    subtitle = 'Updates Conduits, Elemental Links & Vertical Capacitors';
    cnSubtitle = '实时重算导管连接、元素共鸣与纵向电容倍率';
    nextBoard[action.fromGrid] = itemB ? { ...itemB, gridIndex: action.fromGrid } : null;
    nextBoard[action.toGrid] = itemA ? { ...itemA, gridIndex: action.toGrid } : null;
  } else if (action.kind === 'sell_slot') {
    const item = nextBoard[action.gridIndex];
    if (!item) return null;
    const def = EQUIPMENT_BY_ID[item.defId];
    const refund = Math.round((def?.cost ?? 200) * ECONOMY_BALANCE_SHEET.sellRefundRate);
    title = `Sell ${def?.name ?? item.defId} (+${refund}G)`;
    cnTitle = `出售 ${def?.cnName ?? item.defId} (+${refund}G)`;
    subtitle = 'Socketed chips return safely to Bench';
    cnSubtitle = '已镶嵌芯片自动安全退回暂存台';
    nextBoard[action.gridIndex] = null;
    if (def?.activeName) {
      extraRemoved.push({
        text: `Loses Active [${def.activeName}]`,
        cnText: `失去主动技【${def.activeName}】`,
        tone: 'curse',
      });
    }
  }

  const afterStats = computeBuildStats(
    heroId,
    level,
    nextBoard,
    souvenirs,
    absorbedPassives,
    gold,
  );

  const statSpecs: {
    key: keyof ComputedBuildStats;
    label: string;
    cnLabel: string;
    suffix?: string;
    decimals?: number;
    minThreshold?: number;
  }[] = [
    { key: 'estimatedDps', label: 'DPS', cnLabel: '秒伤 DPS', minThreshold: 1 },
    { key: 'attackDamage', label: 'ATK', cnLabel: '攻击力', minThreshold: 1 },
    { key: 'attackSpeed', label: 'Atk Spd', cnLabel: '攻速', suffix: '/s', decimals: 2, minThreshold: 0.02 },
    { key: 'critChance', label: 'Crit', cnLabel: '暴击率', suffix: '%', minThreshold: 1 },
    { key: 'critDamage', label: 'Crit Dmg', cnLabel: '暴击伤害', suffix: '%', minThreshold: 1 },
    { key: 'spellAmp', label: 'Spell Amp', cnLabel: '法术增幅', suffix: '%', minThreshold: 1 },
    { key: 'cdr', label: 'CDR', cnLabel: '冷却缩减', suffix: '%', minThreshold: 1 },
    { key: 'effectiveHp', label: 'EHP', cnLabel: '有效血量', minThreshold: 5 },
    { key: 'maxShield', label: 'Shield', cnLabel: '护盾上限', minThreshold: 5 },
    { key: 'armor', label: 'Armor', cnLabel: '护甲', minThreshold: 1 },
    { key: 'moveSpeed', label: 'Move Spd', cnLabel: '移速', decimals: 1, minThreshold: 0.1 },
    { key: 'extraProjectiles', label: 'Projectiles', cnLabel: '额外弹道', minThreshold: 1 },
    { key: 'pierceCount', label: 'Pierce', cnLabel: '穿透数', minThreshold: 1 },
    { key: 'ricochetBounces', label: 'Ricochet', cnLabel: '弹射次数', minThreshold: 1 },
  ];

  const statDeltas: BuildPreviewStatDelta[] = [];
  for (const spec of statSpecs) {
    const before = Number(beforeStats[spec.key] ?? 0);
    const after = Number(afterStats[spec.key] ?? 0);
    const rawDelta = after - before;
    if (Math.abs(rawDelta) >= (spec.minThreshold ?? 0.5)) {
      const factor = spec.decimals ? Math.pow(10, spec.decimals) : 1;
      const delta = Math.round(rawDelta * factor) / factor;
      if (delta !== 0) {
        statDeltas.push({
          key: String(spec.key),
          label: spec.label,
          cnLabel: spec.cnLabel,
          before: Math.round(before * factor) / factor,
          after: Math.round(after * factor) / factor,
          delta,
          suffix: spec.suffix,
          decimals: spec.decimals,
        });
      }
    }
  }

  // Diff Elemental Resonances
  const beforeResMap = new Map(beforeStats.elementalResonances.map((r) => [r.element, r]));
  const afterResMap = new Map(afterStats.elementalResonances.map((r) => [r.element, r]));
  for (const [el, afterR] of afterResMap.entries()) {
    const beforeR = beforeResMap.get(el);
    if (!beforeR || afterR.tier > beforeR.tier) {
      extraAdded.push({
        text: `${afterR.name} Lv.${afterR.tier} (${afterR.summary})`,
        cnText: `${afterR.cnName} Lv.${afterR.tier}（${afterR.cnSummary}）`,
        tone: 'synergy',
      });
    }
  }
  for (const [el, beforeR] of beforeResMap.entries()) {
    const afterR = afterResMap.get(el);
    if (!afterR || afterR.tier < beforeR.tier) {
      extraRemoved.push({
        text: `${beforeR.name} Lv.${beforeR.tier} lost/downgraded`,
        cnText: `失去/降级 ${beforeR.cnName} Lv.${beforeR.tier}`,
        tone: 'curse',
      });
    }
  }

  // Diff Dual-Element Reactions
  const beforeReactIds = new Set(beforeStats.elementalReactions.map((r) => r.id));
  const afterReactIds = new Set(afterStats.elementalReactions.map((r) => r.id));
  for (const r of afterStats.elementalReactions) {
    if (!beforeReactIds.has(r.id)) {
      extraAdded.push({
        text: `Reaction: ${r.name} (${r.summary})`,
        cnText: `元素反应：${r.cnName}（${r.cnSummary}）`,
        tone: 'synergy',
      });
    }
  }
  for (const r of beforeStats.elementalReactions) {
    if (!afterReactIds.has(r.id)) {
      extraRemoved.push({
        text: `Loses Reaction: ${r.name}`,
        cnText: `失去元素反应：${r.cnName}`,
        tone: 'curse',
      });
    }
  }

  // Diff Brass Conduit Links
  const beforeConduits = new Set(beforeStats.conduitLinks.map((c) => `${c.fromGrid}-${c.toGrid}:${c.resonanceId}`));
  const afterConduits = new Set(afterStats.conduitLinks.map((c) => `${c.fromGrid}-${c.toGrid}:${c.resonanceId}`));
  for (const c of afterStats.conduitLinks) {
    if (!beforeConduits.has(`${c.fromGrid}-${c.toGrid}:${c.resonanceId}`)) {
      extraAdded.push({
        text: `Conduit: ${c.resonanceName} (${c.description})`,
        cnText: `导管共鸣：${c.resonanceName}`,
        tone: 'synergy',
      });
    }
  }
  for (const c of beforeStats.conduitLinks) {
    if (!afterConduits.has(`${c.fromGrid}-${c.toGrid}:${c.resonanceId}`)) {
      extraRemoved.push({
        text: `Breaks Conduit: ${c.resonanceName}`,
        cnText: `断开导管：${c.resonanceName}`,
        tone: 'curse',
      });
    }
  }

  // Diff Special Geometry/Mechanics flags
  const boolFlags: {
    key: keyof ComputedBuildStats;
    en: string;
    zh: string;
  }[] = [
    { key: 'orbitingProjectiles', en: 'Orbiting Blades', zh: '行星环绕弹道' },
    { key: 'boomerangReturn', en: 'Boomerang Return', zh: '回旋折返弹道' },
    { key: 'focusLaser', en: 'Focused Laser Beam', zh: '激光收束射线' },
    { key: 'scorchTrail', en: 'Molten Scorch Trail', zh: '焦土灼烧路径' },
    { key: 'mirrorRear', en: 'Rear Mirror Shot', zh: '镜像背后齐射' },
    { key: 'dodgeCounterCast', en: 'Dash Counter Nova', zh: '闪避反击震波' },
  ];
  for (const bf of boolFlags) {
    if (!beforeStats[bf.key] && afterStats[bf.key]) {
      extraAdded.push({ text: `+ ${bf.en}`, cnText: `激活：${bf.zh}`, tone: 'buff' });
    } else if (beforeStats[bf.key] && !afterStats[bf.key]) {
      extraRemoved.push({ text: `- ${bf.en}`, cnText: `失去：${bf.zh}`, tone: 'curse' });
    }
  }

  return {
    title,
    cnTitle,
    subtitle,
    cnSubtitle,
    statDeltas,
    addedEffects: extraAdded,
    removedEffects: extraRemoved,
  };
}
