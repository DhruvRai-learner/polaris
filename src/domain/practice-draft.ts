import { z } from 'zod';

const id = z.string().regex(/^[\w-]{1,180}$/);
const response = z.union([z.string().max(500), z.number().finite(), z.array(z.string().max(120)).max(60)]);
const mapOf = <T extends z.ZodTypeAny>(item: T) => z.record(id, item);
export const draftSchema = z.object({
  id, exam: z.literal('gate-ec'), mode: z.enum(['practice','exam']),
  tab: z.enum(['year','topic','subject','mistakes']), scopeId: z.string().max(240),
  version: z.string().max(80), order: z.array(id).min(1).max(500),
  started: z.string(), index: z.number().int().nonnegative(),
  answers: mapOf(response), marks: mapOf(z.boolean()), seconds: mapOf(z.number().nonnegative()),
  conflicts: mapOf(z.array(response.nullable()).min(2)),
  status: z.enum(['open','submitted','discarded']),
  revision: z.number().int().nonnegative(),
});
export type PracticeDraft = z.infer<typeof draftSchema>;
export type DraftAnswer = PracticeDraft['answers'][string] | null;

export function sameChoice(a: DraftAnswer, b: DraftAnswer): boolean {
  const normalize = (v: DraftAnswer) => Array.isArray(v) ? [...v].sort() : v;
  return JSON.stringify(normalize(a)) === JSON.stringify(normalize(b));
}

export function resolveAnswer(draft: PracticeDraft, question: string, value: DraftAnswer) {
  const next = { ...draft, answers: {...draft.answers}, conflicts: {...draft.conflicts} };
  if (value === null) delete next.answers[question];
  else next.answers[question] = value;
  delete next.conflicts[question];
  return next;
}

export function closeDraft(draft: PracticeDraft, status: 'submitted' | 'discarded'): PracticeDraft {
  if (status === 'submitted' && Object.keys(draft.conflicts).length) throw new Error('Review conflicting answers before submitting.');
  return { ...draft, status, answers:{}, marks:{}, seconds:{}, conflicts:{} };
}

// A newer server revision may include unrelated edits. Never order answers by the device clocks.
export function mergeDraft(base: PracticeDraft | null, local: PracticeDraft, remote: PracticeDraft): PracticeDraft {
  if (local.id !== remote.id || local.version !== remote.version || (base && base.id !== local.id))
    throw new Error('This draft belongs to another set.');
  if (remote.status !== 'open') return remote;
  if (local.status !== 'open') return { ...local, revision: remote.revision };
  const next: PracticeDraft = { ...remote, answers:{...remote.answers}, marks:{...remote.marks},
    seconds:{...remote.seconds}, conflicts:{...remote.conflicts},
    index: local.index !== base?.index ? local.index : remote.index };
  for (const q of local.order) {
    const before = base?.answers[q] ?? null;
    const here = local.answers[q] ?? null;
    const there = remote.answers[q] ?? null;
    const localChanged = !sameChoice(here, before) || (!!base?.conflicts[q] && !local.conflicts[q]);
    const remoteChanged = !sameChoice(there, before) || (!!base?.conflicts[q] && !remote.conflicts[q]);
    if (localChanged && ((remoteChanged && !sameChoice(here, there)) || (remote.conflicts[q] && !base?.conflicts[q]))) {
      const choices = [...(remote.conflicts[q] ?? [there]), ...(local.conflicts[q] ?? [here])];
      const distinct = choices.filter((v,i) => choices.findIndex(c => sameChoice(c,v)) === i);
      if (distinct.length > 1) next.conflicts[q] = distinct;
    } else if (localChanged) {
      if (here === null) delete next.answers[q];
      else next.answers[q] = here;
      if (local.conflicts[q]) next.conflicts[q] = local.conflicts[q];
      else delete next.conflicts[q];
    }
    if (!!local.marks[q] !== !!base?.marks[q]) next.marks[q] = !!local.marks[q];
    next.seconds[q] = Math.max(remote.seconds[q] ?? 0, local.seconds[q] ?? 0);
  }
  return next;
}
