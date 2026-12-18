import {afterEach, beforeEach, describe, it, expect, vi} from 'vitest';
import {OutsidePracticeSection} from '@/features/practice/OutsidePracticeSection';
import {getHabitRecordedForDate} from '@/domain/habits';
import {act, fireEvent, render, screen} from '@testing-library/react';
import {MemoryRouter} from 'react-router-dom';
import {getExamTracksCatalog} from '@/data/content/exam-tracks-catalog';
import {storageAdapter} from '@/data/storage/storage-adapter';
import {draftKey, persistDraft} from '@/data/firestore/draft-sync';
import {closeDraft,type PracticeDraft} from '@/domain/practice-draft';
import {computeTodayRecommendation} from '@/domain/study-planner';
import {masteryFor} from '@/domain/mastery';
import {studyActivity,examProgress} from '@/ui/StudyInsights';
import {FormulaAtlas} from '@/features/sheets/FormulaAtlas';
import {StudyCoachSidebar} from '@/features/study-coach/StudyCoachSidebar';
import {askDevice,localStudy} from '@/features/study-coach/local-study';
import {StudyAssistant} from '@/features/study-coach/StudyAssistant';
import {topics,sheets} from '../../content/studio-library.json';

const catalog=getExamTracksCatalog();
const todayLocal='2026-12-16';
function setup(){
  const workspace=storageAdapter.getTrackWorkspaceState();
  const recommendation=computeTodayRecommendation({workspace,catalog,todayLocal});
  return {workspace,recommendation};
}

beforeEach(()=>{
  localStorage.clear();
  storageAdapter.deleteAccountData();
  storageAdapter.setTrackSelected('gate-ec',true);
  storageAdapter.setTrackSelected('rrb-je',true);
});
afterEach(()=>vi.unstubAllGlobals());

