import {
  BUILD_PRESET_BY_ID,
  CHIP_BY_ID,
  CHIP_CATALOG,
  ECONOMY_BALANCE_SHEET,
  EQUIPMENT_BY_ID,
  getPresetsForHero,
  HEROES,
  SOUVENIRS,
  STAGE_CONFIGS,
} from '../shared/catalog';
import {
  computeBuildStats,
  createEquippedItem,
  createInitialShopState,
  generateShopOffers,
  getHeroStarterBoard,
  getUpgradeCostForRecipe,
} from '../shared/circuitEngine';
import {
  createInitialComboState,
  registerComboHit,
  resetComboOnDamage,
  stepComboTimer,
  type ComboState,
  type StrikeKind,
} from '../shared/comboEngine';
import {
  isNewerSequence,
  LagCompensationHistory,
  sanitizeInputPacket,
  stepPlayerKinematics,
} from '../shared/netPrediction';
import type {
  AvatarSigil,
  EnemyArchetype,
  EquippedItem,
  GamePhase,
  HeroId,
  NetDamageEvent,
  NetEnemyState,
  NetPlayerState,
  NetProjectileState,
  NetRoomSnapshot,
  NetTelegraphState,
  PlayerInputPacket,
  PlayerShopState,
  RoomSummary,
  SocketedChip,
} from '../shared/types';

export const ARENA_RADIUS = 17.5;
const TICK_DT = 1 / 30;

interface ServerPlayer {
  id: string;
  name: string;
  heroId: HeroId;
  buildPresetId: string;
  avatarSigil: AvatarSigil;
  ready: boolean;
  readyNextStage: boolean;
  isHost: boolean;
  connected: boolean;
  lastProcessedSeq: number;
  lastClientServerTime?: number;
  x: number;
  z: number;
  vx: number;
  vz: number;
  aimX: number;
  aimZ: number;
  aimAngle: number;
  moveX: number;
  moveZ: number;
  attacking: boolean;
  attackTimer: number;
  attackCount: number;
  hp: number;
  shield: number;
  mana: number;
  alive: boolean;
  respawnTimer: number;
  invulnTimer: number;
  dashTimer: number;
  dashDirX: number;
  dashDirZ: number;
  steroidTimer: number;
  tauntReflectTimer: number;
  a36PhoenixUsed: boolean;
  revivesLeft: number;
  curseStacks: number;
  cooldowns: [number, number, number, number, number]; // Q, W, E, R, DASH
  itemCooldowns: number[]; // length 6 matching board slots 0..5
  gold: number;
  level: number;
  xp: number;
  souvenirs: string[];
  doorPrizeChoices: string[];
  board: (EquippedItem | null)[];
  shop: PlayerShopState;
  damageDealt: number;
  kills: number;
  attackFlash: number;
  hurtFlash: number;
  shieldRegenDelay: number;
  skillQueue: ('Q' | 'W' | 'E' | 'R' | 'DASH' | 'ACTIVE' | 'ITEM_1' | 'ITEM_2' | 'ITEM_3')[];
  combo: ComboState;
}

interface ServerEnemy {
  id: string;
  archetype: EnemyArchetype;
  name: string;
  isBoss: boolean;
  x: number;
  z: number;
  vx: number;
  vz: number;
  facing: number;
  radius: number;
  hp: number;
  maxHp: number;
  armor: number;
  baseArmor: number;
  armorShred: number;
  magicVulnTimer: number;
  toughness: number;
  maxToughness: number;
  shellBroken: boolean;
  shellBreakTimer: number;
  phase: 1 | 2;
  speed: number;
  damage: number;
  goldValue: number;
  xpValue: number;
  state: 'idle' | 'move' | 'windup' | 'attack' | 'dying';
  stateTimer: number;
  attackCooldown: number;
  targetX: number;
  targetZ: number;
  targetPlayerId: string | null;
  hitFlash: number;
  strafeDir: number;
  bossPatternIdx: number;
  slowTimer: number;
  tauntedBy: string | null;
  tauntTimer: number;
}

interface ServerProjectile {
  id: string;
  ownerId: string;
  fromEnemy: boolean;
  x: number;
  z: number;
  vx: number;
  vz: number;
  speed: number;
  radius: number;
  damage: number;
  crit: boolean;
  toughnessDmg: number;
  life: number;
  maxLife: number;
  color: string;
  kind: 'bolt' | 'orb' | 'blade' | 'beam' | 'gear' | 'meteor';
  pierceLeft: number;
  ricochetLeft: number;
  boomerang: boolean;
  returning: boolean;
  orbiting: boolean;
  orbitAngle: number;
  orbitRadius: number;
  homing: number;
  cluster: number;
  scorch: boolean;
  splitPassedMedia: Set<string>;
  hitIds: Set<string>;
}

interface ServerTelegraph {
  id: string;
  ownerId?: string;
  kind: NetTelegraphState['kind'];
  friendly: boolean;
  x: number;
  z: number;
  tx?: number;
  tz?: number;
  radius: number;
  elapsed: number;
  duration: number;
  color: string;
  damage?: number;
  healPerSec?: number;
  label?: string;
  tickTimer: number;
  detonated?: boolean;
}

let uidCounter = 1;
function nextUid(prefix: string): string {
  uidCounter += 1;
  return `${prefix}_${uidCounter}`;
}

export class GameRoom {
  public readonly code: string;
  public roomName: string;
  public broadcasting = true;
  public udpSyncPort?: number;
  public phase: GamePhase = 'lobby';
  public difficulty = 1;
  public stageIndex = 0; // 0..11
  public stageTimer = 0;
  public overtime = false;
  public starRating = 3;
  public teamGoldEarned = 0;
  public serverTick = 0;

  public players = new Map<string, ServerPlayer>();
  public enemies: ServerEnemy[] = [];
  public projectiles: ServerProjectile[] = [];
  public telegraphs: ServerTelegraph[] = [];
  public pendingEvents: NetDamageEvent[] = [];
  public lagHistory = new LagCompensationHistory(36);

  private eventIdSeq = 1;
  public waveQueue: { delay: number; archetype: EnemyArchetype; count: number }[] = [];
  private waveElapsed = 0;
  private spotlightActive = false;
  private spotlightX = 0;
  private spotlightZ = 0;
  private spotlightAngle = 0;
  private spotlightRadius = 5.2;
  private spotlightTick = 0;
  private roomCreatedAt = Date.now();

  constructor(
    code: string,
    opts?: { roomName?: string; broadcasting?: boolean; udpSyncPort?: number },
  ) {
    this.code = code;
    this.roomName = (opts?.roomName?.trim() || `Room ${code}`).slice(0, 28);
    this.broadcasting = opts?.broadcasting ?? true;
    this.udpSyncPort = opts?.udpSyncPort;
  }

  public get ageMs(): number {
    return Date.now() - this.roomCreatedAt;
  }

  public getSummary(hostUrl?: string): RoomSummary {
    const cfg = STAGE_CONFIGS[this.stageIndex] ?? STAGE_CONFIGS[0];
    let hostName = 'Open';
    for (const p of this.players.values()) {
      if (p.isHost) {
        hostName = p.name;
        break;
      }
    }
    return {
      code: this.code,
      roomName: this.roomName,
      hostName,
      hostUrl,
      source: 'local',
      broadcasting: this.broadcasting,
      udpSyncPort: this.udpSyncPort,
      playerCount: this.players.size,
      maxPlayers: 4,
      difficulty: this.difficulty,
      phase: this.phase,
      act: cfg.act,
      stage: cfg.stage,
    };
  }

  public addPlayer(
    id: string,
    name: string,
    preferredHero?: HeroId,
    preferredSigil?: AvatarSigil,
    preferredPresetId?: string,
  ): ServerPlayer | null {
    if (this.players.size >= 4) return null;
    const usedHeroes = new Set(Array.from(this.players.values()).map((p) => p.heroId));
    const order: HeroId[] = ['lyn', 'ares', 'viola', 'balk', 'crow', 'seraph'];
    const heroId =
      preferredHero && HEROES[preferredHero] && !usedHeroes.has(preferredHero)
        ? preferredHero
        : order.find((h) => !usedHeroes.has(h)) ?? 'lyn';

    const resolvedPresetId =
      preferredPresetId && BUILD_PRESET_BY_ID[preferredPresetId]?.heroId === heroId
        ? preferredPresetId
        : getPresetsForHero(heroId)[0]?.id ?? '';

    const sigilOrder: AvatarSigil[] = ['gear', 'prism', 'crescent', 'bastion'];
    const avatarSigil = preferredSigil ?? sigilOrder[this.players.size % sigilOrder.length];

    const isHost = this.players.size === 0;
    const spawnIdx = this.players.size;
    const angle = (spawnIdx / 4) * Math.PI * 2;
    const board = getHeroStarterBoard(heroId, resolvedPresetId);
    const shop = createInitialShopState();
    const startGold = ECONOMY_BALANCE_SHEET.startingGold;
    const stats = computeBuildStats(heroId, 1, board, [], [], startGold);

    const player: ServerPlayer = {
      id,
      name: name.trim().slice(0, 18) || `Agent ${spawnIdx + 1}`,
      heroId,
      buildPresetId: resolvedPresetId,
      avatarSigil,
      ready: isHost,
      readyNextStage: false,
      isHost,
      connected: true,
      lastProcessedSeq: 0,
      x: Math.cos(angle) * 3.0,
      z: Math.sin(angle) * 3.0,
      vx: 0,
      vz: 0,
      aimX: 0,
      aimZ: -6,
      aimAngle: -Math.PI / 2,
      moveX: 0,
      moveZ: 0,
      attacking: false,
      attackTimer: 0,
      attackCount: 0,
      hp: stats.maxHp,
      shield: stats.maxShield,
      mana: stats.maxMana,
      alive: true,
      respawnTimer: 0,
      invulnTimer: 0,
      dashTimer: 0,
      dashDirX: 0,
      dashDirZ: -1,
      steroidTimer: 0,
      tauntReflectTimer: 0,
      a36PhoenixUsed: false,
      revivesLeft: 2,
      curseStacks: 0,
      cooldowns: [0, 0, 0, 0, 0],
      itemCooldowns: [0, 0, 0, 0, 0, 0],
      gold: startGold,
      level: 1,
      xp: 0,
      souvenirs: [],
      doorPrizeChoices: [],
      board,
      shop,
      damageDealt: 0,
      kills: 0,
      attackFlash: 0,
      hurtFlash: 0,
      shieldRegenDelay: 0,
      skillQueue: [],
      combo: createInitialComboState(),
    };
    player.shop.offers = generateShopOffers({
      heroId,
      act: 1,
      board: player.board,
      shop: player.shop,
      souvenirs: player.souvenirs,
    });
    this.players.set(id, player);
    return player;
  }

  public removePlayer(id: string): void {
    const existing = this.players.get(id);
    if (!existing) return;
    this.players.delete(id);
    if (existing.isHost && this.players.size > 0) {
      const next = this.players.values().next().value;
      if (next) {
        next.isHost = true;
        next.ready = true;
      }
    }
  }

  public selectHero(playerId: string, heroId: HeroId, buildPresetId?: string): void {
    if (this.phase !== 'lobby') return;
    const p = this.players.get(playerId);
    if (!p || !HEROES[heroId]) return;
    p.heroId = heroId;
    const resolvedPreset =
      buildPresetId && BUILD_PRESET_BY_ID[buildPresetId]?.heroId === heroId
        ? buildPresetId
        : getPresetsForHero(heroId)[0]?.id ?? '';
    p.buildPresetId = resolvedPreset;
    p.board = getHeroStarterBoard(heroId, resolvedPreset);
    p.itemCooldowns = [0, 0, 0, 0, 0, 0];
    const stats = computeBuildStats(heroId, 1, p.board, [], [], p.gold);
    p.hp = stats.maxHp;
    p.mana = stats.maxMana;
    p.shield = stats.maxShield;
    p.shop.offers = generateShopOffers({
      heroId,
      act: 1,
      board: p.board,
      shop: p.shop,
      souvenirs: p.souvenirs,
    });
  }

  public selectBuildPreset(playerId: string, buildPresetId: string): void {
    if (this.phase !== 'lobby') return;
    const p = this.players.get(playerId);
    const preset = BUILD_PRESET_BY_ID[buildPresetId];
    if (!p || !preset || preset.heroId !== p.heroId) return;
    p.buildPresetId = preset.id;
    p.board = getHeroStarterBoard(p.heroId, preset.id);
    p.itemCooldowns = [0, 0, 0, 0, 0, 0];
    const stats = computeBuildStats(p.heroId, 1, p.board, [], [], p.gold);
    p.hp = stats.maxHp;
    p.mana = stats.maxMana;
    p.shield = stats.maxShield;
    p.shop.offers = generateShopOffers({
      heroId: p.heroId,
      act: 1,
      board: p.board,
      shop: p.shop,
      souvenirs: p.souvenirs,
    });
  }

  public selectAvatarSigil(playerId: string, sigil: AvatarSigil): void {
    if (this.phase !== 'lobby') return;
    const p = this.players.get(playerId);
    if (!p) return;
    const valid: AvatarSigil[] = ['gear', 'prism', 'crescent', 'bastion'];
    if (valid.includes(sigil)) {
      p.avatarSigil = sigil;
    }
  }

  public setRoomSettings(
    playerId: string,
    opts: { roomName?: string; broadcasting?: boolean },
  ): void {
    const p = this.players.get(playerId);
    if (!p?.isHost || this.phase !== 'lobby') return;
    if (typeof opts.roomName === 'string' && opts.roomName.trim()) {
      this.roomName = opts.roomName.trim().slice(0, 28);
    }
    if (typeof opts.broadcasting === 'boolean') {
      this.broadcasting = opts.broadcasting;
    }
  }

  public setDifficulty(playerId: string, diff: number): void {
    const p = this.players.get(playerId);
    if (!p?.isHost || this.phase !== 'lobby') return;
    this.difficulty = Math.max(1, Math.min(5, Math.round(diff)));
  }

  public toggleReady(playerId: string): void {
    const p = this.players.get(playerId);
    if (!p) return;
    if (this.phase === 'lobby') {
      p.ready = !p.ready;
    } else if (this.phase === 'intermission') {
      p.readyNextStage = !p.readyNextStage;
      const allReady = Array.from(this.players.values()).every(
        (pl) => pl.readyNextStage,
      );
      if (allReady && this.players.size > 0) {
        this.startNextStage();
      }
    }
  }

  public canStartRun(playerId: string): { ok: boolean; reason?: string } {
    const requester = this.players.get(playerId);
    if (this.players.size === 0) return { ok: false, reason: 'No players in room.' };
    if (!requester?.isHost && this.players.size > 1) {
      return { ok: false, reason: 'Only the match host can start.' };
    }
    if (this.phase === 'lobby' && this.players.size > 1) {
      const unready = Array.from(this.players.values()).filter(
        (pl) => !pl.isHost && !pl.ready,
      );
      if (unready.length > 0) {
        return {
          ok: false,
          reason: `Waiting for ${unready.map((u) => u.name).join(', ')} to ready up.`,
        };
      }
    }
    return { ok: true };
  }

  public startRun(playerId: string, skipDoorPrize = false): boolean {
    const check = this.canStartRun(playerId);
    if (!check.ok) return false;

    this.stageIndex = 0;
    this.teamGoldEarned = 0;
    this.enemies = [];
    this.projectiles = [];
    this.telegraphs = [];
    this.lagHistory.clear();
    this.spotlightActive = false;

    let idx = 0;
    for (const p of this.players.values()) {
      p.board = getHeroStarterBoard(p.heroId, p.buildPresetId);
      p.shop = createInitialShopState();
      p.gold = ECONOMY_BALANCE_SHEET.startingGold;
      p.level = 1;
      p.xp = 0;
      p.souvenirs = [];
      p.revivesLeft = 2;
      p.curseStacks = 0;
      p.damageDealt = 0;
      p.kills = 0;
      p.cooldowns = [0, 0, 0, 0, 0];
      p.itemCooldowns = [0, 0, 0, 0, 0, 0];
      p.readyNextStage = false;
      p.combo = createInitialComboState(0);
      const angle = (idx / Math.max(1, this.players.size)) * Math.PI * 2;
      p.x = Math.cos(angle) * 3.0;
      p.z = Math.sin(angle) * 3.0 + 4.5;
      idx++;

      const heroSouvs = SOUVENIRS.filter((s) => s.heroId === p.heroId).map((s) => s.id);
      const sharedSouvs = SOUVENIRS.filter((s) => s.heroId === 'shared').map((s) => s.id);
      const pickedShared = sharedSouvs[Math.floor(Math.random() * sharedSouvs.length)];
      p.doorPrizeChoices = [...heroSouvs.slice(0, 2), pickedShared];
      p.shop.offers = generateShopOffers({
        heroId: p.heroId,
        act: 1,
        board: p.board,
        shop: p.shop,
        souvenirs: p.souvenirs,
      });
      const stats = this.getPlayerStats(p);
      p.hp = stats.maxHp;
      p.mana = stats.maxMana;
      p.shield = stats.maxShield;
      p.alive = true;
    }

    if (skipDoorPrize) {
      for (const p of this.players.values()) {
        if (p.doorPrizeChoices[0]) {
          this.applySouvenir(p, p.doorPrizeChoices[0]);
        }
        p.doorPrizeChoices = [];
      }
      this.beginStageCombat(0);
    } else {
      this.phase = 'door_prize';
    }
    return true;
  }

