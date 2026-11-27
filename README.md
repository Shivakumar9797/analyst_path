# Analyst Path v2.0 — 180-Day Telugu-English Data Analyst Roadmap

**Analyst Path** is a calm, responsive, bilingual Telugu-English Learning Management System (LMS) for a **180-day (2 hours/day)** Data Analyst curriculum, upgraded with **JARVIS – AI Learning Tutor**, verified **Telugu YouTube tutorials**, and **interactive module tools**.

## Curriculum Breakdown (180 Daily Modules)
- **Microsoft Excel:** 45 modules (Days 1–45)
- **SQL for Analytics:** 30 modules (Days 46–75)
- **Power BI & DAX:** 30 modules (Days 76–105)
- **Applied Statistics:** 15 modules (Days 106–120)
- **Python & Pandas:** 30 modules (Days 121–150)
- **Projects & Portfolio:** 30 modules (Days 151–180)

> **Curriculum Provenance:** Built-in daily lessons are clearly labeled as **Supplements**. You can attach your own local `.txt` / `.md` curriculum files (with `Day N:` headers) inside **Backup & Storage** without overwriting existing lessons.

## Version 2.0 Highlights
- **JARVIS – AI Learning Tutor:** Floating voice and text tutor aware of the currently open course, day, lesson explanation, syntax, worked example, and selected practice question. Supports Telugu, English, and mixed Telugu-English explanations via Gemini Live API (voice) and Gemini text chat fallback.
- **Watch Video Explanation:** Server-side official YouTube Data API v3 integration with 30-minute caching, embeddability checks, Telugu-first search with explicit English fallback, official YouTube player embedding, bookmarks, and topic-specific YouTube search links + validated manual URL pinning when no YouTube API key is configured.
- **Interactive Module Tools:** Inside every module — *Explain Again*, *Give Another Example*, *Give Me a Hint*, *Show Full Solution*, *Check My Answer* (AI review, distinct from live execution), *Generate Practice Questions*, *Interview Mode*, and *Read Aloud*.

## Storage & Completion Transparency
- **Storage Mode:** Local browser storage (`localStorage` key `analyst_path_state_v1`, seamlessly upgrading v1 progress to v2).
- **Completion Tracking:** Module completion checkboxes are **self-reported** and never auto-completed by watching videos, using AI tools, or ticking study checklists.
- **Backup & Restore:** Export and restore v1/v2 `.json` backups with strict schema validation and confirmation before replacing data.

## Environment Variables (Server-Side Only)
Configure these in **Settings > Secrets** (or `.env` locally — never commit real keys):
- `GEMINI_API_KEY`: Required for JARVIS voice/text chat, interactive learning tools, and Read Aloud TTS (automatically injected in AI Studio via Secrets).
- `YOUTUBE_API_KEY` *(optional)*: Enables automatic Telugu YouTube tutorial discovery via YouTube Data API v3. Without it, every module still provides topic-specific Telugu & English YouTube search links and manual YouTube URL pinning.

## Running Locally
Requires Node.js 18+:

```bash
npm install
npm run dev      # Express + Vite dev server at http://localhost:3000
npm run lint     # TypeScript type-check
npm run build    # Builds production frontend in /dist
npm start        # Starts Node server serving /dist and /api/*
```

## Running Verification Tests
```bash
npx tsx scripts/verify-app.ts
```
