import {
  ALL_MODULES,
  COURSES_META,
  DAILY_STUDY_HOURS,
  MODULE_BY_ID,
  VALID_MODULE_ID_SET,
} from '../data/curriculum';
import type {
  BackupPayload,
  CourseId,
  DayModule,
  LearningPreferences,
  LearningState,
  ManualVideoEntry,
  SourceOverride,
  TutorLanguage,
  VideoBookmark,
} from '../data/types';

// Preserve exact v1 storage key so existing saved learner progress migrates seamlessly!
export const STORAGE_KEY = 'analyst_path_state_v1';
export const THEME_KEY = 'analyst_path_theme_v1';

const YT_ID_REGEX = /^[A-Za-z0-9_-]{11}$/;

export function localDateKey(date: Date = new Date()): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function defaultPreferences(): LearningPreferences {
  return {
    tutorLanguage: 'te-en',
    readingLanguage: 'bilingual',
    autoReadAloud: false,
  };
}

export function createInitialState(): LearningState {
  return {
    version: 2,
    completedIds: [],
    completionTimestamps: {},
    revisionIds: [],
    notes: {},
    noteUpdatedAt: {},
    lastViewedModuleId: null,
    sourceOverrides: {},
    practiceAnswers: {},
    moduleChecklists: {},
    videoBookmarks: [],
    manualVideos: {},
    preferences: defaultPreferences(),
  };
}

/**
 * Strictly validates a manually entered YouTube URL or 11-char ID.
 * Only permits official YouTube hostnames over http(s) and strict 11-char video IDs.
 */
export function extractSafeYouTubeVideoId(rawInput: string): string | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;
  if (YT_ID_REGEX.test(trimmed)) return trimmed;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return null;
  }

  const host = parsed.hostname.toLowerCase();
  if (host === 'youtu.be') {
    const seg = parsed.pathname.split('/').filter(Boolean)[0] ?? '';
    return YT_ID_REGEX.test(seg) ? seg : null;
  }

  if (
    host === 'youtube.com' ||
    host === 'www.youtube.com' ||
    host === 'm.youtube.com' ||
    host === 'www.youtube-nocookie.com'
  ) {
    const vParam = parsed.searchParams.get('v');
    if (vParam && YT_ID_REGEX.test(vParam)) return vParam;

    const parts = parsed.pathname.split('/').filter(Boolean);
    if ((parts[0] === 'embed' || parts[0] === 'shorts' || parts[0] === 'live') && parts[1]) {
      return YT_ID_REGEX.test(parts[1]) ? parts[1] : null;
    }
  }

  return null;
}

/**
 * Sanitizes state so completedIds and revisionIds strictly contain unique, valid module IDs
 * from the 180-module curriculum, while seamlessly upgrading v1 saved data to v2.
 */
