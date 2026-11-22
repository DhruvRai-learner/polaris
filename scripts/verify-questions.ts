import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

/**
 * Computes a deterministic SHA256 content hash for a question's stem, options, and answer value.
 */
export function computeQuestionHash(stem: string, options: unknown[], answerValue: unknown): string {
  const payload = JSON.stringify({
    stem: stem.trim(),
    options,
    value: answerValue,
  });
  return crypto.createHash('sha256').update(payload).digest('hex');
}

/**
 * CLI utility to stamp verified questions with verifiedBy, verifiedOn, and contentHash.
 */
export async function verifyQuestionsInDirectory(dirPath: string, verifiedBy = 'owner'): Promise<number> {
  if (!fs.existsSync(dirPath)) {
    return 0;
  }

  let verifiedCount = 0;
  const files = fs.readdirSync(dirPath).filter((f) => f.endsWith('.json'));

  for (const file of files) {
    const fullPath = path.join(dirPath, file);
    const content = JSON.parse(fs.readFileSync(fullPath, 'utf8'));

    if (Array.isArray(content.questions)) {
      let modified = false;
      const today = new Date().toISOString().split('T')[0] ?? '2026-11-22';

      for (const q of content.questions) {
        if (q.answer && q.answer.status === 'verified') {
          q.answer.verifiedBy = q.answer.verifiedBy || verifiedBy;
          q.answer.verifiedOn = q.answer.verifiedOn || today;
          q.answer.contentHash = computeQuestionHash(q.stem, q.options, q.answer.value);
          modified = true;
          verifiedCount++;
        }
      }

      if (modified) {
        fs.writeFileSync(fullPath, JSON.stringify(content, null, 2) + '\n', 'utf8');
      }
    }
  }

  return verifiedCount;
}

if (process.argv[1]?.endsWith('verify-questions.ts')) {
  const targetDir = path.resolve(process.cwd(), 'content/questions/gate-ece');
  console.log(`Verifying questions in ${targetDir}...`);
  verifyQuestionsInDirectory(targetDir).then((count) => {
    console.log(`Verified and stamped ${count} questions.`);
  });
}
