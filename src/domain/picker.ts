import type { Topic } from './types';

export interface PickTopicOptions {
  includeMastered?: boolean;
  weighted?: boolean;
  getProgress?: (topicId: string) => { confidence?: number; status?: string } | null | undefined;
  getSubjectTier?: (subjectId: string) => string | null | undefined;
  getWeight?: (topic: Topic) => number;
}

/**
 * Calculates the weight of a topic for the final stretch before exams.
 * Low confidence topics (1) and high-weightage tiers (Tier 1, Tier 2) receive higher weight.
 */
export function calculateTopicWeight(
  topic: Topic,
  getProgress?: (topicId: string) => { confidence?: number; status?: string } | null | undefined,
  getSubjectTier?: (subjectId: string) => string | null | undefined
): number {
  const progress = getProgress?.(topic.id);
  const confidence = progress?.confidence ?? 3; // 1-5 scale, default 3
  // Low confidence gets higher weight: conf 1 -> 5, conf 2 -> 4, conf 3 -> 3, conf 4 -> 2, conf 5 -> 1
  const confidenceWeight = Math.max(1, 6 - confidence);

  const tier = getSubjectTier?.(topic.subjectId) ?? 'Tier 3';
  let tierWeight = 2;
  if (tier.includes('1')) tierWeight = 4;
  else if (tier.includes('2')) tierWeight = 3;
  else if (tier.includes('3')) tierWeight = 2;
  else if (tier.includes('4')) tierWeight = 1;

  return confidenceWeight * tierWeight;
}

/**
 * Picks a topic from the given topic pool using an injected random source.
 * Pure function: never mutates input.
 *
 * @param pool - The full list of topics.
 * @param isMastered - Function or Set indicating whether a topic ID is marked as mastered.
 * @param includeMastered - Whether to include mastered topics in the draw pool (revision mode).
 * @param random - Injected random generator returning a float in [0, 1).
 * @param options - Optional configuration for weighted picking biased toward low-confidence or high-weightage topics.
 * @returns The selected Topic, or null if the eligible pool is empty.
 */
export function pickTopic(
  pool: readonly Topic[],
  isMastered: ((topicId: string) => boolean) | Set<string>,
  includeMastered: boolean,
  random: () => number = Math.random,
  options?: PickTopicOptions
): Topic | null {
  const checkMastered =
    typeof isMastered === 'function'
      ? isMastered
      : (id: string) => isMastered.has(id);

  const eligible = pool.filter((topic) => includeMastered || !checkMastered(topic.id));

  if (eligible.length === 0) {
    return null;
  }

  // Uniform random (default)
  if (!options?.weighted) {
    const r = random();
    const normalized = Math.max(0, Math.min(0.999999, r));
    const index = Math.floor(normalized * eligible.length);
    return eligible[index] ?? null;
  }

  // Weighted random selection
  const weights: number[] = eligible.map((topic) => {
    if (options.getWeight) {
      return Math.max(1, options.getWeight(topic));
    }
    return calculateTopicWeight(topic, options.getProgress, options.getSubjectTier);
  });

  const totalWeight = weights.reduce((sum, w) => sum + w, 0);
  if (totalWeight <= 0) {
    return eligible[0] ?? null;
  }

  const threshold = Math.max(0, Math.min(0.999999, random())) * totalWeight;
  let cumulative = 0;

  for (let i = 0; i < eligible.length; i++) {
    cumulative += weights[i]!;
    if (cumulative >= threshold) {
      return eligible[i] ?? null;
    }
  }

  return eligible[eligible.length - 1] ?? null;
}