export function sanitizeLearningState(raw: Partial<LearningState> | null | undefined): LearningState {
  const base = createInitialState();
  if (!raw || typeof raw !== 'object') return base;

  const uniqueCompleted = Array.from(
    new Set(
      (Array.isArray(raw.completedIds) ? raw.completedIds : []).filter(
        (id): id is string => typeof id === 'string' && VALID_MODULE_ID_SET.has(id)
      )
    )
  );

  const completedSet = new Set(uniqueCompleted);
  const cleanTimestamps: Record<string, string> = {};
  if (raw.completionTimestamps && typeof raw.completionTimestamps === 'object') {
    for (const [id, ts] of Object.entries(raw.completionTimestamps)) {
      if (completedSet.has(id) && typeof ts === 'string' && ts.length >= 10) {
        cleanTimestamps[id] = ts;
      }
    }
  }

  const uniqueRevision = Array.from(
    new Set(
      (Array.isArray(raw.revisionIds) ? raw.revisionIds : []).filter(
        (id): id is string => typeof id === 'string' && VALID_MODULE_ID_SET.has(id)
      )
    )
  );

  const cleanNotes: Record<string, string> = {};
  if (raw.notes && typeof raw.notes === 'object') {
    for (const [id, text] of Object.entries(raw.notes)) {
      if (VALID_MODULE_ID_SET.has(id) && typeof text === 'string' && text.length > 0) {
        cleanNotes[id] = text;
      }
    }
  }

  const cleanNoteUpdatedAt: Record<string, string> = {};
  if (raw.noteUpdatedAt && typeof raw.noteUpdatedAt === 'object') {
    for (const [id, ts] of Object.entries(raw.noteUpdatedAt)) {
      if (cleanNotes[id] && typeof ts === 'string') {
        cleanNoteUpdatedAt[id] = ts;
      }
    }
  }

  const cleanOverrides: Record<string, SourceOverride> = {};
  if (raw.sourceOverrides && typeof raw.sourceOverrides === 'object') {
    for (const [id, ov] of Object.entries(raw.sourceOverrides)) {
      if (
        VALID_MODULE_ID_SET.has(id) &&
        ov &&
        typeof ov === 'object' &&
        typeof ov.rawText === 'string' &&
        typeof ov.sourceFileName === 'string'
      ) {
        cleanOverrides[id] = {
          moduleId: id,
          sourceFileName: ov.sourceFileName,
          rawText: ov.rawText,
          importedAt: typeof ov.importedAt === 'string' ? ov.importedAt : new Date().toISOString(),
        };
      }
    }
  }

  // v2 fields
  const cleanPracticeAnswers: Record<string, string> = {};
  if (raw.practiceAnswers && typeof raw.practiceAnswers === 'object') {
    for (const [key, val] of Object.entries(raw.practiceAnswers)) {
      if (typeof val === 'string' && val.length > 0 && key.length <= 40) {
        cleanPracticeAnswers[key] = val.slice(0, 4000);
      }
    }
  }

  const cleanChecklists: Record<string, string[]> = {};
  if (raw.moduleChecklists && typeof raw.moduleChecklists === 'object') {
    for (const [modId, items] of Object.entries(raw.moduleChecklists)) {
      if (VALID_MODULE_ID_SET.has(modId) && Array.isArray(items)) {
        cleanChecklists[modId] = Array.from(
          new Set(items.filter((i): i is string => typeof i === 'string'))
        );
      }
    }
  }

  const cleanBookmarks: VideoBookmark[] = [];
  const seenBookmarkKeys = new Set<string>();
  if (Array.isArray(raw.videoBookmarks)) {
    for (const bm of raw.videoBookmarks) {
      if (
        bm &&
        typeof bm === 'object' &&
        typeof bm.videoId === 'string' &&
        YT_ID_REGEX.test(bm.videoId) &&
        typeof bm.moduleId === 'string' &&
        VALID_MODULE_ID_SET.has(bm.moduleId)
      ) {
        const key = `${bm.moduleId}:${bm.videoId}`;
        if (!seenBookmarkKeys.has(key)) {
          seenBookmarkKeys.add(key);
          cleanBookmarks.push({
            videoId: bm.videoId,
            moduleId: bm.moduleId,
            title: typeof bm.title === 'string' ? bm.title.slice(0, 180) : 'Saved Video',
            channelTitle:
              typeof bm.channelTitle === 'string' ? bm.channelTitle.slice(0, 100) : 'YouTube',
            duration: typeof bm.duration === 'string' ? bm.duration.slice(0, 20) : '',
            languageLabel:
              bm.languageLabel === 'Telugu' ||
              bm.languageLabel === 'English Fallback' ||
              bm.languageLabel === 'Manual'
                ? bm.languageLabel
                : 'Manual',
            savedAt: typeof bm.savedAt === 'string' ? bm.savedAt : new Date().toISOString(),
          });
        }
      }
    }
  }

  const cleanManualVideos: Record<string, ManualVideoEntry[]> = {};
  if (raw.manualVideos && typeof raw.manualVideos === 'object') {
    for (const [modId, list] of Object.entries(raw.manualVideos)) {
      if (VALID_MODULE_ID_SET.has(modId) && Array.isArray(list)) {
        const seenIds = new Set<string>();
        const cleanedList: ManualVideoEntry[] = [];
        for (const entry of list) {
          if (
            entry &&
            typeof entry === 'object' &&
            typeof entry.videoId === 'string' &&
            YT_ID_REGEX.test(entry.videoId) &&
            !seenIds.has(entry.videoId)
          ) {
            seenIds.add(entry.videoId);
            cleanedList.push({
              videoId: entry.videoId,
              moduleId: modId,
              title: typeof entry.title === 'string' && entry.title.trim() ? entry.title.slice(0, 140) : 'Added YouTube Tutorial',
              languageLabel:
                entry.languageLabel === 'Telugu' || entry.languageLabel === 'English Fallback'
                  ? entry.languageLabel
                  : 'Manual',
              addedAt: typeof entry.addedAt === 'string' ? entry.addedAt : new Date().toISOString(),
            });
          }
        }
        if (cleanedList.length > 0) {
          cleanManualVideos[modId] = cleanedList.slice(0, 6);
        }
      }
    }
  }

  const rawPrefs = raw.preferences as Partial<LearningPreferences> | undefined;
  const cleanPrefs: LearningPreferences = {
    tutorLanguage:
      rawPrefs?.tutorLanguage === 'te' ||
      rawPrefs?.tutorLanguage === 'en' ||
      rawPrefs?.tutorLanguage === 'te-en'
        ? rawPrefs.tutorLanguage
        : 'te-en',
    readingLanguage:
      rawPrefs?.readingLanguage === 'en' ||
      rawPrefs?.readingLanguage === 'te' ||
      rawPrefs?.readingLanguage === 'bilingual'
        ? rawPrefs.readingLanguage
        : 'bilingual',
    autoReadAloud: Boolean(rawPrefs?.autoReadAloud),
  };

  const lastViewed =
    typeof raw.lastViewedModuleId === 'string' && VALID_MODULE_ID_SET.has(raw.lastViewedModuleId)
      ? raw.lastViewedModuleId
      : null;

  return {
    version: 2,
    completedIds: uniqueCompleted,
    completionTimestamps: cleanTimestamps,
    revisionIds: uniqueRevision,
    notes: cleanNotes,
    noteUpdatedAt: cleanNoteUpdatedAt,
    lastViewedModuleId: lastViewed,
    sourceOverrides: cleanOverrides,
    practiceAnswers: cleanPracticeAnswers,
    moduleChecklists: cleanChecklists,
    videoBookmarks: cleanBookmarks,
    manualVideos: cleanManualVideos,
    preferences: cleanPrefs,
  };
}

