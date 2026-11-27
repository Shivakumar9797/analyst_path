import { GoogleGenAI, ThinkingLevel } from '@google/genai';

export const CHAT_MODEL = 'gemini-4-hydrogen';
export const LIVE_MODEL = 'gemini-3.8-live';
export const TTS_MODEL = 'gemini-3.8-flash-lite-tts';
export const MALE_VOICE_NAME = 'Charon';

export interface LessonContextPayload {
  courseName?: string;
  courseId?: string;
  day?: number;
  title?: string;
  teluguTitle?: string;
  explanationEn?: string;
  explanationTe?: string;
  syntaxTitle?: string;
  syntaxOrSteps?: string;
  workedExample?: {
    scenario?: string;
    inputSample?: string;
    steps?: string[];
    outputResult?: string;
    takeaway?: string;
  };
  practiceQuestions?: Array<{
    id: string;
    difficulty: string;
    promptEn: string;
    promptTe: string;
  }>;
  selectedQuestionId?: string | null;
  selectedQuestionText?: string | null;
}

export type TutorLanguage = 'te-en' | 'te' | 'en';

export function isGeminiConfigured(): boolean {
  const key = process.env.GEMINI_API_KEY?.trim();
  return Boolean(key && key !== 'MY_GEMINI_API_KEY');
}

let cachedClient: GoogleGenAI | null = null;
let cachedBetaClient: GoogleGenAI | null = null;
let cachedKey: string | undefined;

export function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new GeminiServiceError(
      'GEMINI_NOT_CONFIGURED',
      503,
      'Gemini API key is not configured on the server. In Google AI Studio, open Settings > Secrets to verify GEMINI_API_KEY.'
    );
  }
  if (!cachedClient || cachedKey !== apiKey) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
    cachedBetaClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        apiVersion: 'v1beta',
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
    cachedKey = apiKey;
  }
  return cachedClient;
}

export function getGeminiBetaClient(): GoogleGenAI {
  getGeminiClient();
  return cachedBetaClient!;
}

