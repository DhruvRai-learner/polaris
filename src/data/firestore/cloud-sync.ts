import type { TrackStudyEvent } from '@/domain/types';
import { TrackStudyEventSchema, parseTrackEventsResilient } from '@/data/content/schemas';
import { hashDeterministicKey } from '@/domain/backup';
import { storageAdapter } from '@/data/storage/storage-adapter';
import { getFirebaseServices, hasFirebaseConfig } from './firebase-client';

export type CloudSyncStatus =
  | 'Guest mode (offline)'
  | 'Saved on device'
  | 'Syncing changes'
  | 'Synced to account'
  | 'Saved on device · sync paused. Retry in Settings.';

export interface CloudAccountUser {
  uid: string;
  email: string | null;
}

export interface GuestMergePair {
  id: string;
  pairKind?: 'flag-parent' | 'habit-parent';
  parentEvent: TrackStudyEvent;
  flagEvent: TrackStudyEvent;
  parentLabel: string;
  questionRef: string;
  events: TrackStudyEvent[];
}

export interface PendingGuestMergeItems {
  pairs: GuestMergePair[];
  standalone: TrackStudyEvent[];
}

export interface CloudAccountSnapshot {
  configured: boolean;
  loading: boolean;
  uid: string | null;
  email: string | null;
  syncStatus: CloudSyncStatus;
  pendingGuestEvents: TrackStudyEvent[];
  pendingGuestPairs: GuestMergePair[];
  error: string | null;
}

export interface StoredRemoteStudyDoc {
  id: string;
  body: string;
  receivedAt?: unknown;
}

export interface FirestoreSyncDriver {
  currentUid: () => string | null;
  fetchRemoteDocsAfter: (
    uid: string,
    cursor: unknown | undefined,
  ) => Promise<StoredRemoteStudyDoc[]>;
  commitUploadBatch: (
    uid: string,
    events: readonly TrackStudyEvent[],
  ) => Promise<void>;
}

const CONSENT_KEY_PREFIX = 'polaris.consent.account.';
const KNOWN_ACCOUNT_KEY_PREFIX = 'polaris.accountKnownIds.';
const DECLINED_GUEST_KEY_PREFIX = 'polaris.accountDeclinedIds.';
const MAX_BATCH_SIZE = 40;
const DEFAULT_POLL_INTERVAL_MS = 20000;

function readIdSetFromStorage(key: string): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((item): item is string => typeof item === 'string'));
  } catch {
    return new Set();
  }
}

function writeIdSetToStorage(key: string, ids: ReadonlySet<string>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify([...ids]));
  } catch {
    // Ignore storage quota or restricted-mode errors
  }
}

function addIdsToStorageSet(key: string, newIds: readonly string[]): void {
  if (newIds.length === 0) return;
  const current = readIdSetFromStorage(key);
  let changed = false;
  for (const id of newIds) {
    if (!current.has(id)) {
      current.add(id);
      changed = true;
    }
  }
  if (changed) {
    writeIdSetToStorage(key, current);
  }
}

function removeIdsFromStorageSet(key: string, removeIds: readonly string[]): void {
  if (removeIds.length === 0) return;
  const current = readIdSetFromStorage(key);
  let changed = false;
  for (const id of removeIds) {
    if (current.delete(id)) {
      changed = true;
    }
  }
  if (changed) {
    writeIdSetToStorage(key, current);
  }
}

function getConsentKey(uid: string): string {
  return `${CONSENT_KEY_PREFIX}${encodeURIComponent(uid)}`;
}

function getKnownKey(uid: string): string {
  return `${KNOWN_ACCOUNT_KEY_PREFIX}${encodeURIComponent(uid)}`;
}

function getDeclinedKey(uid: string): string {
  return `${DECLINED_GUEST_KEY_PREFIX}${encodeURIComponent(uid)}`;
}