export function loadLearningState(): LearningState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialState();
    const parsed = JSON.parse(raw) as Partial<LearningState>;
    return sanitizeLearningState(parsed);
  } catch {
    return createInitialState();
  }
}

export function saveLearningState(state: LearningState): boolean {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(sanitizeLearningState(state)));
    return true;
  } catch {
    return false;
  }
}

// Pure State Transitions

export function toggleModuleCompletionState(
  state: LearningState,
  moduleId: string,
  now: Date = new Date()
): { nextState: LearningState; markedComplete: boolean } {
  if (!VALID_MODULE_ID_SET.has(moduleId)) {
    return { nextState: state, markedComplete: false };
  }
  const exists = state.completedIds.includes(moduleId);
  if (exists) {
    const nextTimestamps = { ...state.completionTimestamps };
    delete nextTimestamps[moduleId];
    return {
      nextState: {
        ...state,
        completedIds: state.completedIds.filter((id) => id !== moduleId),
        completionTimestamps: nextTimestamps,
      },
      markedComplete: false,
    };
  }
  return {
    nextState: {
      ...state,
      completedIds: Array.from(new Set([...state.completedIds, moduleId])),
      completionTimestamps: {
        ...state.completionTimestamps,
        [moduleId]: localDateKey(now),
      },
    },
    markedComplete: true,
  };
}

export function toggleModuleRevisionState(
  state: LearningState,
  moduleId: string
): { nextState: LearningState; flagged: boolean } {
  if (!VALID_MODULE_ID_SET.has(moduleId)) {
    return { nextState: state, flagged: false };
  }
  const exists = state.revisionIds.includes(moduleId);
  if (exists) {
    return {
      nextState: {
        ...state,
        revisionIds: state.revisionIds.filter((id) => id !== moduleId),
      },
      flagged: false,
    };
  }
  return {
    nextState: {
      ...state,
      revisionIds: Array.from(new Set([...state.revisionIds, moduleId])),
    },
    flagged: true,
  };
}