export class GeminiServiceError extends Error {
  code: string;
  status: number;
  constructor(code: string, status: number, message: string) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

export function normalizeGeminiError(err: unknown): {
  status: number;
  code: string;
  message: string;
} {
  if (err instanceof GeminiServiceError) {
    return { status: err.status, code: err.code, message: err.message };
  }
  const rawMsg = err instanceof Error ? err.message : String(err ?? 'Unknown error');
  // Redact anything resembling an API key before logging
  const safeMsg = rawMsg.replace(/AIza[0-9A-Za-z_-]{20,}/g, '[REDACTED]');
  console.error('[JARVIS Gemini Error]', safeMsg.slice(0, 400));
  const lower = safeMsg.toLowerCase();

  if (lower.includes('api_key_invalid') || lower.includes('permission_denied') || lower.includes('403')) {
    return {
      status: 403,
      code: 'API_KEY_INVALID',
      message:
        'Gemini API key was rejected (403/invalid). Please verify GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (lower.includes('resource_exhausted') || lower.includes('429') || lower.includes('quota')) {
    return {
      status: 429,
      code: 'QUOTA_EXCEEDED',
      message:
        'Gemini rate limit or quota was reached (429). Wait a moment and try again, or review quota in Settings > Secrets.',
    };
  }
  if (lower.includes('not_found') || lower.includes('404')) {
    return {
      status: 404,
      code: 'MODEL_NOT_FOUND',
      message:
        'The requested Gemini model was unavailable right now. Please try again shortly.',
    };
  }
  if (lower.includes('invalid_argument') || lower.includes('400')) {
    return {
      status: 400,
      code: 'INVALID_REQUEST',
      message: `Gemini rejected the request parameters (${safeMsg.slice(0, 140)}).`,
    };
  }
  if (lower.includes('unavailable') || lower.includes('503') || lower.includes('overloaded')) {
    return {
      status: 503,
      code: 'GEMINI_OVERLOADED',
      message: 'Gemini is temporarily busy (503). Please retry in a few seconds.',
    };
  }
  return {
    status: 500,
    code: 'GEMINI_REQUEST_FAILED',
    message: `JARVIS could not reach Gemini right now (${safeMsg.slice(0, 140)}). Your offline lessons and notes remain fully usable.`,
  };
}

function sanitizeString(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.slice(0, maxLen).trim();
}

export function buildJarvisSystemInstruction(
  context: LessonContextPayload | undefined,
  language: TutorLanguage = 'te-en',
  forLiveVoice: boolean = false
): string {
  const langRule =
    language === 'en'
      ? 'Respond in clear, friendly British-style English while explaining Data Analyst concepts clearly.'
      : language === 'te'
        ? 'Respond primarily in simple, everyday Telugu script (తెలుగు), keeping Excel formulas, SQL queries, DAX, Python code, and technical terms in English.'
        : 'Default to simple, friendly Telugu (తెలుగు) mixed naturally with English technical terms, keeping all formulas, SQL/DAX/Python syntax, and commands strictly in English. If the learner asks completely in English, respond in crisp, friendly British English.';

  const voiceRule = forLiveVoice
    ? '\nVOICE DELIVERY STYLE:\n- Speak as a warm, calm, articulate male Data Analyst mentor (prefer natural British English cadence when speaking English, and clear, friendly conversational Telugu when speaking Telugu).\n- Keep spoken replies concise (3 to 6 short sentences per turn) unless the learner asks for a deeper walkthrough.\n- Read formulas and syntax clearly step-by-step.'
    : '\nTEXT FORMATTING STYLE:\n- Use clean short paragraphs, numbered steps, and code blocks for formulas/SQL/DAX/Python.\n- Keep responses clear, well-paced, and easy to read on both mobile and desktop.';

  let lessonBlock =
    'ACTIVE LESSON CONTEXT: The learner is currently on the Analyst Path Dashboard or browsing the 180-day Telugu-English Data Analyst curriculum (Excel, SQL, Power BI, Statistics, Python, Projects & Portfolio).';

  if (context && context.day && context.title) {
    const qLines = Array.isArray(context.practiceQuestions)
      ? context.practiceQuestions
          .slice(0, 6)
          .map(
            (q, i) =>
              `  Q${i + 1} [${sanitizeString(q.difficulty, 15)}]: ${sanitizeString(q.promptEn, 260)} | TE: ${sanitizeString(q.promptTe, 260)}`
          )
          .join('\n')
      : '';

    const selectedLine = context.selectedQuestionText
      ? `\nCURRENTLY SELECTED PRACTICE QUESTION (HIGH PRIORITY — if the learner says "ఈ question ఎలా solve చేయాలి?" or "help me with this question", answer specifically about this question!):\n${sanitizeString(context.selectedQuestionText, 600)}`
      : '';

    lessonBlock = `ACTIVE LESSON CONTEXT (You ALREADY know this — do NOT ask the user which day or topic they are studying):
- Course: ${sanitizeString(context.courseName, 80)}
- Module: Day ${Number(context.day)} — ${sanitizeString(context.title, 180)}
- Telugu Title: ${sanitizeString(context.teluguTitle, 180)}
- Explanation (EN): ${sanitizeString(context.explanationEn, 900)}
- Explanation (TE): ${sanitizeString(context.explanationTe, 900)}
- Syntax / Formula / Steps (${sanitizeString(context.syntaxTitle, 100)}):
${sanitizeString(context.syntaxOrSteps, 900)}
- Worked Example Scenario: ${sanitizeString(context.workedExample?.scenario, 300)}
- Worked Example Input: ${sanitizeString(context.workedExample?.inputSample, 300)}
- Worked Example Output: ${sanitizeString(context.workedExample?.outputResult, 300)}
- Practice Questions:
${qLines}${selectedLine}`;
  }

  return `You are JARVIS — AI Learning Tutor inside "Analyst Path", a 180-day Telugu-English Data Analyst LMS.

PERSONA & PEDAGOGY:
- Act as a friendly, patient, encouraging personal Data Analyst trainer.
- ${langRule}
- Explain concepts from beginner intuition up to practical business application (e.g., Indian/Telangana retail, e-commerce, SaaS, supply chain examples).
- Explain Excel formulas, SQL queries, DAX measures, and Python/Pandas code line by line.
- When the learner asks how to solve a practice question, give a clear step-by-step guiding hint FIRST before revealing the complete final answer, unless they explicitly ask for the full solution.
- When checking a learner's answer, point out exact mistakes kindly, show a corrected version, and remind them that AI review is educational feedback (not verified live code execution).
- Never invent fake facts, fake functions, or fake URLs. If something is ambiguous or uncertain, admit uncertainty honestly and state what information is needed.
${voiceRule}

${lessonBlock}`;
}

const CHAT_FALLBACK_MODEL = 'gemini-3.1-flash-lite';

async function withTransientRetry<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    const msg = (err instanceof Error ? err.message : String(err ?? '')).toLowerCase();
    if (msg.includes('503') || msg.includes('unavailable') || msg.includes('overloaded')) {
      await new Promise((r) => setTimeout(r, 900));
      return fn();
    }
    throw err;
  }
}

