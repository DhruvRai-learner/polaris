import {beforeEach,describe,it,expect,vi} from 'vitest';
import {getExamTracksCatalog} from '@/data/content/exam-tracks-catalog';
import {demoEvents} from '@/data/demo-workspace';
import {StorageAdapter} from '@/data/storage/storage-adapter';
import {masteryFor} from '@/domain/mastery';
import {deriveTrackWorkspaceState,getTopicPracticeStatsByExam} from '@/domain/exam-tracks';
import {computeTodayRecommendation} from '@/domain/study-planner';
import type {TrackPracticeRecord} from '@/domain/types';

const catalog=getExamTracksCatalog();
const todayLocal='2026-12-14';
function example(){
  return deriveTrackWorkspaceState(catalog,demoEvents(todayLocal),['gate-ec','rrb-je']);
}

describe('Adaptive study',()=>{
  beforeEach(()=>localStorage.clear());
  it('keeps a clean guest workspace across the optional demo',()=>{
    const a=new StorageAdapter();
    expect(a.getMocks()).toHaveLength(0);
    expect(a.getProfile().onboarding).toBe('new');
    const raw=localStorage.getItem('polaris_user_data_v1');
    a.showDemo(true);
    expect(a.getTrackWorkspaceState().practice).toHaveLength(2);
    a.incrementSharedTopicRevision('boolean');
    a.showDemo(false);
    expect(a.getTrackWorkspaceState().practice).toHaveLength(0);
    expect(localStorage.getItem('polaris_user_data_v1')).toBe(raw);
  });
  it('protects unreadable data and saves a recoverable original before review',()=>{
    const key='polaris_user_data_v1';
    const valid=JSON.parse(localStorage.getItem(key) ?? JSON.stringify(new StorageAdapter().exportUserData()));
    delete valid.profile.onboarding;
    localStorage.setItem(key,JSON.stringify(valid));
    const a=new StorageAdapter();
    expect(a.getProfile().onboarding).toBe('review');
    expect(localStorage.getItem('polaris.pre-redesign.v1')).toBe(JSON.stringify(valid));
    localStorage.setItem(key,'{broken');
    const bad=new StorageAdapter();
    expect(bad.readOnly).toBe(true);
    bad.updateProfile({onboarding:'complete'});
    expect(localStorage.getItem(key)).toBe('{broken');
  });
  it.each([undefined,[]])('preserves records on repeated legacy import and invalid input %#',trackEvents=>{
    const a=new StorageAdapter();
    a.setSharedTopicState('algebra','Studied');
    a.updateSprintTopic(1,{done:1,note:'Original'});
    const backup=JSON.stringify({...a.exportUserData(),trackEvents});
    expect(a.importUserData(backup).success).toBe(true);
    const ids=()=>a.getTrackEvents().map(e=>e.id);
    const before=ids();
    expect(a.importUserData(backup).success).toBe(true);
    expect(a.importUserData('{').success).toBe(false);
    expect(ids()).toEqual(before);
    expect(a.getSprintTopics()[0]?.note).toBe('Original');
    expect(a.getProgress('eng-math-linear-algebra')?.status).toBe('in-progress');
  });
  it('recovers upgraded decisions after an older client saves and preserves its new edits',()=>{
    const a=new StorageAdapter();
    a.updateProfile({onboarding:'complete'});
    a.pinExam('gate-ec');
    a.decideMastery('gate-ec','algebra','manual');
    const old=JSON.parse(localStorage.getItem('polaris_user_data_v1')!);
    delete old.profile.onboarding;
    old.trackEvents=[];
    old.sprintTopics[0].note='Edited on the older client';
    localStorage.setItem('polaris_user_data_v1',JSON.stringify(old));
    const b=new StorageAdapter();
    expect(b.getTrackWorkspaceState().primaryExam).toBe('gate-ec');
    expect(masteryFor(b.getTrackWorkspaceState(),'gate-ec','algebra').mastered).toBe(true);
    expect(b.getSprintTopics()[0]?.note).toBe('Edited on the older client');
    b.deleteAccountData();
    expect(localStorage.getItem('polaris.adaptive.v1')).toBeNull();
  });
  it('restores in-memory data when a validated backup cannot be persisted',()=>{
    const a=new StorageAdapter();
    const backup=JSON.stringify(a.exportUserData());
    a.updateSprintTopic(1,{note:'More recent work'});
    const write=vi.spyOn(Storage.prototype,'setItem').mockImplementationOnce(()=>{throw Error('quota')});
    try { expect(a.importUserData(backup).success).toBe(false) } finally {write.mockRestore()}
    expect(a.getSprintTopics()[0]?.note).toBe('More recent work');
    expect(new StorageAdapter().getSprintTopics()[0]?.note).toBe('More recent work');
  });
  it('normalizes old GATE practice IDs and preserves verified subtotals after import',()=>{
    const a=new StorageAdapter();
    const body=JSON.stringify({schemaVersion:2,events:[{
      id:'old-practice',at:'2026-12-14T10:00:00Z',
      change:{kind:'practice',exam:'gate-ece',stage:'',label:'Mixed paper',type:'Attempt',
        date:todayLocal,source:'builtin',count:10,correct:3,scored:4,
        byTopic:[{topic:'algebra',count:10,correct:3,scored:4}]}
    }]});
    expect(a.importUserData(body).success).toBe(true);
    expect(a.importUserData(body).success).toBe(true);
    const ws=new StorageAdapter().getTrackWorkspaceState();
    expect(ws.practice).toHaveLength(1);
    expect(masteryFor(ws,'gate-ec','algebra')).toMatchObject({total:4,correct:3});
  });
  it('keeps the pinned exam while recommending a nearer mock',()=>{
    const workspace=example();
    expect(workspace.primaryExam).toBe('gate-ec');
    expect(computeTodayRecommendation({workspace,catalog,todayLocal})).toMatchObject({exam:'rrb-je',reasonKind:'upcoming-milestone'});
  });
  it('offers mastery without applying it and shares only theory and dates',()=>{
    const ws=example();
    expect(masteryFor(ws,'gate-ec','boolean')).toMatchObject({total:40,correct:36,days:3,recommended:true,mastered:false});
    expect(masteryFor(ws,'rrb-je','boolean')).toMatchObject({total:5,correct:3,days:3,qualifies:false});
    const dates=ws.revisionStacks.get('boolean')!;
    dates[0]!.date=dates[1]!.date;
    expect(masteryFor(ws,'gate-ec','boolean')).toMatchObject({days:2,qualifies:false});
  });
  it('uses whole recent sets, ignores retries and ungraded work and respects explicit zero',()=>{
    const ws=example();
    const p=ws.practice.find(r=>r.exam==='gate-ec')!;
    const check=(...entries:Partial<TrackPracticeRecord>[])=>{
      ws.practice=entries.map(e=>({...p,...e}));
      return masteryFor(ws,'gate-ec','boolean');
    };
    expect(check({count:48,correct:43}).qualifies).toBe(false);
    expect(check({count:39,correct:39},{count:1,correct:1,isRetry:true},{correct:undefined}).total).toBe(39);
    expect(check({correct:0})).toMatchObject({total:40,correct:0,qualifies:false});
    expect(check({count:40,correct:36},{date:'2026-08-11',count:50,correct:0}).qualifies).toBe(true);
    expect(check({count:10,topic:undefined,source:'builtin',byTopic:[{topic:'boolean',count:10,scored:4,correct:3}]}).total).toBe(4);
    expect(getTopicPracticeStatsByExam(ws.practice,'boolean').get('gate-ec')).toMatchObject({attempted:10,scored:4,correct:3});
  });
  it('allows per-exam decisions, removing a pin, and undo after reload',()=>{
    const a=new StorageAdapter();
    a.setTrackSelected('rrb-je',true);
    a.pinExam('rrb-je');
    a.setSharedTopicState('algebra','Studied');
    a.decideMastery('rrb-je','algebra','manual');
    a.setTrackSelected('rrb-je',false);
    const b=new StorageAdapter();
    expect(b.getTrackWorkspaceState().primaryExam).toBeFalsy();
    expect(masteryFor(b.getTrackWorkspaceState(),'rrb-je','algebra').mastered).toBe(true);
    expect(masteryFor(b.getTrackWorkspaceState(),'gate-ec','algebra').mastered).toBe(false);
    b.decideMastery('rrb-je','algebra','auto');
    expect(masteryFor(new StorageAdapter().getTrackWorkspaceState(),'rrb-je','algebra').mastered).toBe(false);
  });
});
