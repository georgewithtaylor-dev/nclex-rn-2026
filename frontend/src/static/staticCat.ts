/**
 * 浏览器端 CAT / IRT（PCM + EAP）自适应出题引擎。
 * 精确对应 backend/app/engines/cat_engine.py，仅用于 VITE_STATIC_MODE=true 静态体验版。
 */

export const PASSING_LOGIT = 0.0;
export const CAT_MIN_ITEMS = 85;
export const CAT_MAX_ITEMS = 150;
export const CAT_PRETEST_TARGET = 15;
export const CAT_TIME_LIMIT_SECONDS = 18000;

export const TARGET_WEIGHTS: Record<string, number> = {
  MOC: 0.18,
  SIPC: 0.13,
  HPM: 0.09,
  PI_PSY: 0.09,
  BCC: 0.09,
  PPT: 0.16,
  RRP: 0.12,
  PA: 0.14,
};

const THETA_MIN = -4.0;
const THETA_MAX = 4.0;
const GRID_POINTS = 81;
const PRIOR_MEAN = 0.0;
const PRIOR_SD = 1.25;
const Z_95 = 1.96;

const THETA_GRID: number[] = Array.from(
  { length: GRID_POINTS },
  (_, i) => THETA_MIN + (i * (THETA_MAX - THETA_MIN)) / (GRID_POINTS - 1)
);
const PRIOR_WEIGHTS: number[] = THETA_GRID.map((t) =>
  Math.exp(-0.5 * ((t - PRIOR_MEAN) / PRIOR_SD) ** 2)
);
const PRIOR_SUM = PRIOR_WEIGHTS.reduce((acc, w) => acc + w, 0);
const PRIOR_PROBS: number[] = PRIOR_WEIGHTS.map((w) => w / PRIOR_SUM);

function stepThresholds(difficulty: number, maxScore: number): number[] {
  const m = Math.max(1, Math.floor(maxScore));
  if (m === 1) return [difficulty];
  return Array.from({ length: m }, (_, j) => difficulty - 0.5 + j / (m - 1));
}

export function pcmProbabilities(theta: number, difficulty: number, maxScore: number): number[] {
  const thresholds = stepThresholds(difficulty, maxScore);
  const etas: number[] = [0.0];
  let cumulative = 0.0;
  for (const tau of thresholds) {
    cumulative += theta - tau;
    etas.push(cumulative);
  }
  const maxEta = Math.max(...etas);
  const exps = etas.map((e) => Math.exp(e - maxEta));
  const denom = exps.reduce((a, b) => a + b, 0);
  return exps.map((e) => e / denom);
}

export function itemFisherInformation(theta: number, difficulty: number, maxScore: number): number {
  const probs = pcmProbabilities(theta, difficulty, maxScore);
  let expected = 0;
  for (let k = 0; k < probs.length; k++) expected += k * probs[k];
  let variance = 0;
  for (let k = 0; k < probs.length; k++) variance += (k - expected) ** 2 * probs[k];
  return variance;
}

function erfApprox(x: number): number {
  const sign = x < 0 ? -1 : 1;
  const ax = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * ax);
  const y =
    1 -
    ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t +
      0.254829592) *
      t *
      Math.exp(-ax * ax);
  return sign * y;
}

export function estimateAbilityEapFull(
  scoredRecords: Array<[difficulty: number, earned: number, maxScore: number]>
): [theta: number, se: number, passProb: number] {
  if (scoredRecords.length === 0) return [0.0, PRIOR_SD, 0.5];

  const logPosteriors = THETA_GRID.map((theta, idx) => {
    let logP = Math.log(Math.max(PRIOR_PROBS[idx], 1e-300));
    for (const [diff, earned, maxS] of scoredRecords) {
      const m = Math.max(1, Math.floor(maxS));
      const k = Math.max(0, Math.min(m, Math.round(earned)));
      const probs = pcmProbabilities(theta, Number(diff), m);
      logP += Math.log(Math.max(probs[k], 1e-300));
    }
    return logP;
  });

  const maxLp = Math.max(...logPosteriors);
  const weights = logPosteriors.map((lp) => Math.exp(lp - maxLp));
  const totalW = weights.reduce((a, b) => a + b, 0);
  const posteriors = weights.map((w) => w / totalW);

  let thetaHat = 0;
  for (let i = 0; i < THETA_GRID.length; i++) thetaHat += THETA_GRID[i] * posteriors[i];
  let variance = 0;
  for (let i = 0; i < THETA_GRID.length; i++) variance += (THETA_GRID[i] - thetaHat) ** 2 * posteriors[i];
  const seHat = Math.sqrt(Math.max(variance, 1e-6));

  let passProb = 0;
  for (let i = 0; i < THETA_GRID.length; i++) {
    const t = THETA_GRID[i];
    if (t > PASSING_LOGIT + 1e-12) passProb += posteriors[i];
    else if (Math.abs(t - PASSING_LOGIT) <= 1e-12) passProb += 0.5 * posteriors[i];
  }
  passProb = Math.max(0, Math.min(1, passProb));

  return [
    Math.round(thetaHat * 10000) / 10000,
    Math.round(seHat * 10000) / 10000,
    Math.round(passProb * 10000) / 10000,
  ];
}