export function getPendingGuestMergeItems(uid: string): PendingGuestMergeItems {
  if (!uid) return { pairs: [], standalone: [] };
  const consentIds = readIdSetFromStorage(getConsentKey(uid));
  const knownIds = readIdSetFromStorage(getKnownKey(uid));
  const declinedIds = readIdSetFromStorage(getDeclinedKey(uid));
  const allEvents = storageAdapter.getTrackEvents();
  const eventsById = new Map(allEvents.map((ev) => [ev.id, ev]));
  const mocksById = new Map(storageAdapter.getMocks().map((m) => [m.id, m]));

  const unconsented = allEvents.filter((ev) => !consentIds.has(ev.id) && !knownIds.has(ev.id));
  const pairs: GuestMergePair[] = [];
  const pairedEventIds = new Set<string>();
  const habitCreateByHabitId = new Map<string, TrackStudyEvent>();
  for (const ev of allEvents) {
    if (ev.change.kind === 'habitCreate') {
      habitCreateByHabitId.set(ev.change.habitId, ev);
    }
  }

  for (const ev of unconsented) {
    if (ev.change.kind !== 'flag') continue;
    const parentEv = eventsById.get(ev.change.sourceId);
    if (parentEv && declinedIds.has(parentEv.id)) {
      const parentLabel =
        parentEv.change.kind === 'practice'
          ? parentEv.change.label
          : ev.change.sourceLabel ?? parentEv.id;
      pairs.push({
        id: `pair-${parentEv.id}-${ev.id}`,
        pairKind: 'flag-parent',
        parentEvent: parentEv,
        flagEvent: ev,
        parentLabel,
        questionRef: ev.change.questionRef,
        events: [parentEv, ev],
      });
      pairedEventIds.add(ev.id);
      pairedEventIds.add(parentEv.id);
      continue;
    }
    if (ev.change.sourceKind === 'mock-log') {
      const mock = mocksById.get(ev.change.sourceId);
      if (mock) {
        const companionId = `trk-mockpair-${hashDeterministicKey(mock.id)}`;
        if (!knownIds.has(companionId)) {
          const companionEv: TrackStudyEvent = {
            id: companionId,
            at: mock.date ? `${mock.date}T12:00:00.000Z` : ev.at,
            change: {
              kind: 'practice',
              exam: mock.exam ?? null,
              stage: '',
              label: mock.label,
              date: mock.date,
              type: 'Mock',
              count: 1,
              score: mock.score,
              max: mock.maxScore,
            },
          };
          pairs.push({
            id: `pair-${mock.id}-${ev.id}`,
            pairKind: 'flag-parent',
            parentEvent: companionEv,
            flagEvent: ev,
            parentLabel: mock.label,
            questionRef: ev.change.questionRef,
            events: [companionEv, ev],
          });
          pairedEventIds.add(ev.id);
          pairedEventIds.add(companionId);
        }
      }
    }
  }

  // Group habit activity (check-ins, schedule or target changes) with a previously declined habitCreate parent
  const habitChildrenByHabitId = new Map<string, TrackStudyEvent[]>();
  for (const ev of unconsented) {
    if (
      ev.change.kind === 'habitCheckin' ||
      ev.change.kind === 'habitSchedule' ||
      ev.change.kind === 'habitTarget' ||
      ev.change.kind === 'habitArchive'
    ) {
      const parentHabit = habitCreateByHabitId.get(ev.change.habitId);
      if (parentHabit && declinedIds.has(parentHabit.id) && !declinedIds.has(ev.id)) {
        const list = habitChildrenByHabitId.get(ev.change.habitId) ?? [];
        list.push(ev);
        habitChildrenByHabitId.set(ev.change.habitId, list);
      }
    }
  }
  for (const [habitId, children] of habitChildrenByHabitId.entries()) {
    const parentHabit = habitCreateByHabitId.get(habitId);
    if (!parentHabit || children.length === 0) continue;
    const parentLabel =
      parentHabit.change.kind === 'habitCreate' ? parentHabit.change.title : habitId;
    pairs.push({
      id: `pair-${parentHabit.id}-${children[0]!.id}`,
      pairKind: 'habit-parent',
      parentEvent: parentHabit,
      flagEvent: children[0]!,
      parentLabel,
      questionRef: `${children.length} habit update${children.length === 1 ? '' : 's'}`,
      events: [parentHabit, ...children],
    });
    pairedEventIds.add(parentHabit.id);
    for (const child of children) {
      pairedEventIds.add(child.id);
    }
  }

  const standalone = unconsented.filter((ev) => !pairedEventIds.has(ev.id));
  return { pairs, standalone };
}

