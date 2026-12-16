export type HeroId = 'lyn' | 'viola' | 'crow' | 'balk' | 'ares' | 'seraph';

export type Quadrant = 'kinetic' | 'arcane' | 'reactor' | 'bastion';

export type EquipTier = 1 | 2 | 3;

export type ConduitDir = 'top' | 'right' | 'bottom' | 'left';

export type ChipPool = 'geometry' | 'cadence' | 'topology' | 'overclock';

export interface StatBlock {
  attackDamage?: number;
  attackSpeed?: number; // percentage e.g. 20 = +20%
  critChance?: number; // percentage e.g. 35 = +35%
  critDamage?: number; // percentage e.g. 75 = +75%
  armorPen?: number; // percentage
  toughnessMult?: number; // percentage bonus vs boss toughness
  lifeSteal?: number; // percentage
  attackRange?: number;
  maxMana?: number;
  manaRegen?: number;
  spellAmp?: number; // percentage
  aoeBonus?: number; // percentage
  castRange?: number;
  spellLifesteal?: number; // percentage
  magicPen?: number; // percentage
  cdr?: number; // percentage
  moveSpeed?: number;
  dashCdr?: number; // percentage
  mediumDuration?: number; // percentage
  healShieldAmp?: number; // percentage
  maxHp?: number;
  hpRegen?: number;
  armor?: number;
  magicResist?: number; // percentage
  flatBlock?: number;
  thorns?: number;
}

export interface EquipmentDef {
  id: string; // E01 - E40
  name: string;
  cnName: string;
  quadrant: Quadrant;
  tier: EquipTier;
  cost: number;
  sockets: number; // 2, 4, or 6
  recipe?: [string, string];
  conduits: ConduitDir[];
  stats: StatBlock;
  passiveName?: string;
  passiveDesc: string;
  activeName?: string;
  activeCooldown?: number;
  activeDesc?: string;
}

export interface ChipDef {
  id: string; // A01 - A80
  name: string;
  cnName: string;
  pool: ChipPool;
  isTool?: boolean;
  isOverclock?: boolean;
  cost: number;
  values: [number, number, number, number, number]; // Lv1..Lv5
  summary: string;
  curseSummary?: string; // For Overclock A61-A80
  kissSummary?: string;  // For Overclock A61-A80
}

export interface SouvenirDef {
  id: string;
  heroId: HeroId | 'shared';
  name: string;
  cnName: string;
  tagline: string;
  description: string;
  accentColor: string;
}

export interface HeroSkillDef {
  key: 'Q' | 'W' | 'E' | 'R';
  name: string;
  cooldown: number;
  manaCost: number;
  description: string;
  role: string;
}

export interface HeroDef {
  id: HeroId;
  name: string;
  cnName: string;
  title: string;
  quadrant: Quadrant;
  accentHex: string;
  role: string;
  baseHp: number;
  baseMana: number;
  baseArmor: number;
  baseAttack: number;
  baseAttackSpeed: number; // attacks per second
  baseRange: number;
  baseMoveSpeed: number;
  skills: [HeroSkillDef, HeroSkillDef, HeroSkillDef, HeroSkillDef];
}

export interface HeroBuildPreset {
  id: string;
  heroId: HeroId;
  name: string;
  cnName: string;
  playstyleTag: string;
  cnPlaystyleTag: string;
  tagline: string;
  cnTagline: string;
  starterEquipId: string;
  starterChipId: string;
}

export interface BuildPreviewStatDelta {
  key: string;
  label: string;
  cnLabel: string;
  before: number;
  after: number;
  delta: number;
  suffix?: string;
  decimals?: number;
}

export interface BuildPreviewEffectDelta {
  text: string;
  cnText: string;
  tone: 'buff' | 'curse' | 'active' | 'synergy';
}

export interface BuildPreviewDiff {
  title: string;
  cnTitle: string;
  subtitle?: string;
  cnSubtitle?: string;
  statDeltas: BuildPreviewStatDelta[];
  addedEffects: BuildPreviewEffectDelta[];
  removedEffects: BuildPreviewEffectDelta[];
}

export interface SocketedChip {
  uid: string;
  chipId: string;
  level: number; // 1..5
}

export interface EquippedItem {
  uid: string;
  defId: string; // E01..E40
  gridIndex: number; // 0..5 in 2x3 board
  extraSockets: number; // from A47
  conduitRotation: number; // 0, 1, 2, 3 (90 deg steps from A48)
  sockets: (SocketedChip | null)[];
  clonedUsed?: boolean; // A45 limit 1 per equip
}

