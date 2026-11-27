import type { CourseId, CourseMeta, DayModule, SourceOverride } from './types';
import { EXCEL_MODULES } from './courses/excel';
import { SQL_MODULES } from './courses/sql';
import { POWERBI_MODULES } from './courses/powerbi';
import { STATISTICS_MODULES } from './courses/statistics';
import { PYTHON_MODULES } from './courses/python';
import { PROJECTS_MODULES } from './courses/projects';

export const COURSES_META: CourseMeta[] = [
  {
    id: 'excel',
    name: 'Microsoft Excel',
    shortName: 'Excel',
    teluguName: 'మైక్రోసాఫ్ట్ ఎక్సెల్',
    startDay: 1,
    endDay: 45,
    totalModules: 45,
    description:
      'Formulas, lookups, cleaning, Pivot Tables, Power Query, business math, and executive dashboards.',
    accentBarClass: 'bg-emerald-600 dark:bg-emerald-500',
    accentTextClass: 'text-emerald-700 dark:text-emerald-400',
  },
  {
    id: 'sql',
    name: 'SQL for Analytics',
    shortName: 'SQL',
    teluguName: 'ఎస్‌క్యూఎల్ (SQL)',
    startDay: 46,
    endDay: 75,
    totalModules: 30,
    description:
      'Relational keys, filtering, aggregations, Joins, CTEs, Window Functions, cohorts, and query auditing.',
    accentBarClass: 'bg-sky-600 dark:bg-sky-500',
    accentTextClass: 'text-sky-700 dark:text-sky-400',
  },
  {
    id: 'powerbi',
    name: 'Power BI & DAX',
    shortName: 'Power BI',
    teluguName: 'పవర్ బిఐ & డాక్స్',
    startDay: 76,
    endDay: 105,
    totalModules: 30,
    description:
      'Power Query M, Star Schema modeling, explicit DAX, Time Intelligence, RLS, storytelling, and mobile views.',
    accentBarClass: 'bg-amber-600 dark:bg-amber-500',
    accentTextClass: 'text-amber-700 dark:text-amber-400',
  },
  {
    id: 'statistics',
    name: 'Applied Statistics',
    shortName: 'Statistics',
    teluguName: 'స్టాటిస్టిక్స్',
    startDay: 106,
    endDay: 120,
    totalModules: 15,
    description:
      'Distributions, Bayes, Z-scores, CLT, confidence intervals, t-tests, Chi-Square, ANOVA, regression, and A/B tests.',
    accentBarClass: 'bg-indigo-600 dark:bg-indigo-500',
    accentTextClass: 'text-indigo-700 dark:text-indigo-400',
  },
  {
    id: 'python',
    name: 'Python & Pandas',
    shortName: 'Python',
    teluguName: 'పైథాన్ & పాండాస్',
    startDay: 121,
    endDay: 150,
    totalModules: 30,
    description:
      'Core Python, NumPy, Pandas wrangling, merges, GroupBy, Matplotlib/Seaborn visuals, EDA, and automation.',
    accentBarClass: 'bg-teal-600 dark:bg-teal-500',
    accentTextClass: 'text-teal-700 dark:text-teal-400',
  },
  {
    id: 'projects',
    name: 'Projects & Portfolio',
    shortName: 'Projects',
    teluguName: 'ప్రాజెక్ట్స్ & పోర్ట్‌ఫోలియో',
    startDay: 151,
    endDay: 180,
    totalModules: 30,
    description:
      '4 domain projects, cross-tool supply chain capstone, GitHub READMEs, ATS resume, and mock interviews.',
    accentBarClass: 'bg-rose-600 dark:bg-rose-500',
    accentTextClass: 'text-rose-700 dark:text-rose-400',
  },
];

export const ALL_MODULES: DayModule[] = [
  ...EXCEL_MODULES,
  ...SQL_MODULES,
  ...POWERBI_MODULES,
  ...STATISTICS_MODULES,
  ...PYTHON_MODULES,
  ...PROJECTS_MODULES,
];

export const TOTAL_MODULES_COUNT = ALL_MODULES.length; // 180
export const DAILY_STUDY_HOURS = 2;

export const COURSE_META_BY_ID: Record<CourseId, CourseMeta> = COURSES_META.reduce(
  (acc, c) => {
    acc[c.id] = c;
    return acc;
  },
  {} as Record<CourseId, CourseMeta>
);

export const MODULE_BY_ID: Record<string, DayModule> = ALL_MODULES.reduce(
  (acc, m) => {
    acc[m.id] = m;
    return acc;
  },
  {} as Record<string, DayModule>
);

export const MODULE_BY_DAY: Record<number, DayModule> = ALL_MODULES.reduce(
  (acc, m) => {
    acc[m.day] = m;
    return acc;
  },
  {} as Record<number, DayModule>
);

export const VALID_MODULE_ID_SET: Set<string> = new Set(ALL_MODULES.map((m) => m.id));

/**
 * Parses a user-supplied local curriculum .txt or .md file containing sections marked
 * like "Day 1: ..." or "Day 46 - ..." so learners can attach their own source text
 * alongside clearly labeled supplements without silently inventing or overwriting anything.
 */
export function parseSourceCurriculumText(
  rawContent: string,
  fileName: string
): { matched: SourceOverride[]; unmatchedDays: number[] } {
  const lines = rawContent.replace(/\r\n/g, '\n').split('\n');
  const dayBlocks = new Map<number, string[]>();
  let currentDay: number | null = null;

  const dayHeaderRegex = /^(?:#{1,3}\s*)?day\s+(\d{1,3})\b[\s:–—-]*(.*)$/i;

  for (const line of lines) {
    const match = line.trim().match(dayHeaderRegex);
    if (match) {
      const parsedDay = Number.parseInt(match[1], 10);
      if (!Number.isNaN(parsedDay)) {
        currentDay = parsedDay;
        if (!dayBlocks.has(currentDay)) {
          dayBlocks.set(currentDay, [line]);
        } else {
          dayBlocks.get(currentDay)!.push(line);
        }
        continue;
      }
    }
    if (currentDay !== null) {
      dayBlocks.get(currentDay)!.push(line);
    }
  }

  const matched: SourceOverride[] = [];
  const unmatchedDays: number[] = [];
  const importedAt = new Date().toISOString();

  for (const [dayNum, blockLines] of dayBlocks.entries()) {
    const mod = MODULE_BY_DAY[dayNum];
    const text = blockLines.join('\n').trim();
    if (!text) continue;
    if (mod) {
      matched.push({
        moduleId: mod.id,
        sourceFileName: fileName,
        rawText: text,
        importedAt,
      });
    } else {
      unmatchedDays.push(dayNum);
    }
  }

  return { matched, unmatchedDays };
}
