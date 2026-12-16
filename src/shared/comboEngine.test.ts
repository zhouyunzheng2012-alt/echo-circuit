import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  COMBO_DECAY_SEC,
  HYBRID_COMBO_BONUS,
  createInitialComboState,
  registerComboHit,
  stepComboTimer,
  resetComboOnDamage,
} from './comboEngine.ts';

describe('comboEngine', () => {
  it('increments melee and ranged hits and transitions to hybrid style', () => {
    let state = createInitialComboState();

    const r1 = registerComboHit(state, 'melee');
    state = r1.state;
    assert.equal(state.count, 1);
    assert.equal(state.style, 'melee');
    assert.equal(state.tier, 0);
    assert.equal(state.attackSpeedBonus, 0);

    const r2 = registerComboHit(state, 'ranged');
    state = r2.state;
    assert.equal(state.count, 2);
    assert.equal(state.style, 'hybrid');
    assert.equal(state.attackSpeedBonus, 0);

    const r3 = registerComboHit(state, 'melee');
    state = r3.state;
    assert.equal(state.count, 3);
    assert.equal(state.style, 'hybrid');
    assert.equal(state.attackSpeedBonus, HYBRID_COMBO_BONUS);
    assert.equal(r3.becameHybrid, false);
  });

  it('grants escalating attack speed buffs at tiers 5, 12, 25, and 45', () => {
    let state = createInitialComboState();
    let tierUps: number[] = [];

    for (let i = 1; i <= 45; i++) {
      const res = registerComboHit(state, 'ranged');
      state = res.state;
      if (res.tierUp) tierUps.push(i);
      if (i === 5) {
        assert.equal(state.rank, 'D');
        assert.equal(state.attackSpeedBonus, 15);
      }
      if (i === 12) {
        assert.equal(state.rank, 'B');
        assert.equal(state.attackSpeedBonus, 30);
      }
      if (i === 25) {
        assert.equal(state.rank, 'A');
        assert.equal(state.attackSpeedBonus, 50);
      }
      if (i === 45) {
        assert.equal(state.rank, 'S');
        assert.equal(state.attackSpeedBonus, 75);
      }
    }

    assert.deepEqual(tierUps, [5, 12, 25, 45]);
    assert.equal(state.bestCombo, 45);

    // Adding one melee hit upgrades to hybrid (+10% extra => +85% total)
    const hybridRes = registerComboHit(state, 'melee');
    assert.equal(hybridRes.becameHybrid, true);
    assert.equal(hybridRes.state.style, 'hybrid');
    assert.equal(hybridRes.state.attackSpeedBonus, 85);
    assert.equal(hybridRes.state.bestCombo, 46);
  });

  it('decays cleanly after COMBO_DECAY_SEC without hits while preserving bestCombo', () => {
    let state = createInitialComboState();
    for (let i = 0; i < 6; i++) {
      state = registerComboHit(state, 'melee').state;
    }
    assert.equal(state.count, 6);
    assert.equal(state.timer, COMBO_DECAY_SEC);

    state = stepComboTimer(state, COMBO_DECAY_SEC * 0.5);
    assert.equal(state.count, 6);
    assert.ok(state.timer > 0);

    // Another hit refreshes timer
    state = registerComboHit(state, 'melee').state;
    assert.equal(state.timer, COMBO_DECAY_SEC);
    assert.equal(state.count, 7);

    // Letting it fully expire clears combo & buff but keeps bestCombo
    state = stepComboTimer(state, COMBO_DECAY_SEC + 0.1);
    assert.equal(state.count, 0);
    assert.equal(state.tier, 0);
    assert.equal(state.attackSpeedBonus, 0);
    assert.equal(state.style, 'none');
    assert.equal(state.bestCombo, 7);
  });

  it('immediately resets combo and buff when taking damage while preserving bestCombo', () => {
    let state = createInitialComboState();
    for (let i = 0; i < 14; i++) {
      state = registerComboHit(state, i % 2 === 0 ? 'melee' : 'ranged').state;
    }
    assert.equal(state.count, 14);
    assert.equal(state.attackSpeedBonus, 40); // 30% Tier 2 + 10% hybrid

    const reset = resetComboOnDamage(state);
    assert.equal(reset.brokeCombo, true);
    assert.equal(reset.lostCount, 14);
    assert.equal(reset.state.count, 0);
    assert.equal(reset.state.tier, 0);
    assert.equal(reset.state.attackSpeedBonus, 0);
    assert.equal(reset.state.style, 'none');
    assert.equal(reset.state.bestCombo, 14);

    // Calling reset again at 0 reports brokeCombo: false
    const noop = resetComboOnDamage(reset.state);
    assert.equal(noop.brokeCombo, false);
    assert.equal(noop.lostCount, 0);
  });
});