export type ElementalCircuitType = 'volt' | 'frost' | 'venom' | 'pyro';

export interface ActiveConduitLink {
  fromGrid: number;
  toGrid: number;
  quadrantA: Quadrant;
  quadrantB: Quadrant;
  resonanceId: string;
  resonanceName: string;
  description: string;
}

export interface ElementalResonanceLink {
  fromGrid: number;
  toGrid: number;
  element: ElementalCircuitType;
  source: 'equipment' | 'chip';
}

export interface ElementalResonanceSynergy {
  element: ElementalCircuitType;
  links: number;
  tier: 1 | 2 | 3;
  name: string;
  cnName: string;
  summary: string;
  cnSummary: string;
  color: string;
}

export interface ElementalReactionSynergy {
  id: string;
  elements: [ElementalCircuitType, ElementalCircuitType];
  name: string;
  cnName: string;
  summary: string;
  cnSummary: string;
  color: string;
}

export interface ComputedBuildStats {
  maxHp: number;
  maxShield: number;
  maxMana: number;
  manaRegen: number;
  hpRegen: number;
  attackDamage: number;
  attackSpeed: number; // attacks/sec
  critChance: number; // 0..100+
  critDamage: number; // e.g. 175 = 175%
  armor: number;
  magicResist: number; // 0..85
  moveSpeed: number;
  cdr: number; // 0..75
  spellAmp: number;
  aoeScale: number;
  lifeSteal: number;
  spellLifesteal: number;
  toughnessMult: number;
  extraProjectiles: number;
  ricochetBounces: number;
  orbitingProjectiles: boolean;
  focusLaser: boolean;
  boomerangReturn: boolean;
  homingStrength: number;
  pierceCount: number;
  clusterCount: number;
  scorchTrail: boolean;
  gravityPull: number;
  mirrorRear: boolean;
  tacticalSplitBonus: number;
  castOnCritChance: number;
  dodgeCounterCast: boolean;
  killCdRefund: number;
  executeThreshold: number;
  // Overclock flags
  bloodReactor: boolean; // A61
  glassGod: boolean;     // A62
  lockedRightSlots: boolean; // A63
  singleKeyPianist: boolean; // A73
  antimatterHeart: boolean;  // A74
  loneWolf: boolean;         // A71
  closeRangeBrawler: boolean; // A72
  noCritBlunt: boolean;      // A78
  highVoltageStep: boolean;  // A79
  // Estimates for UI preview
  estimatedDps: number;
  effectiveHp: number;
  conduitLinks: ActiveConduitLink[];
  elementalLinks: ElementalResonanceLink[];
  elementalResonances: ElementalResonanceSynergy[];
  elementalReactions: ElementalReactionSynergy[];
  chipEffectivePower: Record<string, number>; // chip uid -> multiplier (e.g. 1.75)
  itemBaseMultiplier: Record<string, number>; // item uid -> A41 multiplier
}

export interface ShopOffer {
  offerId: string;
  kind: 'equipment' | 'chip';
  defId: string;
  cost: number;
  originalCost: number;
  pinned: boolean;
  pullMultiplier: number; // 1, 3, or 4 (transparent recipe pull!)
  isUpgradeMerge?: boolean; // chip will auto-merge to higher level
  isRecipeCombine?: boolean; // buying completes a T2/T3 recipe
}

export interface PlayerShopState {
  offers: ShopOffer[];
  rerollCost: number;
  freeRerolls: number;
  bannedIds: string[]; // up to 2 banned equipment IDs
  bansRemaining: number;
  chipBench: SocketedChip[];
  toolInventory: string[]; // chipIds of tools A45..A50
  absorbedPassives: string[]; // E01..E40 T1s absorbed via A50
}

export type GamePhase =
  | 'lobby'
  | 'door_prize'
  | 'combat'
  | 'intermission'
  | 'victory'
  | 'defeat';

export type AvatarSigil = 'gear' | 'prism' | 'crescent' | 'bastion';

export interface PlayerInputPacket {
  seq: number;
  clientTime?: number;
  clientServerTime?: number; // Estimated server clock at shot/input time for lag compensation
  dt?: number;
  moveX: number; // -1..1
  moveZ: number; // -1..1
  aimX: number;  // world X
  aimZ: number;  // world Z
  attacking: boolean;
  skill?: 'Q' | 'W' | 'E' | 'R' | 'DASH' | 'ACTIVE' | 'ITEM_1' | 'ITEM_2' | 'ITEM_3';
}