export function getPendingGuestMergeEvents(uid: string): TrackStudyEvent[] {
  return getPendingGuestMergeItems(uid).standalone;
}

export function resolveGuestPairConsent(
  uid: string,
  pair: GuestMergePair,
  includeInAccount: boolean,
): void {
  if (!uid || pair.events.length === 0) return;
  if (includeInAccount) {
    const existingIds = new Set(storageAdapter.getTrackEvents().map((ev) => ev.id));
    if (!existingIds.has(pair.parentEvent.id)) {
      storageAdapter.appendTrackEvents([pair.parentEvent]);
    }
  }
  const ids = pair.events.map((ev) => ev.id);
  addIdsToStorageSet(getConsentKey(uid), ids);
  if (includeInAccount) {
    addIdsToStorageSet(getKnownKey(uid), ids);
    removeIdsFromStorageSet(getDeclinedKey(uid), ids);
  } else {
    addIdsToStorageSet(getDeclinedKey(uid), ids);
  }
  notifyCloudSubscribers();
  if (includeInAccount && activeTriggerSync) {
    void activeTriggerSync();
  }
}

export function resolveGuestWorkConsent(
  uid: string,
  events: readonly TrackStudyEvent[],
  includeInAccount: boolean,
): void {
  if (!uid || events.length === 0) return;
  const ids = events.map((ev) => ev.id);
  addIdsToStorageSet(getConsentKey(uid), ids);
  if (includeInAccount) {
    addIdsToStorageSet(getKnownKey(uid), ids);
    removeIdsFromStorageSet(getDeclinedKey(uid), ids);
  } else {
    addIdsToStorageSet(getDeclinedKey(uid), ids);
  }
  notifyCloudSubscribers();
  if (includeInAccount && activeTriggerSync) {
    void activeTriggerSync();
  }
}

export function formatGuestEventsSummary(events: readonly TrackStudyEvent[]): string {
  let studyCount = 0;
  let practiceCount = 0;
  let habitUpdateCount = 0;
  let habitCheckinCount = 0;
  let customizationCount = 0;
  let otherCount = 0;

  for (const ev of events) {
    if (
      ev.change.kind === 'study' ||
      ev.change.kind === 'revision' ||
      ev.change.kind === 'revisionUndo' ||
      ev.change.kind === 'studySession'
    ) {
      studyCount += 1;
    } else if (
      ev.change.kind === 'practice' ||
      ev.change.kind === 'assign' ||
      ev.change.kind === 'flag' ||
      ev.change.kind === 'flagReview'
    ) {
      practiceCount += 1;
    } else if (
      ev.change.kind === 'habitCreate' ||
      ev.change.kind === 'habitSchedule' ||
      ev.change.kind === 'habitTarget' ||
      ev.change.kind === 'habitArchive'
    ) {
      habitUpdateCount += 1;
    } else if (ev.change.kind === 'habitCheckin') {
      habitCheckinCount += 1;
    } else if (
      ev.change.kind === 'topic' ||
      ev.change.kind === 'hide' ||
      ev.change.kind === 'milestone' ||
      ev.change.kind === 'milestoneRemove' ||
      ev.change.kind === 'availability' ||
      ev.change.kind === 'booking' ||
      ev.change.kind === 'bookingAction'
    ) {
      customizationCount += 1;
    } else {
      otherCount += 1;
    }
  }

  const parts: string[] = [];
  if (studyCount > 0) parts.push(`${studyCount} study update${studyCount === 1 ? '' : 's'}`);
  if (practiceCount > 0) {
    parts.push(`${practiceCount} practice log${practiceCount === 1 ? '' : 's'}`);
  }
  if (habitUpdateCount > 0) {
    parts.push(`${habitUpdateCount} habit update${habitUpdateCount === 1 ? '' : 's'}`);
  }
  if (habitCheckinCount > 0) {
    parts.push(`${habitCheckinCount} habit check-in${habitCheckinCount === 1 ? '' : 's'}`);
  }
  if (customizationCount > 0) {
    parts.push(`${customizationCount} checklist edit${customizationCount === 1 ? '' : 's'}`);
  }
  if (otherCount > 0) {
    parts.push(`${otherCount} saved record${otherCount === 1 ? '' : 's'}`);
  }
  if (parts.length === 0) {
    return 'Local progress recorded on this device while signed out.';
  }
  return `${parts.join(', ')} recorded on this device while signed out.`;
}

