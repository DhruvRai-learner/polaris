import { execFileSync } from 'child_process';
import fs from 'fs';
import path from 'path';

const DEFAULT_WORKBOOK_PATH = 'C:\\Users\\dhruv\\Downloads\\GATE ECE Syllabus Tracker.xlsx';

export function runWorkbookImport(workbookPath: string = process.env.WORKBOOK_PATH || DEFAULT_WORKBOOK_PATH) {
  if (!fs.existsSync(workbookPath)) {
    throw new Error(`Workbook file not found at ${workbookPath}`);
  }

  const pyScriptPath = path.resolve(process.cwd(), 'scripts/parse_workbook.py');
  console.log(`Executing parser on workbook: ${workbookPath}`);

  const stdout = execFileSync('python', [pyScriptPath, workbookPath], {
    encoding: 'utf8',
    maxBuffer: 10 * 1024 * 1024,
  });

  const parsed = JSON.parse(stdout);

  const syllabusPath = path.resolve(process.cwd(), 'content/syllabus/gate-ece.json');
  fs.mkdirSync(path.dirname(syllabusPath), { recursive: true });
  fs.writeFileSync(syllabusPath, JSON.stringify(parsed.syllabus, null, 2) + '\n', 'utf8');
  console.log(`Wrote syllabus to ${syllabusPath} (${parsed.syllabus.subjects.length} subjects, ${parsed.syllabus.topics.length} topics).`);

  const seedPath = path.resolve(process.cwd(), 'content/seed-user-data.json');
  fs.writeFileSync(seedPath, JSON.stringify(parsed.userSeed, null, 2) + '\n', 'utf8');
  console.log(`Wrote user seed data to ${seedPath} (${Object.keys(parsed.userSeed.topicProgress).length} topics progress, ${parsed.userSeed.mocks.length} mocks).`);

  return parsed;
}

if (process.argv[1]?.endsWith('import-workbook.ts')) {
  runWorkbookImport();
}
