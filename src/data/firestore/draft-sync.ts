import { draftSchema, mergeDraft, type PracticeDraft } from '@/domain/practice-draft';
import { getFirebaseServices } from './firebase-client';

type Copy = { draft: PracticeDraft; base: PracticeDraft | null; dirty: boolean };
type Book = Record<string, Copy>;
const prefix = 'polaris.drafts.';
const guest = prefix + 'guest';
let memory: Book = {};
const listeners = new Set<() => void>();
let tick = 0;
export function listenDrafts(fn: () => void) {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}
export const draftVersion = () => tick;
function notify() { tick++; listeners.forEach(fn => fn()); }

function read(key: string): Book {
  if (key === 'demo') return memory;
  const data: Book = {};
  const raw = localStorage.getItem(key);
  if (!raw) return data;
  for (const [id, entry] of Object.entries(JSON.parse(raw) as Book)) {
    const draft = draftSchema.parse(entry.draft);
    if (id === draft.id) data[id] = { draft, dirty: !!entry.dirty, base: entry.base ? draftSchema.parse(entry.base) : null };
  }
  return data;
}

function write(key: string, book: Book) {
  if (key === 'demo') memory = book;
  else localStorage.setItem(key, JSON.stringify(book));
  notify();
}

export const draftKey = (uid: string | null, demo = false) =>
  demo ? 'demo' : uid ? prefix + 'user.' + encodeURIComponent(uid) : guest;
export function clearDemoDrafts() { memory = {}; notify(); }
export function draftCopies(key: string) {
  try { return Object.values(read(key)).filter(c => c.draft.status === 'open'); }
  catch { return []; }
}

export function persistDraft(key: string, draft: PracticeDraft) {
  const book = read(key);
  const prev = book[draft.id];
  if (prev && prev.draft.status !== 'open') return;
  if (draft.status !== 'open' && (key === guest || key === 'demo')) delete book[draft.id];
  else book[draft.id] = {draft: draftSchema.parse(draft), dirty:true, base:prev?.base ?? null};
  write(key, book);
  kick?.();
}

export function guestDraftsFor(uid: string) {
  const key = draftKey(uid);
  return draftCopies(guest).filter(c => !localStorage.getItem(key + '.skip.' + c.draft.id));
}
export function transferGuestDrafts(uid: string, accept: boolean) {
  const key = draftKey(uid);
  const from = read(guest);
  for (const {draft} of guestDraftsFor(uid)) {
    if (accept) {
      persistDraft(key,draft);
      delete from[draft.id];
    } else localStorage.setItem(key+'.skip.'+draft.id,'1');
  }
  write(guest,from);
}

export interface DraftDriver {
  list(): Promise<PracticeDraft[]>;
  commit(copy: Copy): Promise<PracticeDraft>;
}

export async function accountDriver(uid: string): Promise<DraftDriver> {
  const [services, db] = await Promise.all([getFirebaseServices(), import('firebase/firestore/lite')]);
  if (!services) throw new Error('Account sync is unavailable.');
  const owner = () => { if (services.auth.currentUser?.uid !== uid) throw new Error('Account changed.'); };
  const collection = db.collection(services.db,'users',uid,'practiceDrafts');
  return {
    async list() {
      owner();
      const snapshot = await db.getDocs(db.query(collection, db.where('status','==','open')));
      return snapshot.docs.map(item => draftSchema.parse(item.data())).filter((d,i) => d.id === snapshot.docs[i]?.id);
    },
    async commit({draft,base}) {
      owner();
      return db.runTransaction(services.db, async transaction => {
        owner();
        const ref = db.doc(collection,draft.id);
        const existing = await transaction.get(ref);
        const remote = existing.exists() ? draftSchema.parse(existing.data()) : null;
        if (remote && remote.status !== 'open') return remote;
        const merged = remote && remote.revision !== base?.revision ? mergeDraft(base,draft,remote) : draft;
        const next = {...merged,revision:(remote?.revision ?? 0)+1};
        transaction.set(ref,next);
        return next;
      });
    },
  };
}

export async function syncDrafts(key:string, driver:DraftDriver, active = () => true) {
  const remote = await driver.list();
  if (!active()) return;
  const book = read(key);
  let changed = false;
  for (const draft of remote) {
    const prev = book[draft.id];
    if (!prev || (!prev.dirty && prev.draft.revision < draft.revision)) {
      book[draft.id] = {draft, base:draft, dirty:false};
      changed = true;
    }
  }
  if (changed) write(key,book);
  for (const [id,copy] of Object.entries(book)) {
    if (!active()) return;
    const absent = !remote.some(r => r.id === id);
    if (!copy.dirty && !(absent && copy.draft.status === 'open')) continue;
    const saved = await driver.commit(copy);
    if (!active()) return;
    // An answer typed during the network round trip still belongs to the next upload.
    const latest = read(key);
    const current = latest[id];
    if (!current) continue;
    if (JSON.stringify(current.draft) !== JSON.stringify(copy.draft) && saved.status === 'open') {
      latest[id] = { draft: mergeDraft(copy.draft,current.draft,saved), base:saved, dirty:true };
    } else delete latest[id];
    if (!latest[id] && saved.status === 'open') latest[id] = { draft:saved, base:saved, dirty:false };
    write(key,latest);
  }
}

let kick: (()=>void) | undefined;
export function startDraftSync(uid:string) {
  let stopped = false, busy = false, queued = false;
  let delay: ReturnType<typeof setTimeout>;
  const key = draftKey(uid);
  async function sync() {
    if (stopped || !navigator.onLine) return;
    if (busy) { queued = true; return; }
    busy = true;
    try { await syncDrafts(key, await accountDriver(uid), () => !stopped); }
    catch { /* Dirty copies remain visibly device-only until a successful retry. */ }
    finally { busy = false; if (queued && !stopped) { queued = false; schedule(); } }
  }
  function schedule() { clearTimeout(delay); delay = setTimeout(sync, 550); }
  kick = schedule;
  const interval = setInterval(() => { if (!document.hidden) void sync(); }, 20000);
  window.addEventListener('online',sync);
  window.addEventListener('focus',sync);
  window.addEventListener('storage', notify);
  void sync();
  return () => {
    stopped = true;
    if (kick === schedule) kick = undefined;
    clearTimeout(delay); clearInterval(interval);
    window.removeEventListener('online',sync);
    window.removeEventListener('focus',sync);
    window.removeEventListener('storage',notify);
  };
}