export function mapAuthError(err: unknown): string {
  const code =
    err && typeof err === 'object' && 'code' in err && typeof (err as { code?: unknown }).code === 'string'
      ? (err as { code: string }).code
      : '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Email or password did not match an existing account.';
    case 'auth/email-already-in-use':
      return 'An account already exists with that email address. Switch to Sign In instead.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters long.';
    case 'auth/invalid-email':
      return 'Enter a valid email address.';
    case 'auth/popup-closed-by-user':
      return 'Google sign-in popup was closed before finishing.';
    case 'auth/too-many-requests':
      return 'Too many sign-in attempts. Wait a moment and try again.';
    case 'auth/network-request-failed':
      return 'Network unavailable while contacting authentication servers.';
    default:
      if (err instanceof Error && err.message.trim().length > 0 && !code.startsWith('auth/')) {
        return err.message;
      }
      return 'Authentication could not be completed. Please try again.';
  }
}

export function watchAccount(onChange: (user: CloudAccountUser | null) => void): () => void {
  if (!hasFirebaseConfig()) {
    onChange(null);
    return () => {};
  }

  let disposed = false;
  let unsubscribeAuth: (() => void) | null = null;

  void (async () => {
    try {
      const [services, { onAuthStateChanged }] = await Promise.all([
        getFirebaseServices(),
        import('firebase/auth'),
      ]);
      if (disposed || !services) return;
      unsubscribeAuth = onAuthStateChanged(services.auth, (user) => {
        if (disposed) return;
        if (user) {
          onChange({ uid: user.uid, email: user.email ?? null });
        } else {
          onChange(null);
        }
      });
    } catch {
      if (!disposed) {
        onChange(null);
      }
    }
  })();

  return () => {
    disposed = true;
    if (unsubscribeAuth) {
      unsubscribeAuth();
      unsubscribeAuth = null;
    }
  };
}

export async function loginWithEmail(
  email: string,
  password: string,
  createAccount = false,
): Promise<CloudAccountUser> {
  if (!hasFirebaseConfig()) {
    throw new Error('Cloud sync is not configured in this offline build.');
  }
  const trimmedEmail = email.trim();
  if (!trimmedEmail || !trimmedEmail.includes('@')) {
    throw new Error('Enter a valid email address.');
  }
  if (!password) {
    throw new Error('Enter your password.');
  }

  try {
    const [services, authMod] = await Promise.all([
      getFirebaseServices(),
      import('firebase/auth'),
    ]);
    if (!services) {
      throw new Error('Cloud sync is not configured in this offline build.');
    }
    const cred = createAccount
      ? await authMod.createUserWithEmailAndPassword(services.auth, trimmedEmail, password)
      : await authMod.signInWithEmailAndPassword(services.auth, trimmedEmail, password);
    return { uid: cred.user.uid, email: cred.user.email ?? trimmedEmail };
  } catch (err) {
    throw new Error(mapAuthError(err));
  }
}

export async function loginWithGoogle(): Promise<CloudAccountUser> {
  if (!hasFirebaseConfig()) {
    throw new Error('Cloud sync is not configured in this offline build.');
  }
  try {
    const [services, { GoogleAuthProvider, signInWithPopup }] = await Promise.all([
      getFirebaseServices(),
      import('firebase/auth'),
    ]);
    if (!services) {
      throw new Error('Cloud sync is not configured in this offline build.');
    }
    const provider = new GoogleAuthProvider();
    const cred = await signInWithPopup(services.auth, provider);
    return { uid: cred.user.uid, email: cred.user.email ?? null };
  } catch (err) {
    throw new Error(mapAuthError(err));
  }
}

export async function resetPassword(email: string): Promise<void> {
  if (!hasFirebaseConfig()) {
    throw new Error('Cloud sync is not configured in this offline build.');
  }
  const trimmedEmail = email.trim();
  if (!trimmedEmail || !trimmedEmail.includes('@')) {
    throw new Error('Enter your account email first to receive a password reset link.');
  }
  try {
    const [services, { sendPasswordResetEmail }] = await Promise.all([
      getFirebaseServices(),
      import('firebase/auth'),
    ]);
    if (!services) {
      throw new Error('Cloud sync is not configured in this offline build.');
    }
    await sendPasswordResetEmail(services.auth, trimmedEmail);
  } catch (err) {
    throw new Error(mapAuthError(err));
  }
}

