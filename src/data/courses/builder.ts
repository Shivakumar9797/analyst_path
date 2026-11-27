import type { CourseId, DayModule, PracticeQuestion } from '../types';

export interface CourseTopicSeed {
  title: string;
  teluguTitle: string;
  focusEn: string;
  focusTe: string;
  syntaxTitle: string;
  syntax: string;
  scenario: string;
  inputSample: string;
  steps: string[];
  outputResult: string;
  takeaway: string;
  questions: {
    basic1: [string, string, string];
    basic2: [string, string, string];
    medium1: [string, string, string];
    medium2: [string, string, string];
    practical1: [string, string, string];
    practical2: [string, string, string];
  };
}

export function buildCourseModules(
  courseId: CourseId,
  startDay: number,
  studySplit: string,
  seeds: CourseTopicSeed[]
): DayModule[] {
  return seeds.map((seed, index) => {
    const day = startDay + index;
    const courseDay = index + 1;
    const paddedDay = String(day).padStart(3, '0');
    const id = `${courseId}-d${paddedDay}`;

    const practiceQuestions: PracticeQuestion[] = [
      {
        id: `${id}-q1`,
        difficulty: 'basic',
        promptEn: seed.questions.basic1[0],
        promptTe: seed.questions.basic1[1],
        hint: seed.questions.basic1[2],
      },
      {
        id: `${id}-q2`,
        difficulty: 'basic',
        promptEn: seed.questions.basic2[0],
        promptTe: seed.questions.basic2[1],
        hint: seed.questions.basic2[2],
      },
      {
        id: `${id}-q3`,
        difficulty: 'medium',
        promptEn: seed.questions.medium1[0],
        promptTe: seed.questions.medium1[1],
        hint: seed.questions.medium1[2],
      },
      {
        id: `${id}-q4`,
        difficulty: 'medium',
        promptEn: seed.questions.medium2[0],
        promptTe: seed.questions.medium2[1],
        hint: seed.questions.medium2[2],
      },
      {
        id: `${id}-q5`,
        difficulty: 'practical',
        promptEn: seed.questions.practical1[0],
        promptTe: seed.questions.practical1[1],
        hint: seed.questions.practical1[2],
      },
      {
        id: `${id}-q6`,
        difficulty: 'practical',
        promptEn: seed.questions.practical2[0],
        promptTe: seed.questions.practical2[1],
        hint: seed.questions.practical2[2],
      },
    ];

    return {
      id,
      day,
      courseId,
      courseDay,
      title: seed.title,
      teluguTitle: seed.teluguTitle,
      studyHours: 2,
      studySplit,
      contentOrigin: 'supplement',
      originNote:
        'Supplement module (no external curriculum text file was attached; import your own source .txt files in Storage & Backup if available).',
      explanationEn: seed.focusEn,
      explanationTe: seed.focusTe,
      syntaxTitle: seed.syntaxTitle,
      syntaxOrSteps: seed.syntax,
      workedExample: {
        scenario: seed.scenario,
        inputSample: seed.inputSample,
        steps: seed.steps,
        outputResult: seed.outputResult,
        takeaway: seed.takeaway,
      },
      practiceQuestions,
    };
  });
}

export interface CompactTopicDef {
  title: string;
  teluguTitle: string;
  conceptEn: string;
  conceptTe: string;
  syntaxTitle: string;
  syntax: string;
  inputSample: string;
  outputResult: string;
  exampleStep: string;
  businessContext: string;
  practiceTarget: string;
}

