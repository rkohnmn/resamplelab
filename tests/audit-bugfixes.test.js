/** Regression coverage for audit bugfixes. Run from repo root: node --test tests/audit-bugfixes.test.js */
import test from "node:test";
import assert from "node:assert/strict";

import {
  classicalOneSampleT,
  classicalWelchTwoSampleT,
  classicalPairedT,
  classicalOneProportion,
  classicalTwoProportions,
  classicalRegressionSlope
} from "../js/classical-engine.js";
import { runPermutationAnalysis } from "../js/inference-engine.js";
import { generateReadableReport } from "../js/exporters.js";
import { encodeShareableHashState, decodeShareableHashState } from "../js/storage.js";

test("zero-SE classical tests reject a false null instead of reporting p = 1", () => {
  const one = classicalOneSampleT([5, 5, 5, 5, 5], { nullValue: 0 });
  assert.equal(one.se, 0);
  assert.equal(one.testStatistic, Infinity);
  assert.equal(one.pValue, 0);

  const welch = classicalWelchTwoSampleT([1, 1, 1], [3, 3, 3], { nullValue: 0 });
  assert.equal(welch.se, 0);
  assert.equal(welch.testStatistic, -Infinity);
  assert.equal(welch.pValue, 0);

  const paired = classicalPairedT([{ x: 5, y: 3 }, { x: 5, y: 3 }, { x: 5, y: 3 }], { nullValue: 0 });
  assert.equal(paired.testStatistic, Infinity);
  assert.equal(paired.pValue, 0);

  const sameMean = classicalOneSampleT([5, 5, 5, 5], { nullValue: 5 });
  assert.equal(sameMean.testStatistic, 0);
  assert.equal(sameMean.pValue, 1);
});

test("zero-SE proportion and slope tests stay directionally valid", () => {
  const prop = classicalOneProportion([1, 1, 1, 1, 1], { nullValue: 0 });
  assert.equal(prop.testStatistic, Infinity);
  assert.equal(prop.pValue, 0);

  const two = classicalTwoProportions([1, 1, 1, 1], [0, 0, 0, 0], { nullValue: 0.25 });
  assert.equal(two.se, 0);
  assert.equal(two.testStatistic, Infinity);
  assert.equal(two.pValue, 0);

  const slope = classicalRegressionSlope(
    [{ x: 1, y: 2 }, { x: 2, y: 4 }, { x: 3, y: 6 }, { x: 4, y: 8 }],
    { nullValue: 0 }
  );
  assert.equal(slope.se, 0);
  assert.equal(slope.testStatistic, Infinity);
  assert.equal(slope.pValue, 0);
});

test("ANOVA permutation accepts an infinite observed F when groups are perfectly separated", () => {
  const res = runPermutationAnalysis({
    statisticId: "anova_f",
    dataPayload: [[1, 1, 1, 1], [4, 4, 4, 4], [9, 9, 9, 9]],
    replicates: 200,
    seed: 11,
    useExactIfAvailable: false
  });
  assert.equal(res.valid !== false, true);
  assert.equal(res.observedStatistic, Infinity);
  assert.ok(res.pValue > 0 && res.pValue < 0.2);
  assert.ok(res.distributionObject.values.length > 0);
});

test("readable reports refuse failed analyses instead of throwing", () => {
  const failed = runPermutationAnalysis({
    statisticId: "anova_f",
    dataPayload: [[1, 1, 1], [2, 2, 2]],
    replicates: 40,
    seed: 3
  });
  // Perfectly separated constant groups now succeed; a mismatched payload still fails closed.
  const mismatch = runPermutationAnalysis({
    statisticId: "anova_f",
    dataPayload: [1, 2, 3, 4, 5],
    replicates: 40
  });
  assert.equal(mismatch.valid, false);
  assert.match(generateReadableReport(mismatch), /Could not compute|valid observed/i);
  assert.doesNotThrow(() => generateReadableReport(failed));
});

test("shareable hash round-trip keeps sampling, bootstrap, and permutation controls", () => {
  const state = {
    dest: "bootstrap",
    mode: "technical",
    samp: { popDistId: "exponential", n: 40, B: 500, seed: 99 },
    boot: { presetId: "mercury_fish_levels", statId: "median", B: 1500, seed: 77 },
    perm: { presetId: "small_exact_drug_pilot", statId: "diff_means", B: 800, seed: 55 }
  };
  assert.deepEqual(decodeShareableHashState(encodeShareableHashState(state)), state);
});
