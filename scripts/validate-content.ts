import fs from 'fs';
import path from 'path';
import {
  ExamSchema,
  SyllabusSchema,
  PaperSchema,
  MissionSchema,
  MotivationItemSchema,
  SkillsConfigFileSchema,
  RevisionSheetSchema,
  ExamTracksCatalogSchema,
} from '../src/data/content/schemas';
import { REVISION_SHEET_ORDER } from '../src/domain/revision-sheets';
import { computeQuestionHash } from './verify-questions';

const BANNED_WORDS = ['seamless', 'powerful', 'effortless', 'revolutionary', 'cutting-edge'];
const EM_DASH = '—';
const EMOJI_PATTERN = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B50}\u{FE0F}]/u;
const DISALLOWED_HTML_TAG_PATTERN =
  /<\s*\/?(?:sub|sup|code|span|script|div|p|strong|em|a|table|thead|tbody|tr|th|td|svg|math|semantics|mrow|annotation|link|style|iframe|img|br|h[1-6])\b/i;
const DISALLOWED_CDN_OR_SCRIPT_PATTERN =
  /(?:fonts\.googleapis\.com|fonts\.gstatic\.com|dangerouslySetInnerHTML|javascript:)/i;

function checkForBannedContent(text: string, location: string, errors: string[]) {
  if (text.includes(EM_DASH)) {
    errors.push(`[Em Dash Error] Found em dash in "${location}": "${text.substring(0, 40)}..."`);
  }
  if (EMOJI_PATTERN.test(text)) {
    errors.push(`[Emoji Error] Found disallowed emoji in "${location}": "${text.substring(0, 40)}..."`);
  }
  for (const word of BANNED_WORDS) {
    const regex = new RegExp(`\\b${word}\\b`, 'i');
    if (regex.test(text)) {
      errors.push(`[Banned Word Error] Found banned buzzword "${word}" in "${location}"`);
    }
  }
}

function checkForDisallowedHtmlOrCdn(text: string, location: string, errors: string[]) {
  if (DISALLOWED_HTML_TAG_PATTERN.test(text)) {
    errors.push(`[HTML Tag Error] Found disallowed HTML tag in "${location}": "${text.substring(0, 60)}..."`);
  }
  if (DISALLOWED_CDN_OR_SCRIPT_PATTERN.test(text)) {
    errors.push(`[CDN/Script Error] Found disallowed CDN/script reference in "${location}": "${text.substring(0, 60)}..."`);
  }
}