export async function logoutAccount(): Promise<void> {
  if (!hasFirebaseConfig()) return;
  try {
    const [services, { signOut }] = await Promise.all([
      getFirebaseServices(),
      import('firebase/auth'),
    ]);
    if (services) {
      await signOut(services.auth);
    }
  } catch (err) {
    throw new Error(mapAuthError(err));
  }
}

async function createDefaultFirestoreDriver(): Promise<FirestoreSyncDriver | null> {
  const services = await getFirebaseServices();
  if (!services) return null;
  const fs = await import('firebase/firestore/lite');
  const { auth, db } = services;

  return {
    currentUid: () => auth.currentUser?.uid ?? null,
    async fetchRemoteDocsAfter(uid, cursor) {
      const colRef = fs.collection(db, 'users', uid, 'studyEvents');
      const ordered = fs.query(colRef, fs.orderBy('receivedAt'));
      const q = cursor !== undefined ? fs.query(ordered, fs.startAfter(cursor)) : ordered;
      const snap = await fs.getDocs(q);
      return snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          body: typeof data['body'] === 'string' ? data['body'] : '',
          receivedAt: data['receivedAt'],
        };
      });
    },
    async commitUploadBatch(uid, events) {
      const colRef = fs.collection(db, 'users', uid, 'studyEvents');
      await fs.runTransaction(db, async (tx) => {
        const docRefs = events.map((ev) => fs.doc(colRef, ev.id));
        const snaps = await Promise.all(docRefs.map((ref) => tx.get(ref)));
        events.forEach((ev, idx) => {
          const snap = snaps[idx];
          if (!snap || !snap.exists()) {
            tx.set(docRefs[idx]!, {
              id: ev.id,
              body: JSON.stringify(ev),
              receivedAt: fs.serverTimestamp(),
            });
          }
        });
      });
    },
  };
}

export interface StudySyncOptions {
  driver?: FirestoreSyncDriver;
  pollIntervalMs?: number;
  deferredGuestIds?: ReadonlySet<string>;
}

