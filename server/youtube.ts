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

interface CacheEntry {
  expiresAt: number;
  data: Omit<YouTubeSearchResponse, 'cached'>;
}

const CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes
const MAX_CACHE_ENTRIES = 250;
const searchCache = new Map<string, CacheEntry>();

export function isYouTubeConfigured(): boolean {
  const key = process.env.YOUTUBE_API_KEY?.trim();
  return Boolean(key && key !== 'MY_YOUTUBE_API_KEY');
}

export function buildYouTubeSearchLinks(courseShortName: string, topicTitle: string): {
  queryTelugu: string;
  queryEnglish: string;
  searchUrlTelugu: string;
  searchUrlEnglish: string;
} {
  const cleanTopic = topicTitle
    .replace(/[:&()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 90);
  const prefix = courseShortName.toLowerCase().includes('project')
    ? 'Data Analyst'
    : courseShortName;
  const queryTelugu = `${prefix} ${cleanTopic} tutorial in Telugu`;
  const queryEnglish = `${prefix} ${cleanTopic} beginner tutorial`;

  return {
    queryTelugu,
    queryEnglish,
    searchUrlTelugu: `https://www.youtube.com/results?search_query=${encodeURIComponent(queryTelugu)}`,
    searchUrlEnglish: `https://www.youtube.com/results?search_query=${encodeURIComponent(queryEnglish)}`,
  };
}

export function parseIso8601Duration(iso: string | undefined): string {
  if (!iso || typeof iso !== 'string') return 'Unknown';
  const match = iso.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!match) return 'Unknown';
  const hours = Number.parseInt(match[1] ?? '0', 10);
  const mins = Number.parseInt(match[2] ?? '0', 10);
  const secs = Number.parseInt(match[3] ?? '0', 10);
  const pad = (n: number) => String(n).padStart(2, '0');
  if (hours > 0) {
    return `${hours}:${pad(mins)}:${pad(secs)}`;
  }
  return `${mins}:${pad(secs)}`;
}

async function queryYouTubeApi(
  apiKey: string,
  query: string,
  languageLabel: 'Telugu' | 'English Fallback',
  relevanceLanguage: 'te' | 'en'
): Promise<YouTubeTutorialVideo[]> {
  const searchParams = new URLSearchParams({
    part: 'snippet',
    type: 'video',
    videoEmbeddable: 'true',
    safeSearch: 'strict',
    relevanceLanguage,
    maxResults: '6',
    q: query,
    key: apiKey,
  });

  const searchRes = await fetch(
    `https://www.googleapis.com/youtube/v3/search?${searchParams.toString()}`
  );
  if (!searchRes.ok) {
    const bodyText = await searchRes.text().catch(() => '');
    throw new Error(`YouTube search API returned ${searchRes.status}: ${bodyText.slice(0, 160)}`);
  }

  const searchJson = (await searchRes.json()) as {
    items?: Array<{ id?: { videoId?: string } }>;
  };
  const candidateIds = (searchJson.items ?? [])
    .map((item) => item.id?.videoId)
    .filter((id): id is string => typeof id === 'string' && /^[A-Za-z0-9_-]{11}$/.test(id));

  if (candidateIds.length === 0) {
    return [];
  }

  // Validate availability, embeddable permission, and duration via videos.list
  const detailsParams = new URLSearchParams({
    part: 'snippet,contentDetails,status',
    id: candidateIds.join(','),
    key: apiKey,
  });
  const detailsRes = await fetch(
    `https://www.googleapis.com/youtube/v3/videos?${detailsParams.toString()}`
  );
  if (!detailsRes.ok) {
    throw new Error(`YouTube videos API returned ${detailsRes.status}`);
  }

  const detailsJson = (await detailsRes.json()) as {
    items?: Array<{
      id: string;
      snippet?: {
        title?: string;
        channelTitle?: string;
        thumbnails?: {
          medium?: { url?: string };
          high?: { url?: string };
          default?: { url?: string };
        };
      };
      contentDetails?: { duration?: string };
      status?: {
        embeddable?: boolean;
        privacyStatus?: string;
        uploadStatus?: string;
      };
    }>;
  };

  const verified: YouTubeTutorialVideo[] = [];
  for (const item of detailsJson.items ?? []) {
    if (!/^[A-Za-z0-9_-]{11}$/.test(item.id)) continue;
    const isPublic = item.status?.privacyStatus === 'public';
    const isProcessed = !item.status?.uploadStatus || item.status.uploadStatus === 'processed';
    const embeddable = item.status?.embeddable === true;
    if (!isPublic || !isProcessed) continue;

    const thumb =
      item.snippet?.thumbnails?.medium?.url ??
      item.snippet?.thumbnails?.high?.url ??
      item.snippet?.thumbnails?.default?.url ??
      `https://i.ytimg.com/vi/${item.id}/mqdefault.jpg`;

    verified.push({
      videoId: item.id,
      title: item.snippet?.title ?? 'Untitled Tutorial',
      channelTitle: item.snippet?.channelTitle ?? 'YouTube Creator',
      thumbnailUrl: thumb,
      duration: parseIso8601Duration(item.contentDetails?.duration),
      languageLabel,
      embeddable,
      watchUrl: `https://www.youtube.com/watch?v=${item.id}`,
      embedUrl: `https://www.youtube-nocookie.com/embed/${item.id}?rel=0`,
    });

    if (verified.length >= 3) break;
  }

  return verified;
}

