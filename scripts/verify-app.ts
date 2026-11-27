import assert from 'node:assert/strict';
import {
  ALL_MODULES,
  COURSES_META,
  parseSourceCurriculumText,
  VALID_MODULE_ID_SET,
} from '../src/data/curriculum';
import { PRACTICE_DATASETS } from '../src/data/datasets';
import {
  addManualVideoState,
  computeProgress,
  createBackupPayload,
  createInitialState,
  extractSafeYouTubeVideoId,
  localDateKey,
  removeManualVideoState,
  sanitizeLearningState,
  toggleChecklistItemState,
  toggleModuleCompletionState,
  toggleModuleRevisionState,
  toggleVideoBookmarkState,
  updateModuleNoteState,
  updatePracticeAnswerState,
  updatePreferencesState,
  validateBackupJson,
} from '../src/lib/storage';
import {
  buildYouTubeSearchLinks,
  parseIso8601Duration,
} from '../server/youtube';

console.log('Running Analyst Path v2.0 automated verification suite...\n');

// 1. 180 Module Count & Per-Course Exact Distribution
assert.equal(ALL_MODULES.length, 180, 'Expected exactly 180 total modules');
assert.equal(VALID_MODULE_ID_SET.size, 180, 'Expected 180 unique module IDs');

const expectedCounts: Record<string, number> = {
  excel: 45,
  sql: 30,
  powerbi: 30,
  statistics: 15,
  python: 30,
  projects: 30,
};

for (const course of COURSES_META) {
  const count = ALL_MODULES.filter((m) => m.courseId === course.id).length;
  assert.equal(
    count,
    expectedCounts[course.id],
    `Expected ${expectedCounts[course.id]} modules for ${course.id}, got ${count}`
  );
}

// 2. Every module day 1..180 structure, supplement labeling, and 6 questions (2/2/2)
ALL_MODULES.forEach((mod, idx) => {
  assert.equal(mod.day, idx + 1, `Module at index ${idx} should be Day ${idx + 1}`);
  assert.equal(mod.studyHours, 2, `Day ${mod.day} should specify 2 study hours`);
  assert.equal(mod.contentOrigin, 'supplement', `Day ${mod.day} must be transparently labeled as supplement`);
  assert.ok(mod.explanationEn.length > 40, `Day ${mod.day} missing English explanation`);
  assert.ok(mod.explanationTe.length > 20, `Day ${mod.day} missing Telugu explanation`);
  assert.ok(mod.syntaxOrSteps.length > 10, `Day ${mod.day} missing syntax/steps`);
  assert.ok(mod.workedExample.steps.length >= 3, `Day ${mod.day} missing worked example steps`);
  assert.equal(mod.practiceQuestions.length, 6, `Day ${mod.day} must have exactly 6 practice questions`);

  const basic = mod.practiceQuestions.filter((q) => q.difficulty === 'basic').length;
  const medium = mod.practiceQuestions.filter((q) => q.difficulty === 'medium').length;
  const practical = mod.practiceQuestions.filter((q) => q.difficulty === 'practical').length;
  assert.equal(basic, 2, `Day ${mod.day} must have 2 basic questions`);
  assert.equal(medium, 2, `Day ${mod.day} must have 2 medium questions`);
  assert.equal(practical, 2, `Day ${mod.day} must have 2 practical questions`);
});
console.log('✓ 180 modules verified (45/30/30/15/30/30), unique IDs, bilingual content, labeled supplements, 6 tiered questions/day');

// 3. Progress Math strictly from unique valid IDs + Remaining + Today's count + Next Incomplete
const today = '2026-11-26';
const yesterday = '2026-11-25';
const pollutedState = sanitizeLearningState({
  completedIds: [
    'excel-d001',
    'excel-d001', // duplicate!
    'excel-d002',
    'sql-d046',
    'invalid-fake-id', // invalid!
  ],
  completionTimestamps: {
    'excel-d001': today,
    'excel-d002': yesterday,
    'sql-d046': today,
    'invalid-fake-id': today,
  },
  revisionIds: ['sql-d046', 'sql-d046'],
  notes: { 'excel-d001': 'Remember F4 locks $A$1.' },
  lastViewedModuleId: 'sql-d046',
});