export function startStudyEventSync(
  uid: string,
  onStatus: (status: CloudSyncStatus) => void,
  options: StudySyncOptions = {},
): { triggerSync: () => Promise<void>; stop: () => void } {
  const pollIntervalMs = options.pollIntervalMs ?? DEFAULT_POLL_INTERVAL_MS;
  const seenRemoteIds = new Set<string>();
  let cursor: unknown | undefined;
  let active = true;
  let inFlight = false;
  let queued = false;
  let isApplyingRemote = false;
  let driverPromise: Promise<FirestoreSyncDriver | null> | null = options.driver
    ? Promise.resolve(options.driver)
    : null;

  const isStillOwner = (driver: FirestoreSyncDriver | null): boolean =>
    active && Boolean(driver) && driver!.currentUid() === uid;

  const runSync = async (): Promise<void> => {
    if (!active || storageAdapter.isDemo() || storageAdapter.readOnly) return;
    if (inFlight) {
      queued = true;
      return;
    }

    inFlight = true;
    try {
      if (!driverPromise) {
        driverPromise = createDefaultFirestoreDriver();
      }
      const driver = await driverPromise;
      if (!isStillOwner(driver) || !driver) return;

      do {
        queued = false;
        const remoteDocs = await driver.fetchRemoteDocsAfter(uid, cursor);
        if (!isStillOwner(driver) || storageAdapter.isDemo()) return;

        const parsedRemote: TrackStudyEvent[] = [];
        for (const remoteDoc of remoteDocs) {
          const rawJson = JSON.parse(remoteDoc.body);
          if (!rawJson || typeof rawJson !== 'object' || (rawJson as { id?: unknown }).id !== remoteDoc.id) {
            throw new Error('Invalid account record');
          }
          const direct = TrackStudyEventSchema.safeParse(rawJson);
          if (direct.success) {
            parsedRemote.push(direct.data as TrackStudyEvent);
            seenRemoteIds.add(direct.data.id);
            continue;
          }
          const resilient = parseTrackEventsResilient([rawJson]);
          if (resilient.length > 0) {
            const recovered = resilient[0] as TrackStudyEvent;
            parsedRemote.push(recovered);
            seenRemoteIds.add(recovered.id);
          } else {
            seenRemoteIds.add(remoteDoc.id);
          }
        }

        if (parsedRemote.length > 0) {
          addIdsToStorageSet(
            getKnownKey(uid),
            parsedRemote.map((ev) => ev.id),
          );
          addIdsToStorageSet(
            getConsentKey(uid),
            parsedRemote.map((ev) => ev.id),
          );
          isApplyingRemote = true;
          try {
            storageAdapter.appendTrackEvents(parsedRemote);
          } finally {
            isApplyingRemote = false;
          }
        }

        const lastDoc = remoteDocs.at(-1);
        if (lastDoc && lastDoc.receivedAt !== undefined) {
          cursor = lastDoc.receivedAt;
        }

        const declinedIds = readIdSetFromStorage(getDeclinedKey(uid));
        const consentIds = readIdSetFromStorage(getConsentKey(uid));
        const knownIds = readIdSetFromStorage(getKnownKey(uid));
        const pendingPairBlockedIds = new Set(
          getPendingGuestMergeItems(uid).pairs.flatMap((pair) => pair.events.map((ev) => ev.id)),
        );
        const pendingUploads = storageAdapter
          .getTrackEvents()
          .filter(
            (ev) =>
              !seenRemoteIds.has(ev.id) &&
              !declinedIds.has(ev.id) &&
              !pendingPairBlockedIds.has(ev.id) &&
              !(
                options.deferredGuestIds?.has(ev.id) &&
                !consentIds.has(ev.id) &&
                !knownIds.has(ev.id)
              ),
          );

        if (pendingUploads.length > 0) {
          onStatus('Syncing changes');
          for (let offset = 0; offset < pendingUploads.length; offset += MAX_BATCH_SIZE) {
            if (!isStillOwner(driver)) return;
            const batch = pendingUploads.slice(offset, offset + MAX_BATCH_SIZE);
            await driver.commitUploadBatch(uid, batch);
            const batchIds = batch.map((ev) => ev.id);
            for (const id of batchIds) {
              seenRemoteIds.add(id);
            }
            addIdsToStorageSet(getKnownKey(uid), batchIds);
            addIdsToStorageSet(getConsentKey(uid), batchIds);
          }
        }
      } while (active && queued && driver.currentUid() === uid);

      if (active && driver.currentUid() === uid) {
        onStatus('Synced to account');
      }
    } catch {
      if (active) {
        onStatus('Saved on device · sync paused. Retry in Settings.');
      }
    } finally {
      inFlight = false;
    }
  };

  const unsubscribeStorage = storageAdapter.subscribe(() => {
    if (!isApplyingRemote) {
      void runSync();
    }
  });

  const handleVisiblePoll = () => {
    if (typeof document === 'undefined' || !document.hidden) {
      void runSync();
    }
  };
  const handleStorageEvent = (ev: StorageEvent) => {
    if (ev.key === null || ev.key === 'polaris_user_data_v1' || ev.key.startsWith('polaris.consent.account.')) {
      void runSync();
    }
  };

  let intervalId: ReturnType<typeof setInterval> | null = null;
  if (typeof window !== 'undefined') {
    window.addEventListener('storage', handleStorageEvent);
    window.addEventListener('focus', handleVisiblePoll);
    window.addEventListener('online', handleVisiblePoll);
    intervalId = setInterval(handleVisiblePoll, pollIntervalMs);
  }

  onStatus('Syncing changes');
  void runSync();

  return {
    triggerSync: runSync,
    stop: () => {
      active = false;
      unsubscribeStorage();
      if (intervalId !== null) {
        clearInterval(intervalId);
        intervalId = null;
      }
      if (typeof window !== 'undefined') {
        window.removeEventListener('storage', handleStorageEvent);
        window.removeEventListener('focus', handleVisiblePoll);
        window.removeEventListener('online', handleVisiblePoll);
      }
    },
  };
}