export function estimateAbilityEap(
  scoredRecords: Array<[difficulty: number, earned: number, maxScore: number]>
): [theta: number, se: number] {
  const [theta, se] = estimateAbilityEapFull(scoredRecords);
  return [theta, se];
}

export function computeLikelihoodLevel(theta: number, se: number, passProb: number): string {
  const ciLow = theta - Z_95 * se;
  const ciHigh = theta + Z_95 * se;
  if (ciLow > PASSING_LOGIT || passProb >= 0.85) return 'very_high';
  if (passProb >= 0.65) return 'high';
  if (ciHigh < PASSING_LOGIT || passProb < 0.4) return 'low';
  return 'borderline';
}

export function computeReadinessLevel(theta: number, se: number, _accuracyRate = 0): string {
  const passProbApprox = 0.5 * (1 + erfApprox((theta - PASSING_LOGIT) / (Math.max(se, 1e-6) * Math.SQRT2)));
  return computeLikelihoodLevel(theta, se, passProbApprox);
}

export function evaluateCatStopping(
  totalAnswered: number,
  scoredAnswered: number,
  theta: number,
  se: number,
  elapsedSeconds: number,
  insideCaseStudy = false,
  poolExhausted = false
): [shouldStop: boolean, stopReason: string | null, passingResult: string] {
  const finalResult = theta >= PASSING_LOGIT ? 'pass' : 'fail';
  if (elapsedSeconds >= CAT_TIME_LIMIT_SECONDS) return [true, 'time_expired', finalResult];
  if (poolExhausted) return [true, 'pool_exhausted', finalResult];
  if (insideCaseStudy) return [false, null, 'pending'];
  if (totalAnswered >= CAT_MAX_ITEMS) return [true, 'max_items_reached', finalResult];
  if (totalAnswered >= CAT_MIN_ITEMS && scoredAnswered >= 1) {
    if (theta - Z_95 * se > PASSING_LOGIT) return [true, 'confidence_pass', 'pass'];
    if (theta + Z_95 * se < PASSING_LOGIT) return [true, 'confidence_fail', 'fail'];
  }
  return [false, null, 'pending'];
}

export interface CatCandidate {
  id: number;
  case_study_id: number | null;
  case_step: number | null;
  client_needs_code: string;
  difficulty: number;
  max_score: number;
}

export function selectNextCatQuestion<T extends CatCandidate>(
  currentTheta: number,
  answeredIds: Set<number>,
  categoryCounts: Record<string, number>,
  candidateQuestions: T[],
  caseStudiesUsed: Set<number>,
  totalAnswered: number,
  activeCaseStudyId: number | null = null,
  caseCheckpoints: number[] = [10, 38, 66]
): T | null {
  const remaining = candidateQuestions.filter((q) => !answeredIds.has(q.id));
  if (remaining.length === 0) return null;

  if (activeCaseStudyId !== null) {
    const caseRem = remaining
      .filter((q) => q.case_study_id === activeCaseStudyId)
      .sort((a, b) => (a.case_step ?? 999) - (b.case_step ?? 999) || a.id - b.id);
    if (caseRem.length > 0) return caseRem[0];
  }

  if (
    caseStudiesUsed.size < 3 &&
    caseCheckpoints.slice(caseStudiesUsed.size).some((cp) => totalAnswered >= cp)
  ) {
    const groups = new Map<number, T[]>();
    for (const q of remaining) {
      if (q.case_study_id !== null && !caseStudiesUsed.has(q.case_study_id)) {
        const list = groups.get(q.case_study_id) || [];
        list.push(q);
        groups.set(q.case_study_id, list);
      }
    }
    const viable = [...groups.values()].filter((qs) => qs.length >= 6);
    if (viable.length > 0) {
      const chosen = viable[Math.floor(Math.random() * viable.length)];
      chosen.sort((a, b) => (a.case_step ?? 999) - (b.case_step ?? 999) || a.id - b.id);
      return chosen[0];
    }
  }

  const standalone = remaining.filter((q) => q.case_study_id === null);
  const pool = standalone.length > 0 ? standalone : remaining;

  const totalSeen = Math.max(
    1,
    Object.values(categoryCounts).reduce((a, b) => a + b, 0)
  );
  const availableCodes = [...new Set(pool.map((q) => q.client_needs_code))].sort();
  availableCodes.sort((a, b) => {
    const defA = (TARGET_WEIGHTS[a] ?? 0.1) - (categoryCounts[a] ?? 0) / totalSeen;
    const defB = (TARGET_WEIGHTS[b] ?? 0.1) - (categoryCounts[b] ?? 0) / totalSeen;
    return defB - defA;
  });
  const targetPool =
    availableCodes.length > 0
      ? pool.filter((q) => q.client_needs_code === availableCodes[0])
      : pool;

  const scored = targetPool
    .map((q) => ({ info: itemFisherInformation(currentTheta, q.difficulty, q.max_score), q }))
    .sort((a, b) => b.info - a.info);
  const topK = scored.slice(0, 3);
  return topK[Math.floor(Math.random() * topK.length)].q;
}
