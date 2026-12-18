import {beforeEach,it,expect,vi} from 'vitest';
import {fireEvent,screen,render} from '@testing-library/react';
import {MemoryRouter} from 'react-router-dom';
import {storageAdapter} from '@/data/storage/storage-adapter';
import {draftCopies,draftKey} from '@/data/firestore/draft-sync';
import {PracticeView} from '@/features/practice/PracticeView';
import {contentLoader} from '@/data/content/loader';
import {ProgressReview} from '@/features/setup/ProgressReview';
import {CountdownView} from '@/features/countdown/CountdownView';
import {SessionSummary} from '@/features/focus/SessionSummary';

beforeEach(()=>{localStorage.clear();storageAdapter.deleteAccountData()});
const click=(name:RegExp)=>fireEvent.click(screen.getByRole('button',{name}));
const key=(key:string)=>fireEvent.keyDown(window,{key});
const copies=()=>draftCopies(draftKey(null));
it('saves a marked question across navigation, recovers from a failed write, submits once',()=>{
  const mount=()=>render(<MemoryRouter><PracticeView/></MemoryRouter>);
  const view=mount();
  key('1');key('n');key('m');
  const saved=copies()[0]!.draft;
  expect(saved.index).toBe(1);
  expect(saved.marks[saved.order[1]!]).toBe(true);
  view.unmount();
  mount();
  expect(screen.getByText(/Question 2/i)).toBeVisible();
  expect(copies()[0]!.draft.answers).toEqual(saved.answers);
  expect(storageAdapter.getAttempts()).toHaveLength(0);
  const write=vi.spyOn(Storage.prototype,'setItem').mockImplementationOnce(()=>{throw new Error('quota')});
  try {click(/Submit and Score/i)} finally {write.mockRestore()}
  expect(storageAdapter.getAttempts()).toHaveLength(0);
  expect(copies()).toHaveLength(1);
  click(/Submit and Score/i);
  storageAdapter.commitPractice(saved.id,()=>{throw Error('double submit')});
  expect(storageAdapter.getAttempts()).toHaveLength(1);
  expect(storageAdapter.getTrackWorkspaceState().practice).toHaveLength(1);
  expect(copies()).toHaveLength(0);
});
it('uses the right outside log for a deep link when the paper is unavailable',()=>{
  const papers=vi.spyOn(contentLoader,'getPapers').mockReturnValue([]);
  try {
    storageAdapter.setTrackSelected('rrb-je',true);
    render(<MemoryRouter initialEntries={['/practice?topicId=digital-boolean-algebra-kmaps']}><PracticeView/></MemoryRouter>);
    expect(document.getElementById('outside-topic')).toHaveValue('boolean');
    expect(document.getElementById('outside-exam')).toHaveValue('');
    expect(screen.queryByText('Full Papers')).toBeNull();
  } finally {papers.mockRestore()}
});
it('keeps an unfinished set while another is open and discards only the chosen set',()=>{
  render(<MemoryRouter><PracticeView/></MemoryRouter>);
  key('1');key('n');key('m');
  const original=copies()[0]!.draft;
  click(/^Exam Mode$/);key('2');
  expect(copies()).toHaveLength(2);
  click(/^Discard draft$/);click(/^Discard answers$/);
  expect(copies().map(c=>c.draft)).toEqual([original]);
  click(/^Resume year/);
  expect(screen.getByText(/Question 2/i)).toBeVisible();
  expect(storageAdapter.getAttempts()).toHaveLength(0);
});
it('shows the booked exam first, keeps other mastery visible and offers relevant next steps',()=>{
  storageAdapter.setTrackSelected('rrb-je',true);
  storageAdapter.setSharedTopicState('algebra','Studied');
  storageAdapter.addQuestionFlag({
    exam:'rrb-je',topic:'algebra',sourceKind:'question',sourceId:'q3',questionRef:'Q3',
  });
  const result={date:'2026-12-15',minutes:25,topic:'algebra',exam:'rrb-je'} as const;
  render(<MemoryRouter><SessionSummary close={()=>{}} result={result}/></MemoryRouter>);
  const exams=document.querySelectorAll('.session-summary .topic-mastery summary');
  expect(exams).toHaveLength(2);
  expect(exams[0]).toHaveTextContent('RRB JE');
  expect(exams[1]).toHaveTextContent('GATE EC');
  const link=(name:string)=>screen.getByRole('link',{name}).getAttribute('href');
  expect(link('Review flagged questions')).toBe('/practice?tab=flags');
  expect(link('Revise with the sheet')).toBe('/sheets/linear-algebra');
  expect(link('Log outside practice')).toBe('/practice?tab=log&sharedTopic=algebra');
  expect(link('Back to Today')).toBe('/');
  expect(storageAdapter.getTrackWorkspaceState().practice).toHaveLength(0);
});

it('remembers individual review decisions after deferral',()=>{
  storageAdapter.updateProfile({onboarding:'review'});
  storageAdapter.updateProgress('eng-math-linear-algebra',{status:'mastered'});
  storageAdapter.updateProgress('eng-math-probability-statistics',{status:'mastered'});
  const show=()=>render(<ProgressReview close={()=>{}}/>);
  const view=show();
  expect(screen.getAllByRole('button',{name:'Keep mastered'})).toHaveLength(2);
  fireEvent.click(screen.getAllByRole('button',{name:'Keep mastered'})[0]!);
  click(/Review later/);view.unmount();
  show();
  expect(screen.getAllByRole('button',{name:'Keep mastered'})).toHaveLength(1);
  click(/Keep studying/);click(/Finish review/);
  expect(storageAdapter.getProfile().onboarding).toBe('complete');
});
it('supports setup without a pin and confirms a suggestion only on request',()=>{
  render(<MemoryRouter><CountdownView/></MemoryRouter>);
  click(/Set up Polaris/i);click(/^Next$/);click(/Save workspace/);
  expect(storageAdapter.getTrackWorkspaceState().primaryExam).toBeFalsy();
  click(/Choose exam/);click(/Pin suggested exam/);click(/^Next$/);click(/Save workspace/);
  expect(storageAdapter.getTrackWorkspaceState().primaryExam).toBe('gate-ec');
});