export function updateModuleNoteState(
  state: LearningState,
  moduleId: string,
  text: string,
  now: Date = new Date()
): LearningState {
  if (!VALID_MODULE_ID_SET.has(moduleId)) return state;
  const nextNotes = { ...state.notes };
  const nextNoteUpdatedAt = { ...state.noteUpdatedAt };
  if (text.trim().length === 0 && text.length === 0) {
    delete nextNotes[moduleId];
    delete nextNoteUpdatedAt[moduleId];
  } else {
    nextNotes[moduleId] = text;
    nextNoteUpdatedAt[moduleId] = now.toISOString();
  }
  return {
    ...state,
    notes: nextNotes,
    noteUpdatedAt: nextNoteUpdatedAt,
  };
}

export function updatePracticeAnswerState(
  state: LearningState,
  questionId: string,
  answerText: string
): LearningState {
  const next = { ...state.practiceAnswers };
  if (answerText.length === 0) {
    delete next[questionId];
  } else {
    next[questionId] = answerText.slice(0, 4000);
  }
  return {
    ...state,
    practiceAnswers: next,
  };
}

export function toggleChecklistItemState(
  state: LearningState,
  moduleId: string,
  itemKey: string
): LearningState {
  if (!VALID_MODULE_ID_SET.has(moduleId)) return state;
  const current = state.moduleChecklists[moduleId] ?? [];
  const exists = current.includes(itemKey);
  const nextList = exists ? current.filter((k) => k !== itemKey) : [...current, itemKey];
  return {
    ...state,
    moduleChecklists: {
      ...state.moduleChecklists,
      [moduleId]: nextList,
    },
  };
}

export function toggleVideoBookmarkState(
  state: LearningState,
  bookmark: Omit<VideoBookmark, 'savedAt'>
): { nextState: LearningState; bookmarked: boolean } {
  if (!VALID_MODULE_ID_SET.has(bookmark.moduleId) || !YT_ID_REGEX.test(bookmark.videoId)) {
    return { nextState: state, bookmarked: false };
  }
  const exists = state.videoBookmarks.some(
    (b) => b.moduleId === bookmark.moduleId && b.videoId === bookmark.videoId
  );
  if (exists) {
    return {
      nextState: {
        ...state,
        videoBookmarks: state.videoBookmarks.filter(
          (b) => !(b.moduleId === bookmark.moduleId && b.videoId === bookmark.videoId)
        ),
      },
      bookmarked: false,
    };
  }
  return {
    nextState: {
      ...state,
      videoBookmarks: [
        ...state.videoBookmarks,
        { ...bookmark, savedAt: new Date().toISOString() },
      ],
    },
    bookmarked: true,
  };
}

export function addManualVideoState(
  state: LearningState,
  moduleId: string,
  rawUrlOrId: string,
  title: string,
  languageLabel: 'Telugu' | 'English Fallback' | 'Manual' = 'Telugu'
): { ok: true; nextState: LearningState; videoId: string } | { ok: false; error: string } {
  if (!VALID_MODULE_ID_SET.has(moduleId)) {
    return { ok: false, error: 'Invalid module.' };
  }
  const videoId = extractSafeYouTubeVideoId(rawUrlOrId);
  if (!videoId) {
    return {
      ok: false,
      error:
        'Please enter a valid YouTube link (e.g. https://www.youtube.com/watch?v=... or https://youtu.be/...).',
    };
  }

  const current = state.manualVideos[moduleId] ?? [];
  if (current.some((v) => v.videoId === videoId)) {
    return { ok: false, error: 'This YouTube video is already added to this module.' };
  }

  const entry: ManualVideoEntry = {
    videoId,
    moduleId,
    title: title.trim().slice(0, 140) || `Saved YouTube Tutorial (${videoId})`,
    languageLabel,
    addedAt: new Date().toISOString(),
  };

  return {
    ok: true,
    videoId,
    nextState: {
      ...state,
      manualVideos: {
        ...state.manualVideos,
        [moduleId]: [...current, entry].slice(0, 6),
      },
    },
  };
}

export function removeManualVideoState(
  state: LearningState,
  moduleId: string,
  videoId: string
): LearningState {
  const current = state.manualVideos[moduleId] ?? [];
  const nextList = current.filter((v) => v.videoId !== videoId);
  const nextMap = { ...state.manualVideos };
  if (nextList.length === 0) {
    delete nextMap[moduleId];
  } else {
    nextMap[moduleId] = nextList;
  }
  return {
    ...state,
    manualVideos: nextMap,
  };
}

