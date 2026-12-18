import { useEffect, useSyncExternalStore } from 'react';
import { getCloudAccountSnapshot, subscribeCloudState } from '@/data/firestore/cloud-sync';
import { draftCopies, draftKey, draftVersion, listenDrafts } from '@/data/firestore/draft-sync';
import { storageAdapter } from '@/data/storage/storage-adapter';

const sessions = new Set<symbol>();
const updates = new Set<() => void>();
function listen(fn: () => void) { updates.add(fn); return () => { updates.delete(fn); }; }
const inExam = () => sessions.size > 0;

export function useExamSession(running: boolean) {
  useEffect(() => {
    if (!running) return;
    const session = Symbol();
    sessions.add(session);
    updates.forEach(fn => fn());
    return () => { sessions.delete(session); updates.forEach(fn => fn()); };
  },[running]);
}

export function useCoachLock() {
  const active = useSyncExternalStore(listen,inExam);
  const {uid} = useSyncExternalStore(subscribeCloudState,getCloudAccountSnapshot);
  useSyncExternalStore(listenDrafts,draftVersion);
  const owner = draftKey(uid,storageAdapter.isDemo());
  return { owner, locked: active || draftCopies(owner).some(c => c.draft.mode === 'exam') };
}