// Reactive singleton controller shared cleanly between Shell & Settings
let controllerRefCount = 0;
let stopWatchAuth: (() => void) | null = null;
let unsubscribeStoreForSnapshot: (() => void) | null = null;
let activeSyncHandle: { triggerSync: () => Promise<void>; stop: () => void } | null = null;
let activeTriggerSync: (() => Promise<void>) | null = null;

let cloudSnapshot: CloudAccountSnapshot = {
  configured: hasFirebaseConfig(),
  loading: hasFirebaseConfig(),
  uid: null,
  email: null,
  syncStatus: hasFirebaseConfig() ? 'Saved on device' : 'Guest mode (offline)',
  pendingGuestEvents: [],
  pendingGuestPairs: [],
  error: null,
};

const cloudListeners = new Set<() => void>();

function notifyCloudSubscribers(): void {
  const nextConfigured = hasFirebaseConfig();
  const nextItems =
    nextConfigured && cloudSnapshot.uid && !storageAdapter.isDemo()
      ? getPendingGuestMergeItems(cloudSnapshot.uid)
      : { pairs: [], standalone: [] };
  cloudSnapshot = {
    ...cloudSnapshot,
    configured: nextConfigured,
    pendingGuestEvents: nextItems.standalone,
    pendingGuestPairs: nextItems.pairs,
  };
  for (const listener of cloudListeners) {
    listener();
  }
}

export function getCloudAccountSnapshot(): CloudAccountSnapshot {
  return cloudSnapshot;
}

export function subscribeCloudState(listener: () => void): () => void {
  cloudListeners.add(listener);
  return () => {
    cloudListeners.delete(listener);
  };
}

export async function triggerManualCloudSync(): Promise<void> {
  if (activeTriggerSync) {
    await activeTriggerSync();
  }
}

export function retainCloudAccountController(): () => void {
  controllerRefCount += 1;

  if (controllerRefCount === 1) {
    cloudSnapshot = {
      ...cloudSnapshot,
      configured: hasFirebaseConfig(),
      loading: hasFirebaseConfig(),
      syncStatus: hasFirebaseConfig() ? 'Saved on device' : 'Guest mode (offline)',
    };

    unsubscribeStoreForSnapshot = storageAdapter.subscribe(() => {
      notifyCloudSubscribers();
    });

    if (hasFirebaseConfig()) {
      stopWatchAuth = watchAccount((user) => {
        if (activeSyncHandle) {
          activeSyncHandle.stop();
          activeSyncHandle = null;
          activeTriggerSync = null;
        }

        if (user) {
          cloudSnapshot = {
            ...cloudSnapshot,
            configured: true,
            loading: false,
            uid: user.uid,
            email: user.email,
            error: null,
          };
          const deferredGuestIds = new Set(
            getPendingGuestMergeItems(user.uid).standalone.map((ev) => ev.id),
          );
          const handle = startStudyEventSync(
            user.uid,
            (nextStatus) => {
              cloudSnapshot = {
                ...cloudSnapshot,
                syncStatus: nextStatus,
              };
              notifyCloudSubscribers();
            },
            { deferredGuestIds },
          );
          activeSyncHandle = handle;
          activeTriggerSync = handle.triggerSync;
        } else {
          cloudSnapshot = {
            ...cloudSnapshot,
            configured: hasFirebaseConfig(),
            loading: false,
            uid: null,
            email: null,
            syncStatus: hasFirebaseConfig() ? 'Saved on device' : 'Guest mode (offline)',
            pendingGuestEvents: [],
            pendingGuestPairs: [],
          };
        }
        notifyCloudSubscribers();
      });
    } else {
      cloudSnapshot = {
        ...cloudSnapshot,
        configured: false,
        loading: false,
      };
      notifyCloudSubscribers();
    }
  }

  return () => {
    controllerRefCount = Math.max(0, controllerRefCount - 1);
    if (controllerRefCount === 0) {
      if (activeSyncHandle) {
        activeSyncHandle.stop();
        activeSyncHandle = null;
        activeTriggerSync = null;
      }
      if (stopWatchAuth) {
        stopWatchAuth();
        stopWatchAuth = null;
      }
      if (unsubscribeStoreForSnapshot) {
        unsubscribeStoreForSnapshot();
        unsubscribeStoreForSnapshot = null;
      }
    }
  };
}
