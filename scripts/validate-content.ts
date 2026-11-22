import fs from 'fs';
import path from 'path';
import {
  ExamSchema,
  SyllabusSchema,
  PaperSchema,
  MissionSchema,
  MotivationItemSchema,
  SkillsConfigFileSchema,
} from '../src/data/content/schemas';
import { computeQuestionHash } from './verify-questions';

const BANNED_WORDS = ['seamless', 'powerful', 'effortless', 'revolutionary', 'cutting-edge'];
const EM_DASH = '—';

function checkForBannedContent(text: string, location: string, errors: string[]) {
  if (text.includes(EM_DASH)) {
    errors.push(`[Em Dash Error] Found em dash in "${location}": "${text.substring(0, 40)}..."`);
  }
  for (const word of BANNED_WORDS) {
    const regex = new RegExp(`\\b${word}\\b`, 'i');
    if (regex.test(text)) {
      errors.push(`[Banned Word Error] Found banned buzzword "${word}" in "${location}"`);
    }
  }
}

export function validateAllContent(contentRoot: string): { valid: boolean; errors: string[]; stats: Record<string, unknown> } {
  const errors: string[] = [];
  const seenIds = new Set<string>();
  const stats: Record<string, unknown> = {};

  function assertUniqueId(id: string, type: string) {
    const key = `${type}:${id}`;
    if (seenIds.has(key)) {
      errors.push(`[Duplicate ID Error] Duplicate ${type} ID found: "${id}"`);
    }
    seenIds.add(key);
  }

  // 1. Config: Skills
  const skillsConfigPath = path.join(contentRoot, 'config/skills.json');
  if (fs.existsSync(skillsConfigPath)) {
    try {
      const json = JSON.parse(fs.readFileSync(skillsConfigPath, 'utf8'));
      const parsed = SkillsConfigFileSchema.safeParse(json);
      if (!parsed.success) {
        errors.push(`[Schema Error] skills.json: ${parsed.error.message}`);
      }
    } catch (e: any) {
      errors.push(`[Parse Error] skills.json: ${e.message}`);
    }
  }

  // 2. Exams
  const examsDir = path.join(contentRoot, 'exams');
  if (fs.existsSync(examsDir)) {
    const examFiles = fs.readdirSync(examsDir).filter((f) => f.endsWith('.json'));
    for (const f of examFiles) {
      try {
        const json = JSON.parse(fs.readFileSync(path.join(examsDir, f), 'utf8'));
        const parsed = ExamSchema.safeParse(json);
        if (!parsed.success) {
          errors.push(`[Schema Error] exams/${f}: ${parsed.error.message}`);
        } else {
          assertUniqueId(parsed.data.id, 'exam');
          checkForBannedContent(parsed.data.name, `exams/${f} (name)`, errors);
        }
      } catch (e: any) {
        errors.push(`[Parse Error] exams/${f}: ${e.message}`);
      }
    }
  }

  // 3. Syllabus
  const syllabusDir = path.join(contentRoot, 'syllabus');
  if (fs.existsSync(syllabusDir)) {
    const syllabusFiles = fs.readdirSync(syllabusDir).filter((f) => f.endsWith('.json'));
    for (const f of syllabusFiles) {
      try {
        const json = JSON.parse(fs.readFileSync(path.join(syllabusDir, f), 'utf8'));
        const parsed = SyllabusSchema.safeParse(json);
        if (!parsed.success) {
          errors.push(`[Schema Error] syllabus/${f}: ${parsed.error.message}`);
        } else {
          for (const sub of parsed.data.subjects) {
            assertUniqueId(sub.id, 'subject');
            checkForBannedContent(sub.name, `subject: ${sub.id}`, errors);
          }
          for (const top of parsed.data.topics) {
            assertUniqueId(top.id, 'topic');
            checkForBannedContent(top.name, `topic: ${top.id}`, errors);
          }
        }
      } catch (e: any) {
        errors.push(`[Parse Error] syllabus/${f}: ${e.message}`);
      }
    }
  }

  // 4. Questions
  const questionsBaseDir = path.join(contentRoot, 'questions');
  const paperStats: Record<string, Record<string, number>> = {};

  if (fs.existsSync(questionsBaseDir)) {
    const examDirs = fs.readdirSync(questionsBaseDir);
    for (const examDir of examDirs) {
      const fullExamDir = path.join(questionsBaseDir, examDir);
      if (!fs.statSync(fullExamDir).isDirectory()) continue;

      const paperFiles = fs.readdirSync(fullExamDir).filter((f) => f.endsWith('.json'));
      for (const pf of paperFiles) {
        const paperPath = path.join(fullExamDir, pf);
        try {
          const json = JSON.parse(fs.readFileSync(paperPath, 'utf8'));
          const parsed = PaperSchema.safeParse(json);
          if (!parsed.success) {
            errors.push(`[Schema Error] questions/${examDir}/${pf}: ${parsed.error.message}`);
          } else {
            assertUniqueId(parsed.data.id, 'paper');
            const counts: Record<string, number> = {
              verified: 0,
              'source-key': 0,
              'needs-review': 0,
              none: 0,
            };

            for (const q of parsed.data.questions) {
              assertUniqueId(q.id, 'question');
              counts[q.answer.status] = (counts[q.answer.status] ?? 0) + 1;

              checkForBannedContent(q.stem, `question: ${q.id} (stem)`, errors);
              if (q.solution) {
                checkForBannedContent(q.solution, `question: ${q.id} (solution)`, errors);
              }

              // Check hash integrity for verified questions
              if (q.answer.status === 'verified') {
                const expectedHash = computeQuestionHash(q.stem, q.options, q.answer.value);
                if (q.answer.contentHash !== expectedHash) {
                  errors.push(
                    `[Hash Mismatch Error] Question ${q.id} contentHash mismatch! Expected: ${expectedHash}, Found: ${q.answer.contentHash}`
                  );
                }
              }
            }

            paperStats[`${examDir}/${pf}`] = counts;
          }
        } catch (e: any) {
          errors.push(`[Parse Error] questions/${examDir}/${pf}: ${e.message}`);
        }
      }
    }
  }
  stats.papers = paperStats;

  // 5. Missions
  const missionsBaseDir = path.join(contentRoot, 'missions');
  let missionCount = 0;
  if (fs.existsSync(missionsBaseDir)) {
    const examDirs = fs.readdirSync(missionsBaseDir);
    for (const examDir of examDirs) {
      const fullExamDir = path.join(missionsBaseDir, examDir);
      if (!fs.statSync(fullExamDir).isDirectory()) continue;

      const missionFiles = fs.readdirSync(fullExamDir).filter((f) => f.endsWith('.json'));
      for (const mf of missionFiles) {
        const missionPath = path.join(fullExamDir, mf);
        try {
          const json = JSON.parse(fs.readFileSync(missionPath, 'utf8'));
          const parsed = MissionSchema.safeParse(json);
          if (!parsed.success) {
            errors.push(`[Schema Error] missions/${examDir}/${mf}: ${parsed.error.message}`);
          } else {
            assertUniqueId(parsed.data.id, 'mission');
            missionCount++;

            checkForBannedContent(parsed.data.why, `mission: ${parsed.data.id} (why)`, errors);
            checkForBannedContent(parsed.data.startHere, `mission: ${parsed.data.id} (startHere)`, errors);
            checkForBannedContent(parsed.data.outcome, `mission: ${parsed.data.id} (outcome)`, errors);
            for (const step of parsed.data.studySteps) {
              checkForBannedContent(step.title, `mission: ${parsed.data.id} step title`, errors);
              checkForBannedContent(step.body, `mission: ${parsed.data.id} step body`, errors);
            }
          }
        } catch (e: any) {
          errors.push(`[Parse Error] missions/${examDir}/${mf}: ${e.message}`);
        }
      }
    }
  }
  stats.totalMissions = missionCount;

  // 6. Motivation
  const motivationPath = path.join(contentRoot, 'motivation.json');
  if (fs.existsSync(motivationPath)) {
    try {
      const json = JSON.parse(fs.readFileSync(motivationPath, 'utf8'));
      if (!Array.isArray(json)) {
        errors.push('[Schema Error] motivation.json must contain an array of motivation items.');
      } else {
        for (const item of json) {
          const parsed = MotivationItemSchema.safeParse(item);
          if (!parsed.success) {
            errors.push(`[Schema Error] motivation.json item ${item.id ?? 'unknown'}: ${parsed.error.message}`);
          } else {
            assertUniqueId(parsed.data.id, 'motivation');
            checkForBannedContent(parsed.data.text, `motivation item: ${parsed.data.id}`, errors);
          }
        }
        stats.motivationCount = json.length;
      }
    } catch (e: any) {
      errors.push(`[Parse Error] motivation.json: ${e.message}`);
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    stats,
  };
}

if (process.argv[1]?.endsWith('validate-content.ts')) {
  const contentRoot = path.resolve(process.cwd(), 'content');
  console.log(`Validating content directory: ${contentRoot}\n`);
  const result = validateAllContent(contentRoot);

  console.log('=== ANSWER STATUS DISTRIBUTION PER PAPER ===');
  const paperStats = result.stats.papers as Record<string, Record<string, number>> | undefined;
  if (paperStats && Object.keys(paperStats).length > 0) {
    for (const [paper, counts] of Object.entries(paperStats)) {
      console.log(`\nPaper: ${paper}`);
      console.log(`  - verified:     ${counts.verified ?? 0}`);
      console.log(`  - source-key:   ${counts['source-key'] ?? 0}`);
      console.log(`  - needs-review: ${counts['needs-review'] ?? 0}`);
      console.log(`  - none:         ${counts.none ?? 0}`);
    }
  } else {
    console.log('No question papers checked yet.');
  }

  console.log('\n=== VALIDATION SUMMARY ===');
  if (result.valid) {
    console.log('All content files passed schema, integrity, and anti-buzzword validation cleanly.');
    process.exit(0);
  } else {
    console.error(`Found ${result.errors.length} validation issues:`);
    for (const err of result.errors) {
      console.error(`  - ${err}`);
    }
    process.exit(1);
  }
}
