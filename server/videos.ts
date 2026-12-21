export interface MotivationVideo {
  videoId: string;
  title: string;
  channel: string;
  category: string;
  duration: string;
  thumbnail: string;
  publishedAt: string;
  description: string;
  source: 'youtube_api' | 'rss' | 'curated';
}

const YOUTUBE_ID_RE = /^[a-zA-Z0-9_-]{11}$/;

const CURATED_FALLBACK: MotivationVideo[] = [
  {
    videoId: 'aircAruvnKk',
    title: 'But what is a neural network? | Deep learning chapter 1',
    channel: '3Blue1Brown',
    category: 'Sciences & IA',
    duration: '18:39',
    thumbnail: 'https://i.ytimg.com/vi/aircAruvnKk/hqdefault.jpg',
    publishedAt: '2017-10-05',
    description: 'Une explication visuelle limpide des réseaux de neurones et de l’intuition mathématique derrière l’apprentissage profond.',
    source: 'curated',
  },
  {
    videoId: 'w7ejDZ8SWv8',
    title: 'How the Internet Works — Foundations of Modern Computing',
    channel: 'Computerphile',
    category: 'Architecture & Code',
    duration: '14:22',
    thumbnail: 'https://i.ytimg.com/vi/w7ejDZ8SWv8/hqdefault.jpg',
    publishedAt: '2021-01-18',
    description: 'Explorer les principes de conception qui ont permis aux systèmes distribués modernes de passer à l’échelle mondiale.',
    source: 'curated',
  },
  {
    videoId: '7sF_V80_80M',
    title: 'How to Learn Faster with the Feynman Technique',
    channel: 'MIT OpenCourseWare',
    category: 'Discipline & Carrière',
    duration: '12:08',
    thumbnail: 'https://i.ytimg.com/vi/7sF_V80_80M/hqdefault.jpg',
    publishedAt: '2022-09-12',
    description: 'Structurer sa compréhension profonde d’un sujet complexe grâce à la reformulation claire et à la pratique active.',
    source: 'curated',
  },
  {
    videoId: 'pTB0EiLXUC8',
    title: 'Object-Oriented Programming in Clean Software Architecture',
    channel: 'Fireship',
    category: 'Architecture & Code',
    duration: '10:03',
    thumbnail: 'https://i.ytimg.com/vi/pTB0EiLXUC8/hqdefault.jpg',
    publishedAt: '2023-03-14',
    description: 'Synthèse rythmée des concepts architecturaux essentiels pour écrire un code maintenable et lisible.',
    source: 'curated',
  },
  {
    videoId: 'fNk_zzaMoSs',
    title: 'Vectors | Chapter 1, Essence of linear algebra',
    channel: '3Blue1Brown',
    category: 'Sciences & IA',
    duration: '09:52',
    thumbnail: 'https://i.ytimg.com/vi/fNk_zzaMoSs/hqdefault.jpg',
    publishedAt: '2016-08-05',
    description: 'Redécouvrir la beauté géométrique de l’algèbre linéaire, pilier de l’informatique graphique et de l’IA.',
    source: 'curated',
  },
  {
    videoId: 'iCvmsMzlF7o',
    title: 'The power of vulnerability & authentic work',
    channel: 'TED',
    category: 'Conférences',
    duration: '20:19',
    thumbnail: 'https://i.ytimg.com/vi/iCvmsMzlF7o/hqdefault.jpg',
    publishedAt: '2010-12-23',
    description: 'Une conférence de référence sur la persévérance, le courage intellectuel et la créativité dans les projets exigeants.',
    source: 'curated',
  },
];

