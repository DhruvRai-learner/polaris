import type {
  BlunderEntry,
  Mission,
  NoteTier,
  Question,
  RecallPrompt,
  SoiSummary,
  Subject,
  Topic,
} from './types';

export const NOTE_TIERS = [
  'permanent',
  'literature',
  'mistake-trap',
  'rapid-revision',
] as const satisfies readonly NoteTier[];

export const NOTE_TIER_LABELS: Record<NoteTier, string> = {
  permanent: 'Permanent / Atomic',
  literature: 'Literature',
  'mistake-trap': 'Mistake / Trap',
  'rapid-revision': 'Rapid-Revision Visual',
};

const NOTE_TIER_SET = new Set<string>(NOTE_TIERS);

export function isValidNoteTier(value: unknown): value is NoteTier {
  return typeof value === 'string' && NOTE_TIER_SET.has(value);
}

export function getNoteTierLabel(tier: NoteTier): string {
  return NOTE_TIER_LABELS[tier];
}

export type MathMarkdownSegment =
  | { kind: 'prose'; raw: string }
  | { kind: 'inline-math'; raw: string }
  | { kind: 'display-math'; raw: string };

function isEscapedAt(input: string, index: number): boolean {
  let backslashes = 0;
  let pos = index - 1;
  while (pos >= 0 && input[pos] === '\\') {
    backslashes += 1;
    pos -= 1;
  }
  return backslashes % 2 === 1;
}

/**
 * Splits markdown input into display-math ($$...$$), single-line inline-math ($...$),
 * and prose segments while respecting backslash-escaped dollars (\$).
 * Must run before wikilink parsing so expressions like $x \in [[0, 1]]$ stay inside math.
 */
export function splitMathAndProse(input: string): MathMarkdownSegment[] {
  if (!input) {
    return [];
  }

  const segments: MathMarkdownSegment[] = [];
  let proseStart = 0;
  let i = 0;

  while (i < input.length) {
    if (input[i] === '$' && !isEscapedAt(input, i)) {
      if (input[i + 1] === '$') {
        let closeIdx = -1;
        let j = i + 2;
        while (j < input.length - 1) {
          if (input[j] === '$' && input[j + 1] === '$' && !isEscapedAt(input, j)) {
            if (j > i + 2) {
              closeIdx = j;
            }
            break;
          }
          j += 1;
        }

        if (closeIdx !== -1) {
          if (i > proseStart) {
            segments.push({ kind: 'prose', raw: input.slice(proseStart, i) });
          }
          segments.push({ kind: 'display-math', raw: input.slice(i, closeIdx + 2) });
          i = closeIdx + 2;
          proseStart = i;
          continue;
        }

        i += 2;
        continue;
      }

      let closeIdx = -1;
      let j = i + 1;
      while (j < input.length) {
        const ch = input[j];
        if (ch === '\n' || ch === '\r') {
          break;
        }
        if (ch === '$' && !isEscapedAt(input, j)) {
          if (j > i + 1) {
            closeIdx = j;
          }
          break;
        }
        j += 1;
      }

      if (closeIdx !== -1) {
        if (i > proseStart) {
          segments.push({ kind: 'prose', raw: input.slice(proseStart, i) });
        }
        segments.push({ kind: 'inline-math', raw: input.slice(i, closeIdx + 1) });
        i = closeIdx + 1;
        proseStart = i;
        continue;
      }
    }

    i += 1;
  }

  if (proseStart < input.length) {
    segments.push({ kind: 'prose', raw: input.slice(proseStart) });
  }

  return segments;
}

export type ProseChunk =
  | { kind: 'text'; raw: string }
  | { kind: 'wikilink'; raw: string; rawTarget: string; displayLabel: string };

const WIKILINK_REGEX = /\[\[([^\[\]\n]+?)\]\]/g;

function pushTextChunk(chunks: ProseChunk[], raw: string): void {
  if (!raw) return;
  const last = chunks[chunks.length - 1];
  if (last && last.kind === 'text') {
    last.raw += raw;
  } else {
    chunks.push({ kind: 'text', raw });
  }
}