  public pickDoorPrize(playerId: string, souvenirId: string): void {
    if (this.phase !== 'door_prize') return;
    const p = this.players.get(playerId);
    if (!p || !p.doorPrizeChoices.includes(souvenirId)) return;
    this.applySouvenir(p, souvenirId);
    p.doorPrizeChoices = [];

    const allPicked = Array.from(this.players.values()).every(
      (pl) => pl.doorPrizeChoices.length === 0,
    );
    if (allPicked) {
      this.beginStageCombat(0);
    }
  }

  private applySouvenir(p: ServerPlayer, souvenirId: string): void {
    if (p.souvenirs.includes(souvenirId)) return;
    p.souvenirs.push(souvenirId);
    if (souvenirId === 'S_SHR_1') {
      p.gold += 350;
    }
    if (souvenirId === 'S_SHR_4') {
      p.revivesLeft += 1;
    }
    const stats = this.getPlayerStats(p);
    p.hp = stats.maxHp;
    p.shield = stats.maxShield;
    p.mana = stats.maxMana;
  }

  public startNextStage(): void {
    const nextIdx = this.stageIndex + 1;
    if (nextIdx >= STAGE_CONFIGS.length) {
      this.enemies = [];
      this.projectiles = [];
      this.telegraphs = [];
      this.waveQueue = [];
      this.spotlightActive = false;
      this.phase = 'victory';
      return;
    }
    this.beginStageCombat(nextIdx);
  }

  public beginStageCombat(idx: number): void {
    this.stageIndex = idx;
    const cfg = STAGE_CONFIGS[idx];
    this.phase = 'combat';
    this.stageTimer = 0;
    this.overtime = false;
    this.starRating = 3;
    this.enemies = [];
    this.projectiles = [];
    this.telegraphs = [];
    this.waveElapsed = 0;
    this.spotlightActive = cfg.act === 3 && cfg.isBoss;
    this.spotlightAngle = 0;
    this.spotlightX = 0;
    this.spotlightZ = 0;

    let pIdx = 0;
    const count = Math.max(1, this.players.size);
    for (const p of this.players.values()) {
      p.readyNextStage = false;
      p.a36PhoenixUsed = false;
      p.combo = createInitialComboState(p.combo.bestCombo);
      const stats = this.getPlayerStats(p);
      // Between stages restore full HP/mana/shield (scaled by Clockwork Curse)
      const cursedMaxHp = Math.max(
        1,
        Math.round(stats.maxHp * Math.max(0.4, 1 - p.curseStacks * 0.2)),
      );
      p.alive = true;
      p.respawnTimer = 0;
      p.hp = cursedMaxHp;
      p.shield = stats.maxShield;
      p.mana = stats.maxMana;
      p.invulnTimer = 2.0; // Grace period so players survive first few seconds without input
      if (this.difficulty < 2) {
        p.cooldowns = [0, 0, 0, 0, 0];
        p.itemCooldowns = [0, 0, 0, 0, 0, 0];
      }
      const ang = (pIdx / count) * Math.PI * 2;
      p.x = Math.cos(ang) * 2.8;
      p.z = Math.sin(ang) * 2.8 + 7.0;
      pIdx++;
    }

    this.buildStageWaves(idx);
  }

  private buildStageWaves(idx: number): void {
    const cfg = STAGE_CONFIGS[idx];
    const pScale = 1 + (Math.max(1, this.players.size) - 1) * 0.45;
    this.waveQueue = [];

    if (cfg.isBoss) {
      const bossType: EnemyArchetype =
        cfg.act === 1
          ? 'boss_ironmaw'
          : cfg.act === 2
            ? 'boss_lich'
            : 'boss_koriokch';
      this.waveQueue.push({ delay: 0.3, archetype: bossType, count: 1 });
      this.waveQueue.push({
        delay: 0.9,
        archetype: cfg.act === 1 ? 'swarmer' : cfg.act === 2 ? 'splitter' : 'charger',
        count: Math.max(3, Math.round(3 * pScale)),
      });
      this.waveQueue.push({
        delay: 11.0,
        archetype: cfg.act === 2 ? 'splitter' : 'spitter',
        count: Math.max(4, Math.round(4 * pScale)),
      });
      this.waveQueue.push({
        delay: 22.0,
        archetype: cfg.act === 1 ? 'charger' : 'swarmer',
        count: Math.max(4, Math.round(5 * pScale)),
      });
      return;
    }

    const baseCount = Math.round((7 + cfg.act * 2 + cfg.stage * 1.5) * pScale);
    if (cfg.act === 1) {
      this.waveQueue.push({ delay: 0.3, archetype: 'swarmer', count: Math.max(6, Math.round(baseCount * 0.72)) });
      this.waveQueue.push({ delay: 0.85, archetype: 'spitter', count: Math.max(3, Math.round(baseCount * 0.34)) });
      this.waveQueue.push({ delay: 3.2, archetype: 'swarmer', count: Math.max(5, Math.round(baseCount * 0.6)) });
      this.waveQueue.push({ delay: 5.8, archetype: 'charger', count: Math.max(2, cfg.stage) });
      this.waveQueue.push({ delay: 8.8, archetype: 'spitter', count: Math.max(3, Math.round(baseCount * 0.38)) });
      this.waveQueue.push({ delay: 11.8, archetype: 'swarmer', count: Math.max(6, Math.round(baseCount * 0.72)) });
    } else if (cfg.act === 2) {
      this.waveQueue.push({ delay: 0.3, archetype: 'splitter', count: Math.max(4, Math.round(baseCount * 0.42)) });
      this.waveQueue.push({ delay: 0.9, archetype: 'spitter', count: Math.max(4, Math.round(baseCount * 0.42)) });
      this.waveQueue.push({ delay: 3.6, archetype: 'swarmer', count: Math.max(6, Math.round(baseCount * 0.6)) });
      this.waveQueue.push({ delay: 6.4, archetype: 'charger', count: Math.max(3, Math.round(2 + cfg.stage * 0.8)) });
      this.waveQueue.push({ delay: 9.4, archetype: 'splitter', count: Math.max(4, Math.round(baseCount * 0.4)) });
      this.waveQueue.push({ delay: 12.4, archetype: 'spitter', count: Math.max(4, Math.round(baseCount * 0.44)) });
    } else {
      this.waveQueue.push({ delay: 0.3, archetype: 'charger', count: Math.max(4, Math.round(3 * pScale)) });
      this.waveQueue.push({ delay: 0.8, archetype: 'spitter', count: Math.max(5, Math.round(baseCount * 0.45)) });
      this.waveQueue.push({ delay: 3.4, archetype: 'splitter', count: Math.max(5, Math.round(baseCount * 0.45)) });
      this.waveQueue.push({ delay: 6.2, archetype: 'swarmer', count: Math.max(8, Math.round(baseCount * 0.75)) });
      this.waveQueue.push({ delay: 9.2, archetype: 'charger', count: Math.max(4, Math.round(3.5 * pScale)) });
      this.waveQueue.push({ delay: 12.0, archetype: 'spitter', count: Math.max(5, Math.round(baseCount * 0.48)) });
    }
  }

  private spawnEnemy(archetype: EnemyArchetype, customPos?: { x: number; z: number }): void {
    const cfg = STAGE_CONFIGS[this.stageIndex] ?? STAGE_CONFIGS[0];
    const diffMult = 1 + (this.difficulty - 1) * 0.32;
    const actMult = 1 + (cfg.act - 1) * 0.7 + (cfg.stage - 1) * 0.16;
    const partyMult = 1 + (Math.max(1, this.players.size) - 1) * 0.55;
    const hpScale = diffMult * actMult * partyMult;
    const dmgScale = diffMult * (1 + (cfg.act - 1) * 0.35);

    const ang = Math.random() * Math.PI * 2;
    const dist = archetype.startsWith('boss_') ? 0.5 : 10.5 + Math.random() * 4.5;
    const x = customPos ? customPos.x : archetype.startsWith('boss_') ? 0 : Math.cos(ang) * dist;
    const z = customPos ? customPos.z : archetype.startsWith('boss_') ? -7.0 : Math.sin(ang) * dist - 1.5;

    const templates: Record<
      EnemyArchetype,
      { name: string; hp: number; armor: number; toughness: number; speed: number; dmg: number; radius: number; gold: number; xp: number; isBoss: boolean }
    > = {
      swarmer: { name: 'Clockwork Hound', hp: 185, armor: 4, toughness: 0, speed: 5.35, dmg: 42, radius: 0.72, gold: 32, xp: 20, isBoss: false },
      spitter: { name: 'Arcane Obelisk', hp: 160, armor: 3, toughness: 0, speed: 3.45, dmg: 48, radius: 0.8, gold: 42, xp: 24, isBoss: false },
      charger: { name: 'Circus Iron Lion', hp: 365, armor: 12, toughness: 150, speed: 4.55, dmg: 84, radius: 1.08, gold: 72, xp: 38, isBoss: false },
      splitter: { name: 'Fission Jelly', hp: 285, armor: 6, toughness: 0, speed: 3.65, dmg: 56, radius: 0.95, gold: 60, xp: 32, isBoss: false },
      mini_splitter: { name: 'Fission Spark', hp: 95, armor: 2, toughness: 0, speed: 5.5, dmg: 34, radius: 0.55, gold: 18, xp: 12, isBoss: false },
      boss_ironmaw: { name: 'Iron Maw Titan', hp: 8200, armor: 28, toughness: 1600, speed: 4.1, dmg: 125, radius: 2.45, gold: 520, xp: 260, isBoss: true },
      boss_lich: { name: 'Abyssal Lich', hp: 15500, armor: 24, toughness: 2400, speed: 4.2, dmg: 150, radius: 2.3, gold: 750, xp: 360, isBoss: true },
      boss_koriokch: { name: 'Koriokch, Puppet Sovereign', hp: 28000, armor: 68, toughness: 3600, speed: 4.4, dmg: 175, radius: 2.85, gold: 1400, xp: 600, isBoss: true },
    };

    const t = templates[archetype];
    const maxHp = Math.round(t.hp * hpScale);
    const maxTough = Math.round(t.toughness * (1 + (this.players.size - 1) * 0.35));

    if (t.isBoss) {
      this.pushEvent(x, z, 0, true, false, `⚠ ${t.name.toUpperCase()}`, '#ef4444');
    }

    this.enemies.push({
      id: nextUid('en'),
      archetype,
      name: t.name,
      isBoss: t.isBoss,
      x,
      z,
      vx: 0,
      vz: 0,
      facing: 0,
      radius: t.radius,
      hp: maxHp,
      maxHp,
      armor: t.armor,
      baseArmor: t.armor,
      armorShred: 0,
      magicVulnTimer: 0,
      toughness: maxTough,
      maxToughness: maxTough,
      shellBroken: false,
      shellBreakTimer: 0,
      phase: 1,
      speed: t.speed,
      damage: Math.round(t.dmg * dmgScale),
      goldValue: t.gold,
      xpValue: t.xp,
      state: 'move',
      stateTimer: 0,
      attackCooldown: t.isBoss ? 1.0 : 0.8 + Math.random() * 0.85,
      targetX: 0,
      targetZ: 0,
      targetPlayerId: null,
      hitFlash: 0,
      strafeDir: Math.random() > 0.5 ? 1 : -1,
      bossPatternIdx: 0,
      slowTimer: 0,
      tauntedBy: null,
      tauntTimer: 0,
    });
  }

  public getPlayerStats(p: ServerPlayer) {
    return computeBuildStats(
      p.heroId,
      p.level,
      p.board,
      p.souvenirs,
      p.shop.absorbedPassives,
      p.gold,
    );
  }

  public applyInput(playerId: string, rawInput: PlayerInputPacket): void {
    const p = this.players.get(playerId);
    if (!p) return;
    const input = sanitizeInputPacket(rawInput);

    // Reject stale / out-of-order UDP input packets
    if (input.seq > 0 && !isNewerSequence(input.seq, p.lastProcessedSeq)) {
      return;
    }
    if (input.seq > 0) {
      p.lastProcessedSeq = input.seq;
    }
    if (input.clientServerTime !== undefined) {
      p.lastClientServerTime = input.clientServerTime;
    }

    p.moveX = input.moveX;
    p.moveZ = input.moveZ;
    p.aimX = input.aimX;
    p.aimZ = input.aimZ;
    if (Math.hypot(p.aimX - p.x, p.aimZ - p.z) > 0.15) {
      p.aimAngle = Math.atan2(p.aimZ - p.z, p.aimX - p.x);
    }
    p.attacking = input.attacking;
    if (input.skill && p.skillQueue.length < 4) {
      p.skillQueue.push(input.skill);
    }
  }

  // ============================================================================
  // SHOP & CIRCUIT BOARD ACTIONS (Server-Authoritative)
  // ============================================================================

  public buyShopOffer(playerId: string, offerId: string): { ok: boolean; msg?: string } {
    const p = this.players.get(playerId);
    if (!p) return { ok: false, msg: 'Player not found' };
    const idx = p.shop.offers.findIndex((o) => o.offerId === offerId);
    if (idx === -1) return { ok: false, msg: 'Offer no longer available' };
    const offer = p.shop.offers[idx];
    if (p.gold < offer.cost) return { ok: false, msg: 'Not enough gold' };

    if (offer.kind === 'equipment') {
      const def = EQUIPMENT_BY_ID[offer.defId];
      if (!def) return { ok: false, msg: 'Invalid equipment' };
      const ownedDefIds = p.board
        .filter((i): i is EquippedItem => i !== null)
        .map((i) => i.defId);
      const { consumes } = getUpgradeCostForRecipe(def.id, ownedDefIds);

      // Find target grid index (reuse first consumed component's slot, or first empty slot)
      let targetSlot = -1;
      const salvagedChips: SocketedChip[] = [];

      if (consumes.length > 0) {
        const toConsume = [...consumes];
        for (let g = 0; g < 6; g++) {
          const item = p.board[g];
          if (!item) continue;
          const cIdx = toConsume.indexOf(item.defId);
          if (cIdx !== -1) {
            toConsume.splice(cIdx, 1);
            if (targetSlot === -1) targetSlot = g;
            for (const s of item.sockets) {
              if (s) salvagedChips.push(s);
            }
            p.board[g] = null;
          }
        }
      }
      if (targetSlot === -1) {
        targetSlot = p.board.findIndex((x) => x === null);
      }
      if (targetSlot === -1) {
        return { ok: false, msg: 'Board full (6/6). Sell or combine an item first.' };
      }

      p.gold -= offer.cost;
      const newEquip = createEquippedItem(def.id, targetSlot, nextUid('eq'));
      // Re-socket salvaged chips into new item or overflow to bench
      for (const chip of salvagedChips) {
        const freeSocket = newEquip.sockets.findIndex((s) => s === null);
        if (freeSocket !== -1) {
          newEquip.sockets[freeSocket] = chip;
        } else {
          p.shop.chipBench.push(chip);
        }
      }
      p.board[targetSlot] = newEquip;
      p.shop.offers.splice(idx, 1);
      this.syncPlayerVitalsAfterBuildChange(p);
      return { ok: true };
    } else {
      const chipDef = CHIP_BY_ID[offer.defId];
      if (!chipDef) return { ok: false, msg: 'Invalid chip' };
      p.gold -= offer.cost;
      p.shop.offers.splice(idx, 1);

      if (chipDef.isTool) {
        p.shop.toolInventory.push(chipDef.id);
        return { ok: true };
      }

      // Auto-merge 2-into-1 if player already owns this chip (and not Overclock)
      if (!chipDef.isOverclock) {
        for (const item of p.board) {
          if (!item) continue;
          for (const s of item.sockets) {
            if (s && s.chipId === chipDef.id && s.level < 4) {
              s.level += 1;
              this.syncPlayerVitalsAfterBuildChange(p);
              return { ok: true };
            }
          }
        }
        const benchMatch = p.shop.chipBench.find(
          (b) => b.chipId === chipDef.id && b.level < 4,
        );
        if (benchMatch) {
          benchMatch.level += 1;
          return { ok: true };
        }
      }

      // Auto-socket into first empty socket on board if possible, else chipBench
      const newChip: SocketedChip = {
        uid: nextUid('ch'),
        chipId: chipDef.id,
        level: 1,
      };
      let placed = false;
      for (const item of p.board) {
        if (!item) continue;
        const emptyS = item.sockets.findIndex((s) => s === null);
        if (emptyS !== -1) {
          item.sockets[emptyS] = newChip;
          placed = true;
          break;
        }
      }
      if (!placed) {
        p.shop.chipBench.push(newChip);
      }
      this.syncPlayerVitalsAfterBuildChange(p);
      return { ok: true };
    }
  }

  public rerollShop(playerId: string): { ok: boolean; msg?: string } {
    const p = this.players.get(playerId);
    if (!p) return { ok: false };
    // Check A67 Miser Idol
    for (const item of p.board) {
      if (item?.sockets.some((s) => s?.chipId === 'A67')) {
        return { ok: false, msg: 'Reroll locked by Miser Golden Idol (A67)' };
      }
    }
    if (p.shop.freeRerolls > 0) {
      p.shop.freeRerolls -= 1;
    } else {
      if (p.gold < p.shop.rerollCost) return { ok: false, msg: 'Not enough gold' };
      p.gold -= p.shop.rerollCost;
      p.shop.rerollCost = Math.min(
        ECONOMY_BALANCE_SHEET.maxRerollCost,
        p.shop.rerollCost + ECONOMY_BALANCE_SHEET.rerollIncrement,
      );
    }
    const cfg = STAGE_CONFIGS[this.stageIndex] ?? STAGE_CONFIGS[0];
    p.shop.offers = generateShopOffers({
      heroId: p.heroId,
      act: cfg.act,
      board: p.board,
      shop: p.shop,
      souvenirs: p.souvenirs,
    });
    return { ok: true };
  }