export function expandCompactTopics(
  courseId: CourseId,
  startDay: number,
  studySplit: string,
  toolLabel: string,
  defs: CompactTopicDef[]
): DayModule[] {
  const seeds: CourseTopicSeed[] = defs.map((d) => ({
    title: d.title,
    teluguTitle: d.teluguTitle,
    focusEn: `${d.conceptEn} In daily analytics work with ${toolLabel}, mastering ${d.title.toLowerCase()} helps you produce accurate, repeatable metrics for ${d.businessContext}. Focus on understanding the inputs, edge cases, and clean structure before scaling to larger datasets.`,
    focusTe: `${d.conceptTe} రోజువారీ డేటా అనలిస్ట్ పనిలో (${toolLabel}), ${d.title} పై స్పష్టమైన అవగాహన ఉంటే ${d.businessContext} కోసం తప్పులు లేకుండా ఖచ్చితమైన ఫలితాలను తయారు చేయవచ్చు. ముందుగా చిన్న డేటాతో ప్రాక్టీస్ చేసి, తరువాత పెద్ద డేటాసెట్‌లపై అప్లై చేయండి.`,
    syntaxTitle: d.syntaxTitle,
    syntax: d.syntax,
    scenario: `Applying ${d.title} to ${d.businessContext}.`,
    inputSample: d.inputSample,
    steps: [
      `Inspect the raw input fields and verify data types and missing values before applying ${d.title}.`,
      d.exampleStep,
      `Validate the generated result against a manual spot-check of 2–3 rows to confirm zero logic errors.`,
    ],
    outputResult: d.outputResult,
    takeaway: `Verify assumptions on a small sample first; clean structure around ${d.title} prevents silent reporting bugs.`,
    questions: {
      basic1: [
        `In your own words, explain what ${d.title} does and when a Data Analyst uses it in ${toolLabel}.`,
        `${toolLabel} లో ${d.title} అంటే ఏమిటి మరియు డేటా అనలిస్ట్ దీనిని ఎప్పుడు ఉపయోగిస్తారు? మీ సొంత మాటల్లో వివరించండి.`,
        `Summarize the core purpose, required inputs, and expected output type in 2–3 concise sentences.`,
      ],
      basic2: [
        `Identify each component of the syntax shown above for ${d.title} and state what happens if one required argument or step is omitted.`,
        `${d.title} కోసం పైన ఇచ్చిన సింటాక్స్ / స్టెప్స్ లోని ప్రతి భాగాన్ని గుర్తించి, ఏదైనా ఒక ముఖ్యమైన భాగాన్ని వదిలివేస్తే ఏమవుతుందో రాయండి.`,
        `Break down the syntax line-by-line and test a deliberately incomplete version on sample rows to observe the error or behavior.`,
      ],
      medium1: [
        `Reproduce the worked example for ${d.title} using ${d.practiceTarget}, then modify one condition or parameter and compare the before/after output.`,
        `${d.practiceTarget} ఉపయోగించి ${d.title} యొక్క వర్క్డ్ ఎగ్జాంపుల్‌ను మళ్ళీ చేసి, ఒక కండిషన్ మార్చి ముందు మరియు తరువాత ఫలితాలను పోల్చండి.`,
        `Keep both the original output and modified output side by side so you can clearly explain why the numbers changed.`,
      ],
      medium2: [
        `Test an edge case for ${d.title} (such as blank values, duplicates, zero denominators, or unexpected text casing) and implement a clean safeguard.`,
        `${d.title} కోసం ఖాళీ విలువలు (blanks), డూప్లికేట్లు లేదా సున్నా (zero) వంటి ఎడ్జ్ కేస్‌లను పరీక్షించి, తప్పులు రాకుండా సరైన పరిష్కారాన్ని అమలు చేయండి.`,
        `Wrap or guard the expression explicitly (e.g., error handling, COALESCE/IFERROR, or null filtering) and document the fallback behavior.`,
      ],
      practical1: [
        `Using one of the Analyst Path practice CSV datasets, build a realistic output for ${d.businessContext} applying ${d.title}.`,
        `Analyst Path ప్రాక్టీస్ CSV డేటాసెట్‌లో ఒకదానిని తీసుకుని, ${d.businessContext} కోసం ${d.title} ఉపయోగిస్తూ నిజమైన రిపోర్ట్ / అవుట్‌పుట్ తయారు చేయండి.`,
        `Download the relevant dataset from the Practice Datasets tab, apply the logic on the full dataset, and record the top 3 findings in your notes.`,
      ],
      practical2: [
        `Write a 3-line stakeholder summary explaining the insight obtained from ${d.title} for ${d.businessContext}, including one data caveat.`,
        `${d.businessContext} కోసం ${d.title} ద్వారా వచ్చిన ఫలితాన్ని మేనేజర్‌కు అర్థమయ్యేలా 3 వాక్యాల్లో సారాంశం రాసి, ఒక డేటా జాగ్రత్త (caveat) ను కూడా చేర్చండి.`,
        `State the metric value with units, the business implication, and one assumption or limitation (e.g., missing records or time range).`,
      ],
    },
  }));

  return buildCourseModules(courseId, startDay, studySplit, seeds);
}