export async function searchModuleTutorials(
  moduleId: string,
  courseShortName: string,
  topicTitle: string
): Promise<YouTubeSearchResponse> {
  const links = buildYouTubeSearchLinks(courseShortName, topicTitle);
  const apiKey = process.env.YOUTUBE_API_KEY?.trim();

  if (!apiKey || apiKey === 'MY_YOUTUBE_API_KEY') {
    return {
      configured: false,
      cached: false,
      ...links,
      videos: [],
      usedEnglishFallback: false,
      notice:
        'YouTube Data API key (YOUTUBE_API_KEY) is not configured yet. Use the direct topic-specific Telugu/English YouTube search links below, or paste any verified YouTube tutorial URL to embed it directly in this lesson.',
    };
  }

  const cacheKey = `${moduleId}:${links.queryTelugu}`;
  const now = Date.now();
  const hit = searchCache.get(cacheKey);
  if (hit && hit.expiresAt > now) {
    return { ...hit.data, cached: true };
  }

  try {
    let videos = await queryYouTubeApi(apiKey, links.queryTelugu, 'Telugu', 'te');
    let usedEnglishFallback = false;

    if (videos.length === 0) {
      videos = await queryYouTubeApi(apiKey, links.queryEnglish, 'English Fallback', 'en');
      usedEnglishFallback = videos.length > 0;
    }

    const payload: Omit<YouTubeSearchResponse, 'cached'> = {
      configured: true,
      ...links,
      videos,
      usedEnglishFallback,
      notice:
        videos.length === 0
          ? 'No embeddable videos matched right now. Use the direct YouTube search links below or pin a YouTube URL manually.'
          : usedEnglishFallback
            ? 'No embeddable Telugu videos matched this exact sub-topic, so verified English tutorials are shown as an explicitly labeled fallback.'
            : undefined,
    };

    if (searchCache.size >= MAX_CACHE_ENTRIES) {
      const oldestKey = searchCache.keys().next().value;
      if (oldestKey) searchCache.delete(oldestKey);
    }
    searchCache.set(cacheKey, { expiresAt: now + CACHE_TTL_MS, data: payload });

    return { ...payload, cached: false };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'YouTube API error';
    const isQuota = msg.includes('403') || msg.toLowerCase().includes('quota');
    return {
      configured: true,
      cached: false,
      ...links,
      videos: [],
      usedEnglishFallback: false,
      notice: isQuota
        ? 'YouTube API daily quota was reached or key permissions need review. Use the direct YouTube search links below or add a tutorial URL manually.'
        : 'Could not reach YouTube Data API right now. Use the direct topic search links below.',
    };
  }
}