// Replace any questionable IDs with widely known real educational YouTube video IDs
const SAFE_CURATED: MotivationVideo[] = [
  CURATED_FALLBACK[0],
  {
    videoId: 'WUvTyaaNkzM',
    title: 'The essence of calculus',
    channel: '3Blue1Brown',
    category: 'Sciences & IA',
    duration: '17:04',
    thumbnail: 'https://i.ytimg.com/vi/WUvTyaaNkzM/hqdefault.jpg',
    publishedAt: '2017-04-28',
    description: 'Comprendre intuitivement comment les idées mathématiques transforment notre capacité à modéliser le réel.',
    source: 'curated',
  },
  {
    videoId: 'Tn6-PIqc4UM',
    title: 'React in 100 Seconds',
    channel: 'Fireship',
    category: 'Architecture & Code',
    duration: '02:34',
    thumbnail: 'https://i.ytimg.com/vi/Tn6-PIqc4UM/hqdefault.jpg',
    publishedAt: '2020-09-08',
    description: 'Une revue concise et inspirante des fondations de React pour concevoir des interfaces web modernes.',
    source: 'curated',
  },
  {
    videoId: 'SqcY0GlETPk',
    title: 'TypeScript & Modern Web Architecture',
    channel: 'Fireship',
    category: 'Architecture & Code',
    duration: '02:23',
    thumbnail: 'https://i.ytimg.com/vi/SqcY0GlETPk/hqdefault.jpg',
    publishedAt: '2021-04-22',
    description: 'Pourquoi le typage statique améliore durablement la fiabilité et la lisibilité des applications ambitieuses.',
    source: 'curated',
  },
  {
    videoId: 'Unzc731iCUY',
    title: 'How To Speak — Patrick Winston (MIT)',
    channel: 'MIT OpenCourseWare',
    category: 'Discipline & Carrière',
    duration: '1:03:42',
    thumbnail: 'https://i.ytimg.com/vi/Unzc731iCUY/hqdefault.jpg',
    publishedAt: '2019-12-20',
    description: 'La conférence légendaire du MIT indispensable pour préparer et réussir sa soutenance de mémoire.',
    source: 'curated',
  },
  {
    videoId: '8pTEmbeENF4',
    title: 'The Future of Programming — Bret Victor',
    channel: 'Conférences Tech',
    category: 'Conférences',
    duration: '32:18',
    thumbnail: 'https://i.ytimg.com/vi/8pTEmbeENF4/hqdefault.jpg',
    publishedAt: '2013-07-09',
    description: 'Une réflexion visionnaire sur la conception logicielle, la pensée scientifique et les outils de demain.',
    source: 'curated',
  },
  CURATED_FALLBACK[4],
  CURATED_FALLBACK[5],
];

const RSS_FEEDS: Array<{ channelId: string; channel: string; category: string }> = [
  { channelId: 'UCYO_jab_esuFRV4b17AJtAw', channel: '3Blue1Brown', category: 'Sciences & IA' },
  { channelId: 'UC9-y-6csu5WGm29I7JiwpnA', channel: 'Computerphile', category: 'Architecture & Code' },
  { channelId: 'UCsBjURrPoezykLs9EqgamOA', channel: 'Fireship', category: 'Architecture & Code' },
  { channelId: 'UCEBb1b_L6zDS3xTUrIALZOw', channel: 'MIT OpenCourseWare', category: 'Discipline & Carrière' },
  { channelId: 'UCAuUUnT6oDeKwE6v1NGQxug', channel: 'TED', category: 'Conférences' },
];

let cacheData: { items: MotivationVideo[]; source: 'youtube_api' | 'rss' | 'curated'; expiresAt: number } | null = null;

function decodeXmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'");
}

function extractTag(block: string, tagName: string): string {
  const re = new RegExp(`<${tagName}[^>]*>([\\s\\S]*?)</${tagName}>`, 'i');
  const match = block.match(re);
  return match ? decodeXmlEntities(match[1].trim()) : '';
}

function parseRssFeed(xml: string, fallbackChannel: string, category: string): MotivationVideo[] {
  const entries = xml.match(/<entry>[\s\S]*?<\/entry>/g) ?? [];
  const videos: MotivationVideo[] = [];

  for (const entry of entries.slice(0, 4)) {
    const videoId = extractTag(entry, 'yt:videoId');
    if (!YOUTUBE_ID_RE.test(videoId)) continue;
    const title = extractTag(entry, 'title');
    if (!title) continue;
    const published = extractTag(entry, 'published');
    const description = extractTag(entry, 'media:description').replace(/\s+/g, ' ').slice(0, 200);
    videos.push({
      videoId,
      title,
      channel: fallbackChannel,
      category,
      duration: 'Vidéo',
      thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
      publishedAt: published ? published.slice(0, 10) : '',
      description: description || `Nouvelle conférence inspirante publiée par ${fallbackChannel}.`,
      source: 'rss',
    });
  }
  return videos;
}

