import {
  ArrowRight,
  BookmarkCheck,
  BookOpen,
  CheckCircle2,
  Database,
  HardDrive,
  Play,
  Radio,
  Video,
} from 'lucide-react';
import { MODULE_BY_ID } from '../data/curriculum';
import type { ActiveView, CourseId, LearningState, ServerApiStatus } from '../data/types';
import type { OverallProgressSummary } from '../lib/storage';

interface DashboardViewProps {
  state: LearningState;
  progress: OverallProgressSummary;
  apiStatus: ServerApiStatus | null;
  onOpenModule: (moduleId: string) => void;
  onSelectCourse: (courseId: CourseId) => void;
  onOpenRevisionFilter: () => void;
  onOpenJarvis: () => void;
  onNavigate: (view: ActiveView) => void;
}

export function DashboardView({
  state,
  progress,
  apiStatus,
  onOpenModule,
  onSelectCourse,
  onOpenRevisionFilter,
  onOpenJarvis,
  onNavigate,
}: DashboardViewProps) {
  const revisionModules = state.revisionIds
    .map((id) => MODULE_BY_ID[id])
    .filter(Boolean)
    .sort((a, b) => a.day - b.day);

  const todayModules = progress.todayCompletedIds
    .map((id) => MODULE_BY_ID[id])
    .filter(Boolean)
    .sort((a, b) => a.day - b.day);

  const hasVisitedBefore = Boolean(state.lastViewedModuleId && MODULE_BY_ID[state.lastViewedModuleId]);

  return (
    <div className="space-y-8 pb-16">
      {/* Page Title & Transparent Provenance Summary */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            Data Analyst Study Dashboard
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            180-day Telugu-English roadmap · 2 study hours daily · JARVIS Voice & Text Tutor
          </p>
        </div>
        <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-1">
          <span>Local browser storage</span>
          <span aria-hidden="true">·</span>
          <span>Self-reported completion</span>
          <span aria-hidden="true">·</span>
          <span>
            {apiStatus?.geminiConfigured ? 'JARVIS Gemini connected' : 'Offline study ready'}
          </span>
        </div>
      </div>

      {/* Focal Overall Progress Anchor Card */}
      <section
        aria-labelledby="overall-progress-heading"
        className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 sm:p-8"
      >
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <h2
              id="overall-progress-heading"
              className="text-sm font-semibold text-teal-700 dark:text-teal-400"
            >
              Overall Roadmap Progress
            </h2>
            <div className="flex items-baseline gap-3 flex-wrap">
              <span className="text-4xl sm:text-5xl font-bold tracking-tight font-mono tabular-nums text-slate-900 dark:text-slate-50">
                {progress.overallPercent.toFixed(1)}%
              </span>
              <span className="text-sm sm:text-base text-slate-600 dark:text-slate-300 font-mono tabular-nums">
                {progress.completedCount} of {progress.totalModules} unique modules completed
              </span>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              {progress.remainingCount} modules remaining ({progress.remainingHours} study hours at 2 hours/day).
              Progress is calculated strictly from unique completed module IDs.
            </p>
          </div>

          {/* Primary Actions: Resume Last Lesson & Next Incomplete */}
          <div className="flex flex-col sm:flex-row lg:flex-col xl:flex-row gap-3 shrink-0">
            {progress.nextIncompleteModule ? (
              <button
                type="button"
                onClick={() => onOpenModule(progress.nextIncompleteModule!.id)}
                className="inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[44px] rounded-lg text-sm font-semibold bg-teal-700 text-white hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 transition-colors whitespace-nowrap"
              >
                <Play className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Next Incomplete: Day {progress.nextIncompleteModule.day}</span>
              </button>
            ) : (
              <div className="inline-flex items-center gap-2 px-4 py-3 rounded-lg text-sm font-semibold bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800">
                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>All 180 Modules Completed</span>
              </div>
            )}

            <button
              type="button"
              onClick={() => onOpenModule(progress.resumeModule.id)}
              className="inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[44px] rounded-lg text-sm font-medium bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700/70 transition-colors whitespace-nowrap"
            >
              <BookOpen className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                {hasVisitedBefore
                  ? `Resume Day ${progress.resumeModule.day}`
                  : `Start Day ${progress.resumeModule.day}`}
              </span>
            </button>
          </div>
        </div>

        {/* Full-width Overall Progress Bar */}
        <div className="mt-6">
          <div
            role="progressbar"
            aria-valuenow={progress.completedCount}
            aria-valuemin={0}
            aria-valuemax={progress.totalModules}
            aria-label="Overall roadmap completion"
            className="h-3 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden"
          >
            <div
              className="h-full rounded-full bg-teal-600 dark:bg-teal-500 transition-all duration-300"
              style={{ width: `${progress.overallPercent}%` }}
            />
          </div>
        </div>

        {/* Clean 4-column Key Metrics Row */}
        <dl className="mt-6 pt-6 border-t border-slate-200 dark:border-slate-800 grid grid-cols-2 md:grid-cols-4 gap-6">
          <div>
            <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Completed Today
            </dt>
            <dd className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-50">
              {progress.todayCompletedCount}
            </dd>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {progress.todayCompletedCount * 2} study hrs logged today
            </p>
          </div>

          <div>
            <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Remaining Modules
            </dt>
            <dd className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-50">
              {progress.remainingCount}
            </dd>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {progress.remainingHours} hrs remaining
            </p>
          </div>

          <div>
            <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Flagged for Revision
            </dt>
            <dd className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-50">
              {progress.revisionCount}
            </dd>
            <button
              type="button"
              onClick={onOpenRevisionFilter}
              className="mt-0.5 text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline"
            >
              View revision list
            </button>
          </div>

          <div>
            <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Notes & Video Bookmarks
            </dt>
            <dd className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-50">
              {progress.notesCount}
            </dd>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {progress.videoBookmarksCount} videos bookmarked
            </p>
          </div>
        </dl>
      </section>

      {/* Per-Course Progress Grid (6 Courses: 45, 30, 30, 15, 30, 30 = 180) */}
      <section aria-labelledby="courses-heading" className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <h2
            id="courses-heading"
            className="text-lg font-semibold text-slate-900 dark:text-slate-50"
          >
            Course Progress Breakdown
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('curriculum')}
            className="text-sm font-medium text-teal-700 dark:text-teal-400 hover:underline whitespace-nowrap"
          >
            Browse all 180 days
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {progress.perCourse.map((course) => (
            <button
              key={course.courseId}
              type="button"
              onClick={() => onSelectCourse(course.courseId)}
              className="group text-left rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-teal-500/60 dark:hover:border-teal-500/60 p-5 transition-colors flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span>
                    Days {course.startDay}–{course.endDay} · {course.total} modules
                  </span>
                  <span className="font-mono tabular-nums font-semibold text-slate-700 dark:text-slate-200">
                    {course.percent.toFixed(1)}%
                  </span>
                </div>
                <h3 className="mt-1.5 text-base font-semibold text-slate-900 dark:text-slate-50 group-hover:text-teal-700 dark:group-hover:text-teal-400 transition-colors">
                  {course.name}
                </h3>
                <p className="font-telugu text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {course.teluguName}
                </p>
              </div>

              <div className="mt-5">
                <div
                  role="progressbar"
                  aria-valuenow={course.completed}
                  aria-valuemin={0}
                  aria-valuemax={course.total}
                  aria-label={`${course.name} completion`}
                  className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden"
                >
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${course.accentBarClass}`}
                    style={{ width: `${course.percent}%` }}
                  />
                </div>
                <div className="mt-2 flex items-center justify-between text-xs text-slate-600 dark:text-slate-400 font-mono tabular-nums">
                  <span>{course.completed} completed</span>
                  <span>{course.remaining} remaining</span>
                </div>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Bottom 2-Column Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        <section
          aria-labelledby="today-heading"
          className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 flex flex-col justify-between"
        >
          <div>
            <h2
              id="today-heading"
              className="text-base font-semibold text-slate-900 dark:text-slate-50"
            >
              Completed Today ({todayModules.length})
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Modules you checked off on today’s calendar date. Completion is self-reported and can be toggled or undone anytime.
            </p>

            {todayModules.length === 0 ? (
              <div className="mt-5 py-6 text-center border-t border-slate-100 dark:border-slate-800">
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  No modules completed yet today.
                </p>
                {progress.nextIncompleteModule && (
                  <button
                    type="button"
                    onClick={() => onOpenModule(progress.nextIncompleteModule!.id)}
                    className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-teal-700 dark:text-teal-400 hover:underline"
                  >
                    <span>
                      Open Day {progress.nextIncompleteModule.day}:{' '}
                      {progress.nextIncompleteModule.title}
                    </span>
                    <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                  </button>
                )}
              </div>
            ) : (
              <ul className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
                {todayModules.slice(0, 6).map((mod) => (
                  <li key={mod.id} className="py-2.5 flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => onOpenModule(mod.id)}
                      className="text-left group min-w-0"
                    >
                      <span className="text-xs font-mono text-slate-500 dark:text-slate-400 mr-2">
                        Day {mod.day}
                      </span>
                      <span className="text-sm font-medium text-slate-800 dark:text-slate-200 group-hover:text-teal-700 dark:group-hover:text-teal-400 truncate">
                        {mod.title}
                      </span>
                    </button>
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        <section
          aria-labelledby="revision-heading"
          className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 flex flex-col justify-between"
        >
          <div>
            <div className="flex items-center justify-between gap-2">
              <h2
                id="revision-heading"
                className="text-base font-semibold text-slate-900 dark:text-slate-50"
              >
                Revision Queue & Saved Videos
              </h2>
              {revisionModules.length > 0 && (
                <button
                  type="button"
                  onClick={onOpenRevisionFilter}
                  className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline"
                >
                  Open all ({revisionModules.length})
                </button>
              )}
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Revisit flagged lessons, bookmarked Telugu tutorials, or launch JARVIS anytime.
            </p>

            {revisionModules.length > 0 ? (
              <ul className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
                {revisionModules.slice(0, 3).map((mod) => (
                  <li key={mod.id} className="py-2 flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => onOpenModule(mod.id)}
                      className="text-left group min-w-0"
                    >
                      <span className="text-xs font-mono text-slate-500 dark:text-slate-400 mr-2">
                        Day {mod.day}
                      </span>
                      <span className="text-sm font-medium text-slate-800 dark:text-slate-200 group-hover:text-teal-700 dark:group-hover:text-teal-400 truncate">
                        {mod.title}
                      </span>
                    </button>
                    <BookmarkCheck className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true" />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                No lessons flagged for revision yet.
              </p>
            )}

            {state.videoBookmarks.length > 0 && (
              <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
                <p className="text-xs font-semibold text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
                  <Video className="w-3.5 h-3.5" aria-hidden="true" />
                  Bookmarked Tutorials ({state.videoBookmarks.length})
                </p>
                {state.videoBookmarks.slice(0, 2).map((bm) => (
                  <button
                    key={`${bm.moduleId}-${bm.videoId}`}
                    type="button"
                    onClick={() => onOpenModule(bm.moduleId)}
                    className="block w-full text-left text-xs text-teal-700 dark:text-teal-400 hover:underline truncate"
                  >
                    {bm.title}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="mt-6 pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={onOpenJarvis}
              className="inline-flex items-center gap-2 px-3.5 py-2 min-h-[40px] rounded-lg text-xs font-semibold bg-slate-900 text-white hover:bg-slate-800 dark:bg-teal-600 dark:hover:bg-teal-500 transition-colors whitespace-nowrap"
            >
              <Radio className="w-3.5 h-3.5" aria-hidden="true" />
              Ask JARVIS Tutor
            </button>
            <button
              type="button"
              onClick={() => onNavigate('datasets')}
              className="inline-flex items-center gap-2 px-3.5 py-2 min-h-[40px] rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              <Database className="w-3.5 h-3.5" aria-hidden="true" />
              Practice CSVs
            </button>
            <button
              type="button"
              onClick={() => onNavigate('storage')}
              className="inline-flex items-center gap-2 px-3.5 py-2 min-h-[40px] rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              <HardDrive className="w-3.5 h-3.5" aria-hidden="true" />
              Backup & APIs
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