export function updatePreferencesState(
  state: LearningState,
  patch: Partial<LearningPreferences>
): LearningState {
  return {
    ...state,
    preferences: {
      ...state.preferences,
      ...patch,
    },
  };
}

export function updateTutorLanguageState(
  state: LearningState,
  tutorLanguage: TutorLanguage
): LearningState {
  return updatePreferencesState(state, { tutorLanguage });
}

// Progress Math (strictly derived from unique valid completed module IDs)

export interface CourseProgressSummary {
  courseId: CourseId;
  name: string;
  shortName: string;
  teluguName: string;
  total: number;
  completed: number;
  remaining: number;
  percent: number;
  startDay: number;
  endDay: number;
  accentBarClass: string;
  accentTextClass: string;
}

export interface OverallProgressSummary {
  totalModules: number;
  completedCount: number;
  remainingCount: number;
  overallPercent: number;
  completedHours: number;
  remainingHours: number;
  todayCompletedIds: string[];
  todayCompletedCount: number;
  revisionCount: number;
  notesCount: number;
  videoBookmarksCount: number;
  practiceAnswersCount: number;
  sourceAttachedCount: number;
  perCourse: CourseProgressSummary[];
  nextIncompleteModule: DayModule | null;
  resumeModule: DayModule;
}

export function computeProgress(
  state: LearningState,
  todayKey: string = localDateKey()
): OverallProgressSummary {
  const uniqueCompletedSet = new Set(
    state.completedIds.filter((id) => VALID_MODULE_ID_SET.has(id))
  );
  const totalModules = ALL_MODULES.length;
  const completedCount = uniqueCompletedSet.size;
  const remainingCount = totalModules - completedCount;
  const overallPercent =
    totalModules === 0 ? 0 : Math.round((completedCount / totalModules) * 1000) / 10;

  const todayCompletedIds = Array.from(uniqueCompletedSet).filter((id) => {
    const ts = state.completionTimestamps[id];
    return typeof ts === 'string' && ts.slice(0, 10) === todayKey;
  });

  const perCourse: CourseProgressSummary[] = COURSES_META.map((course) => {
    const courseModules = ALL_MODULES.filter((m) => m.courseId === course.id);
    const completed = courseModules.filter((m) => uniqueCompletedSet.has(m.id)).length;
    const total = courseModules.length;
    const remaining = total - completed;
    const percent = total === 0 ? 0 : Math.round((completed / total) * 1000) / 10;
    return {
      courseId: course.id,
      name: course.name,
      shortName: course.shortName,
      teluguName: course.teluguName,
      total,
      completed,
      remaining,
      percent,
      startDay: course.startDay,
      endDay: course.endDay,
      accentBarClass: course.accentBarClass,
      accentTextClass: course.accentTextClass,
    };
  });

  const nextIncompleteModule =
    ALL_MODULES.find((m) => !uniqueCompletedSet.has(m.id)) ?? null;

  const resumeModule =
    (state.lastViewedModuleId && MODULE_BY_ID[state.lastViewedModuleId]) ||
    nextIncompleteModule ||
    ALL_MODULES[0];

  const revisionCount = new Set(
    state.revisionIds.filter((id) => VALID_MODULE_ID_SET.has(id))
  ).size;

  const notesCount = Object.entries(state.notes).filter(
    ([id, text]) => VALID_MODULE_ID_SET.has(id) && text.trim().length > 0
  ).length;

  const sourceAttachedCount = Object.keys(state.sourceOverrides).filter((id) =>
    VALID_MODULE_ID_SET.has(id)
  ).length;

  const practiceAnswersCount = Object.values(state.practiceAnswers ?? {}).filter(
    (v) => v.trim().length > 0
  ).length;

  const videoBookmarksCount = (state.videoBookmarks ?? []).length;

  return {
    totalModules,
    completedCount,
    remainingCount,
    overallPercent,
    completedHours: completedCount * DAILY_STUDY_HOURS,
    remainingHours: remainingCount * DAILY_STUDY_HOURS,
    todayCompletedIds,
    todayCompletedCount: todayCompletedIds.length,
    revisionCount,
    notesCount,
    videoBookmarksCount,
    practiceAnswersCount,
    sourceAttachedCount,
    perCourse,
    nextIncompleteModule,
    resumeModule,
  };
}

