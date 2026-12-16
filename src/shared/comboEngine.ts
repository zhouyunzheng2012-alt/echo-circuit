/**
 * Pure, decoupled real-time melee & ranged combo strike engine.
 * Tracks consecutive landed hits, awards escalating temporary Attack Speed buffs,
 * rewards melee+ranged hybrid chains, decays after a brief window without hits,
 * and immediately resets when the player takes damage.
 */

export type StrikeKind = 'melee' | 'ranged';
export type ComboStyle = 'none' | 'melee' | 'ranged' | 'hybrid';
export type ComboRank = '' | 'D' | 'B' | 'A' | 'S';

export interface ComboTierDef {
  tier: number;
  minHits: number;
  rank: ComboRank;
  attackSpeedBonus: number; // percentage, e.g. 15 => +15%
}

export const COMBO_DECAY_SEC = 4.0;
export const HYBRID_COMBO_BONUS = 10; // extra +10% attack speed when mixing melee & ranged hits

export const COMBO_TIERS: readonly ComboTierDef[] = [
  { tier: 1, minHits: 5, rank: 'D', attackSpeedBonus: 15 },
  { tier: 2, minHits: 12, rank: 'B', attackSpeedBonus: 30 },
  { tier: 3, minHits: 25, rank: 'A', attackSpeedBonus: 50 },
  { tier: 4, minHits: 45, rank: 'S', attackSpeedBonus: 75 },
] as const;

export interface ComboState {
  count: number;
  timer: number;
  maxTimer: number;
  meleeHits: number;
  rangedHits: number;
  style: ComboStyle;
  tier: number;
  rank: ComboRank;
  attackSpeedBonus: number;
  bestCombo: number;
}

export interface ComboHitResult {
  state: ComboState;
  tierUp: boolean;
  newTier: number;
  rank: ComboRank;
  attackSpeedBonus: number;
  becameHybrid: boolean;
}

export interface ComboResetResult {
  state: ComboState;
  brokeCombo: boolean;
  lostCount: number;
}

export function createInitialComboState(bestCombo = 0): ComboState {
  return {
    count: 0,
    timer: 0,
    maxTimer: COMBO_DECAY_SEC,
    meleeHits: 0,
    rangedHits: 0,
    style: 'none',
    tier: 0,
    rank: '',
    attackSpeedBonus: 0,
    bestCombo,
  };
}

export function getComboTierDef(count: number): ComboTierDef | null {
  let matched: ComboTierDef | null = null;
  for (const def of COMBO_TIERS) {
    if (count >= def.minHits) {
      matched = def;
    }
  }
  return matched;
}

export function computeComboStyle(meleeHits: number, rangedHits: number): ComboStyle {
  if (meleeHits > 0 && rangedHits > 0) return 'hybrid';
  if (meleeHits > 0) return 'melee';
  if (rangedHits > 0) return 'ranged';
  return 'none';
}

export function getComboAttackSpeedBonus(count: number, style: ComboStyle): number {
  const tierDef = getComboTierDef(count);
  const baseBonus = tierDef ? tierDef.attackSpeedBonus : 0;
  // Hybrid bonus kicks in once the player has reached at least Tier 1 (5+ hits) or chained both styles with 3+ hits
  const hybridBonus = style === 'hybrid' && count >= 3 ? HYBRID_COMBO_BONUS : 0;
  return baseBonus + hybridBonus;
}

export function registerComboHit(state: ComboState, kind: StrikeKind): ComboHitResult {
  const prevTier = state.tier;
  const prevStyle = state.style;

  const nextCount = state.count + 1;
  const nextMelee = state.meleeHits + (kind === 'melee' ? 1 : 0);
  const nextRanged = state.rangedHits + (kind === 'ranged' ? 1 : 0);
  const nextStyle = computeComboStyle(nextMelee, nextRanged);
  const tierDef = getComboTierDef(nextCount);
  const nextTier = tierDef ? tierDef.tier : 0;
  const nextRank: ComboRank = tierDef ? tierDef.rank : '';
  const nextBonus = getComboAttackSpeedBonus(nextCount, nextStyle);
  const nextBest = Math.max(state.bestCombo, nextCount);

  const nextState: ComboState = {
    count: nextCount,
    timer: COMBO_DECAY_SEC,
    maxTimer: COMBO_DECAY_SEC,
    meleeHits: nextMelee,
    rangedHits: nextRanged,
    style: nextStyle,
    tier: nextTier,
    rank: nextRank,
    attackSpeedBonus: nextBonus,
    bestCombo: nextBest,
  };

  return {
    state: nextState,
    tierUp: nextTier > prevTier,
    newTier: nextTier,
    rank: nextRank,
    attackSpeedBonus: nextBonus,
    becameHybrid: prevStyle !== 'hybrid' && nextStyle === 'hybrid' && nextCount >= 3,
  };
}

export function stepComboTimer(state: ComboState, dt: number): ComboState {
  if (state.count <= 0) return state;
  const nextTimer = state.timer - Math.max(0, dt);
  if (nextTimer <= 0) {
    return createInitialComboState(state.bestCombo);
  }
  return {
    ...state,
    timer: nextTimer,
  };
}

export function resetComboOnDamage(state: ComboState): ComboResetResult {
  if (state.count <= 0) {
    return {
      state,
      brokeCombo: false,
      lostCount: 0,
    };
  }
  const lostCount = state.count;
  return {
    state: createInitialComboState(state.bestCombo),
    brokeCombo: true,
    lostCount,
  };
}