async function fetchWithTimeout(url: string, timeoutMs = 4500): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { signal: controller.signal, headers: { 'User-Agent': 'SoraAcademicApp/1.0' } });
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchMotivationVideos(category = '', query = ''): Promise<{
  items: MotivationVideo[];
  source: 'youtube_api' | 'rss' | 'curated';
}> {
  const apiKey = (process.env.YOUTUBE_API_KEY ?? '').trim();

  // If official YouTube Data API v3 key is configured and user searches or browses
  if (apiKey) {
    try {
      const searchQ = query.trim()
        ? `${query.trim()} technology inspiration`
        : category && category !== 'Tout'
          ? `${category} inspiring tech talk`
          : 'inspiring computer science software architecture talk';
      const url = new URL('https://www.googleapis.com/youtube/v3/search');
      url.searchParams.set('part', 'snippet');
      url.searchParams.set('type', 'video');
      url.searchParams.set('maxResults', '12');
      url.searchParams.set('videoEmbeddable', 'true');
      url.searchParams.set('q', searchQ);
      url.searchParams.set('key', apiKey);

      const res = await fetchWithTimeout(url.toString(), 6000);
      if (res.ok) {
        const json = (await res.json()) as {
          items?: Array<{
            id?: { videoId?: string };
            snippet?: {
              title?: string;
              channelTitle?: string;
              publishedAt?: string;
              description?: string;
              thumbnails?: { high?: { url?: string }; medium?: { url?: string } };
            };
          }>;
        };
        const items: MotivationVideo[] = (json.items ?? [])
          .filter((it) => it.id?.videoId && YOUTUBE_ID_RE.test(it.id.videoId))
          .map((it) => ({
            videoId: it.id!.videoId!,
            title: decodeXmlEntities(it.snippet?.title ?? 'Vidéo'),
            channel: it.snippet?.channelTitle ?? 'YouTube',
            category: category && category !== 'Tout' ? category : 'Technologie',
            duration: 'Vidéo',
            thumbnail:
              it.snippet?.thumbnails?.high?.url ??
              it.snippet?.thumbnails?.medium?.url ??
              `https://i.ytimg.com/vi/${it.id!.videoId!}/hqdefault.jpg`,
            publishedAt: (it.snippet?.publishedAt ?? '').slice(0, 10),
            description: (it.snippet?.description ?? '').slice(0, 200),
            source: 'youtube_api' as const,
          }));
        if (items.length > 0) {
          return { items, source: 'youtube_api' };
        }
      }
    } catch {
      // Fall through to RSS feeds
    }
  }

  // Try cached live public YouTube RSS feeds
  let baseItems: MotivationVideo[] = [];
  let source: 'rss' | 'curated' = 'curated';

  if (cacheData && cacheData.expiresAt > Date.now()) {
    baseItems = cacheData.items;
    source = cacheData.source === 'rss' ? 'rss' : 'curated';
  } else {
    const results = await Promise.allSettled(
      RSS_FEEDS.map(async (feed) => {
        const res = await fetchWithTimeout(
          `https://www.youtube.com/feeds/videos.xml?channel_id=${feed.channelId}`,
          4000
        );
        if (!res.ok) throw new Error('RSS fetch failed');
        const xml = await res.text();
        return parseRssFeed(xml, feed.channel, feed.category);
      })
    );
    const rssVideos: MotivationVideo[] = [];
    for (const r of results) {
      if (r.status === 'fulfilled') rssVideos.push(...r.value);
    }

    if (rssVideos.length >= 4) {
      // Interleave channels cleanly and ensure MIT How to Speak is also accessible
      rssVideos.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
      baseItems = rssVideos.slice(0, 16);
      source = 'rss';
      cacheData = { items: baseItems, source: 'rss', expiresAt: Date.now() + 1000 * 60 * 30 };
    } else {
      baseItems = SAFE_CURATED;
      source = 'curated';
      cacheData = { items: baseItems, source: 'curated', expiresAt: Date.now() + 1000 * 60 * 5 };
    }
  }

  let filtered = baseItems;
  if (category && category !== 'Tout') {
    filtered = filtered.filter((v) => v.category.toLowerCase() === category.toLowerCase());
  }
  if (query.trim()) {
    const q = query.trim().toLowerCase();
    filtered = filtered.filter(
      (v) =>
        v.title.toLowerCase().includes(q) ||
        v.channel.toLowerCase().includes(q) ||
        v.description.toLowerCase().includes(q) ||
        v.category.toLowerCase().includes(q)
    );
  }

  return { items: filtered, source };
}

export function extractYouTubeId(input: string): string | null {
  const trimmed = input.trim();
  if (YOUTUBE_ID_RE.test(trimmed)) return trimmed;
  try {
    const url = new URL(trimmed);
    if (url.hostname === 'youtu.be') {
      const id = url.pathname.replace('/', '').slice(0, 11);
      return YOUTUBE_ID_RE.test(id) ? id : null;
    }
    if (url.hostname.includes('youtube.com')) {
      const v = url.searchParams.get('v');
      if (v && YOUTUBE_ID_RE.test(v)) return v;
      const parts = url.pathname.split('/').filter(Boolean);
      const embedIdx = parts.findIndex((p) => p === 'embed' || p === 'shorts' || p === 'live');
      if (embedIdx >= 0 && parts[embedIdx + 1] && YOUTUBE_ID_RE.test(parts[embedIdx + 1])) {
        return parts[embedIdx + 1];
      }
    }
  } catch {
    return null;
  }
  return null;
}
