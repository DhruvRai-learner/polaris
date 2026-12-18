export interface FirebaseEnvConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  appId: string;
}

export interface FirebaseServices {
  app: import('firebase/app').FirebaseApp;
  auth: import('firebase/auth').Auth;
  db: import('firebase/firestore/lite').Firestore;
}

const REQUIRED_ENV_KEYS = [
  'VITE_FIREBASE_API_KEY',
  'VITE_FIREBASE_AUTH_DOMAIN',
  'VITE_FIREBASE_PROJECT_ID',
  'VITE_FIREBASE_APP_ID',
] as const;

function readEnvVar(key: (typeof REQUIRED_ENV_KEYS)[number]): string {
  const metaEnv = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
  if (metaEnv && typeof metaEnv[key] === 'string') {
    return metaEnv[key]!.trim();
  }
  if (typeof process !== 'undefined' && process.env && typeof process.env[key] === 'string') {
    return process.env[key]!.trim();
  }
  return '';
}

export function getFirebaseConfig(): FirebaseEnvConfig | null {
  const apiKey = readEnvVar('VITE_FIREBASE_API_KEY');
  const authDomain = readEnvVar('VITE_FIREBASE_AUTH_DOMAIN');
  const projectId = readEnvVar('VITE_FIREBASE_PROJECT_ID');
  const appId = readEnvVar('VITE_FIREBASE_APP_ID');

  if (!apiKey || !authDomain || !projectId || !appId) {
    return null;
  }

  return {
    apiKey,
    authDomain,
    projectId,
    appId,
  };
}

export function hasFirebaseConfig(): boolean {
  return getFirebaseConfig() !== null;
}

let cachedServicesPromise: Promise<FirebaseServices | null> | null = null;
let cachedConfigKey = '';

export async function getFirebaseServices(): Promise<FirebaseServices | null> {
  const config = getFirebaseConfig();
  if (!config) {
    return null;
  }

  const nextKey = `${config.apiKey}|${config.authDomain}|${config.projectId}|${config.appId}`;
  if (cachedServicesPromise && cachedConfigKey === nextKey) {
    return cachedServicesPromise;
  }

  cachedConfigKey = nextKey;
  cachedServicesPromise = (async () => {
    const [{ initializeApp, getApps }, { getAuth }, { getFirestore }] = await Promise.all([
      import('firebase/app'),
      import('firebase/auth'),
      import('firebase/firestore/lite'),
    ]);

    const app = getApps()[0] ?? initializeApp(config);
    const auth = getAuth(app);
    const db = getFirestore(app);
    if (import.meta.env.DEV && import.meta.env.VITE_POLARIS_EMULATOR === 'true' && config.projectId.startsWith('demo-')) {
      const {connectAuthEmulator} = await import('firebase/auth');
      const {connectFirestoreEmulator} = await import('firebase/firestore/lite');
      connectAuthEmulator(auth,'http://127.0.0.1:9099',{disableWarnings:true});
      connectFirestoreEmulator(db,'127.0.0.1',8080);
    }
    return {app,auth,db};
  })();

  return cachedServicesPromise;
}

export function resetFirebaseServicesForTesting(): void {
  cachedServicesPromise = null;
  cachedConfigKey = '';
}
