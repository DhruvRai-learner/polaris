import fs from 'node:fs';
import path from 'node:path';

const distDir = path.resolve(process.cwd(), 'dist');

if (!fs.existsSync(distDir)) {
  console.error('FAIL: dist/ directory not found. Run `npm run build` first.');
  process.exit(1);
}

const SCANNABLE_EXTS = new Set(['.html', '.js', '.css', '.json', '.svg', '.txt']);
const files: string[] = [];

function walk(dir: string) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full);
    } else if (entry.isFile()) {
      files.push(full);
    }
  }
}

walk(distDir);

if (!files.some((f) => path.basename(f) === 'index.html')) {
  console.error('FAIL: dist/index.html missing from production bundle.');
  process.exit(1);
}

const hasConfiguredFirebaseEnv = Boolean(
  process.env.VITE_FIREBASE_API_KEY && process.env.VITE_FIREBASE_PROJECT_ID,
);

const checks: Array<{ name: string; regex: RegExp; allowedInEnvMode?: boolean }> = [
  { name: 'Private Studio drill material', regex: /studio-q-\d+|studio-practice\.json/i },
  { name: 'Personal workbook data', regex: /302 \/ 632 lectures|69 done \/ 338 total|Core 15M quantitative speed drills|Minor arithmetic sign error in dependent source circuit|Geometric multiplicity for repeated eigenvalue|14,837|5,459/ },
  ...(process.env.VITE_PUBLIC_GATE_2024 === 'approved' ? [] : [{ name: 'Unapproved paper', regex: /gate-ec-2024-q\d+/ }]),
  {
    name: 'Personal consumer email addresses',
    regex: /[A-Za-z0-9._%+-]+@(?:gmail|yahoo|outlook|hotmail|proton|icloud)\.[A-Za-z]{2,}/i,
  },
  {
    name: 'Private local workspace or home directory paths',
    regex: /(?:C:[\\/]+Users[\\/]+|\/Users\/dhruv\/|polaris-archive\/)/i,
  },
  {
    name: 'Private key or service account material',
    regex: /BEGIN\s+(?:RSA\s+)?PRIVATE\s+KEY|"type"\s*:\s*"service_account"/i,
  },
  {
    name: 'Private workbook scripts or archived prompt files',
    regex: /past-prompts\.(?:md|json)|parse_workbook\.py|inject_pyq_and_made_easy/i,
  },
  {
    name: 'Embedded Firebase API key when env vars are unset',
    regex: /AIza[0-9A-Za-z_-]{25,}/,
    allowedInEnvMode: true,
  },
];

const violations: string[] = [];

for (const filePath of files) {
  const rel = path.relative(process.cwd(), filePath).replace(/\\/g, '/');
  if (rel.includes('polaris-archive')) {
    violations.push(`${rel}: forbidden archive artifact present in dist/`);
    continue;
  }
  const ext = path.extname(filePath).toLowerCase();
  if (!SCANNABLE_EXTS.has(ext)) continue;

  const content = fs.readFileSync(filePath, 'utf8');
  for (const check of checks) {
    if (check.allowedInEnvMode && hasConfiguredFirebaseEnv) continue;
    const match = content.match(check.regex);
    if (match) {
      violations.push(`${rel}: matched "${check.name}" (${match[0].slice(0, 40)})`);
    }
  }
}

if (violations.length > 0) {
  console.error('FAIL: Public bundle privacy scan detected violations:');
  for (const v of violations) {
    console.error(`  - ${v}`);
  }
  process.exit(1);
}

console.log(
  `✓ Public bundle privacy scan passed across ${files.length} files in dist/ (0 personal emails, 0 secrets, 0 archive/private question dumps).`,
);