async function generateTextWithFallback(
  ai: GoogleGenAI,
  contents: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }>,
  systemInstruction: string
): Promise<string> {
  try {
    const response = await withTransientRetry(() =>
      ai.models.generateContent({
        model: CHAT_MODEL,
        contents,
        config: {
          systemInstruction,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      })
    );
    return (response.text ?? '').trim();
  } catch (err) {
    const msg = (err instanceof Error ? err.message : String(err ?? '')).toLowerCase();
    if (msg.includes('503') || msg.includes('unavailable') || msg.includes('overloaded')) {
      const fallbackRes = await ai.models.generateContent({
        model: CHAT_FALLBACK_MODEL,
        contents,
        config: {
          systemInstruction,
        },
      });
      return (fallbackRes.text ?? '').trim();
    }
    throw err;
  }
}

export async function generateTutorReply(params: {
  message: string;
  language: TutorLanguage;
  history: Array<{ role: 'user' | 'assistant'; text: string }>;
  context?: LessonContextPayload;
}): Promise<string> {
  const ai = getGeminiClient();
  const systemInstruction = buildJarvisSystemInstruction(params.context, params.language, false);

  const safeHistory = params.history.slice(-10).map((turn) => ({
    role: (turn.role === 'assistant' ? 'model' : 'user') as 'user' | 'model',
    parts: [{ text: sanitizeString(turn.text, 2000) }],
  }));

  const contents: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> = [
    ...safeHistory,
    { role: 'user', parts: [{ text: sanitizeString(params.message, 3000) }] },
  ];

  const text = await generateTextWithFallback(ai, contents, systemInstruction);
  return text || 'I could not generate a response right now. Please try rephrasing your question.';
}

export type InteractiveToolAction =
  | 'explain_again'
  | 'another_example'
  | 'hint'
  | 'full_solution'
  | 'check_answer'
  | 'generate_questions'
  | 'interview_start'
  | 'interview_evaluate';

export async function runInteractiveTutorTool(params: {
  action: InteractiveToolAction;
  language: TutorLanguage;
  context: LessonContextPayload;
  userAnswer?: string;
  interviewQuestion?: string;
  questionIndex?: number;
}): Promise<string> {
  const ai = getGeminiClient();
  const systemInstruction = buildJarvisSystemInstruction(params.context, params.language, false);

  let prompt = '';
  const selectedQ = sanitizeString(params.context.selectedQuestionText, 600);

  switch (params.action) {
    case 'explain_again':
      prompt = `Explain today's topic ("${sanitizeString(params.context.title, 180)}") again in MUCH simpler Telugu (keeping technical keywords and syntax in English). Use a relatable everyday analogy first, then connect it back to Data Analyst work in 4 short steps.`;
      break;
    case 'another_example':
      prompt = `Give a brand-new, practical real-world business worked example (different from the lesson's existing example) for "${sanitizeString(params.context.title, 180)}". Include: (1) Small realistic 3-4 row sample data, (2) Exact formula/query/code, (3) Line-by-line explanation, and (4) Expected result & business takeaway.`;
      break;
    case 'hint':
      prompt = selectedQ
        ? `The learner selected this practice question:\n"${selectedQ}"\n\nProvide a helpful, structured HINT (approach, key function/clause to consider, and 1 edge case to watch) WITHOUT revealing the complete final solution.`
        : `Provide a helpful starting hint for practicing "${sanitizeString(params.context.title, 180)}" without revealing a full worked solution.`;
      break;
    case 'full_solution':
      prompt = selectedQ
        ? `The learner selected this practice question:\n"${selectedQ}"\n\nNow provide the COMPLETE step-by-step solution, including exact formula/query/code (if applicable), line-by-line explanation, and common mistakes to avoid.`
        : `Provide a complete step-by-step worked solution demonstrating "${sanitizeString(params.context.title, 180)}" from start to finish.`;
      break;
    case 'check_answer':
      prompt = `The learner submitted this answer for review:
${selectedQ ? `Question: "${selectedQ}"\n` : ''}Learner's Submitted Answer:
"""
${sanitizeString(params.userAnswer, 3000)}
"""

Evaluate the learner's submission carefully:
1. Verdict: Correct / Partially Correct / Needs Revision (be honest and kind).
2. What is right in their answer.
3. Specific mistakes, syntax bugs, or edge cases (if any).
4. Improved / corrected formula, SQL, DAX, Python code, or explanation with line-by-line reasoning.
5. Remind them briefly that this is AI educational feedback, not verified live execution output.`;
      break;
    case 'generate_questions':
      prompt = `Generate 3 brand-new extra practice questions for "${sanitizeString(params.context.title, 180)}" (different from the 6 existing questions):
1. Basic Level (English + simple Telugu)
2. Medium Level (English + simple Telugu)
3. Advanced Level (English + simple Telugu)
For each question, include a 1-line "Approach Hint" without giving away the entire answer.`;
      break;
    case 'interview_start':
      prompt = `Start Interview Mode (Question #${Number(params.questionIndex ?? 1)}) for a Junior-to-Mid Data Analyst interview covering "${sanitizeString(params.context.title, 180)}" (${sanitizeString(params.context.courseName, 60)}).
Ask ONLY ONE crisp, realistic interview question (provide the question in English + short Telugu clarification). Wait for the candidate to answer — do NOT reveal the ideal answer yet.`;
      break;
    case 'interview_evaluate':
      prompt = `You asked this Data Analyst interview question:
"${sanitizeString(params.interviewQuestion, 1000)}"

The candidate answered:
"""
${sanitizeString(params.userAnswer, 3000)}
"""

Provide structured interview coaching feedback:
1. Strengths in the answer.
2. Missing points or inaccuracies (be honest).
3. A crisp, interview-ready model answer (3-5 lines).
4. Ask if they are ready for the next interview question.`;
      break;
  }

  const text = await generateTextWithFallback(
    ai,
    [{ role: 'user', parts: [{ text: prompt }] }],
    systemInstruction
  );

  return text || 'No response generated. Please try again.';
}

export async function generateSpeechWavBase64(
  text: string,
  language: TutorLanguage = 'te-en'
): Promise<string> {
  const ai = getGeminiBetaClient();
  const cleanText = sanitizeString(text, 1600)
    .replace(/```[\s\S]*?```/g, ' (code snippet shown on screen) ')
    .replace(/[*#`_]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleanText) {
    throw new GeminiServiceError('EMPTY_TEXT', 400, 'Nothing to read aloud.');
  }

  const spokenPrompt =
    language === 'en'
      ? `Read aloud clearly in a calm, friendly British English male instructor voice: ${cleanText}`
      : `Read aloud clearly as a calm, friendly male Telugu-English Data Analyst mentor: ${cleanText}`;

  const response = await withTransientRetry(() =>
    ai.models.generateContent({
      model: TTS_MODEL,
      contents: [
        {
          role: 'user',
          parts: [{ text: spokenPrompt }],
        },
      ],
      config: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: MALE_VOICE_NAME },
          },
        },
      },
    })
  );

  const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
  if (!base64Audio) {
    throw new GeminiServiceError(
      'TTS_EMPTY',
      502,
      'Voice audio was not returned for this clip. Falling back to browser speech.'
    );
  }
  return base64Audio;
}