export function parseWikilinks(proseText: string): ProseChunk[] {
  if (!proseText) {
    return [];
  }

  const chunks: ProseChunk[] = [];
  let lastIndex = 0;
  WIKILINK_REGEX.lastIndex = 0;

  let match: RegExpExecArray | null;
  while ((match = WIKILINK_REGEX.exec(proseText)) !== null) {
    const fullMatch = match[0];
    const inner = match[1] ?? '';

    if (match.index > lastIndex) {
      pushTextChunk(chunks, proseText.slice(lastIndex, match.index));
    }

    const pipeIdx = inner.indexOf('|');
    const before = pipeIdx === -1 ? inner : inner.slice(0, pipeIdx);
    const after = pipeIdx === -1 ? undefined : inner.slice(pipeIdx + 1);

    const rawTarget = before.trim();
    if (rawTarget.length === 0) {
      pushTextChunk(chunks, fullMatch);
    } else {
      const trimmedAfter = after?.trim() ?? '';
      const displayLabel = trimmedAfter.length > 0 ? trimmedAfter : rawTarget;
      chunks.push({
        kind: 'wikilink',
        raw: fullMatch,
        rawTarget,
        displayLabel,
      });
    }

    lastIndex = match.index + fullMatch.length;
  }

  if (lastIndex < proseText.length) {
    pushTextChunk(chunks, proseText.slice(lastIndex));
  }

  return chunks;
}

export interface WikilinkResolutionContext {
  topics: readonly Topic[];
  subjects?: readonly Subject[];
  missions?: readonly Mission[];
  blunders?: readonly BlunderEntry[];
}

export type ResolvedWikilink =
  | {
      resolved: true;
      kind: 'topic' | 'mission' | 'subject' | 'blunder';
      id: string;
      title: string;
      route: string;
    }
  | {
      resolved: false;
      kind: 'unresolved';
      rawTarget: string;
      route: null;
    };