  public togglePinOffer(playerId: string, offerId: string): void {
    const p = this.players.get(playerId);
    if (!p) return;
    const offer = p.shop.offers.find((o) => o.offerId === offerId);
    if (offer) offer.pinned = !offer.pinned;
  }

  public banEquipmentOffer(playerId: string, offerId: string): { ok: boolean; msg?: string } {
    const p = this.players.get(playerId);
    if (!p) return { ok: false };
    if (p.shop.bansRemaining <= 0) return { ok: false, msg: 'No Ban slots left' };
    const idx = p.shop.offers.findIndex(
      (o) => o.offerId === offerId && o.kind === 'equipment',
    );
    if (idx === -1) return { ok: false };
    const [offer] = p.shop.offers.splice(idx, 1);
    p.shop.bannedIds.push(offer.defId);
    p.shop.bansRemaining -= 1;
    return { ok: true };
  }

  public swapBoardSlots(playerId: string, fromGrid: number, toGrid: number): void {
    const p = this.players.get(playerId);
    if (!p || fromGrid < 0 || fromGrid > 5 || toGrid < 0 || toGrid > 5) return;
    const tmp = p.board[fromGrid];
    p.board[fromGrid] = p.board[toGrid];
    p.board[toGrid] = tmp;
    const tmpCd = p.itemCooldowns[fromGrid];
    p.itemCooldowns[fromGrid] = p.itemCooldowns[toGrid];
    p.itemCooldowns[toGrid] = tmpCd;
    if (p.board[fromGrid]) p.board[fromGrid]!.gridIndex = fromGrid;
    if (p.board[toGrid]) p.board[toGrid]!.gridIndex = toGrid;
    this.syncPlayerVitalsAfterBuildChange(p);
  }

  public sellEquipment(playerId: string, gridIndex: number): void {
    const p = this.players.get(playerId);
    if (!p || gridIndex < 0 || gridIndex > 5) return;
    const item = p.board[gridIndex];
    if (!item) return;
    const def = EQUIPMENT_BY_ID[item.defId];
    for (const s of item.sockets) {
      if (s) p.shop.chipBench.push(s);
    }
    p.board[gridIndex] = null;
    p.itemCooldowns[gridIndex] = 0;
    p.gold += Math.round((def?.cost ?? 200) * ECONOMY_BALANCE_SHEET.sellRefundRate);
    this.syncPlayerVitalsAfterBuildChange(p);
  }

  public socketChip(
    playerId: string,
    chipUid: string,
    targetGrid: number,
    targetSocket: number,
  ): void {
    const p = this.players.get(playerId);
    if (!p || targetGrid < 0 || targetGrid > 5) return;
    const targetItem = p.board[targetGrid];
    if (!targetItem || targetSocket < 0 || targetSocket >= targetItem.sockets.length) return;

    // Locate chip (either in bench or in another socket)
    let foundChip: SocketedChip | null = null;
    let sourceLocation: { type: 'bench'; idx: number } | { type: 'board'; g: number; s: number } | null = null;

    const bIdx = p.shop.chipBench.findIndex((c) => c.uid === chipUid);
    if (bIdx !== -1) {
      foundChip = p.shop.chipBench[bIdx];
      sourceLocation = { type: 'bench', idx: bIdx };
    } else {
      for (let g = 0; g < 6; g++) {
        const it = p.board[g];
        if (!it) continue;
        const sIdx = it.sockets.findIndex((s) => s?.uid === chipUid);
        if (sIdx !== -1) {
          foundChip = it.sockets[sIdx];
          sourceLocation = { type: 'board', g, s: sIdx };
          break;
        }
      }
    }
    if (!foundChip || !sourceLocation) return;

    const existing = targetItem.sockets[targetSocket];
    if (sourceLocation.type === 'bench') {
      p.shop.chipBench.splice(sourceLocation.idx, 1);
      if (existing) p.shop.chipBench.push(existing);
    } else {
      p.board[sourceLocation.g]!.sockets[sourceLocation.s] = existing;
    }
    targetItem.sockets[targetSocket] = foundChip;
    this.syncPlayerVitalsAfterBuildChange(p);
  }

  public unsocketChip(playerId: string, gridIndex: number, socketIndex: number): void {
    const p = this.players.get(playerId);
    if (!p) return;
    const item = p.board[gridIndex];
    if (!item) return;
    const chip = item.sockets[socketIndex];
    if (!chip) return;
    item.sockets[socketIndex] = null;
    p.shop.chipBench.push(chip);
    this.syncPlayerVitalsAfterBuildChange(p);
  }

  public useCraftTool(
    playerId: string,
    toolId: string,
    gridIndex: number,
    socketIndex?: number,
  ): { ok: boolean; msg?: string } {
    const p = this.players.get(playerId);
    if (!p) return { ok: false };
    const tIdx = p.shop.toolInventory.indexOf(toolId);
    if (tIdx === -1) return { ok: false, msg: 'Tool not owned' };
    const item = p.board[gridIndex];
    if (!item) return { ok: false, msg: 'Select an equipped item' };
    const def = EQUIPMENT_BY_ID[item.defId];

    if (toolId === 'A48') {
      // Rotate conduit 90 deg
      item.conduitRotation = (item.conduitRotation + 1) % 4;
      p.shop.toolInventory.splice(tIdx, 1);
    } else if (toolId === 'A47') {
      if (item.sockets.length >= 6) return { ok: false, msg: 'Already at max 6 sockets' };
      item.extraSockets += 1;
      item.sockets.push(null);
      p.shop.toolInventory.splice(tIdx, 1);
    } else if (toolId === 'A50') {
      if (!def || def.tier !== 1) return { ok: false, msg: 'Alchemical Flux requires a T1 item' };
      for (const s of item.sockets) {
        if (s) p.shop.chipBench.push(s);
      }
      p.shop.absorbedPassives.push(item.defId);
      p.board[gridIndex] = null;
      p.shop.toolInventory.splice(tIdx, 1);
    } else if (toolId === 'A45') {
      if (item.clonedUsed) return { ok: false, msg: 'Already cloned once on this item' };
      const sIdx = socketIndex ?? 0;
      const chip = item.sockets[sIdx];
      const emptyIdx = item.sockets.findIndex((s) => s === null);
      if (!chip || emptyIdx === -1) return { ok: false, msg: 'Need a chip and an empty socket on this item' };
      item.sockets[emptyIdx] = {
        uid: nextUid('ch'),
        chipId: chip.chipId,
        level: chip.level,
      };
      item.clonedUsed = true;
      p.shop.toolInventory.splice(tIdx, 1);
    } else if (toolId === 'A46') {
      const sIdx = socketIndex ?? 0;
      const chip = item.sockets[sIdx];
      if (!chip || chip.level < 4) return { ok: false, msg: 'Requires a Lv.4 chip' };
      chip.level = 5;
      p.shop.toolInventory.splice(tIdx, 1);
    } else if (toolId === 'A49') {
      const sIdx = socketIndex ?? 0;
      const chip = item.sockets[sIdx];
      if (!chip) return { ok: false, msg: 'Select a socketed chip' };
      const pool = CHIP_CATALOG.filter((c) => !c.isTool && !c.isOverclock && c.id !== chip.chipId);
      const next = pool[Math.floor(Math.random() * pool.length)];
      if (next) {
        chip.chipId = next.id;
        chip.level = Math.min(5, chip.level + 1);
      }
      p.shop.toolInventory.splice(tIdx, 1);
    } else {
      return { ok: false };
    }

    this.syncPlayerVitalsAfterBuildChange(p);
    return { ok: true };
  }

  public buyRevive(playerId: string): { ok: boolean; msg?: string } {
    const p = this.players.get(playerId);
    if (!p) return { ok: false };
    const cost =
      ECONOMY_BALANCE_SHEET.reviveBaseCost +
      (this.difficulty - 1) * ECONOMY_BALANCE_SHEET.reviveDifficultyStep;
    if (p.gold < cost) return { ok: false, msg: 'Not enough gold' };
    p.gold -= cost;
    p.revivesLeft += 1;
    return { ok: true };
  }

  private syncPlayerVitalsAfterBuildChange(p: ServerPlayer): void {
    const stats = this.getPlayerStats(p);
    p.hp = Math.min(p.hp, stats.maxHp);
    if (this.phase === 'intermission' || this.phase === 'lobby') {
      p.hp = stats.maxHp;
      p.shield = stats.maxShield;
      p.mana = stats.maxMana;
    } else {
      p.shield = Math.min(p.shield, stats.maxShield + Math.round(stats.maxHp * 0.5));
      p.mana = Math.min(p.mana, stats.maxMana);
    }
  }

  // ============================================================================
  // 30 HZ AUTHORITATIVE SIMULATION STEP
  // ============================================================================

  public step(dt = TICK_DT): void {
    this.serverTick += 1;
    if (this.phase !== 'combat') return;

    const cfg = STAGE_CONFIGS[this.stageIndex] ?? STAGE_CONFIGS[0];
    this.stageTimer += dt;
    this.waveElapsed += dt;

    // Overtime check
    if (!this.overtime && this.stageTimer >= cfg.timeLimit) {
      this.overtime = true;
      this.starRating = 1;
    } else if (!this.overtime) {
      if (this.stageTimer > cfg.timeLimit * 0.72) this.starRating = 2;
      else this.starRating = 3;
    }

    // Dynamic wave acceleration: never leave the arena empty while waves remain
    const liveBeforeWave = this.enemies.filter((e) => e.state !== 'dying').length;
    if (
      !cfg.isBoss &&
      liveBeforeWave <= 3 &&
      this.waveQueue.length > 0 &&
      this.waveQueue[0].delay - this.waveElapsed > 0.6
    ) {
      this.waveElapsed = this.waveQueue[0].delay - 0.35;
    }

    // Spawn queued waves
    while (this.waveQueue.length > 0 && this.waveElapsed >= this.waveQueue[0].delay) {
      const wave = this.waveQueue.shift()!;
      for (let i = 0; i < wave.count; i++) {
        this.spawnEnemy(wave.archetype);
      }
    }

    // Final Boss Spotlight Phase
    if (this.spotlightActive) {
      this.spotlightAngle += dt * 0.52;
      this.spotlightX = Math.cos(this.spotlightAngle) * 7.2;
      this.spotlightZ = Math.sin(this.spotlightAngle * 1.3) * 5.8;
      this.spotlightTick += dt;
      if (this.spotlightTick >= 1.0) {
        this.spotlightTick = 0;
        for (const p of this.players.values()) {
          if (!p.alive || p.invulnTimer > 0) continue;
          const dist = Math.hypot(p.x - this.spotlightX, p.z - this.spotlightZ);
          if (dist > this.spotlightRadius) {
            this.damagePlayer(p, 55 + this.difficulty * 15, true);
          }
        }
      }
    }

    this.stepPlayers(dt);
    this.stepEnemies(dt);
    this.stepProjectiles(dt);
    this.stepTelegraphs(dt);
    this.lagHistory.record(this.serverTick, Date.now(), this.enemies);

    // Check Stage Clear
    const liveEnemies = this.enemies.filter((e) => e.state !== 'dying').length;
    if (liveEnemies === 0 && this.waveQueue.length === 0) {
      this.handleStageClear();
      return;
    }

    // Check Defeat (all players dead & no revives left & no respawning)
    const anyAliveOrRespawning = Array.from(this.players.values()).some(
      (p) => p.alive || p.respawnTimer > 0,
    );
    if (!anyAliveOrRespawning && this.players.size > 0) {
      this.projectiles = [];
      this.telegraphs = [];
      this.waveQueue = [];
      this.spotlightActive = false;
      this.phase = 'defeat';
    }
  }

  private stepPlayers(dt: number): void {
    for (const p of this.players.values()) {
      const stats = this.getPlayerStats(p);
      p.attackFlash = Math.max(0, p.attackFlash - dt);
      p.hurtFlash = Math.max(0, p.hurtFlash - dt);
      p.invulnTimer = Math.max(0, p.invulnTimer - dt);
      p.steroidTimer = Math.max(0, p.steroidTimer - dt);
      p.tauntReflectTimer = Math.max(0, p.tauntReflectTimer - dt);
      p.combo = stepComboTimer(p.combo, dt);

      for (let i = 0; i < 5; i++) {
        p.cooldowns[i] = Math.max(0, p.cooldowns[i] - dt);
      }
      for (let i = 0; i < 6; i++) {
        p.itemCooldowns[i] = Math.max(0, (p.itemCooldowns[i] ?? 0) - dt);
      }

      if (!p.alive) {
        if (p.respawnTimer > 0) {
          p.respawnTimer -= dt;
          if (p.respawnTimer <= 0) {
            p.alive = true;
            const cursedMax = Math.max(
              1,
              Math.round(stats.maxHp * Math.max(0.4, 1 - p.curseStacks * 0.2)),
            );
            p.hp = cursedMax;
            p.shield = stats.maxShield;
            p.mana = stats.maxMana;
            p.invulnTimer = 2.5;
          }
        }
        continue;
      }

      // Passive HP/Mana/Shield regen
      const maxHpCursed = Math.max(
        1,
        Math.round(stats.maxHp * Math.max(0.4, 1 - p.curseStacks * 0.2)),
      );
      if (p.hp < maxHpCursed && !stats.antimatterHeart) {
        p.hp = Math.min(maxHpCursed, p.hp + stats.hpRegen * dt);
      }
      if (!stats.bloodReactor) {
        p.mana = Math.min(stats.maxMana, p.mana + stats.manaRegen * dt);
      }
      if (stats.glassGod) {
        p.shieldRegenDelay = Math.max(0, p.shieldRegenDelay - dt);
        if (p.shieldRegenDelay <= 0 && p.shield < stats.maxShield) {
          p.shield = Math.min(stats.maxShield, p.shield + stats.maxShield * 0.65 * dt);
        }
      }

      // Deterministic Movement / Dash shared with ClientPredictor
      const speed = stats.moveSpeed * (p.steroidTimer > 0 ? 1.15 : 1);
      const nextKin = stepPlayerKinematics(
        {
          x: p.x,
          z: p.z,
          vx: p.vx,
          vz: p.vz,
          dashTimer: p.dashTimer,
          dashDirX: p.dashDirX,
          dashDirZ: p.dashDirZ,
        },
        p.moveX,
        p.moveZ,
        speed,
        dt,
      );
      p.x = nextKin.x;
      p.z = nextKin.z;
      p.vx = nextKin.vx;
      p.vz = nextKin.vz;
      p.dashTimer = nextKin.dashTimer;

      // Process queued skills
      while (p.skillQueue.length > 0) {
        const sk = p.skillQueue.shift()!;
        this.castPlayerSkill(p, sk);
      }

      // Basic Attack (boosted by real-time melee/ranged combo attack speed buff)
      p.attackTimer = Math.max(0, p.attackTimer - dt);
      if (p.attacking && p.attackTimer <= 0) {
        const comboSpdMult = 1 + p.combo.attackSpeedBonus / 100;
        const atkSpd = stats.attackSpeed * comboSpdMult * (p.steroidTimer > 0 ? 1.45 : 1);
        p.attackTimer = 1 / Math.max(0.4, atkSpd);
        this.performBasicAttack(p);
      }
    }
  }

  private performBasicAttack(p: ServerPlayer): void {
    const stats = this.getPlayerStats(p);
    const hero = HEROES[p.heroId];
    p.attackFlash = 0.14;
    p.attackCount += 1;

    const critRoll =
      !stats.noCritBlunt &&
      Math.random() * 100 < stats.critChance + (p.steroidTimer > 0 ? 20 : 0);
    const dmg = Math.round(
      stats.attackDamage * (critRoll ? stats.critDamage / 100 : 1),
    );
    const lagResolved = this.lagHistory.resolveLagCompensatedAimAngle(
      p.x,
      p.z,
      p.aimAngle,
      p.heroId === 'balk' ? 6 : 22,
      this.enemies,
      Date.now(),
      p.lastClientServerTime,
    );
    const baseAngle = lagResolved.angle;
    const totalShots = 1 + Math.min(8, stats.extraProjectiles);

    // Check E09 Deicide Railgun every 4th shot
    const hasRailgun = p.board.some((it) => it?.defId === 'E09');
    if (hasRailgun && p.attackCount % 4 === 0) {
      this.spawnProjectile({
        ownerId: p.id,
        fromEnemy: false,
        x: p.x,
        z: p.z,
        angle: baseAngle,
        speed: 36,
        radius: 1.0,
        damage: Math.round(dmg * 3.5),
        crit: true,
        toughnessDmg: 160 * (stats.toughnessMult / 100),
        life: 0.75,
        color: '#fbbf24',
        kind: 'beam',
        pierceLeft: 99,
        ricochetLeft: 0,
        stats,
      });
    }

    const isMeleeHero = p.heroId === 'balk' || p.heroId === 'ares';
    const hasSwordwave = p.board.some((it) => it?.sockets.some((s) => s?.chipId === 'A12'));
    const spreadStep = stats.focusLaser ? 0.02 : 0.16;
    for (let i = 0; i < totalShots; i++) {
      const offset = (i - (totalShots - 1) / 2) * spreadStep;
      this.spawnProjectile({
        ownerId: p.id,
        fromEnemy: false,
        x: p.x + Math.cos(baseAngle) * 0.6,
        z: p.z + Math.sin(baseAngle) * 0.6,
        angle: baseAngle + offset,
        speed: isMeleeHero ? (hasSwordwave ? 20 : 15) : 23,
        radius: isMeleeHero ? 1.2 : 0.44 * stats.aoeScale,
        damage: i === 0 ? dmg : Math.round(dmg * 0.65),
        crit: critRoll,
        toughnessDmg: (p.heroId === 'ares' ? 30 : 22) * (stats.toughnessMult / 100),
        life: isMeleeHero ? (hasSwordwave ? 0.62 : 0.27) : 0.85,
        color: hero.accentHex,
        kind:
          p.heroId === 'crow' || p.heroId === 'ares'
            ? 'blade'
            : p.heroId === 'viola'
              ? 'orb'
              : 'bolt',
        pierceLeft: stats.pierceCount + (isMeleeHero ? 6 : p.heroId === 'seraph' ? 1 : 0),
        ricochetLeft: stats.ricochetBounces,
        stats,
      });
    }

    if (stats.mirrorRear) {
      this.spawnProjectile({
        ownerId: p.id,
        fromEnemy: false,
        x: p.x,
        z: p.z,
        angle: baseAngle + Math.PI,
        speed: 22,
        radius: 0.4,
        damage: Math.round(dmg * 0.65),
        crit: critRoll,
        toughnessDmg: 15,
        life: 0.7,
        color: hero.accentHex,
        kind: 'bolt',
        pierceLeft: stats.pierceCount,
        ricochetLeft: 0,
        stats,
      });
    }

    // Cast on Crit (A21)
    if (critRoll && stats.castOnCritChance > 0 && Math.random() * 100 < stats.castOnCritChance) {
      this.castPlayerSkill(p, 'Q', true);
    }
  }