function checkSheetText(text: string, location: string, errors: string[]) {
  checkForBannedContent(text, location, errors);
  checkForDisallowedHtmlOrCdn(text, location, errors);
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
  const gateEceSubjectIds = new Set<string>();
  const gateEceTopicIds = new Set<string>();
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
            if (parsed.data.examId === 'gate-ece') {
              gateEceSubjectIds.add(sub.id);
            }
          }
          for (const top of parsed.data.topics) {
            assertUniqueId(top.id, 'topic');
            checkForBannedContent(top.name, `topic: ${top.id}`, errors);
            if (parsed.data.examId === 'gate-ece') {
              gateEceTopicIds.add(top.id);
            }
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
              for (const opt of q.options) {
                if (opt.text) {
                  checkForBannedContent(opt.text, `question: ${q.id} option ${opt.label}`, errors);
                }
              }
              if (q.solution) {
                checkForBannedContent(q.solution, `question: ${q.id} (solution)`, errors);
              }
              if (q.reviewNotes) {
                checkForBannedContent(q.reviewNotes, `question: ${q.id} (reviewNotes)`, errors);
              }
              if (q.feynmanIntuition) {
                checkForBannedContent(q.feynmanIntuition, `question: ${q.id} (feynmanIntuition)`, errors);
              }
              if (q.trapNote) {
                checkForBannedContent(q.trapNote, `question: ${q.id} (trapNote)`, errors);
              }
              if (q.recallPrompts) {
                q.recallPrompts.forEach((rp, idx) => {
                  checkForBannedContent(rp.prompt, `question: ${q.id} recallPrompts[${idx}].prompt`, errors);
                  checkForBannedContent(rp.answer, `question: ${q.id} recallPrompts[${idx}].answer`, errors);
                });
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
            for (const item of parsed.data.scope.in) {
              checkForBannedContent(item, `mission: ${parsed.data.id} scope.in`, errors);
            }
            for (const item of parsed.data.scope.out) {
              checkForBannedContent(item, `mission: ${parsed.data.id} scope.out`, errors);
            }
            for (const step of parsed.data.studySteps) {
              checkForBannedContent(step.title, `mission: ${parsed.data.id} step title`, errors);
              checkForBannedContent(step.body, `mission: ${parsed.data.id} step body`, errors);
            }
            if (parsed.data.feynmanIntuition) {
              checkForBannedContent(
                parsed.data.feynmanIntuition,
                `mission: ${parsed.data.id} (feynmanIntuition)`,
                errors,
              );
            }
            if (parsed.data.commonTraps) {
              parsed.data.commonTraps.forEach((trap, idx) => {
                checkForBannedContent(trap, `mission: ${parsed.data.id} commonTraps[${idx}]`, errors);
              });
            }
            if (parsed.data.recallPrompts) {
              parsed.data.recallPrompts.forEach((rp, idx) => {
                checkForBannedContent(rp.prompt, `mission: ${parsed.data.id} recallPrompts[${idx}].prompt`, errors);
                checkForBannedContent(rp.answer, `mission: ${parsed.data.id} recallPrompts[${idx}].answer`, errors);
              });
            }
            if (parsed.data.soiSummary) {
              checkForBannedContent(
                parsed.data.soiSummary.coreClaim,
                `mission: ${parsed.data.id} soiSummary.coreClaim`,
                errors,
              );
              checkForBannedContent(
                parsed.data.soiSummary.boundaryConditions,
                `mission: ${parsed.data.id} soiSummary.boundaryConditions`,
                errors,
              );
              parsed.data.soiSummary.connectedConcepts.forEach((concept, idx) => {
                checkForBannedContent(
                  concept,
                  `mission: ${parsed.data.id} soiSummary.connectedConcepts[${idx}]`,
                  errors,
                );
              });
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

  // 7. Revision Sheets
  const revisionSheetsDir = path.join(contentRoot, 'revision-sheets');
  const seenSheetIds = new Set<string>();
  let revisionSheetsCount = 0;
  if (fs.existsSync(revisionSheetsDir)) {
    const sheetFiles = fs.readdirSync(revisionSheetsDir).filter((f) => f.endsWith('.json'));
    for (const sf of sheetFiles) {
      const sheetPath = path.join(revisionSheetsDir, sf);
      try {
        const rawText = fs.readFileSync(sheetPath, 'utf8');
        checkForDisallowedHtmlOrCdn(rawText, `revision-sheets/${sf} (raw)`, errors);
        const json = JSON.parse(rawText);
        const parsed = RevisionSheetSchema.safeParse(json);
        if (!parsed.success) {
          errors.push(`[Schema Error] revision-sheets/${sf}: ${parsed.error.message}`);
        } else {
          const sheet = parsed.data;
          assertUniqueId(sheet.id, 'revision-sheet');
          seenSheetIds.add(sheet.id);
          revisionSheetsCount++;

          if (sf !== `${sheet.id}.json`) {
            errors.push(`[Filename Mismatch] revision-sheets/${sf} does not match sheet id "${sheet.id}"`);
          }

          if (gateEceSubjectIds.size > 0 && !gateEceSubjectIds.has(sheet.subjectId)) {
            errors.push(`[Syllabus Ref Error] revision-sheets/${sf}: subjectId "${sheet.subjectId}" not found in gate-ece.json`);
          }
          for (const topicId of sheet.relatedTopicIds) {
            if (gateEceTopicIds.size > 0 && !gateEceTopicIds.has(topicId)) {
              errors.push(`[Syllabus Ref Error] revision-sheets/${sf}: relatedTopicId "${topicId}" not found in gate-ece.json`);
            }
          }

          checkSheetText(sheet.title, `revision-sheet: ${sheet.id} (title)`, errors);
          checkSheetText(sheet.heroHeadline, `revision-sheet: ${sheet.id} (heroHeadline)`, errors);
          checkSheetText(sheet.lede, `revision-sheet: ${sheet.id} (lede)`, errors);
          checkSheetText(sheet.mentalModel, `revision-sheet: ${sheet.id} (mentalModel)`, errors);

          sheet.specStrip.forEach((item, idx) => {
            checkSheetText(item.label, `revision-sheet: ${sheet.id} specStrip[${idx}].label`, errors);
            checkSheetText(item.content, `revision-sheet: ${sheet.id} specStrip[${idx}].content`, errors);
          });

          sheet.sections.forEach((sec) => {
            checkSheetText(sec.tocLabel, `revision-sheet: ${sheet.id} section(${sec.id}).tocLabel`, errors);
            checkSheetText(sec.heading, `revision-sheet: ${sheet.id} section(${sec.id}).heading`, errors);
            sec.blocks.forEach((block, bi) => {
              if (block.kind === 'equations') {
                block.lines.forEach((line, li) => {
                  checkSheetText(line, `revision-sheet: ${sheet.id} section(${sec.id}).blocks[${bi}].lines[${li}]`, errors);
                });
              } else {
                checkSheetText(block.content, `revision-sheet: ${sheet.id} section(${sec.id}).blocks[${bi}]`, errors);
              }
            });
          });

          checkSheetText(sheet.diagramsHeading, `revision-sheet: ${sheet.id} (diagramsHeading)`, errors);
          sheet.diagrams.forEach((diag, di) => {
            checkSheetText(diag.headline, `revision-sheet: ${sheet.id} diagrams[${di}].headline`, errors);
            checkSheetText(diag.title, `revision-sheet: ${sheet.id} diagrams[${di}].title`, errors);
            checkSheetText(diag.desc, `revision-sheet: ${sheet.id} diagrams[${di}].desc`, errors);
            checkSheetText(diag.caption, `revision-sheet: ${sheet.id} diagrams[${di}].caption`, errors);
            diag.elements.forEach((el, ei) => {
              if (el.tag === 'text') {
                el.runs.forEach((run, ri) => {
                  checkSheetText(run.text, `revision-sheet: ${sheet.id} diagrams[${di}].elements[${ei}].runs[${ri}]`, errors);
                });
              }
            });
          });

          checkSheetText(sheet.tablesHeading, `revision-sheet: ${sheet.id} (tablesHeading)`, errors);
          sheet.tables.forEach((tbl, ti) => {
            checkSheetText(tbl.heading, `revision-sheet: ${sheet.id} tables[${ti}].heading`, errors);
            tbl.headers.forEach((hdr, hi) => {
              checkSheetText(hdr, `revision-sheet: ${sheet.id} tables[${ti}].headers[${hi}]`, errors);
            });
            tbl.rows.forEach((row, ri) => {
              checkSheetText(row.rowHeader, `revision-sheet: ${sheet.id} tables[${ti}].rows[${ri}].rowHeader`, errors);
              row.cells.forEach((cell, ci) => {
                checkSheetText(cell.content, `revision-sheet: ${sheet.id} tables[${ti}].rows[${ri}].cells[${ci}]`, errors);
              });
            });
          });

          checkSheetText(sheet.trapsHeading, `revision-sheet: ${sheet.id} (trapsHeading)`, errors);
          sheet.traps.forEach((trap, tri) => {
            checkSheetText(trap.title, `revision-sheet: ${sheet.id} traps[${tri}].title`, errors);
            checkSheetText(trap.body, `revision-sheet: ${sheet.id} traps[${tri}].body`, errors);
          });

          checkSheetText(sheet.recallHeading, `revision-sheet: ${sheet.id} (recallHeading)`, errors);
          sheet.recallItems.forEach((item, rci) => {
            checkSheetText(item.question, `revision-sheet: ${sheet.id} recallItems[${rci}].question`, errors);
            checkSheetText(item.answer, `revision-sheet: ${sheet.id} recallItems[${rci}].answer`, errors);
            checkSheetText(item.working, `revision-sheet: ${sheet.id} recallItems[${rci}].working`, errors);
          });
        }
      } catch (e: any) {
        errors.push(`[Parse Error] revision-sheets/${sf}: ${e.message}`);
      }
    }
    for (const expectedId of REVISION_SHEET_ORDER) {
      if (!seenSheetIds.has(expectedId)) {
        errors.push(`[Missing Sheet] Expected revision-sheets/${expectedId}.json`);
      }
    }
  } else if (fs.existsSync(syllabusDir)) {
    errors.push('[Missing Directory] content/revision-sheets directory not found.');
  }
  stats.revisionSheetsCount = revisionSheetsCount;

  // 8. Multi-Exam 7-Track Catalog
  const examTracksPath = path.join(contentRoot, 'exam-tracks.json');
  if (fs.existsSync(examTracksPath)) {
    try {
      const json = JSON.parse(fs.readFileSync(examTracksPath, 'utf8'));
      const parsed = ExamTracksCatalogSchema.safeParse(json);
      if (!parsed.success) {
        errors.push(`[Schema Error] exam-tracks.json: ${parsed.error.message}`);
      } else {
        const catalog = parsed.data;
        const topicIdSet = new Set<string>();
        for (const t of catalog.topics) {
          if (topicIdSet.has(t.id)) {
            errors.push(`[Duplicate ID] exam-tracks.json topic "${t.id}"`);
          }
          topicIdSet.add(t.id);
          checkForBannedContent(t.name, `exam-tracks topic ${t.id}`, errors);
          checkForBannedContent(t.group, `exam-tracks group ${t.group}`, errors);
        }
        const trackIdSet = new Set<string>();
        for (const track of catalog.tracks) {
          if (trackIdSet.has(track.id)) {
            errors.push(`[Duplicate ID] exam-tracks.json track "${track.id}"`);
          }
          trackIdSet.add(track.id);
          checkForBannedContent(track.title, `exam-tracks track ${track.id} title`, errors);
          checkForBannedContent(track.note, `exam-tracks track ${track.id} note`, errors);
          for (const stage of track.stages) {
            checkForBannedContent(stage.name, `exam-tracks track ${track.id} stage ${stage.name}`, errors);
            for (const tid of stage.topics) {
              if (!topicIdSet.has(tid)) {
                errors.push(`[Broken Ref] exam-tracks track "${track.id}" stage "${stage.name}" references unknown topic "${tid}"`);
              }
            }
          }
        }
        for (const [gateId, sharedId] of Object.entries(catalog.gateTopicCrosswalk)) {
          if (gateEceTopicIds.size > 0 && !gateEceTopicIds.has(gateId)) {
            errors.push(`[Broken Ref] exam-tracks gateTopicCrosswalk key "${gateId}" not in gate-ece.json`);
          }
          if (!topicIdSet.has(sharedId)) {
            errors.push(`[Broken Ref] exam-tracks gateTopicCrosswalk target "${sharedId}" not in exam-tracks topics`);
          }
        }
        stats.examTracksCount = catalog.tracks.length;
        stats.sharedTopicsCount = catalog.topics.length;
      }
    } catch (e: any) {
      errors.push(`[Parse Error] exam-tracks.json: ${e.message}`);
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