function normalizeSlug(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function findTopicMatch(target: string, topics: readonly Topic[]): Topic | null {
  const exact = topics.find((t) => t.id === target);
  if (exact) return exact;

  const lower = target.toLowerCase();
  const titleMatch = topics.find((t) => t.name.trim().toLowerCase() === lower);
  if (titleMatch) return titleMatch;

  const slug = normalizeSlug(target);
  if (slug.length > 0) {
    const slugMatches = topics.filter(
      (t) => normalizeSlug(t.id) === slug || normalizeSlug(t.name) === slug,
    );
    if (slugMatches.length === 1) {
      return slugMatches[0]!;
    }
  }

  return null;
}

export function resolveWikilink(
  rawTarget: string,
  context: WikilinkResolutionContext,
): ResolvedWikilink {
  const trimmed = rawTarget.trim();
  if (!trimmed) {
    return {
      resolved: false,
      kind: 'unresolved',
      rawTarget: trimmed,
      route: null,
    };
  }

  const prefixMatch = /^(mission|topic|subject|blunder):(.*)$/i.exec(trimmed);
  if (prefixMatch) {
    const prefix = prefixMatch[1]!.toLowerCase();
    const rest = prefixMatch[2]!.trim();
    if (!rest) {
      return {
        resolved: false,
        kind: 'unresolved',
        rawTarget: trimmed,
        route: null,
      };
    }

    if (prefix === 'blunder') {
      const lowerRest = rest.toLowerCase();
      const blunder = (context.blunders ?? []).find(
        (b) => b.id.toLowerCase() === lowerRest,
      );
      if (blunder) {
        return {
          resolved: true,
          kind: 'blunder',
          id: blunder.id,
          title: blunder.title,
          route: `/tracker?tab=blunders&blunderId=${encodeURIComponent(blunder.id)}`,
        };
      }
      return {
        resolved: false,
        kind: 'unresolved',
        rawTarget: trimmed,
        route: null,
      };
    }

    if (prefix === 'subject') {
      const lowerRest = rest.toLowerCase();
      const subjects = context.subjects ?? [];
      const subject =
        subjects.find((s) => s.id.toLowerCase() === lowerRest) ??
        subjects.find((s) => s.name.trim().toLowerCase() === lowerRest);
      if (subject) {
        return {
          resolved: true,
          kind: 'subject',
          id: subject.id,
          title: subject.name,
          route: `/practice?tab=subject&subjectId=${encodeURIComponent(subject.id)}`,
        };
      }
      return {
        resolved: false,
        kind: 'unresolved',
        rawTarget: trimmed,
        route: null,
      };
    }

    if (prefix === 'topic') {
      const topic = findTopicMatch(rest, context.topics);
      if (topic) {
        return {
          resolved: true,
          kind: 'topic',
          id: topic.id,
          title: topic.name,
          route: `/missions?topicId=${encodeURIComponent(topic.id)}`,
        };
      }
      return {
        resolved: false,
        kind: 'unresolved',
        rawTarget: trimmed,
        route: null,
      };
    }

    // prefix === 'mission'
    const lowerRest = rest.toLowerCase();
    const missions = context.missions ?? [];
    const mission = missions.find(
      (m) => m.id.toLowerCase() === lowerRest || m.topicId.toLowerCase() === lowerRest,
    );
    if (mission) {
      const linkedTopic = context.topics.find((t) => t.id === mission.topicId);
      return {
        resolved: true,
        kind: 'mission',
        id: mission.id,
        title: linkedTopic?.name ?? mission.id,
        route: `/missions?topicId=${encodeURIComponent(mission.topicId)}`,
      };
    }
    const topicFallback = findTopicMatch(rest, context.topics);
    if (topicFallback) {
      return {
        resolved: true,
        kind: 'mission',
        id: topicFallback.id,
        title: topicFallback.name,
        route: `/missions?topicId=${encodeURIComponent(topicFallback.id)}`,
      };
    }
    return {
      resolved: false,
      kind: 'unresolved',
      rawTarget: trimmed,
      route: null,
    };
  }

  // Unprefixed deterministic resolution order:
  // 1-3: topic (exact id -> case-insensitive name -> unique slug)
  const topicMatch = findTopicMatch(trimmed, context.topics);
  if (topicMatch) {
    return {
      resolved: true,
      kind: 'topic',
      id: topicMatch.id,
      title: topicMatch.name,
      route: `/missions?topicId=${encodeURIComponent(topicMatch.id)}`,
    };
  }

  // 4: mission (case-insensitive id or topicId)
  const lower = trimmed.toLowerCase();
  const missions = context.missions ?? [];
  const missionMatch = missions.find(
    (m) => m.id.toLowerCase() === lower || m.topicId.toLowerCase() === lower,
  );
  if (missionMatch) {
    const linkedTopic = context.topics.find((t) => t.id === missionMatch.topicId);
    return {
      resolved: true,
      kind: 'mission',
      id: missionMatch.id,
      title: linkedTopic?.name ?? missionMatch.id,
      route: `/missions?topicId=${encodeURIComponent(missionMatch.topicId)}`,
    };
  }

  // 5: subject (case-insensitive id or name)
  const subjects = context.subjects ?? [];
  const subjectMatch =
    subjects.find((s) => s.id.toLowerCase() === lower) ??
    subjects.find((s) => s.name.trim().toLowerCase() === lower);
  if (subjectMatch) {
    return {
      resolved: true,
      kind: 'subject',
      id: subjectMatch.id,
      title: subjectMatch.name,
      route: `/practice?tab=subject&subjectId=${encodeURIComponent(subjectMatch.id)}`,
    };
  }

  // 6: blunder (case-insensitive id)
  const blunderMatch = (context.blunders ?? []).find(
    (b) => b.id.toLowerCase() === lower,
  );
  if (blunderMatch) {
    return {
      resolved: true,
      kind: 'blunder',
      id: blunderMatch.id,
      title: blunderMatch.title,
      route: `/tracker?tab=blunders&blunderId=${encodeURIComponent(blunderMatch.id)}`,
    };
  }

  // 7: unresolved
  return {
    resolved: false,
    kind: 'unresolved',
    rawTarget: trimmed,
    route: null,
  };
}

export function validateFeynmanNote(text: string): string | null {
  if (!text || text.trim().length === 0) {
    return 'Enter your plain-language explanation before saving.';
  }
  return null;
}

export function getQuestionSmartNoteMeta(
  question: Question,
  topicName?: string,
): {
  noteTier: NoteTier;
  feynmanIntuition: string;
  trapNote: string;
  recallPrompts: RecallPrompt[];
} {
  const isUnverified =
    question.answer.status === 'needs-review' || question.answer.status === 'none';
  const noteTier: NoteTier = question.noteTier ?? (isUnverified ? 'mistake-trap' : 'permanent');
  const topicLabel = topicName?.trim() || question.topicId || question.subjectId;

  const feynmanIntuition =
    question.feynmanIntuition?.trim() ||
    `Explain in plain words how ${topicLabel} governs Question ${question.number} (${question.type.toUpperCase()}), naming the core relation, units, and assumptions.`;

  let trapNote = question.trapNote?.trim() ?? '';
  if (!trapNote) {
    if (isUnverified) {
      trapNote = question.reviewNotes?.trim()
        ? `Pending key verification: ${question.reviewNotes.trim()}`
        : 'Pending key verification: confirm the official answer key and sign conventions before memorizing this result.';
    } else if (question.type === 'nat') {
      trapNote =
        'Check rounding precision, units, and sign conventions before entering the numerical response.';
    } else if (question.type === 'msq') {
      trapNote =
        'Evaluate every option independently because partial credit is not awarded in MSQ questions.';
    } else {
      trapNote =
        'Verify boundary conditions, units, and polarity signs before committing to an option.';
    }
  }

  let recallPrompts: RecallPrompt[];
  if (question.recallPrompts && question.recallPrompts.length > 0) {
    recallPrompts = question.recallPrompts;
  } else if (isUnverified) {
    recallPrompts = [
      {
        prompt: `What is the verification status for Question ${question.number} (${topicLabel})?`,
        answer: question.reviewNotes?.trim()
          ? `Pending key verification: ${question.reviewNotes.trim()}`
          : 'Pending key verification: official answer key requires review.',
      },
    ];
  } else {
    const answerText = question.solution?.trim()
      ? question.solution.trim()
      : Array.isArray(question.answer.value)
        ? `Key options: ${question.answer.value.join(', ')}`
        : `Key value: ${String(question.answer.value ?? 'See working')}`;
    recallPrompts = [
      {
        prompt: `Recall the governing principle and final result for Question ${question.number} (${topicLabel}).`,
        answer: answerText,
      },
    ];
  }

  return {
    noteTier,
    feynmanIntuition,
    trapNote,
    recallPrompts,
  };
}

export function getMissionSmartNoteMeta(
  mission: Mission,
  topicName?: string,
): {
  noteTier: NoteTier;
  soiSummary: SoiSummary;
  feynmanIntuition: string;
  commonTraps: string[];
  recallPrompts: RecallPrompt[];
  rationale: string;
} {
  const noteTier: NoteTier = mission.noteTier ?? 'permanent';
  const topicLabel = topicName?.trim() || 'this topic';
  const rationale = /^Mastering .+ is a key requirement for the GATE ECE examination\.$/.test(mission.why)
    ? ''
    : mission.why;

  const soiSummary: SoiSummary = mission.soiSummary ?? {
    coreClaim: rationale,
    boundaryConditions:
      mission.scope.out.length > 0
        ? `In scope: ${mission.scope.in.join('; ')}. Out of scope: ${mission.scope.out.join('; ')}.`
        : `In scope: ${mission.scope.in.join('; ')}.`,
    connectedConcepts: mission.topicId ? [mission.topicId] : [],
  };

  const feynmanIntuition =
    mission.feynmanIntuition?.trim() ||
    `Explain ${topicLabel} from first principles without notes: ${mission.startHere}`;

  const commonTraps =
    mission.commonTraps && mission.commonTraps.length > 0
      ? mission.commonTraps
      : [
          mission.startHere,
          mission.scope.out.length > 0
            ? `Keep focus inside mission boundaries; defer out-of-scope subtopics: ${mission.scope.out.join(', ')}.`
            : 'Verify units, reference directions, and domain assumptions before computing.',
        ];

  const recallPrompts: RecallPrompt[] =
    mission.recallPrompts && mission.recallPrompts.length > 0
      ? mission.recallPrompts
      : mission.studySteps.map((step, index) => ({
          prompt: `Step ${index + 1}: What is the key procedure for ${step.title}?`,
          answer: step.body,
        }));

  return {
    noteTier,
    soiSummary,
    feynmanIntuition,
    commonTraps,
    recallPrompts,
    rationale,
  };
}

export function getBlunderSmartNoteMeta(blunder: BlunderEntry): {
  noteTier: NoteTier;
  fixHeuristic: string;
  rederivationPrompt: string;
} {
  const noteTier: NoteTier = blunder.noteTier ?? 'mistake-trap';

  let fixHeuristic = blunder.fixHeuristic?.trim() ?? '';
  if (!fixHeuristic) {
    if (blunder.errorType === 'Silly') {
      fixHeuristic =
        'Pause for a 5-second sign, unit, and arithmetic sanity check before finalizing your answer.';
    } else if (blunder.errorType === 'Formula') {
      fixHeuristic =
        'Write the governing formula with variable validity conditions before substituting values.';
    } else {
      fixHeuristic =
        'State the physical assumption and boundary conditions explicitly before solving.';
    }
  }

  const rederivationPrompt =
    blunder.rederivationPrompt?.trim() ||
    `Re-state the root fix for "${blunder.title}" (${blunder.subject}) from memory without viewing the note.`;

  return {
    noteTier,
    fixHeuristic,
    rederivationPrompt,
  };
}