  private castPlayerSkill(
    p: ServerPlayer,
    skillKey: 'Q' | 'W' | 'E' | 'R' | 'DASH' | 'ACTIVE' | 'ITEM_1' | 'ITEM_2' | 'ITEM_3',
    freeProc = false,
  ): void {
    const stats = this.getPlayerStats(p);
    const hero = HEROES[p.heroId];
    const cdrFactor = 1 - stats.cdr / 100;

    if (skillKey === 'DASH') {
      if (p.cooldowns[4] > 0) return;
      p.cooldowns[4] = Math.max(1.1, 3.2 * cdrFactor);
      const mag = Math.hypot(p.moveX, p.moveZ);
      p.dashDirX = mag > 0.1 ? p.moveX / mag : Math.cos(p.aimAngle);
      p.dashDirZ = mag > 0.1 ? p.moveZ / mag : Math.sin(p.aimAngle);
      p.dashTimer = 0.22;
      p.invulnTimer = Math.max(p.invulnTimer, 0.35);
      if (stats.dodgeCounterCast) {
        this.castPlayerSkill(p, 'Q', true);
      }
      return;
    }

    if (
      skillKey === 'ACTIVE' ||
      skillKey === 'ITEM_1' ||
      skillKey === 'ITEM_2' ||
      skillKey === 'ITEM_3'
    ) {
      const activeIndex =
        skillKey === 'ITEM_2' ? 1 : skillKey === 'ITEM_3' ? 2 : 0;
      this.castActiveGearSkill(p, activeIndex);
      return;
    }

    // A73 Single-Key Pianist disables W and E
    if (stats.singleKeyPianist && (skillKey === 'W' || skillKey === 'E')) {
      return;
    }

    const idx = skillKey === 'Q' ? 0 : skillKey === 'W' ? 1 : skillKey === 'E' ? 2 : 3;
    const skillDef = hero.skills[idx];
    if (!freeProc && p.cooldowns[idx] > 0) return;

    const manaCost = freeProc
      ? 0
      : Math.round(skillDef.manaCost * (stats.singleKeyPianist && skillKey === 'Q' ? 0.5 : 1));
    if (!freeProc) {
      if (stats.bloodReactor) {
        p.hp = Math.max(1, p.hp - p.hp * 0.06);
      } else {
        if (p.mana < manaCost) return;
        p.mana -= manaCost;
      }
      let cd = skillDef.cooldown * cdrFactor;
      if (stats.singleKeyPianist && skillKey === 'Q') cd *= 0.35;
      if (p.souvenirs.includes('S_CRO_1') && skillKey === 'Q') cd *= 0.75;
      p.cooldowns[idx] = Math.max(0.35, cd);
    }

    const spellMult =
      (1 + stats.spellAmp / 100) *
      (stats.singleKeyPianist && skillKey === 'Q' ? 2.5 : 1);
    const baseDmg = Math.round(stats.attackDamage * 1.9 * spellMult);
    const ang = p.aimAngle;

    // A79 High-Voltage Step drops lightning on player's position
    if (stats.highVoltageStep) {
      this.telegraphs.push({
        id: nextUid('tel'),
        ownerId: p.id,
        kind: 'circle',
        friendly: true,
        x: p.x,
        z: p.z,
        radius: 3.0 * stats.aoeScale,
        elapsed: 0,
        duration: 0.65,
        color: '#38bdf8',
        damage: Math.round(baseDmg * 1.4),
        tickTimer: 0,
      });
    }

    if (p.heroId === 'lyn') {
      if (skillKey === 'Q') {
        const count = 3 + stats.extraProjectiles + (p.souvenirs.includes('S_LYN_1') ? 2 : 0);
        for (let i = 0; i < count; i++) {
          const offset = (i - (count - 1) / 2) * (stats.focusLaser ? 0.03 : 0.14);
          this.spawnProjectile({
            ownerId: p.id, fromEnemy: false, x: p.x, z: p.z, angle: ang + offset,
            speed: 26, radius: 0.45 * stats.aoeScale, damage: Math.round(baseDmg * 0.9),
            crit: Math.random() * 100 < stats.critChance,
            toughnessDmg: 42 * (stats.toughnessMult / 100), life: 0.9,
            color: '#f59e0b', kind: 'bolt', pierceLeft: 2 + stats.pierceCount,
            ricochetLeft: stats.ricochetBounces, stats,
          });
        }
      } else if (skillKey === 'W') {
        p.dashDirX = -Math.cos(ang);
        p.dashDirZ = -Math.sin(ang);
        p.dashTimer = 0.18;
        this.telegraphs.push({
          id: nextUid('tel'), ownerId: p.id, kind: 'circle', friendly: true,
          x: p.x, z: p.z, radius: 3.8 * stats.aoeScale, elapsed: 0, duration: 0.35,
          color: '#f59e0b', damage: Math.round(baseDmg * 0.95), tickTimer: 0,
        });
      } else if (skillKey === 'E') {
        p.steroidTimer = 5.0;
        this.pushEvent(p.x, p.z, 0, false, false, 'OVERCLOCK', '#f59e0b');
      } else if (skillKey === 'R') {
        this.spawnProjectile({
          ownerId: p.id, fromEnemy: false, x: p.x, z: p.z, angle: ang,
          speed: 38, radius: 1.45 * stats.aoeScale, damage: Math.round(baseDmg * 3.4),
          crit: true, toughnessDmg: 260 * (stats.toughnessMult / 100), life: 0.75,
          color: '#fde047', kind: 'beam', pierceLeft: 99, ricochetLeft: 0, stats,
        });
      }
    } else if (p.heroId === 'viola') {
      if (skillKey === 'Q') {
        this.telegraphs.push({
          id: nextUid('tel'), ownerId: p.id, kind: 'circle', friendly: true,
          x: p.aimX, z: p.aimZ, radius: 3.6 * stats.aoeScale, elapsed: 0, duration: 0.45,
          color: '#6ea8fe', damage: Math.round(baseDmg * 1.5), tickTimer: 0,
        });
      } else if (skillKey === 'W') {
        // Sanctuary Halo Tactical Medium
        const healRate = p.souvenirs.includes('S_VIO_1') ? 130 : 85;
        this.telegraphs.push({
          id: nextUid('tel'), ownerId: p.id, kind: 'star_halo', friendly: true,
          x: p.aimX, z: p.aimZ, radius: 4.5 * stats.aoeScale, elapsed: 0, duration: 6.0,
          color: '#60a5fa', healPerSec: healRate * (1 + stats.spellAmp / 200),
          damage: p.souvenirs.includes('S_VIO_1') ? Math.round(baseDmg * 0.45) : 0,
          tickTimer: 0, label: 'Sanctuary Halo',
        });
      } else if (skillKey === 'E') {
        // Singularity Pulse pulls foes inward
        const pullRad = 6.5 * stats.aoeScale;
        for (const e of this.enemies) {
          if (e.state === 'dying') continue;
          const d = Math.hypot(e.x - p.aimX, e.z - p.aimZ);
          if (d < pullRad) {
            e.x += (p.aimX - e.x) * 0.55;
            e.z += (p.aimZ - e.z) * 0.55;
            e.magicVulnTimer = 5.0;
            this.damageEnemy(e, p, Math.round(baseDmg * 0.8), false, 45);
          }
        }
        this.telegraphs.push({
          id: nextUid('tel'), ownerId: p.id, kind: 'ring', friendly: true,
          x: p.aimX, z: p.aimZ, radius: pullRad, elapsed: 0, duration: 0.45,
          color: '#a78bfa', tickTimer: 0,
        });
      } else if (skillKey === 'R') {
        for (let i = 0; i < 4; i++) {
          const ox = (Math.random() - 0.5) * 6;
          const oz = (Math.random() - 0.5) * 6;
          this.telegraphs.push({
            id: nextUid('tel'), ownerId: p.id, kind: 'circle', friendly: true,
            x: p.aimX + ox, z: p.aimZ + oz, radius: 3.4 * stats.aoeScale,
            elapsed: -i * 0.25, duration: 0.55, color: '#93c5fd',
            damage: Math.round(baseDmg * 1.75), tickTimer: 0,
          });
        }
        for (const ally of this.players.values()) {
          if (ally.alive) {
            ally.shield += Math.round(240 * (1 + stats.spellAmp / 150));
            this.healPlayer(ally, 160);
          }
        }
      }
    } else if (p.heroId === 'crow') {
      if (skillKey === 'Q') {
        const count = 1 + Math.min(5, stats.extraProjectiles);
        for (let i = 0; i < count; i++) {
          const offset = (i - (count - 1) / 2) * 0.25;
          this.spawnProjectile({
            ownerId: p.id, fromEnemy: false, x: p.x, z: p.z, angle: ang + offset,
            speed: 20, radius: 0.72 * stats.aoeScale, damage: Math.round(baseDmg * 1.1),
            crit: Math.random() * 100 < stats.critChance,
            toughnessDmg: 48 * (stats.toughnessMult / 100),
            life: stats.orbitingProjectiles ? 3.5 : 1.0,
            color: '#4fd1a5', kind: 'blade', pierceLeft: 99, ricochetLeft: 0,
            forceBoomerang: true, stats,
          });
        }
      } else if (skillKey === 'W') {
        const dist = Math.min(7.5, Math.hypot(p.aimX - p.x, p.aimZ - p.z));
        const nx = p.x + Math.cos(ang) * dist;
        const nz = p.z + Math.sin(ang) * dist;
        // Damage enemies along blink path
        for (const e of this.enemies) {
          if (e.state === 'dying') continue;
          const dMid = Math.hypot(e.x - (p.x + nx) / 2, e.z - (p.z + nz) / 2);
          if (dMid < 3.4) {
            this.damageEnemy(e, p, Math.round(baseDmg * 1.35), Math.random() * 100 < stats.critChance, 55);
          }
        }
        p.x = nx;
        p.z = nz;
        p.invulnTimer = Math.max(p.invulnTimer, 0.4);
      } else if (skillKey === 'E') {
        this.telegraphs.push({
          id: nextUid('tel'), ownerId: p.id, kind: 'beacon', friendly: true,
          x: p.x, z: p.z, radius: 5.0 * stats.aoeScale, elapsed: 0, duration: 7.0,
          color: '#34d399', damage: Math.round(baseDmg * 0.6), tickTimer: 0,
          label: 'Resonance Beacon',
        });
      } else if (skillKey === 'R') {
        for (let i = 0; i < 8; i++) {
          this.spawnProjectile({
            ownerId: p.id, fromEnemy: false, x: p.x, z: p.z,
            angle: (i / 8) * Math.PI * 2, speed: 16, radius: 0.78 * stats.aoeScale,
            damage: Math.round(baseDmg * 1.25), crit: true,
            toughnessDmg: 45 * (stats.toughnessMult / 100), life: 4.0,
            color: '#6ee7b7', kind: 'blade', pierceLeft: 99, ricochetLeft: 0,
            forceOrbit: true, stats,
          });
        }
      }
    } else if (p.heroId === 'balk') {
      if (skillKey === 'Q') {
        this.telegraphs.push({
          id: nextUid('tel'), ownerId: p.id, kind: 'circle', friendly: true,
          x: p.x + Math.cos(ang) * 2.5, z: p.z + Math.sin(ang) * 2.5,
          radius: 3.8 * stats.aoeScale, elapsed: 0, duration: 0.28,
          color: '#e06c55', damage: Math.round(baseDmg * 1.45), tickTimer: 0,
        });
        if (p.souvenirs.includes('S_BAL_1')) {
          for (let i = 0; i < 6; i++) {
            this.spawnProjectile({
              ownerId: p.id, fromEnemy: false, x: p.x, z: p.z,
              angle: (i / 6) * Math.PI * 2, speed: 16, radius: 0.65,
              damage: Math.round(baseDmg * 0.8), crit: false,
              toughnessDmg: 60 * (stats.toughnessMult / 100), life: 0.65,
              color: '#f97316', kind: 'blade', pierceLeft: 6, ricochetLeft: 0, stats,
            });
          }
        }
      } else if (skillKey === 'W') {
        // Magneto Shield Wall Tactical Medium (splits ally shots!)
        this.telegraphs.push({
          id: nextUid('tel'), ownerId: p.id, kind: 'shield_wall', friendly: true,
          x: p.x + Math.cos(ang) * 3.0, z: p.z + Math.sin(ang) * 3.0,
          radius: 3.4 * stats.aoeScale, elapsed: 0, duration: 7.5,
          color: '#fb923c', tickTimer: 0, label: 'Shield Wall',
        });
      } else if (skillKey === 'E') {
        p.shield += Math.round(280 + stats.maxHp * 0.22);
        p.tauntReflectTimer = 5.0;
        for (const e of this.enemies) {
          if (e.state === 'dying') continue;
          if (Math.hypot(e.x - p.x, e.z - p.z) < 9.5) {
            e.tauntedBy = p.id;
            e.tauntTimer = 4.5;
          }
        }
        this.pushEvent(p.x, p.z, 0, false, false, 'IRON TAUNT', '#fb923c');
      } else if (skillKey === 'R') {
        const dist = Math.min(8.5, Math.hypot(p.aimX - p.x, p.aimZ - p.z));
        p.x += Math.cos(ang) * dist;
        p.z += Math.sin(ang) * dist;
        this.telegraphs.push({
          id: nextUid('tel'), ownerId: p.id, kind: 'circle', friendly: true,
          x: p.x, z: p.z, radius: 5.5 * stats.aoeScale, elapsed: 0, duration: 0.35,
          color: '#ef4444', damage: Math.round(baseDmg * 2.5), tickTimer: 0,
        });
      }
    } else if (p.heroId === 'ares') {
      if (skillKey === 'Q') {
        const radius = (p.souvenirs.includes('S_ARE_1') ? 5.6 : 4.3) * stats.aoeScale;
        this.telegraphs.push({
          id: nextUid('tel'), ownerId: p.id, kind: 'ring', friendly: true,
          x: p.x, z: p.z, radius, elapsed: 0, duration: 0.32,
          color: '#f97316', damage: Math.round(baseDmg * 1.35), tickTimer: 0,
        });
        for (const e of this.enemies) {
          if (e.state !== 'dying' && Math.hypot(e.x - p.x, e.z - p.z) <= radius + e.radius) {
            this.damageEnemy(e, p, Math.round(baseDmg * 1.25), Math.random() * 100 < stats.critChance, 50, 'melee');
          }
        }
      } else if (skillKey === 'W') {
        const dist = Math.min(8.2, Math.hypot(p.aimX - p.x, p.aimZ - p.z));
        const nx = Math.max(-ARENA_RADIUS + 1, Math.min(ARENA_RADIUS - 1, p.x + Math.cos(ang) * dist));
        const nz = Math.max(-ARENA_RADIUS + 1, Math.min(ARENA_RADIUS - 1, p.z + Math.sin(ang) * dist));
        p.x = nx;
        p.z = nz;
        p.invulnTimer = Math.max(p.invulnTimer, 0.35);
        const rad = (p.souvenirs.includes('S_ARE_2') ? 5.4 : 4.2) * stats.aoeScale;
        this.telegraphs.push({
          id: nextUid('tel'), ownerId: p.id, kind: 'circle', friendly: true,
          x: p.x, z: p.z, radius: rad, elapsed: 0, duration: 0.3,
          color: '#ea580c', damage: Math.round(baseDmg * 1.6), tickTimer: 0,
        });
      } else if (skillKey === 'E') {
        p.steroidTimer = Math.max(p.steroidTimer, 5.2);
        p.shield += Math.round(240 + stats.maxHp * 0.16);
        this.healPlayer(p, 150);
        this.pushEvent(p.x, p.z, 0, false, true, 'BLOODLUST WARCRY', '#f97316');
      } else if (skillKey === 'R') {
        for (let i = 0; i < 5; i++) {
          const offset = (i - 2) * 0.18;
          this.spawnProjectile({
            ownerId: p.id, fromEnemy: false, x: p.x, z: p.z, angle: ang + offset,
            speed: 22, radius: 1.05 * stats.aoeScale, damage: Math.round(baseDmg * 1.9),
            crit: true, toughnessDmg: 95 * (stats.toughnessMult / 100), life: 0.85,
            color: '#fb923c', kind: 'blade', pierceLeft: 99, ricochetLeft: 0, stats,
          });
        }
        this.pushEvent(p.x, p.z, 0, true, false, 'INFERNO EXECUTIONER', '#f97316');
      }
    } else if (p.heroId === 'seraph') {
      if (skillKey === 'Q') {
        const count = 1 + (p.souvenirs.includes('S_SER_2') ? 2 : 0) + Math.min(4, stats.extraProjectiles);
        for (let i = 0; i < count; i++) {
          const offset = (i - (count - 1) / 2) * 0.16;
          this.spawnProjectile({
            ownerId: p.id, fromEnemy: false, x: p.x, z: p.z, angle: ang + offset,
            speed: 25, radius: 0.56 * stats.aoeScale, damage: Math.round(baseDmg * 1.15),
            crit: Math.random() * 100 < stats.critChance,
            toughnessDmg: 45 * (stats.toughnessMult / 100), life: 0.95,
            color: '#38bdf8', kind: 'beam', pierceLeft: 4 + stats.pierceCount,
            ricochetLeft: stats.ricochetBounces, stats,
          });
        }
        for (const ally of this.players.values()) {
          if (ally.alive && Math.hypot(ally.x - p.x, ally.z - p.z) < 9.0) {
            this.healPlayer(ally, 75);
          }
        }
      } else if (skillKey === 'W') {
        const shieldAmt = Math.round((p.souvenirs.includes('S_SER_1') ? 325 : 240) * (1 + stats.spellAmp / 140));
        for (const ally of this.players.values()) {
          if (ally.alive) {
            ally.shield += shieldAmt;
          }
        }
        this.telegraphs.push({
          id: nextUid('tel'), ownerId: p.id, kind: 'ring', friendly: true,
          x: p.x, z: p.z, radius: 6.2 * stats.aoeScale, elapsed: 0, duration: 0.35,
          color: '#7dd3fc', damage: Math.round(baseDmg * 0.95), tickTimer: 0,
        });
        for (const e of this.enemies) {
          if (e.state !== 'dying' && Math.hypot(e.x - p.x, e.z - p.z) <= 6.2 * stats.aoeScale) {
            e.slowTimer = Math.max(e.slowTimer, 3.2);
          }
        }
        this.pushEvent(p.x, p.z, shieldAmt, false, true, 'FROST AEGIS', '#38bdf8');
      } else if (skillKey === 'E') {
        const tx = p.aimX;
        const tz = p.aimZ;
        const rad = 5.6 * stats.aoeScale;
        for (const e of this.enemies) {
          if (e.state !== 'dying' && Math.hypot(e.x - tx, e.z - tz) <= rad) {
            e.x += (tx - e.x) * 0.6;
            e.z += (tz - e.z) * 0.6;
            e.slowTimer = Math.max(e.slowTimer, 3.0);
            e.armorShred = Math.min(45, e.armorShred + 8);
            e.armor = Math.max(0, (e.shellBroken ? 15 : e.baseArmor) - e.armorShred);
          }
        }
        this.telegraphs.push({
          id: nextUid('tel'), ownerId: p.id, kind: 'circle', friendly: true,
          x: tx, z: tz, radius: rad, elapsed: 0, duration: 0.45,
          color: '#38bdf8', damage: Math.round(baseDmg * 1.45), tickTimer: 0,
        });
      } else if (skillKey === 'R') {
        for (let k = 0; k < 2; k++) {
          const offset = k === 0 ? -1.8 : 1.8;
          this.telegraphs.push({
            id: nextUid('tel'), ownerId: p.id, kind: 'circle', friendly: true,
            x: p.aimX + offset, z: p.aimZ, radius: 5.5 * stats.aoeScale,
            elapsed: -k * 0.28, duration: 0.48,
            color: k === 0 ? '#38bdf8' : '#fbbf24',
            damage: Math.round(baseDmg * 2.2), tickTimer: 0,
          });
        }
        for (const ally of this.players.values()) {
          if (ally.alive) {
            this.healPlayer(ally, Math.round(this.getPlayerStats(ally).maxHp * 0.3));
            ally.shield += 220;
          }
        }
        this.pushEvent(p.x, p.z, 0, true, true, 'JUDGMENT NOVA', '#7dd3fc');
      }
    }

    // E20 Abyssal Codex auto-fires Q on R cast
    if (skillKey === 'R' && !freeProc && p.board.some((it) => it?.defId === 'E20')) {
      this.castPlayerSkill(p, 'Q', true);
    }
  }

