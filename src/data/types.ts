export type CourseId =
  | 'excel'
  | 'sql'
  | 'powerbi'
  | 'statistics'
  | 'python'
  | 'projects';

export type QuestionDifficulty = 'basic' | 'medium' | 'practical';

export type TutorLanguage = 'te-en' | 'te' | 'en';

export type InteractiveToolAction =
  | 'explain_again'
  | 'another_example'
  | 'hint'
  | 'full_solution'
  | 'check_answer'
  | 'generate_questions'
  | 'interview_start'
  | 'interview_evaluate';

export interface PracticeQuestion {
  id: string;
  difficulty: QuestionDifficulty;
  promptEn: string;
  promptTe: string;
  hint: string;
}

export interface WorkedExample {
  scenario: string;
  inputSample: string;
  steps: string[];
  outputResult: string;
  takeaway: string;
}

export interface DayModule {
  id: string;
  day: number;
  courseId: CourseId;
  courseDay: number;
  title: string;
  teluguTitle: string;
  studyHours: number;
  studySplit: string;
  contentOrigin: 'supplement' | 'source';
  originNote: string;
  explanationEn: string;
  explanationTe: string;
  syntaxTitle: string;
  syntaxOrSteps: string;
  workedExample: WorkedExample;
  practiceQuestions: PracticeQuestion[];
}

export interface CourseMeta {
  id: CourseId;
  name: string;
  shortName: string;
  teluguName: string;
  startDay: number;
  endDay: number;
  totalModules: number;
  description: string;
  accentBarClass: string;
  accentTextClass: string;
}

export interface SourceOverride {
  moduleId: string;
  sourceFileName: string;
  rawText: string;
  importedAt: string;
}

export interface VideoBookmark {
  videoId: string;
  moduleId: string;
  title: string;
  channelTitle: string;
  duration: string;
  languageLabel: 'Telugu' | 'English Fallback' | 'Manual';
  savedAt: string;
}

export interface ManualVideoEntry {
  videoId: string;
  moduleId: string;
  title: string;
  languageLabel: 'Telugu' | 'English Fallback' | 'Manual';
  addedAt: string;
}

export interface LearningPreferences {
  tutorLanguage: TutorLanguage;
  readingLanguage: 'bilingual' | 'en' | 'te';
  autoReadAloud: boolean;
}

export interface LearningState {
  version: 1 | 2;
  completedIds: string[];
  completionTimestamps: Record<string, string>;
  revisionIds: string[];
  notes: Record<string, string>;
  noteUpdatedAt: Record<string, string>;
  lastViewedModuleId: string | null;
  sourceOverrides: Record<string, SourceOverride>;
  // v2.0 additions (backward-compatible defaults when upgrading v1 saved data)
  practiceAnswers: Record<string, string>;
  moduleChecklists: Record<string, string[]>;
  videoBookmarks: VideoBookmark[];
  manualVideos: Record<string, ManualVideoEntry[]>;
  preferences: LearningPreferences;
}

export interface BackupPayload {
  app: 'Analyst Path';
  schemaVersion: 1 | 2;
  exportedAt: string;
  storageMode: 'local';
  summary: {
    completedCount: number;
    revisionCount: number;
    notesCount: number;
    practiceAnswersCount?: number;
    videoBookmarksCount?: number;
  };
  data: LearningState;
}

export interface DatasetColumn {
  name: string;
  type: string;
  description: string;
}

export interface PracticeDataset {
  id: string;
  title: string;
  courseIds: CourseId[];
  csvFilename: string;
  readmeFilename: string;
  rowCount: number;
  summary: string;
  teluguSummary: string;
  columns: DatasetColumn[];
  generateCsv: () => string;
  readmeContent: string;
}

export interface YouTubeTutorialVideo {
  videoId: string;
  title: string;
  channelTitle: string;
  thumbnailUrl: string;
  duration: string;
  languageLabel: 'Telugu' | 'English Fallback';
  embeddable: boolean;
  watchUrl: string;
  embedUrl: string;
}

export interface YouTubeSearchResponse {
  configured: boolean;
  cached: boolean;
  queryTelugu: string;
  queryEnglish: string;
  searchUrlTelugu: string;
  searchUrlEnglish: string;
  videos: YouTubeTutorialVideo[];
  usedEnglishFallback: boolean;
  notice?: string;
}

export interface JarvisMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  mode: 'text' | 'voice';
  moduleLabel?: string;
}

export interface ServerApiStatus {
  geminiConfigured: boolean;
  youtubeConfigured: boolean;
  models: {
    chat: string;
    live: string;
    tts: string;
  };
  voice: string;
}

export type ActiveView = 'dashboard' | 'curriculum' | 'module' | 'datasets' | 'storage';