const prog = computeProgress(pollutedState, today);
assert.equal(prog.completedCount, 3, 'Must deduplicate and drop invalid IDs');
assert.equal(prog.remainingCount, 177, 'Remaining must equal 180 - 3');
assert.equal(prog.remainingHours, 354, 'Remaining hours must equal 177 * 2');
assert.equal(prog.overallPercent, 1.7, '3/180 rounded to 1 decimal = 1.7%');
assert.equal(prog.todayCompletedCount, 2, '2 valid modules completed today');
assert.equal(prog.revisionCount, 1, '1 unique revision ID');
assert.equal(prog.notesCount, 1, '1 note saved');
assert.equal(prog.nextIncompleteModule?.id, 'excel-d003', 'Next incomplete should be Day 3');
assert.equal(prog.resumeModule.id, 'sql-d046', 'Resume lesson should match lastViewedModuleId');

const excelProg = prog.perCourse.find((c) => c.courseId === 'excel')!;
assert.equal(excelProg.completed, 2);
assert.equal(excelProg.remaining, 43);
assert.equal(excelProg.percent, 4.4);
console.log('✓ Progress math verified (deduplication, invalid-ID rejection, per-course, today count, resume & next incomplete)');

// 4. Toggling completion, Revision flag, Notes persistence across JSON serialize/reload & Undo
const s0 = createInitialState();
const { nextState: s1, markedComplete: m1 } = toggleModuleCompletionState(s0, 'excel-d001', new Date('2026-11-26T10:00:00Z'));
assert.equal(m1, true);
assert.deepEqual(s1.completedIds, ['excel-d001']);
assert.equal(s1.completionTimestamps['excel-d001'], localDateKey(new Date('2026-11-26T10:00:00Z')));

const { nextState: s2, flagged } = toggleModuleRevisionState(s1, 'excel-d001');
assert.equal(flagged, true);
assert.deepEqual(s2.revisionIds, ['excel-d001']);

const s3 = updateModuleNoteState(s2, 'excel-d001', 'Tested Ctrl+Shift+Arrow on retail CSV');
// Simulate browser reload via JSON serialize -> sanitize
const reloaded = sanitizeLearningState(JSON.parse(JSON.stringify(s3)));
assert.equal(reloaded.notes['excel-d001'], 'Tested Ctrl+Shift+Arrow on retail CSV');
assert.deepEqual(reloaded.completedIds, ['excel-d001']);
assert.deepEqual(reloaded.revisionIds, ['excel-d001']);

// Toggle off & verify Undo restores exact prior snapshot
const { nextState: s4, markedComplete: m4 } = toggleModuleCompletionState(reloaded, 'excel-d001');
assert.equal(m4, false);
assert.equal(s4.completedIds.length, 0);
assert.equal(s4.completionTimestamps['excel-d001'], undefined);
// Undo snapshot restores `reloaded`
assert.deepEqual(reloaded.completedIds, ['excel-d001']);
console.log('✓ Toggling completion, revision flag, notes persistence across reload, and Undo snapshot behavior verified');

// 5. Backup Export & Import Validation (both v1 and v2 schemas)
const backup = createBackupPayload(reloaded);
assert.equal(backup.schemaVersion, 2, 'Exports should use v2 schema');
const backupStr = JSON.stringify(backup);
const validImport = validateBackupJson(backupStr);
assert.equal(validImport.ok, true, 'Valid exported v2 backup must pass validation');
if (validImport.ok) {
  assert.equal(validImport.summary.completedCount, 1);
  assert.equal(validImport.summary.notesCount, 1);
  assert.equal(validImport.state.notes['excel-d001'], 'Tested Ctrl+Shift+Arrow on retail CSV');
}