  private spawnProjectile(opts: {
    ownerId: string;
    fromEnemy: boolean;
    x: number;
    z: number;
    angle: number;
    speed: number;
    radius: number;
    damage: number;
    crit: boolean;
    toughnessDmg: number;
    life: number;
    color: string;
    kind: ServerProjectile['kind'];
    pierceLeft: number;
    ricochetLeft: number;
    forceBoomerang?: boolean;
    forceOrbit?: boolean;
    stats?: ReturnType<GameRoom['getPlayerStats']>;
  }): void {
    const orbiting = Boolean(opts.forceOrbit || (!opts.fromEnemy && opts.stats?.orbitingProjectiles));
    this.projectiles.push({
      id: nextUid('pr'),
      ownerId: opts.ownerId,
      fromEnemy: opts.fromEnemy,
      x: opts.x,
      z: opts.z,
      vx: Math.cos(opts.angle) * opts.speed,
      vz: Math.sin(opts.angle) * opts.speed,
      speed: opts.speed,
      radius: opts.radius,
      damage: opts.damage,
      crit: opts.crit,
      toughnessDmg: opts.toughnessDmg,
      life: opts.life,
      maxLife: opts.life,
      color: opts.color,
      kind: opts.kind,
      pierceLeft: opts.pierceLeft,
      ricochetLeft: opts.ricochetLeft,
      boomerang: Boolean(opts.forceBoomerang || opts.stats?.boomerangReturn),
      returning: false,
      orbiting,
      orbitAngle: opts.angle,
      orbitRadius: 2.6,
      homing: opts.stats?.homingStrength ?? 0,
      cluster: opts.stats?.clusterCount ?? 0,
      scorch: Boolean(opts.stats?.scorchTrail),
      splitPassedMedia: new Set<string>(),
      hitIds: new Set<string>(),
    });
  }

  private stepEnemies(dt: number): void {
    const alivePlayers = Array.from(this.players.values()).filter((p) => p.alive);
    let activeAttackers = this.enemies.filter((e) => e.state === 'windup' || e.state === 'attack').length;
    const maxConcurrentAttackers = 10;

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      e.hitFlash = Math.max(0, e.hitFlash - dt);
      e.slowTimer = Math.max(0, e.slowTimer - dt);
      e.magicVulnTimer = Math.max(0, e.magicVulnTimer - dt);
      e.tauntTimer = Math.max(0, e.tauntTimer - dt);
      if (e.tauntTimer <= 0) e.tauntedBy = null;

      if (e.state === 'dying') {
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) {
          this.enemies.splice(i, 1);
        }
        continue;
      }

      // Boss Shell Break recovery
      if (e.shellBroken) {
        e.shellBreakTimer -= dt;
        if (e.shellBreakTimer <= 0) {
          e.shellBroken = false;
          e.toughness = e.maxToughness;
          e.armor = Math.max(0, e.baseArmor - e.armorShred);
        } else {
          continue; // Stunned while shell is broken!
        }
      }

      // Boss Phase 2 Enrage at 55% HP — immediate crimson shockwave + enraged cadence!
      if (e.isBoss && e.phase === 1 && e.hp <= e.maxHp * 0.55) {
        e.phase = 2;
        e.speed *= 1.24;
        e.attackCooldown = Math.min(e.attackCooldown, 0.55);
        this.telegraphs.push({
          id: nextUid('tel'),
          kind: 'ring',
          friendly: false,
          x: e.x,
          z: e.z,
          radius: 8.6,
          elapsed: 0,
          duration: 0.85,
          color: '#ef4444',
          damage: Math.round(e.damage * 1.15),
          tickTimer: 0,
        });
        this.pushEvent(e.x, e.z, 0, true, false, 'PHASE 2 ENRAGE', '#ef4444');
      }

      if (alivePlayers.length === 0) continue;

      // Pick target (taunt overrides nearest)
      let target = alivePlayers[0];
      if (e.tauntedBy && this.players.get(e.tauntedBy)?.alive) {
        target = this.players.get(e.tauntedBy)!;
      } else {
        let bestDist = Infinity;
        for (const pl of alivePlayers) {
          const d = Math.hypot(pl.x - e.x, pl.z - e.z);
          if (d < bestDist) {
            bestDist = d;
            target = pl;
          }
        }
      }

      const dx = target.x - e.x;
      const dz = target.z - e.z;
      const dist = Math.max(0.01, Math.hypot(dx, dz));
      const nx = dx / dist;
      const nz = dz / dist;
      e.facing = Math.atan2(dz, dx);

      const spdMult = (this.overtime ? 1.35 : 1) * (e.slowTimer > 0 ? 0.6 : 1);
      e.attackCooldown = Math.max(0, e.attackCooldown - dt);