export interface NetPlayerState {
  id: string;
  name: string;
  heroId: HeroId;
  buildPresetId: string;
  avatarSigil: AvatarSigil;
  ready: boolean;
  isHost: boolean;
  connected: boolean;
  lastProcessedSeq: number;
  dashTimer: number;
  x: number;
  z: number;
  vx: number;
  vz: number;
  aimAngle: number;
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  mana: number;
  maxMana: number;
  alive: boolean;
  revivesLeft: number;
  curseStacks: number; // Clockwork Curse stacks
  cooldowns: [number, number, number, number, number]; // Q, W, E, R, DASH
  maxCooldowns: [number, number, number, number, number];
  itemCooldowns: number[]; // length 6 matching board slots 0..5
  itemMaxCooldowns: number[]; // length 6 matching board slots 0..5
  gold: number;
  level: number;
  xp: number;
  souvenirs: string[];
  doorPrizeChoices?: string[];
  board: (EquippedItem | null)[]; // length 6 (2x3)
  shop: PlayerShopState;
  stats: ComputedBuildStats;
  damageDealt: number;
  kills: number;
  attackFlash: number;
  hurtFlash: number;
  comboCount: number;
  comboTimer: number;
  comboMaxTimer: number;
  comboStyle: 'none' | 'melee' | 'ranged' | 'hybrid';
  comboTier: number;
  comboRank: '' | 'D' | 'B' | 'A' | 'S';
  comboAttackSpeedBonus: number;
  bestCombo: number;
}

export type EnemyArchetype =
  | 'swarmer'
  | 'spitter'
  | 'charger'
  | 'splitter'
  | 'mini_splitter'
  | 'boss_ironmaw'
  | 'boss_lich'
  | 'boss_koriokch';

export interface NetEnemyState {
  id: string;
  archetype: EnemyArchetype;
  name: string;
  isBoss: boolean;
  x: number;
  z: number;
  facing: number;
  radius: number;
  hp: number;
  maxHp: number;
  armor: number;
  toughness: number;
  maxToughness: number;
  shellBroken: boolean;
  phase: 1 | 2;
  state: 'idle' | 'move' | 'windup' | 'attack' | 'dying';
  stateTimer: number;
  hitFlash: number;
}

export interface NetProjectileState {
  id: string;
  ownerId: string;
  fromEnemy: boolean;
  x: number;
  z: number;
  vx: number;
  vz: number;
  radius: number;
  color: string;
  kind: 'bolt' | 'orb' | 'blade' | 'beam' | 'gear' | 'meteor';
  orbiting?: boolean;
}

export interface NetTelegraphState {
  id: string;
  kind: 'circle' | 'line' | 'ring' | 'spotlight' | 'shield_wall' | 'star_halo' | 'scorch' | 'beacon';
  friendly: boolean;
  x: number;
  z: number;
  tx?: number; // target x for lines
  tz?: number;
  radius: number;
  progress: number; // 0..1
  color: string;
  label?: string;
}

export interface NetDamageEvent {
  id: number;
  x: number;
  z: number;
  amount: number;
  crit: boolean;
  heal?: boolean;
  label?: string;
  color: string;
}

export interface RoomSummary {
  code: string;
  roomName: string;
  hostName: string;
  hostUrl?: string;
  source: 'local' | 'udp-lan';
  broadcasting: boolean;
  udpSyncPort?: number;
  playerCount: number;
  maxPlayers: number;
  difficulty: number;
  phase: GamePhase;
  act: number;
  stage: number;
  lastSeenAt?: number;
}

export interface NetRoomSnapshot {
  code: string;
  roomName: string;
  broadcasting: boolean;
  phase: GamePhase;
  difficulty: number; // 1..5
  act: number;        // 1..3
  stage: number;      // 1..4
  roomTitle: string;
  stageTimer: number;
  stageLimit: number;
  overtime: boolean;
  starRating: number; // 1..3
  teamGoldEarned: number;
  enemiesRemaining: number;
  spotlightActive: boolean;
  spotlightX: number;
  spotlightZ: number;
  spotlightRadius: number;
  players: NetPlayerState[];
  enemies: NetEnemyState[];
  projectiles: NetProjectileState[];
  telegraphs: NetTelegraphState[];
  events: NetDamageEvent[];
  serverTick: number;
  serverTime: number;
  udpSyncPort?: number;
}

export interface LanInfo {
  ips: string[];
  port: number;
  urls: string[];
  udpDiscoveryPort: number;
  udpSyncPort: number;
  udpActive: boolean;
}