const badJson = validateBackupJson('{broken json');
assert.equal(badJson.ok, false, 'Malformed JSON must be rejected');

const wrongApp = validateBackupJson(JSON.stringify({ app: 'Other', schemaVersion: 1, data: { completedIds: [] } }));
assert.equal(wrongApp.ok, false, 'Wrong app identifier must be rejected');

const v1LegacyBackup = validateBackupJson(
  JSON.stringify({
    app: 'Analyst Path',
    schemaVersion: 1,
    exportedAt: '2026-11-26T00:00:00Z',
    data: {
      completedIds: ['excel-d001', 'ghost-d999'],
      revisionIds: ['excel-d001'],
      notes: { 'excel-d001': 'Legacy v1 note' },
    },
  })
);
assert.equal(v1LegacyBackup.ok, true, 'v1 legacy backup must migrate seamlessly into v2');
if (v1LegacyBackup.ok) {
  assert.equal(v1LegacyBackup.ignoredUnknownIds, 1);
  assert.deepEqual(v1LegacyBackup.state.completedIds, ['excel-d001']);
  assert.equal(v1LegacyBackup.state.notes['excel-d001'], 'Legacy v1 note');
  assert.equal(v1LegacyBackup.state.version, 2);
  assert.equal(v1LegacyBackup.state.preferences.tutorLanguage, 'te-en');
}
console.log('✓ Backup JSON export, v1-to-v2 migration, schema validation, and unknown-ID sanitization verified');

// 6. Source Curriculum .txt Parser
const sampleTxt = `Day 1: Custom Source Excel Intro\nMy real teacher notes here.\n\nDay 46: Custom SQL Intro\nRelational keys from source text.\n\nDay 999: Out of range`;
const parsedSrc = parseSourceCurriculumText(sampleTxt, 'my_syllabus.txt');
assert.equal(parsedSrc.matched.length, 2);
assert.equal(parsedSrc.matched[0].moduleId, 'excel-d001');
assert.equal(parsedSrc.matched[1].moduleId, 'sql-d046');
assert.deepEqual(parsedSrc.unmatchedDays, [999]);
console.log('✓ Local source .txt curriculum parser verified');

// 7. Synthetic Practice Datasets Integrity
assert.equal(PRACTICE_DATASETS.length, 7, 'Expected 7 practice datasets');
for (const ds of PRACTICE_DATASETS) {
  const csv = ds.generateCsv();
  const lines = csv.trim().split('\n');
  assert.equal(
    lines.length,
    ds.rowCount + 1,
    `${ds.csvFilename}: expected ${ds.rowCount + 1} lines (header + ${ds.rowCount} rows), got ${lines.length}`
  );
  const headerCols = lines[0].split(',').length;
  assert.equal(headerCols, ds.columns.length, `${ds.csvFilename}: header count mismatch`);
  assert.ok(ds.readmeContent.length > 120, `${ds.readmeFilename}: README too short`);
}
console.log('✓ All 7 original synthetic CSV datasets and READMEs verified');