      // Distinct per-archetype movement & attack policies!
      if (e.state === 'windup') {
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) {
          this.executeEnemyAttack(e, target);
        }
        continue;
      }

      if (e.state === 'attack') {
        e.stateTimer -= dt;
        if (e.archetype === 'charger') {
          const chargeSpd = 18.5 * spdMult;
          e.x += e.vx * chargeSpd * dt;
          e.z += e.vz * chargeSpd * dt;
          for (const pl of alivePlayers) {
            if (Math.hypot(pl.x - e.x, pl.z - e.z) < e.radius + 0.78) {
              this.damagePlayer(pl, e.damage, false);
            }
          }
        }
        if (e.stateTimer <= 0) {
          e.state = 'move';
        }
        continue;
      }

      // Movement policies
      if (e.archetype === 'swarmer' || e.archetype === 'mini_splitter') {
        // Flanker / Chaser: curves tangentially around target before pouncing
        const flankWeight = dist > 3.5 ? 0.35 : 0;
        const mx = nx - nz * flankWeight * e.strafeDir;
        const mz = nz + nx * flankWeight * e.strafeDir;
        const mLen = Math.hypot(mx, mz) || 1;
        e.x += (mx / mLen) * e.speed * spdMult * dt;
        e.z += (mz / mLen) * e.speed * spdMult * dt;
        if (dist < e.radius + 1.1 && e.attackCooldown <= 0 && activeAttackers < maxConcurrentAttackers) {
          e.state = 'windup';
          e.stateTimer = 0.3;
          activeAttackers++;
        }
      } else if (e.archetype === 'spitter') {
        // Ranged Kiter: maintains 7.5..11.2m ring
        if (dist < 7.2) {
          e.x -= nx * e.speed * spdMult * dt;
          e.z -= nz * e.speed * spdMult * dt;
        } else if (dist > 11.2) {
          e.x += nx * e.speed * spdMult * dt;
          e.z += nz * e.speed * spdMult * dt;
        } else {
          // Orbit strafe
          e.x += -nz * e.strafeDir * e.speed * 0.72 * dt;
          e.z += nx * e.strafeDir * e.speed * 0.72 * dt;
        }
        if (e.attackCooldown <= 0 && activeAttackers < maxConcurrentAttackers) {
          e.state = 'windup';
          e.stateTimer = 0.48;
          e.targetX = target.x;
          e.targetZ = target.z;
          activeAttackers++;
        }
      } else if (e.archetype === 'charger') {
        // Line-of-Sight Charger (Circus Iron Lion)
        if (dist > 10.2) {
          e.x += nx * e.speed * spdMult * dt;
          e.z += nz * e.speed * spdMult * dt;
        } else if (e.attackCooldown <= 0 && activeAttackers < maxConcurrentAttackers) {
          e.state = 'windup';
          e.stateTimer = 0.64;
          e.vx = nx;
          e.vz = nz;
          e.targetX = e.x + nx * 12;
          e.targetZ = e.z + nz * 12;
          this.telegraphs.push({
            id: nextUid('tel'),
            kind: 'line',
            friendly: false,
            x: e.x,
            z: e.z,
            tx: e.targetX,
            tz: e.targetZ,
            radius: 1.15,
            elapsed: 0,
            duration: 0.64,
            color: '#ef4444',
            tickTimer: 0,
          });
          activeAttackers++;
        }
      } else if (e.archetype === 'splitter') {
        // Area-denial drifter
        e.x += nx * e.speed * 0.9 * spdMult * dt;
        e.z += nz * e.speed * 0.9 * spdMult * dt;
        if (dist < 7.2 && e.attackCooldown <= 0) {
          e.state = 'windup';
          e.stateTimer = 0.58;
          this.telegraphs.push({
            id: nextUid('tel'),
            kind: 'circle',
            friendly: false,
            x: target.x,
            z: target.z,
            radius: 3.3,
            elapsed: 0,
            duration: 0.68,
            color: '#c084fc',
            damage: e.damage,
            tickTimer: 0,
          });
        }
      } else if (e.isBoss) {
        // Boss relentless pursuit + orbiting pressure + 4-pattern lethal kit
        if (dist > 4.2) {
          e.x += nx * e.speed * spdMult * dt;
          e.z += nz * e.speed * spdMult * dt;
        } else {
          e.x += -nz * e.strafeDir * e.speed * 0.55 * spdMult * dt;
          e.z += nx * e.strafeDir * e.speed * 0.55 * spdMult * dt;
        }
        if (e.attackCooldown <= 0) {
          e.state = 'windup';
          e.stateTimer = e.phase === 2 ? 0.56 : 0.72;
          e.targetX = target.x;
          e.targetZ = target.z;
          this.telegraphBossAttack(e, target);
        }
      }

      // Clamp enemy inside arena
      const er = Math.hypot(e.x, e.z);
      if (er > ARENA_RADIUS - e.radius) {
        e.x = (e.x / er) * (ARENA_RADIUS - e.radius);
        e.z = (e.z / er) * (ARENA_RADIUS - e.radius);
      }
    }
  }

  private telegraphBossAttack(e: ServerEnemy, target: ServerPlayer): void {
    const pattern = e.bossPatternIdx % 4;
    const baseSlamR = e.archetype === 'boss_koriokch' ? 4.9 : 4.3;

    if (pattern === 0) {
      // Pattern 0: Triple Predictive Slam tracking target + movement lead
      const leadX = target.vx * 0.45;
      const leadZ = target.vz * 0.45;
      const slams = e.phase === 2 ? 3 : 2;
      for (let s = 0; s < slams; s++) {
        const sx = Math.max(-ARENA_RADIUS + 2, Math.min(ARENA_RADIUS - 2, target.x + leadX * s));
        const sz = Math.max(-ARENA_RADIUS + 2, Math.min(ARENA_RADIUS - 2, target.z + leadZ * s));
        this.telegraphs.push({
          id: nextUid('tel'),
          kind: 'circle',
          friendly: false,
          x: sx,
          z: sz,
          radius: baseSlamR,
          elapsed: -s * 0.32,
          duration: e.stateTimer + 0.08,
          color: '#ef4444',
          damage: Math.round(e.damage * 1.3),
          tickTimer: 0,
        });
      }
    } else if (pattern === 1) {
      // Pattern 1: Expanding Shockwave Nova around Boss + Targeted Line Crush/Beam!
      this.telegraphs.push({
        id: nextUid('tel'),
        kind: 'ring',
        friendly: false,
        x: e.x,
        z: e.z,
        radius: e.phase === 2 ? 8.2 : 7.4,
        elapsed: 0,
        duration: e.stateTimer,
        color: '#f97316',
        damage: Math.round(e.damage * 1.15),
        tickTimer: 0,
      });
      const dx = target.x - e.x;
      const dz = target.z - e.z;
      const dLen = Math.hypot(dx, dz) || 1;
      this.telegraphs.push({
        id: nextUid('tel'),
        kind: 'line',
        friendly: false,
        x: e.x,
        z: e.z,
        tx: e.x + (dx / dLen) * 16,
        tz: e.z + (dz / dLen) * 16,
        radius: 1.65,
        elapsed: 0,
        duration: e.stateTimer + 0.12,
        color: '#ef4444',
        damage: Math.round(e.damage * 1.35),
        tickTimer: 0,
      });
    } else if (pattern === 2) {
      // Pattern 2: Spiral Bullet-Hell Warning Ring (projectiles fire on windup completion)
      this.telegraphs.push({
        id: nextUid('tel'),
        kind: 'ring',
        friendly: false,
        x: e.x,
        z: e.z,
        radius: e.radius + 1.8,
        elapsed: 0,
        duration: e.stateTimer,
        color: e.archetype === 'boss_lich' ? '#38bdf8' : '#f59e0b',
        tickTimer: 0,
      });
    } else {
      // Pattern 3: Cross-Arena Hazard Barrage (4 zones around arena + target)
      for (let k = 0; k < 4; k++) {
        const ang = (k / 4) * Math.PI * 2 + this.stageTimer * 0.5;
        const dist = 5.5 + (k % 2) * 3.8;
        this.telegraphs.push({
          id: nextUid('tel'),
          kind: 'circle',
          friendly: false,
          x: Math.max(-ARENA_RADIUS + 2.5, Math.min(ARENA_RADIUS - 2.5, target.x + Math.cos(ang) * dist * 0.55)),
          z: Math.max(-ARENA_RADIUS + 2.5, Math.min(ARENA_RADIUS - 2.5, target.z + Math.sin(ang) * dist * 0.55)),
          radius: 3.6,
          elapsed: -k * 0.14,
          duration: e.stateTimer + 0.25,
          color: '#dc2626',
          damage: Math.round(e.damage * 1.1),
          tickTimer: 0,
        });
      }
    }
  }

  private executeEnemyAttack(e: ServerEnemy, target: ServerPlayer): void {
    e.state = 'move';
    const baseCd = e.isBoss ? (e.phase === 2 ? 1.35 : 2.0) : 1.75;
    e.attackCooldown = baseCd;

    if (e.archetype === 'swarmer' || e.archetype === 'mini_splitter') {
      if (Math.hypot(target.x - e.x, target.z - e.z) < e.radius + 1.65) {
        this.damagePlayer(target, e.damage, false);
      }
    } else if (e.archetype === 'spitter') {
      const cfg = STAGE_CONFIGS[this.stageIndex] ?? STAGE_CONFIGS[0];
      const ang = Math.atan2(e.targetZ - e.z, e.targetX - e.x);
      const offsets = cfg.act >= 2 ? [-0.14, 0.14] : [0];
      for (const off of offsets) {
        this.spawnProjectile({
          ownerId: e.id, fromEnemy: true, x: e.x, z: e.z, angle: ang + off,
          speed: 12.2, radius: 0.46, damage: e.damage, crit: false,
          toughnessDmg: 0, life: 2.3, color: '#a855f7', kind: 'orb',
          pierceLeft: 0, ricochetLeft: 0,
        });
      }
    } else if (e.archetype === 'charger') {
      e.state = 'attack';
      e.stateTimer = 0.62;
      e.attackCooldown = 2.5;
    } else if (e.isBoss) {
      const pattern = e.bossPatternIdx % 4;
      e.bossPatternIdx += 1;
      if (pattern === 2) {
        // Pattern 2: Spiral Bullet-Hell / Koriokch Sweeping Gear Wheels!
        const spokes = e.archetype === 'boss_koriokch' ? (e.phase === 2 ? 16 : 12) : (e.phase === 2 ? 12 : 10);
        for (let s = 0; s < spokes; s++) {
          const ang = (s / spokes) * Math.PI * 2 + this.stageTimer * 0.55;
          this.spawnProjectile({
            ownerId: e.id, fromEnemy: true, x: e.x, z: e.z, angle: ang,
            speed: e.archetype === 'boss_koriokch' ? 11.2 : 12.6,
            radius: e.archetype === 'boss_koriokch' ? 0.74 : 0.54,
            damage: Math.round(e.damage * 0.85), crit: false, toughnessDmg: 0,
            life: 2.8, color: e.archetype === 'boss_lich' ? '#38bdf8' : '#f59e0b',
            kind: e.archetype === 'boss_koriokch' ? 'gear' : 'orb',
            pierceLeft: 0, ricochetLeft: 0,
          });
        }
        // Phase 2 adds a faster counter-rotated inner volley!
        if (e.phase === 2) {
          const innerSpokes = 8;
          for (let s = 0; s < innerSpokes; s++) {
            const ang = (s / innerSpokes) * Math.PI * 2 - this.stageTimer * 0.7 + 0.2;
            this.spawnProjectile({
              ownerId: e.id, fromEnemy: true, x: e.x, z: e.z, angle: ang,
              speed: 14.5,
              radius: 0.48,
              damage: Math.round(e.damage * 0.75), crit: false, toughnessDmg: 0,
              life: 2.4, color: '#ef4444', kind: 'orb',
              pierceLeft: 0, ricochetLeft: 0,
            });
          }
        }
      } else if (pattern === 3) {
        // Pattern 3: Summon honor-guard adds if arena isn't already crowded
        const liveCount = this.enemies.filter((en) => en.state !== 'dying').length;
        if (liveCount < 7) {
          const guardType: EnemyArchetype =
            e.archetype === 'boss_ironmaw'
              ? 'swarmer'
              : e.archetype === 'boss_lich'
                ? 'splitter'
                : 'charger';
          const count = e.phase === 2 ? 3 : 2;
          for (let g = 0; g < count; g++) {
            const a = (g / count) * Math.PI * 2 + this.stageTimer;
            this.spawnEnemy(guardType, {
              x: Math.max(-ARENA_RADIUS + 2, Math.min(ARENA_RADIUS - 2, e.x + Math.cos(a) * 3.8)),
              z: Math.max(-ARENA_RADIUS + 2, Math.min(ARENA_RADIUS - 2, e.z + Math.sin(a) * 3.8)),
            });
          }
        }
      }
    }
  }

  private stepProjectiles(dt: number): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      pr.life -= dt;
      if (pr.life <= 0) {
        this.projectiles.splice(i, 1);
        continue;
      }

      const owner = !pr.fromEnemy ? this.players.get(pr.ownerId) : undefined;

      if (pr.orbiting && owner) {
        pr.orbitAngle += dt * 5.8;
        pr.x = owner.x + Math.cos(pr.orbitAngle) * pr.orbitRadius;
        pr.z = owner.z + Math.sin(pr.orbitAngle) * pr.orbitRadius;
      } else {
        if (pr.boomerang && !pr.returning && pr.life < pr.maxLife * 0.48) {
          pr.returning = true;
          pr.hitIds.clear();
        }
        if (pr.returning && owner) {
          const dx = owner.x - pr.x;
          const dz = owner.z - pr.z;
          const len = Math.hypot(dx, dz) || 1;
          pr.vx = (dx / len) * pr.speed;
          pr.vz = (dz / len) * pr.speed;
        } else if (pr.homing > 0 && !pr.fromEnemy && this.enemies.length > 0) {
          let closest: ServerEnemy | null = null;
          let bestD = 9;
          for (const e of this.enemies) {
            if (e.state === 'dying' || pr.hitIds.has(e.id)) continue;
            const d = Math.hypot(e.x - pr.x, e.z - pr.z);
            if (d < bestD) {
              bestD = d;
              closest = e;
            }
          }
          if (closest) {
            const desired = Math.atan2(closest.z - pr.z, closest.x - pr.x);
            const cur = Math.atan2(pr.vz, pr.vx);
            let diff = desired - cur;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            const turn = Math.sign(diff) * Math.min(Math.abs(diff), (pr.homing * Math.PI) / 180 * dt);
            const nextAng = cur + turn;
            pr.vx = Math.cos(nextAng) * pr.speed;
            pr.vz = Math.sin(nextAng) * pr.speed;
          }
        }
        pr.x += pr.vx * dt;
        pr.z += pr.vz * dt;
      }

      if (Math.hypot(pr.x, pr.z) > ARENA_RADIUS + 1.5) {
        this.projectiles.splice(i, 1);
        continue;
      }

      if (pr.fromEnemy) {
        // Blocked by ally Shield Wall Tactical Medium!
        const blockedByWall = this.telegraphs.some(
          (t) => t.kind === 'shield_wall' && Math.hypot(t.x - pr.x, t.z - pr.z) < t.radius,
        );
        if (blockedByWall) {
          this.projectiles.splice(i, 1);
          continue;
        }
        for (const pl of this.players.values()) {
          if (!pl.alive) continue;
          if (Math.hypot(pl.x - pr.x, pl.z - pr.z) < pr.radius + 0.65) {
            this.damagePlayer(pl, pr.damage, true);
            this.projectiles.splice(i, 1);
            break;
          }
        }
      } else if (owner) {
        // Check Tactical Medium Split Synergy (Balk's Shield Wall + A20 Prismatic Split!)
        const stats = this.getPlayerStats(owner);
        for (const tel of this.telegraphs) {
          if (
            (tel.kind === 'shield_wall' || tel.kind === 'star_halo') &&
            !pr.splitPassedMedia.has(tel.id) &&
            Math.hypot(tel.x - pr.x, tel.z - pr.z) < tel.radius
          ) {
            pr.splitPassedMedia.add(tel.id);
            const bonusSplits =
              (tel.kind === 'shield_wall' ? 1 : 0) + stats.tacticalSplitBonus;
            if (bonusSplits > 0 && this.projectiles.length < 120) {
              const curAng = Math.atan2(pr.vz, pr.vx);
              for (let s = 1; s <= Math.min(3, bonusSplits); s++) {
                const sign = s % 2 === 0 ? 1 : -1;
                const ang = curAng + sign * 0.22 * Math.ceil(s / 2);
                const splitPr: ServerProjectile = {
                  ...pr,
                  id: nextUid('pr'),
                  vx: Math.cos(ang) * pr.speed,
                  vz: Math.sin(ang) * pr.speed,
                  damage: Math.round(pr.damage * 0.8),
                  splitPassedMedia: new Set(pr.splitPassedMedia),
                  hitIds: new Set(pr.hitIds),
                };
                this.projectiles.push(splitPr);
              }
            }
          }
        }

        // Hit Enemies
        let consumed = false;
        for (const e of this.enemies) {
          if (e.state === 'dying' || pr.hitIds.has(e.id)) continue;
          if (Math.hypot(e.x - pr.x, e.z - pr.z) < pr.radius + e.radius) {
            pr.hitIds.add(e.id);
            const projStrikeKind: StrikeKind =
              owner.heroId === 'balk' ||
              pr.orbiting ||
              (pr.kind === 'blade' && Math.hypot(e.x - owner.x, e.z - owner.z) <= 6.2) ||
              Math.hypot(e.x - owner.x, e.z - owner.z) <= 4.5
                ? 'melee'
                : 'ranged';
            this.damageEnemy(e, owner, pr.damage, pr.crit, pr.toughnessDmg, projStrikeKind);

            if (pr.scorch) {
              this.telegraphs.push({
                id: nextUid('tel'), ownerId: owner.id, kind: 'scorch', friendly: true,
                x: e.x, z: e.z, radius: 1.8, elapsed: 0, duration: 2.5,
                color: '#f97316', damage: Math.round(pr.damage * 0.35), tickTimer: 0,
              });
            }

            if (pr.cluster > 0 && this.projectiles.length < 110) {
              const subCount = Math.min(5, pr.cluster);
              for (let c = 0; c < subCount; c++) {
                const a = (c / subCount) * Math.PI * 2;
                this.projectiles.push({
                  ...pr,
                  id: nextUid('pr'),
                  x: e.x, z: e.z,
                  vx: Math.cos(a) * 14, vz: Math.sin(a) * 14,
                  radius: 0.32, damage: Math.round(pr.damage * 0.32),
                  life: 0.35, maxLife: 0.35, cluster: 0, ricochetLeft: 0, pierceLeft: 0,
                  orbiting: false, boomerang: false, returning: false,
                  splitPassedMedia: new Set(), hitIds: new Set([e.id]),
                });
              }
            }

            if (pr.ricochetLeft > 0) {
              pr.ricochetLeft -= 1;
              const nextTarget = this.enemies.find(
                (other) =>
                  other.state !== 'dying' &&
                  !pr.hitIds.has(other.id) &&
                  Math.hypot(other.x - e.x, other.z - e.z) < 7.5,
              );
              if (nextTarget) {
                const a = Math.atan2(nextTarget.z - pr.z, nextTarget.x - pr.x);
                pr.vx = Math.cos(a) * pr.speed;
                pr.vz = Math.sin(a) * pr.speed;
                continue;
              }
            }

            if (pr.pierceLeft > 0) {
              pr.pierceLeft -= 1;
            } else if (!pr.orbiting) {
              consumed = true;
              break;
            }
          }
        }
        if (consumed) {
          this.projectiles.splice(i, 1);
        }
      }
    }
  }

  private stepTelegraphs(dt: number): void {
    for (let i = this.telegraphs.length - 1; i >= 0; i--) {
      const t = this.telegraphs[i];
      t.elapsed += dt;
      if (t.elapsed < 0) continue;

      // Continuous zones (Sanctuary Halo, Scorch, Resonance Beacon)
      if (t.kind === 'star_halo' || t.kind === 'scorch' || t.kind === 'beacon') {
        t.tickTimer += dt;
        if (t.tickTimer >= 0.5) {
          t.tickTimer = 0;
          const owner = t.ownerId ? this.players.get(t.ownerId) : undefined;
          if (t.healPerSec) {
            for (const pl of this.players.values()) {
              if (pl.alive && Math.hypot(pl.x - t.x, pl.z - t.z) <= t.radius) {
                this.healPlayer(pl, Math.round(t.healPerSec * 0.5));
              }
            }
          }
          if (t.damage && owner) {
            for (const e of this.enemies) {
              if (e.state !== 'dying' && Math.hypot(e.x - t.x, e.z - t.z) <= t.radius + e.radius) {
                this.damageEnemy(e, owner, t.damage, false, 15);
              }
            }
          }
        }
      }

      if (t.elapsed >= t.duration) {
        if (!t.detonated && (t.kind === 'circle' || t.kind === 'ring') && t.damage) {
          t.detonated = true;
          if (t.friendly && t.ownerId) {
            const owner = this.players.get(t.ownerId);
            if (owner) {
              for (const e of this.enemies) {
                if (e.state !== 'dying' && Math.hypot(e.x - t.x, e.z - t.z) <= t.radius + e.radius) {
                  this.damageEnemy(e, owner, t.damage, false, 70);
                }
              }
            }
          } else if (!t.friendly) {
            for (const pl of this.players.values()) {
              if (pl.alive && Math.hypot(pl.x - t.x, pl.z - t.z) <= t.radius + 0.5) {
                this.damagePlayer(pl, t.damage, true);
              }
            }
          }
        } else if (
          !t.detonated &&
          t.kind === 'line' &&
          !t.friendly &&
          t.damage &&
          t.tx !== undefined &&
          t.tz !== undefined
        ) {
          // Boss line beam / crush resolution via point-to-segment distance
          t.detonated = true;
          const sx = t.tx - t.x;
          const sz = t.tz - t.z;
          const lenSq = sx * sx + sz * sz || 1;
          for (const pl of this.players.values()) {
            if (!pl.alive) continue;
            const proj = Math.max(0, Math.min(1, ((pl.x - t.x) * sx + (pl.z - t.z) * sz) / lenSq));
            const cx = t.x + proj * sx;
            const cz = t.z + proj * sz;
            if (Math.hypot(pl.x - cx, pl.z - cz) <= t.radius + 0.55) {
              this.damagePlayer(pl, t.damage, true);
            }
          }
        }
        this.telegraphs.splice(i, 1);
      }
    }
  }

  private damageEnemy(
    e: ServerEnemy,
    attacker: ServerPlayer,
    rawDmg: number,
    crit: boolean,
    toughnessDmg: number,
    explicitStrikeKind?: StrikeKind,
    noElementalChain = false,
  ): void {
    if (e.state === 'dying') return;
    const stats = this.getPlayerStats(attacker);

    // Lone Wolf / Point-Blank modifiers
    let mult = 1.0;
    const distToEnemy = Math.hypot(e.x - attacker.x, e.z - attacker.z);
    if (stats.closeRangeBrawler) {
      mult *= distToEnemy <= 5.2 ? 2.2 : 0.2;
    }
    if (stats.loneWolf) {
      const nearAlly = Array.from(this.players.values()).some(
        (o) => o.id !== attacker.id && o.alive && Math.hypot(o.x - attacker.x, o.z - attacker.z) < 6,
      );
      mult *= nearAlly ? 0.5 : 1.75;
    }
    if (e.magicVulnTimer > 0) mult *= 1.2;
    if (e.shellBroken) mult *= 1.45;

    // Armor mitigation
    const effArmor = Math.max(0, e.armor);
    const mitigation = 100 / (100 + effArmor * 4.5);
    const finalDmg = Math.max(4, Math.round(rawDmg * mult * mitigation));

    e.hp -= finalDmg;
    e.hitFlash = 0.09;
    attacker.damageDealt += finalDmg;

    // Register real-time melee / ranged combo strike and attack speed buff
    const strikeKind: StrikeKind =
      explicitStrikeKind ??
      (attacker.heroId === 'balk' || distToEnemy <= 4.8 ? 'melee' : 'ranged');
    const comboRes = registerComboHit(attacker.combo, strikeKind);
    attacker.combo = comboRes.state;
    if (comboRes.tierUp) {
      this.pushEvent(
        attacker.x,
        attacker.z,
        0,
        true,
        false,
        `${comboRes.rank} ${comboRes.state.count}x +${comboRes.attackSpeedBonus}% SPD`,
        '#fde047',
      );
    } else if (comboRes.becameHybrid) {
      this.pushEvent(
        attacker.x,
        attacker.z,
        0,
        false,
        false,
        `HYBRID +${comboRes.attackSpeedBonus}% SPD`,
        '#38bdf8',
      );
    }

    // Armor shred from E07 or S_LYN_1
    if (attacker.board.some((it) => it?.defId === 'E07') || (crit && attacker.souvenirs.includes('S_LYN_1'))) {
      e.armorShred = Math.min(45, e.armorShred + 2);
      e.armor = Math.max(0, (e.shellBroken ? 15 : e.baseArmor) - e.armorShred);
    }

    // Live Elemental Resonance Combat Procs (Volt / Frost / Venom / Pyro)
    if (!noElementalChain && stats.elementalResonances.length > 0) {
      for (const res of stats.elementalResonances) {
        if (res.element === 'frost') {
          e.slowTimer = Math.max(e.slowTimer, 1.4 + res.tier * 0.45);
        } else if (res.element === 'venom') {
          e.armorShred = Math.min(55, e.armorShred + res.tier);
          e.armor = Math.max(0, (e.shellBroken ? 15 : e.baseArmor) - e.armorShred);
        } else if (res.element === 'pyro' && crit && e.hp > 0) {
          const burnDmg = Math.max(8, Math.round(finalDmg * 0.15 * res.tier));
          e.hp -= burnDmg;
          attacker.damageDealt += burnDmg;
          this.pushEvent(e.x + 0.35, e.z, burnDmg, false, false, `🔥${burnDmg}`, '#fb923c');
        } else if (res.element === 'volt' && crit) {
          const arcDmg = Math.max(10, Math.round(finalDmg * 0.35 * res.tier));
          let chained = 0;
          for (const other of this.enemies) {
            if (other.id === e.id || other.state === 'dying') continue;
            if (Math.hypot(other.x - e.x, other.z - e.z) <= 7.2) {
              this.damageEnemy(other, attacker, arcDmg, false, 12, strikeKind, true);
              this.pushEvent(other.x, other.z, arcDmg, false, false, `⚡${arcDmg}`, '#f5b342');
              chained++;
              if (chained >= 2) break;
            }
          }
        }
      }
    }

    // Boss Toughness Shell Break mechanic (solves Guide Critique #3!)
    if (e.maxToughness > 0 && !e.shellBroken && toughnessDmg > 0) {
      e.toughness = Math.max(0, e.toughness - toughnessDmg);
      if (e.toughness <= 0) {
        e.shellBroken = true;
        e.shellBreakTimer = 3.8;
        e.armor = Math.max(0, Math.round(e.baseArmor * 0.25) - e.armorShred);
        this.pushEvent(e.x, e.z, 0, true, false, 'SHELL BROKEN!', '#fde047');
      }
    }

    // Lifesteal
    const vamp = (stats.lifeSteal + stats.spellLifesteal * 0.5) / 100;
    if (vamp > 0) {
      this.healPlayer(attacker, Math.round(finalDmg * vamp));
    }

    this.pushEvent(e.x, e.z, finalDmg, crit, false, undefined, crit ? '#fde047' : '#f8fafc');

    // A39 Execute
    if (!e.isBoss && stats.executeThreshold > 0 && e.hp > 0 && e.hp / e.maxHp <= stats.executeThreshold / 100) {
      e.hp = 0;
    }

    if (e.hp <= 0) {
      e.hp = 0;
      e.state = 'dying';
      e.stateTimer = 0.38;
      attacker.kills += 1;

      // Defeating a boss immediately cancels pending minion reinforcement waves & clears remaining adds
      if (e.isBoss) {
        this.waveQueue = [];
        for (const other of this.enemies) {
          if (other.id !== e.id && other.state !== 'dying') {
            other.hp = 0;
            other.state = 'dying';
            other.stateTimer = 0.25;
          }
        }
      }

      // Kill CD refund (A28)
      if (stats.killCdRefund > 0) {
        const factor = 1 - stats.killCdRefund / 100;
        attacker.cooldowns[0] *= factor;
        attacker.cooldowns[1] *= factor;
        attacker.cooldowns[2] *= factor;
      }

      // Fission Jelly split on death!
      if (e.archetype === 'splitter') {
        this.spawnEnemy('mini_splitter', { x: e.x + 1.1, z: e.z + 0.5 });
        this.spawnEnemy('mini_splitter', { x: e.x - 1.1, z: e.z - 0.5 });
      }

      // 100% Shared Team Gold & XP!
      const goldGain = Math.round(e.goldValue * (this.overtime ? 0.35 : 1));
      this.teamGoldEarned += goldGain;
      for (const pl of this.players.values()) {
        pl.gold += goldGain;
        pl.xp += e.xpValue;
        const neededXp = pl.level * 120;
        if (pl.xp >= neededXp) {
          pl.xp -= neededXp;
          pl.level += 1;
          this.pushEvent(pl.x, pl.z, 0, false, true, `LEVEL ${pl.level}`, '#fbbf24');
        }
      }
    }
  }

  private healPlayer(p: ServerPlayer, amount: number): void {
    if (!p.alive || amount <= 0) return;
    const stats = this.getPlayerStats(p);

    // A74 ANTIMATTER HEART: Convert incoming heal into a 600% Shadow Nova explosion!
    if (stats.antimatterHeart) {
      const novaDmg = Math.round(amount * 6.0);
      this.telegraphs.push({
        id: nextUid('tel'),
        ownerId: p.id,
        kind: 'ring',
        friendly: true,
        x: p.x,
        z: p.z,
        radius: 6.2,
        elapsed: 0,
        duration: 0.3,
        color: '#c084fc',
        tickTimer: 0,
      });
      for (const e of this.enemies) {
        if (e.state !== 'dying' && Math.hypot(e.x - p.x, e.z - p.z) <= 6.2 + e.radius) {
          this.damageEnemy(e, p, novaDmg, true, 30);
        }
      }
      this.pushEvent(p.x, p.z, novaDmg, true, false, 'ANTIMATTER NOVA', '#c084fc');
      return;
    }

    const maxHpCursed = Math.max(
      1,
      Math.round(stats.maxHp * Math.max(0.4, 1 - p.curseStacks * 0.2)),
    );
    const before = p.hp;
    p.hp = Math.min(maxHpCursed, p.hp + amount);
    const overheal = Math.max(0, amount - (p.hp - before));
    // A60 Radiant Overflow Vial converts overheal to shield
    if (overheal > 0 && p.board.some((it) => it?.sockets.some((s) => s?.chipId === 'A60'))) {
      p.shield = Math.min(Math.round(maxHpCursed * 0.5) + stats.maxShield, p.shield + overheal * 0.8);
    }
    if (amount >= 40) {
      this.pushEvent(p.x, p.z, amount, false, true, undefined, '#4ade80');
    }
  }

  private damagePlayer(p: ServerPlayer, rawDmg: number, isMagic: boolean): void {
    if (!p.alive || p.invulnTimer > 0) return;
    const stats = this.getPlayerStats(p);

    const mit = isMagic
      ? 1 - stats.magicResist / 100
      : 100 / (100 + stats.armor * 5.5);
    let dmg = Math.max(5, Math.round(rawDmg * mit));

    // Taunt reflect (Balk E / E38)
    if (p.tauntReflectTimer > 0) {
      dmg = Math.round(dmg * 0.7);
      for (const e of this.enemies) {
        if (e.state !== 'dying' && Math.hypot(e.x - p.x, e.z - p.z) < 5.5) {
          this.damageEnemy(e, p, Math.round(rawDmg * 1.4), false, 20);
        }
      }
    }

    p.hurtFlash = 0.14;
    p.shieldRegenDelay = 1.6;

    // Taking damage breaks active melee/ranged combo streak and clears its temporary attack speed buff
    const comboReset = resetComboOnDamage(p.combo);
    p.combo = comboReset.state;
    if (comboReset.brokeCombo && comboReset.lostCount >= 5) {
      this.pushEvent(
        p.x,
        p.z,
        0,
        false,
        false,
        `COMBO LOST (${comboReset.lostCount})`,
        '#fb7185',
      );
    }

    if (p.shield > 0) {
      const absorbed = Math.min(p.shield, dmg);
      p.shield -= absorbed;
      dmg -= absorbed;
    }
    if (dmg > 0) {
      p.hp -= dmg;
      this.pushEvent(p.x, p.z, dmg, false, false, undefined, '#f87171');
    }

    if (p.hp <= 0) {
      // E40 Immortal Phoenix Mantle auto-revive once per room
      if (!p.a36PhoenixUsed && p.board.some((it) => it?.defId === 'E40')) {
        p.a36PhoenixUsed = true;
        p.hp = stats.maxHp;
        p.invulnTimer = 2.5;
        this.pushEvent(p.x, p.z, 0, true, true, 'PHOENIX REBIRTH', '#fbbf24');
        for (const e of this.enemies) {
          if (e.state !== 'dying') this.damageEnemy(e, p, 900, true, 250);
        }
        return;
      }

      p.hp = 0;
      p.alive = false;
      const hasLastStand = p.board.some((it) => it?.sockets.some((s) => s?.chipId === 'A77'));
      if (!hasLastStand && p.revivesLeft > 0) {
        p.revivesLeft -= 1;
        p.respawnTimer = 3.0;
        this.pushEvent(p.x, p.z, 0, false, false, 'REVIVING (3s)', '#fbbf24');
      } else {
        // Clockwork Curse if teammate still alive
        const otherAlive = Array.from(this.players.values()).some(
          (other) => other.id !== p.id && other.alive,
        );
        if (otherAlive && !hasLastStand && p.curseStacks < 2) {
          p.curseStacks += 1;
          p.respawnTimer = 5.0;
          this.pushEvent(p.x, p.z, 0, false, false, 'CLOCKWORK CURSE', '#c084fc');
        }
      }
    }
  }

  private handleStageClear(): void {
    const cfg = STAGE_CONFIGS[this.stageIndex] ?? STAGE_CONFIGS[0];
    const starBonus = this.starRating === 3 ? 1.3 : this.starRating === 2 ? 1.15 : 0.8;
    const reward = Math.round(cfg.goldReward * starBonus);
    this.teamGoldEarned += reward;

    if (this.stageIndex >= STAGE_CONFIGS.length - 1) {
      for (const p of this.players.values()) {
        p.gold += reward;
        p.attacking = false;
        p.moveX = 0;
        p.moveZ = 0;
        p.skillQueue = [];
      }
      this.enemies = [];
      this.projectiles = [];
      this.telegraphs = [];
      this.waveQueue = [];
      this.spotlightActive = false;
      this.phase = 'victory';
      return;
    }

    const nextCfg = STAGE_CONFIGS[this.stageIndex + 1];
    this.phase = 'intermission';
    this.projectiles = [];
    this.telegraphs = [];
    this.spotlightActive = false;

    for (const p of this.players.values()) {
      p.gold += reward;
      p.readyNextStage = false;
      // Grant 1 FREE reroll & reset reroll cost to 25G every intermission so builds feel exciting!
      p.shop.freeRerolls = ECONOMY_BALANCE_SHEET.freeRerollsPerStage;
      p.shop.rerollCost = ECONOMY_BALANCE_SHEET.baseRerollCost;
      p.shop.offers = generateShopOffers({
        heroId: p.heroId,
        act: nextCfg.act,
        board: p.board,
        shop: p.shop,
        souvenirs: p.souvenirs,
      });
      this.syncPlayerVitalsAfterBuildChange(p);
    }
  }

  public castActiveGearSkill(p: ServerPlayer, activeOrdinal: number): boolean {
    if (!p.alive || this.phase !== 'combat') return false;
    const activeSlots: { gridIndex: number; item: EquippedItem; def: (typeof EQUIPMENT_BY_ID)[string] }[] = [];
    for (let g = 0; g < 6; g++) {
      const it = p.board[g];
      if (!it) continue;
      const def = EQUIPMENT_BY_ID[it.defId];
      if (def?.activeName) {
        activeSlots.push({ gridIndex: g, item: it, def });
      }
    }
    const target = activeSlots[activeOrdinal];
    if (!target) return false;
    if ((p.itemCooldowns[target.gridIndex] ?? 0) > 0) return false;

    const stats = this.getPlayerStats(p);
    const cdrFactor = 1 - stats.cdr / 100;
    const baseCd = target.def.activeCooldown ?? 14;
    p.itemCooldowns[target.gridIndex] = Math.max(3.0, baseCd * cdrFactor);

    // Check A51 Active Pressure Valve on this item for bonus power
    let activePowerMult = 1.0;
    for (const s of target.item.sockets) {
      if (s?.chipId === 'A51') {
        activePowerMult += 0.35 * s.level;
      }
    }

    const id = target.def.id;
    const ang = p.aimAngle;
    const baseAtk = Math.round(stats.attackDamage * activePowerMult);
    const baseSpell = Math.round(stats.attackDamage * 1.8 * (1 + stats.spellAmp / 100) * activePowerMult);
    const label = target.def.activeName?.toUpperCase() ?? 'ACTIVE';

    // KINETIC ACTIVES
    if (id === 'E01' || id === 'E08') {
      p.steroidTimer = Math.max(p.steroidTimer, id === 'E08' ? 5.5 : 4.2);
      if (id === 'E08') this.healPlayer(p, Math.round(180 * activePowerMult));
      this.telegraphs.push({
        id: nextUid('tel'), ownerId: p.id, kind: 'ring', friendly: true,
        x: p.x, z: p.z, radius: 3.2, elapsed: 0, duration: 0.35, color: '#f59e0b', tickTimer: 0,
      });
      this.pushEvent(p.x, p.z, 0, false, true, label, '#f59e0b');
    } else if (id === 'E02' || id === 'E05') {
      const count = id === 'E05' ? 9 : 5;
      p.steroidTimer = Math.max(p.steroidTimer, 3.5);
      for (let i = 0; i < count; i++) {
        const offset = (i - (count - 1) / 2) * 0.14;
        this.spawnProjectile({
          ownerId: p.id, fromEnemy: false, x: p.x, z: p.z, angle: ang + offset,
          speed: 26, radius: 0.55, damage: Math.round(baseAtk * (id === 'E05' ? 1.45 : 1.25)),
          crit: true, toughnessDmg: 35, life: 0.85, color: '#fbbf24', kind: 'blade',
          pierceLeft: 4, ricochetLeft: 0, stats,
        });
      }
      this.pushEvent(p.x, p.z, 0, true, false, label, '#fbbf24');
    } else if (id === 'E03' || id === 'E07' || id === 'E09') {
      const dmgMult = id === 'E09' ? 4.8 : id === 'E07' ? 3.0 : 2.3;
      this.spawnProjectile({
        ownerId: p.id, fromEnemy: false, x: p.x, z: p.z, angle: ang,
        speed: 36, radius: id === 'E09' ? 1.25 : 0.85, damage: Math.round(baseAtk * dmgMult),
        crit: true, toughnessDmg: id === 'E09' ? 280 : 180, life: 0.85,
        color: '#f59e0b', kind: 'beam', pierceLeft: 99, ricochetLeft: 0, stats,
      });
      this.pushEvent(p.x, p.z, 0, true, false, label, '#fde047');
    } else if (id === 'E04') {
      this.healPlayer(p, Math.round(170 * activePowerMult));
      p.steroidTimer = Math.max(p.steroidTimer, 4.0);
      this.pushEvent(p.x, p.z, 0, false, true, label, '#ef4444');
    } else if (id === 'E06') {
      this.telegraphs.push({
        id: nextUid('tel'), ownerId: p.id, kind: 'circle', friendly: true,
        x: p.x + Math.cos(ang) * 3.0, z: p.z + Math.sin(ang) * 3.0,
        radius: 4.5 * stats.aoeScale, elapsed: 0, duration: 0.25,
        color: '#f59e0b', damage: Math.round(baseAtk * 3.2), tickTimer: 0,
      });
      this.pushEvent(p.x, p.z, 0, true, false, label, '#f59e0b');
    } else if (id === 'E10') {
      p.steroidTimer = Math.max(p.steroidTimer, 5.0);
      for (let i = 0; i < 10; i++) {
        this.spawnProjectile({
          ownerId: p.id, fromEnemy: false, x: p.x, z: p.z,
          angle: (i / 10) * Math.PI * 2, speed: 18, radius: 0.72,
          damage: Math.round(baseAtk * 1.4), crit: true, toughnessDmg: 40,
          life: 4.2, color: '#fbbf24', kind: 'blade', pierceLeft: 99,
          ricochetLeft: 0, forceOrbit: true, stats,
        });
      }
      this.pushEvent(p.x, p.z, 0, true, false, label, '#fbbf24');
    }
    // ARCANE ACTIVES
    else if (id === 'E11' || id === 'E18') {
      p.mana = Math.min(stats.maxMana, p.mana + Math.round((id === 'E18' ? 240 : 165) * activePowerMult));
      this.telegraphs.push({
        id: nextUid('tel'), ownerId: p.id, kind: 'ring', friendly: true,
        x: p.x, z: p.z, radius: 5.2 * stats.aoeScale, elapsed: 0, duration: 0.35,
        color: '#6ea8fe', damage: Math.round(baseSpell * (id === 'E18' ? 1.8 : 1.1)), tickTimer: 0,
      });
      this.pushEvent(p.x, p.z, 0, false, true, label, '#6ea8fe');
    } else if (id === 'E12') {
      const rad = 6.2 * stats.aoeScale;
      this.telegraphs.push({
        id: nextUid('tel'), ownerId: p.id, kind: 'ring', friendly: true,
        x: p.x, z: p.z, radius: rad, elapsed: 0, duration: 0.35,
        color: '#38bdf8', damage: Math.round(baseSpell * 1.35), tickTimer: 0,
      });
      for (const e of this.enemies) {
        if (e.state !== 'dying' && Math.hypot(e.x - p.x, e.z - p.z) <= rad + e.radius) {
          e.slowTimer = Math.max(e.slowTimer, 3.6);
        }
      }
      this.pushEvent(p.x, p.z, 0, false, false, label, '#38bdf8');
    } else if (id === 'E13' || id === 'E16') {
      const tx = p.aimX;
      const tz = p.aimZ;
      const rad = (id === 'E16' ? 6.5 : 5.0) * stats.aoeScale;
      for (const e of this.enemies) {
        if (e.state !== 'dying' && Math.hypot(e.x - tx, e.z - tz) <= rad) {
          e.x += (tx - e.x) * 0.65;
          e.z += (tz - e.z) * 0.65;
        }
      }
      this.telegraphs.push({
        id: nextUid('tel'), ownerId: p.id, kind: 'circle', friendly: true,
        x: tx, z: tz, radius: rad, elapsed: 0, duration: 0.38,
        color: '#818cf8', damage: Math.round(baseSpell * (id === 'E16' ? 2.1 : 1.4)), tickTimer: 0,
      });
      this.pushEvent(tx, tz, 0, true, false, label, '#818cf8');
    } else if (id === 'E14' || id === 'E15') {
      this.healPlayer(p, Math.round((id === 'E15' ? 260 : 165) * activePowerMult));
      if (id === 'E15') p.mana = Math.min(stats.maxMana, p.mana + 180);
      this.telegraphs.push({
        id: nextUid('tel'), ownerId: p.id, kind: 'ring', friendly: true,
        x: p.x, z: p.z, radius: 5.5 * stats.aoeScale, elapsed: 0, duration: 0.35,
        color: '#a78bfa', damage: Math.round(baseSpell * 1.25), tickTimer: 0,
      });
      this.pushEvent(p.x, p.z, 0, false, true, label, '#a78bfa');
    } else if (id === 'E17') {
      const colors = ['#f5b342', '#38bdf8', '#f97316'];
      for (let i = 0; i < 3; i++) {
        this.spawnProjectile({
          ownerId: p.id, fromEnemy: false, x: p.x, z: p.z, angle: ang + (i - 1) * 0.22,
          speed: 22, radius: 0.72, damage: Math.round(baseSpell * 1.2),
          crit: true, toughnessDmg: 55, life: 0.9, color: colors[i], kind: 'orb',
          pierceLeft: 3, ricochetLeft: 2, stats,
        });
      }
      this.pushEvent(p.x, p.z, 0, true, false, label, '#60a5fa');
    } else if (id === 'E19') {
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        this.telegraphs.push({
          id: nextUid('tel'), ownerId: p.id, kind: 'circle', friendly: true,
          x: p.aimX + Math.cos(a) * 2.2, z: p.aimZ + Math.sin(a) * 2.2,
          radius: 3.6 * stats.aoeScale, elapsed: -i * 0.14, duration: 0.42,
          color: '#60a5fa', damage: Math.round(baseSpell * 1.9), tickTimer: 0,
        });
      }
      this.pushEvent(p.aimX, p.aimZ, 0, true, false, label, '#60a5fa');
    } else if (id === 'E20') {
      p.cooldowns[0] = 0;
      p.cooldowns[1] = 0;
      p.cooldowns[2] = 0;
      p.mana = Math.min(stats.maxMana, p.mana + Math.round(stats.maxMana * 0.5));
      this.pushEvent(p.x, p.z, 0, false, true, label, '#818cf8');
    }
    // REACTOR ACTIVES
    else if (id === 'E21' || id === 'E25' || id === 'E29') {
      if (id === 'E21') {
        p.cooldowns[0] = Math.max(0, p.cooldowns[0] - 3.5);
        p.cooldowns[1] = Math.max(0, p.cooldowns[1] - 3.5);
        p.cooldowns[2] = Math.max(0, p.cooldowns[2] - 3.5);
        p.steroidTimer = Math.max(p.steroidTimer, 3.0);
      } else if (id === 'E25') {
        for (let i = 0; i < 4; i++) p.cooldowns[i] *= 0.5;
        p.shield += Math.round(220 * activePowerMult);
      } else {
        for (let i = 0; i < 4; i++) p.cooldowns[i] *= 0.4;
        this.healPlayer(p, Math.round(stats.maxHp * 0.3));
        p.mana = Math.min(stats.maxMana, p.mana + Math.round(stats.maxMana * 0.3));
      }
      this.pushEvent(p.x, p.z, 0, false, true, label, '#4fd1a5');
    } else if (id === 'E22' || id === 'E26') {
      const dist = id === 'E26' ? 7.2 : 5.5;
      p.x = Math.max(-ARENA_RADIUS + 1, Math.min(ARENA_RADIUS - 1, p.x + Math.cos(ang) * dist));
      p.z = Math.max(-ARENA_RADIUS + 1, Math.min(ARENA_RADIUS - 1, p.z + Math.sin(ang) * dist));
      p.invulnTimer = Math.max(p.invulnTimer, 0.45);
      p.steroidTimer = Math.max(p.steroidTimer, 3.0);
      this.telegraphs.push({
        id: nextUid('tel'), ownerId: p.id, kind: 'ring', friendly: true,
        x: p.x, z: p.z, radius: 4.5 * stats.aoeScale, elapsed: 0, duration: 0.3,
        color: '#34d399', damage: Math.round(baseSpell * 1.15), tickTimer: 0,
      });
      this.pushEvent(p.x, p.z, 0, false, false, label, '#34d399');
    } else if (id === 'E23' || id === 'E28' || id === 'E30') {
      const healAmt = Math.round((id === 'E28' ? 350 : id === 'E30' ? 320 : 150) * activePowerMult);
      for (const ally of this.players.values()) {
        if (!ally.alive) continue;
        this.healPlayer(ally, healAmt + (id === 'E28' ? Math.round(this.getPlayerStats(ally).maxHp * 0.15) : 0));
        ally.mana = Math.min(this.getPlayerStats(ally).maxMana, ally.mana + 95);
        if (id === 'E30') {
          ally.shield += 250;
          ally.steroidTimer = Math.max(ally.steroidTimer, 5.0);
        }
      }
      this.pushEvent(p.x, p.z, healAmt, false, true, label, '#4ade80');
    } else if (id === 'E24') {
      let hit = 0;
      for (const e of this.enemies) {
        if (e.state !== 'dying' && Math.hypot(e.x - p.x, e.z - p.z) <= 10.5) {
          this.damageEnemy(e, p, Math.round(baseSpell * 1.25), false, 35, 'ranged');
          this.pushEvent(e.x, e.z, 0, false, false, '⚡ARC', '#f5b342');
          hit++;
          if (hit >= 5) break;
        }
      }
      this.pushEvent(p.x, p.z, 0, false, false, label, '#f5b342');
    } else if (id === 'E27') {
      for (const ally of this.players.values()) {
        if (ally.alive) ally.steroidTimer = Math.max(ally.steroidTimer, 6.0);
      }
      this.pushEvent(p.x, p.z, 0, false, true, label, '#4fd1a5');
    }
    // BASTION ACTIVES
    else if (id === 'E31' || id === 'E32' || id === 'E36' || id === 'E37') {
      const shieldAmt = Math.round(
        (id === 'E37' ? 560 : id === 'E36' ? 450 : id === 'E31' ? 320 : 280) * activePowerMult,
      );
      p.shield += shieldAmt;
      if (id === 'E37') p.invulnTimer = Math.max(p.invulnTimer, 2.2);
      for (const e of this.enemies) {
        if (e.state !== 'dying') {
          const d = Math.hypot(e.x - p.x, e.z - p.z);
          if (d < 5.5 && d > 0.01) {
            e.x += ((e.x - p.x) / d) * 3.0;
            e.z += ((e.z - p.z) / d) * 3.0;
          }
        }
      }
      this.telegraphs.push({
        id: nextUid('tel'), ownerId: p.id, kind: 'ring', friendly: true,
        x: p.x, z: p.z, radius: 5.2, elapsed: 0, duration: 0.35, color: '#fb923c', tickTimer: 0,
      });
      this.pushEvent(p.x, p.z, shieldAmt, false, true, label, '#fb923c');
    } else if (id === 'E33' || id === 'E35' || id === 'E40') {
      const healAmt = id === 'E40' ? Math.round(stats.maxHp * 0.4) : id === 'E33' ? Math.round(240 * activePowerMult) : 0;
      if (healAmt > 0) this.healPlayer(p, healAmt);
      if (id === 'E35') p.shield += Math.round(320 * activePowerMult);
      const rad = 5.8 * stats.aoeScale;
      const dmg = Math.round((stats.maxHp * (id === 'E40' ? 0.28 : 0.16) + baseAtk) * activePowerMult);
      this.telegraphs.push({
        id: nextUid('tel'), ownerId: p.id, kind: 'ring', friendly: true,
        x: p.x, z: p.z, radius: rad, elapsed: 0, duration: 0.35,
        color: '#ef4444', damage: dmg, tickTimer: 0,
      });
      this.pushEvent(p.x, p.z, 0, true, true, label, '#f97316');
    } else if (id === 'E34' || id === 'E38') {
      p.tauntReflectTimer = Math.max(p.tauntReflectTimer, 5.0);
      if (id === 'E38') p.shield += Math.round(400 * activePowerMult);
      for (const e of this.enemies) {
        if (e.state !== 'dying' && Math.hypot(e.x - p.x, e.z - p.z) < 9.5) {
          e.tauntedBy = p.id;
          e.tauntTimer = 4.5;
        }
      }
      const spikes = id === 'E38' ? 12 : 8;
      for (let i = 0; i < spikes; i++) {
        this.spawnProjectile({
          ownerId: p.id, fromEnemy: false, x: p.x, z: p.z,
          angle: (i / spikes) * Math.PI * 2, speed: 18, radius: 0.55,
          damage: Math.round((65 + stats.armor * 4.2) * activePowerMult),
          crit: false, toughnessDmg: 35, life: 0.6, color: '#e06c55', kind: 'blade',
          pierceLeft: 4, ricochetLeft: 0, stats,
        });
      }
      this.pushEvent(p.x, p.z, 0, false, false, label, '#e06c55');
    } else if (id === 'E39') {
      p.shield += Math.round(650 * activePowerMult);
      this.telegraphs.push({
        id: nextUid('tel'), ownerId: p.id, kind: 'circle', friendly: true,
        x: p.x, z: p.z, radius: 6.5 * stats.aoeScale, elapsed: 0, duration: 0.35,
        color: '#f97316', damage: Math.round(stats.maxHp * 0.25 * activePowerMult), tickTimer: 0,
      });
      this.pushEvent(p.x, p.z, 0, true, false, label, '#f97316');
    } else {
      this.healPlayer(p, 180);
      this.pushEvent(p.x, p.z, 0, false, true, label, '#d4b26a');
    }

    return true;
  }

  private pushEvent(
    x: number,
    z: number,
    amount: number,
    crit: boolean,
    heal: boolean,
    label: string | undefined,
    color: string,
  ): void {
    if (this.pendingEvents.length > 40) return;
    this.pendingEvents.push({
      id: this.eventIdSeq++,
      x: Number(x.toFixed(1)),
      z: Number(z.toFixed(1)),
      amount,
      crit,
      heal,
      label,
      color,
    });
  }

  public getSnapshot(consumeEvents = true): NetRoomSnapshot {
    const cfg = STAGE_CONFIGS[this.stageIndex] ?? STAGE_CONFIGS[0];
    const players: NetPlayerState[] = Array.from(this.players.values()).map((p) => {
      const stats = this.getPlayerStats(p);
      const hero = HEROES[p.heroId];
      const cdrFactor = 1 - stats.cdr / 100;
      const cursedMaxHp = Math.max(
        1,
        Math.round(stats.maxHp * Math.max(0.4, 1 - p.curseStacks * 0.2)),
      );
      const itemMaxCooldowns = p.board.map((it) => {
        if (!it) return 0;
        const def = EQUIPMENT_BY_ID[it.defId];
        if (!def?.activeName) return 0;
        return Number(Math.max(3.0, (def.activeCooldown ?? 14) * cdrFactor).toFixed(2));
      });
      return {
        id: p.id,
        name: p.name,
        heroId: p.heroId,
        buildPresetId: p.buildPresetId,
        avatarSigil: p.avatarSigil,
        ready: this.phase === 'intermission' ? p.readyNextStage : p.ready,
        isHost: p.isHost,
        connected: p.connected,
        lastProcessedSeq: p.lastProcessedSeq,
        dashTimer: Number(p.dashTimer.toFixed(2)),
        x: Number(p.x.toFixed(2)),
        z: Number(p.z.toFixed(2)),
        vx: Number(p.vx.toFixed(2)),
        vz: Number(p.vz.toFixed(2)),
        aimAngle: Number(p.aimAngle.toFixed(2)),
        hp: Math.round(p.hp),
        maxHp: cursedMaxHp,
        shield: Math.round(p.shield),
        maxShield: stats.maxShield,
        mana: Math.round(p.mana),
        maxMana: stats.maxMana,
        alive: p.alive,
        revivesLeft: p.revivesLeft,
        curseStacks: p.curseStacks,
        cooldowns: p.cooldowns.map((c) => Number(c.toFixed(2))) as [number, number, number, number, number],
        maxCooldowns: [
          Number((hero.skills[0].cooldown * cdrFactor * (stats.singleKeyPianist ? 0.35 : 1)).toFixed(2)),
          Number((hero.skills[1].cooldown * cdrFactor).toFixed(2)),
          Number((hero.skills[2].cooldown * cdrFactor).toFixed(2)),
          Number((hero.skills[3].cooldown * cdrFactor).toFixed(2)),
          Number(Math.max(1.1, 3.2 * cdrFactor).toFixed(2)),
        ],
        itemCooldowns: p.itemCooldowns.map((c) => Number(c.toFixed(2))),
        itemMaxCooldowns,
        gold: p.gold,
        level: p.level,
        xp: p.xp,
        souvenirs: p.souvenirs,
        doorPrizeChoices: p.doorPrizeChoices.length > 0 ? p.doorPrizeChoices : undefined,
        board: p.board,
        shop: p.shop,
        stats,
        damageDealt: p.damageDealt,
        kills: p.kills,
        attackFlash: Number(p.attackFlash.toFixed(2)),
        hurtFlash: Number(p.hurtFlash.toFixed(2)),
        comboCount: p.combo.count,
        comboTimer: Number(p.combo.timer.toFixed(2)),
        comboMaxTimer: p.combo.maxTimer,
        comboStyle: p.combo.style,
        comboTier: p.combo.tier,
        comboRank: p.combo.rank,
        comboAttackSpeedBonus: p.combo.attackSpeedBonus,
        bestCombo: p.combo.bestCombo,
      };
    });

    const enemies: NetEnemyState[] = this.enemies.map((e) => ({
      id: e.id,
      archetype: e.archetype,
      name: e.name,
      isBoss: e.isBoss,
      x: Number(e.x.toFixed(2)),
      z: Number(e.z.toFixed(2)),
      facing: Number(e.facing.toFixed(2)),
      radius: e.radius,
      hp: Math.round(e.hp),
      maxHp: e.maxHp,
      armor: e.armor,
      toughness: Math.round(e.toughness),
      maxToughness: e.maxToughness,
      shellBroken: e.shellBroken,
      phase: e.phase,
      state: e.state,
      stateTimer: Number(e.stateTimer.toFixed(2)),
      hitFlash: Number(e.hitFlash.toFixed(2)),
    }));

    const projectiles: NetProjectileState[] = this.projectiles.map((pr) => ({
      id: pr.id,
      ownerId: pr.ownerId,
      fromEnemy: pr.fromEnemy,
      x: Number(pr.x.toFixed(2)),
      z: Number(pr.z.toFixed(2)),
      vx: Number(pr.vx.toFixed(1)),
      vz: Number(pr.vz.toFixed(1)),
      radius: pr.radius,
      color: pr.color,
      kind: pr.kind,
      orbiting: pr.orbiting,
    }));

    const telegraphs: NetTelegraphState[] = this.telegraphs
      .filter((t) => t.elapsed >= 0)
      .map((t) => ({
        id: t.id,
        kind: t.kind,
        friendly: t.friendly,
        x: Number(t.x.toFixed(2)),
        z: Number(t.z.toFixed(2)),
        tx: t.tx !== undefined ? Number(t.tx.toFixed(2)) : undefined,
        tz: t.tz !== undefined ? Number(t.tz.toFixed(2)) : undefined,
        radius: t.radius,
        progress: Number(Math.min(1, t.elapsed / Math.max(0.01, t.duration)).toFixed(2)),
        color: t.color,
        label: t.label,
      }));

    const events = this.pendingEvents;
    if (consumeEvents) {
      this.pendingEvents = [];
    }

    const remainingWaveCount = this.waveQueue.reduce((sum, w) => sum + w.count, 0);

    return {
      code: this.code,
      roomName: this.roomName,
      broadcasting: this.broadcasting,
      phase: this.phase,
      difficulty: this.difficulty,
      act: cfg.act,
      stage: cfg.stage,
      roomTitle: cfg.title,
      stageTimer: Number(this.stageTimer.toFixed(1)),
      stageLimit: cfg.timeLimit,
      overtime: this.overtime,
      starRating: this.starRating,
      teamGoldEarned: this.teamGoldEarned,
      enemiesRemaining: enemies.filter((e) => e.state !== 'dying').length + remainingWaveCount,
      spotlightActive: this.spotlightActive,
      spotlightX: Number(this.spotlightX.toFixed(2)),
      spotlightZ: Number(this.spotlightZ.toFixed(2)),
      spotlightRadius: this.spotlightRadius,
      players,
      enemies,
      projectiles,
      telegraphs,
      events,
      serverTick: this.serverTick,
      serverTime: Date.now(),
      udpSyncPort: this.udpSyncPort,
    };
  }
}