describe('Hybrid study tools',()=>{
  it('maps every library topic to an existing shared entry with no sample attempts',()=>{
    const {workspace}=setup();
    expect(new Set(topics.map(t=>t.id)).size).toBe(86);
    expect(sheets).toHaveLength(10);
    expect(topics.every(t=>workspace.topics.has(t.shared))).toBe(true);
    expect(workspace.practice).toHaveLength(0);
  });
  it('limits the calendar to the last 28 local dates and counts unscored volume separately',()=>{
    const {workspace}=setup();
    workspace.studySessions.push({id:'1',at:'',date:'2026-11-18',minutes:9,label:'past'},
      {id:'2',at:'',date:todayLocal,minutes:38,label:'today'});
    workspace.practice.push({id:'3',at:'',exam:'gate-ec',topic:'boolean',type:'Attempt',
      count:10,scored:0,label:'Study drill',stage:'',source:'builtin',date:todayLocal});
    const days=studyActivity(todayLocal,workspace);
    expect(days).toHaveLength(28);
    expect(days[0]?.date).toBe('2026-11-19');
    expect(days.at(-1)).toMatchObject({questions:10,minutes:38,value:2});
    expect(masteryFor(workspace,'gate-ec','boolean').total).toBe(0);
    expect(examProgress(workspace,'rrb-je').questions).toBe(0);
    workspace.mastery?.set('gate-ec/boolean','manual');
    expect(examProgress(workspace,'gate-ec').mastered).toBe(1);
    expect(examProgress(workspace,'rrb-je').mastered).toBe(0);
  });
  it('saves a pin across visits and isolates the demo',()=>{
    const first=render(<FormulaAtlas/>);
    fireEvent.click(screen.getByLabelText(/^Pin Linear/));
    first.unmount();
    const next=render(<FormulaAtlas/>);
    expect(screen.getByLabelText(/^Pin Linear/).getAttribute('aria-pressed')).toBe('true');
    next.unmount();
    storageAdapter.showDemo(true);
    try {
      render(<FormulaAtlas/>);
      expect(screen.getByLabelText(/^Pin Linear/).getAttribute('aria-pressed')).toBe('false');
    } finally {storageAdapter.showDemo(false);}
  });
  it('retrieves references and extracts an outline without a model',()=>{
    const {workspace,recommendation}=setup();
    expect(localStudy('Tutor','How do I find eigenvalues?',workspace,recommendation).text).toContain('Linear Algebra');
    expect(localStudy('Diagram','Fourier',workspace,recommendation).nodes?.length).toBeGreaterThan(1);
    expect(localStudy('Notes','My own notes',workspace,recommendation).text).toContain('My own notes');
    expect(localStudy('Priorities','',workspace,recommendation).text).toContain(recommendation.title);
  });
  it('waits for an explicit click and disposes a successful model session',async()=>{
    const prompt=vi.fn(async()=> 'Try using the trace.');
    const destroy=vi.fn();
    const create=vi.fn(async()=>({prompt,destroy}));
    vi.stubGlobal('LanguageModel',{availability:async()=>'available',create});
    render(<StudyAssistant {...setup()}/>);
    const ask=await screen.findByText('Ask on-device AI');
    fireEvent.change(screen.getByRole('textbox'),{target:{value:'Find the eigenvalues'}});
    expect(create).not.toHaveBeenCalled();
    fireEvent.click(ask);
    expect(await screen.findByText('Try using the trace.')).toBeTruthy();
    expect(prompt).toHaveBeenCalledTimes(1);
    expect(destroy).toHaveBeenCalledOnce();
  });
  it('requires the exam and correct count for partial scores and preserves unscored volume',()=>{
    render(<MemoryRouter><OutsidePracticeSection initialTopic="boolean"/></MemoryRouter>);
    const edit=(id:string,value:string)=>fireEvent.change(document.getElementById('outside-'+id)!,{target:{value}});
    const submit=()=>fireEvent.click(screen.getByText('Log Practice Session'));
    edit('label','Timed practice');
    edit('count','15');
    edit('date',todayLocal);
    edit('scored','10');
    submit();
    expect(storageAdapter.getTrackWorkspaceState().practice).toHaveLength(0);
    edit('exam','rrb-je');
    submit();
    expect(storageAdapter.getTrackWorkspaceState().practice).toHaveLength(0);
    edit('correct','11');
    submit();
    expect(storageAdapter.getTrackWorkspaceState().practice).toHaveLength(0);
    edit('correct','8');
    submit();
    edit('exam','gate-ec');
    edit('label','Unmarked practice');
    edit('count','6');
    submit();
    const workspace=storageAdapter.getTrackWorkspaceState();
    expect(workspace.practice).toHaveLength(2);
    expect(masteryFor(workspace,'rrb-je','boolean')).toMatchObject({total:10,correct:8});
    expect(masteryFor(workspace,'gate-ec','boolean').total).toBe(0);
    expect(workspace.practice.find(p=>p.exam==='gate-ec')?.correct).toBeUndefined();
    const habit={kind:'practice' as const,examScope:'all' as const,id:'h',cue:'',title:'Study',
      startedDate:todayLocal,scheduleVersions:[],targetVersions:[],checkinsByDate:new Map()};
    expect(getHabitRecordedForDate(habit,workspace,todayLocal)).toBe(21);
    expect(getHabitRecordedForDate({...habit,examScope:'rrb-je'},workspace,todayLocal)).toBe(15);
  });
  it('cleans up failed requests',async()=>{
    const destroy=vi.fn();
    const model={availability:async()=>'available',create:async()=>({destroy,prompt:async()=>{throw Error('capacity');}})};
    await expect(askDevice(model,'Tutor','example',{text:''},new AbortController().signal)).rejects.toThrow('capacity');
    expect(destroy).toHaveBeenCalledOnce();
  });
  it('blocks the whole guide until an exam draft is closed',()=>{
    const exam:PracticeDraft={id:'test',mode:'exam',exam:'gate-ec',version:'1',order:['one'],index:0,
      tab:'year',scopeId:'test',started:'',status:'open',revision:0,marks:{},seconds:{},answers:{},conflicts:{}};
    const key=draftKey(null);
    persistDraft(key,exam);
    render(<MemoryRouter><StudyCoachSidebar/></MemoryRouter>);
    fireEvent.click(screen.getByLabelText('Open study guide'));
    expect(screen.getByText(/paused during an exam/)).toBeTruthy();
    expect(screen.queryByText('Study AI')).toBeNull();
    act(()=>persistDraft(key,closeDraft(exam,'submitted')));
    expect(screen.getByText('Study AI')).toBeTruthy();
  });
});