// Backup Export & Strict Validation (accepts both schemaVersion 1 and 2!)

export function createBackupPayload(state: LearningState, now: Date = new Date()): BackupPayload {
  const clean = sanitizeLearningState(state);
  const notesCount = Object.values(clean.notes).filter((t) => t.trim().length > 0).length;
  const practiceAnswersCount = Object.values(clean.practiceAnswers).filter(
    (t) => t.trim().length > 0
  ).length;
  return {
    app: 'Analyst Path',
    schemaVersion: 2,
    exportedAt: now.toISOString(),
    storageMode: 'local',
    summary: {
      completedCount: clean.completedIds.length,
      revisionCount: clean.revisionIds.length,
      notesCount,
      practiceAnswersCount,
      videoBookmarksCount: clean.videoBookmarks.length,
    },
    data: clean,
  };
}

export interface BackupValidationSuccess {
  ok: true;
  state: LearningState;
  exportedAt: string;
  ignoredUnknownIds: number;
  summary: {
    completedCount: number;
    revisionCount: number;
    notesCount: number;
    practiceAnswersCount: number;
    videoBookmarksCount: number;
    sourceOverridesCount: number;
  };
}

export interface BackupValidationError {
  ok: false;
  errors: string[];
}

export type BackupValidationResult = BackupValidationSuccess | BackupValidationError;

export function validateBackupJson(rawText: string): BackupValidationResult {
  const errors: string[] = [];
  if (!rawText || !rawText.trim()) {
    return { ok: false, errors: ['Backup input is empty.'] };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch (err) {
    return {
      ok: false,
      errors: [
        `Invalid JSON syntax: ${err instanceof Error ? err.message : 'Unable to parse file.'}`,
      ],
    };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, errors: ['Root JSON value must be an object.'] };
  }

  const obj = parsed as Record<string, unknown>;
  if (obj.app !== 'Analyst Path') {
    errors.push('Missing or mismatched "app": expected "Analyst Path".');
  }
  if (obj.schemaVersion !== 1 && obj.schemaVersion !== 2) {
    errors.push('Unsupported or missing "schemaVersion": expected 1 or 2.');
  }
  if (!obj.data || typeof obj.data !== 'object' || Array.isArray(obj.data)) {
    errors.push('Missing required "data" object.');
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  const dataObj = obj.data as Record<string, unknown>;
  if (!Array.isArray(dataObj.completedIds)) {
    errors.push('"data.completedIds" must be an array of module IDs.');
  }
  if (dataObj.revisionIds !== undefined && !Array.isArray(dataObj.revisionIds)) {
    errors.push('"data.revisionIds" must be an array when provided.');
  }
  if (
    dataObj.notes !== undefined &&
    (typeof dataObj.notes !== 'object' || dataObj.notes === null || Array.isArray(dataObj.notes))
  ) {
    errors.push('"data.notes" must be an object mapping module IDs to strings.');
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  const rawCompleted = dataObj.completedIds as unknown[];
  const unknownCompleted = rawCompleted.filter(
    (id) => typeof id !== 'string' || !VALID_MODULE_ID_SET.has(id)
  ).length;
  const rawRevision = Array.isArray(dataObj.revisionIds) ? dataObj.revisionIds : [];
  const unknownRevision = rawRevision.filter(
    (id) => typeof id !== 'string' || !VALID_MODULE_ID_SET.has(id)
  ).length;

  const cleanState = sanitizeLearningState(dataObj as Partial<LearningState>);
  const notesCount = Object.values(cleanState.notes).filter((t) => t.trim().length > 0).length;
  const practiceAnswersCount = Object.values(cleanState.practiceAnswers).filter(
    (t) => t.trim().length > 0
  ).length;

  return {
    ok: true,
    state: cleanState,
    exportedAt: typeof obj.exportedAt === 'string' ? obj.exportedAt : 'Unknown timestamp',
    ignoredUnknownIds: unknownCompleted + unknownRevision,
    summary: {
      completedCount: cleanState.completedIds.length,
      revisionCount: cleanState.revisionIds.length,
      notesCount,
      practiceAnswersCount,
      videoBookmarksCount: cleanState.videoBookmarks.length,
      sourceOverridesCount: Object.keys(cleanState.sourceOverrides).length,
    },
  };
}