// 8. v2.0 YouTube URL Validation Security & Helpers
assert.equal(extractSafeYouTubeVideoId('https://www.youtube.com/watch?v=dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
assert.equal(extractSafeYouTubeVideoId('https://youtu.be/dQw4w9WgXcQ?t=42'), 'dQw4w9WgXcQ');
assert.equal(extractSafeYouTubeVideoId('https://www.youtube.com/shorts/dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
assert.equal(extractSafeYouTubeVideoId('dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
assert.equal(extractSafeYouTubeVideoId('javascript:alert(1)'), null, 'Must block javascript: URLs');
assert.equal(extractSafeYouTubeVideoId('data:text/html,<script>alert(1)</script>'), null, 'Must block data: URLs');
assert.equal(extractSafeYouTubeVideoId('https://evil.example/watch?v=dQw4w9WgXcQ'), null, 'Must block non-YouTube domains');
assert.equal(extractSafeYouTubeVideoId('https://www.youtube.com/watch?v=short'), null, 'Must reject invalid ID length');

assert.equal(parseIso8601Duration('PT12M5S'), '12:05');
assert.equal(parseIso8601Duration('PT1H4M9S'), '1:04:09');
assert.equal(parseIso8601Duration('PT45S'), '0:45');
assert.equal(parseIso8601Duration('invalid'), 'Unknown');

const ytLinks = buildYouTubeSearchLinks('Excel', 'SUM & Basic Formulas');
assert.ok(ytLinks.queryTelugu.includes('Telugu'), 'Telugu query must mention Telugu');
assert.ok(ytLinks.searchUrlTelugu.startsWith('https://www.youtube.com/results?search_query='));
assert.ok(ytLinks.searchUrlEnglish.startsWith('https://www.youtube.com/results?search_query='));
console.log('✓ v2.0 YouTube URL security validation, ISO duration parser, and search link builder verified');

// 9. v2.0 Practice Answers, Bookmarks, Manual Videos, Checklist & Non-Auto-Completion
let v2State = createInitialState();
v2State = updatePracticeAnswerState(v2State, 'excel-d001-q1', '=SUM(B2:B10)');
v2State = toggleChecklistItemState(v2State, 'excel-d001', 'read');
v2State = toggleChecklistItemState(v2State, 'excel-d001', 'video');
v2State = toggleChecklistItemState(v2State, 'excel-d001', 'practice');
const bmRes = toggleVideoBookmarkState(v2State, {
  videoId: 'dQw4w9WgXcQ',
  moduleId: 'excel-d001',
  title: 'Excel SUM in Telugu',
  channelTitle: 'Telugu Data Channel',
  duration: '10:15',
  languageLabel: 'Telugu',
});
assert.equal(bmRes.bookmarked, true);
v2State = bmRes.nextState;

const manualRes = addManualVideoState(
  v2State,
  'excel-d001',
  'https://youtu.be/dQw4w9WgXcQ',
  'Pinned Telugu SUM Video',
  'Telugu'
);
assert.equal(manualRes.ok, true);
if (manualRes.ok) {
  v2State = manualRes.nextState;
}
const dupManual = addManualVideoState(v2State, 'excel-d001', 'https://youtu.be/dQw4w9WgXcQ', 'Duplicate');
assert.equal(dupManual.ok, false, 'Duplicate manual video should be rejected');

v2State = updatePreferencesState(v2State, { tutorLanguage: 'te', readingLanguage: 'te' });

// Verify none of checklist, bookmarks, manual videos, or practice answers ever auto-complete a module!
assert.equal(v2State.completedIds.length, 0, 'Interactive actions must never auto-complete modules');

// Round-trip through localStorage serialization & backup
const v2Reloaded = sanitizeLearningState(JSON.parse(JSON.stringify(v2State)));
assert.equal(v2Reloaded.practiceAnswers['excel-d001-q1'], '=SUM(B2:B10)');
assert.deepEqual(v2Reloaded.moduleChecklists['excel-d001'], ['read', 'video', 'practice']);
assert.equal(v2Reloaded.videoBookmarks.length, 1);
assert.equal(v2Reloaded.manualVideos['excel-d001']?.length, 1);
assert.equal(v2Reloaded.preferences.tutorLanguage, 'te');

v2State = removeManualVideoState(v2Reloaded, 'excel-d001', 'dQw4w9WgXcQ');
assert.equal(v2State.manualVideos['excel-d001'], undefined);
console.log('✓ v2.0 practice answers, video bookmarks, manual videos, checklist persistence, and manual-only completion verified\n');
console.log('ALL CHECKS PASSED SUCCESSFULLY.');
