import {beforeEach,it,expect} from 'vitest';
import {mergeDraft,closeDraft,resolveAnswer,type PracticeDraft} from '@/domain/practice-draft';
import {draftCopies,draftKey,guestDraftsFor,persistDraft,transferGuestDrafts} from '@/data/firestore/draft-sync';
const draft:PracticeDraft={id:'one',exam:'gate-ec',mode:'exam',tab:'year',scopeId:'example',order:['a','b','c'],
  version:'1',started:'2026-12-01',answers:{b:'B'},marks:{b:true},index:1,seconds:{b:22},revision:1,conflicts:{},status:'open'};
beforeEach(()=>localStorage.clear());
it('asks once before transferring guest drafts and preserves declined work',()=>{
  persistDraft(draftKey(null),draft);
  transferGuestDrafts('alice',false);
  expect(guestDraftsFor('alice')).toEqual([]);
  expect(draftCopies(draftKey('alice'))).toEqual([]);
  expect(draftCopies(draftKey(null))[0]?.draft).toEqual(draft);
  transferGuestDrafts('bob',true);
  expect(draftCopies(draftKey(null))).toEqual([]);
  expect(draftCopies(draftKey('bob'))[0]?.draft).toEqual(draft);
});
it('merges edits, keeps a conflicting clear, and never reopens terminal work',()=>{
  const phone={...draft,answers:{a:'A'}};
  const laptop={...draft,answers:{b:'C',c:'D'},revision:2};
  for(const [here,there] of [[phone,laptop],[laptop,phone]] as const){
    const result=mergeDraft(draft,here,there);
    expect(result.answers).toMatchObject({a:'A',c:'D'});
    expect(Object.keys(result.conflicts)).toEqual(['b']);
    expect(result.conflicts.b).toContain(null);
    expect(()=>closeDraft(result,'submitted')).toThrow();
    const resolved=resolveAnswer(result,'b',null);
    expect(resolved.answers.b).toBeUndefined();
    for(const status of ['submitted','discarded'] as const){
      const closed=closeDraft(resolved,status);
      expect(mergeDraft(draft,phone,closed)).toEqual(closed);
    }
  }
});
