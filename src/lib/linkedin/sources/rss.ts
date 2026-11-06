import { safeServerFetchText } from '@/lib/security/safe-fetch';

export interface ParsedFeedItem {
  title: string;
  url: string;
  summary: string;
  publishedAt: string;
}

function decodeXmlEntities(text: string): string {
  return text
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function extractTag(block: string, tag: string): string {
  const regex = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, 'i');
  const match = block.match(regex);
  return match?.[1] ? decodeXmlEntities(match[1]) : '';
}

function extractAtomHref(block: string): string {
  const match = block.match(/<link[^>]*href=["']([^"']+)["'][^>]*>/i);
  return match?.[1]?.trim() || '';
}

/**
 * Parses standard RSS 2.0 (<item>) or Atom (<entry>) XML documents into normalized feed items.
 */
export function parseRssOrAtomXml(xml: string, limit = 8): ParsedFeedItem[] {
  const items: ParsedFeedItem[] = [];
  const rssMatches = xml.match(/<item\b[\s\S]*?<\/item>/gi) ?? [];
  const atomMatches = rssMatches.length === 0 ? (xml.match(/<entry\b[\s\S]*?<\/entry>/gi) ?? []) : [];
  const blocks = rssMatches.length > 0 ? rssMatches : atomMatches;

  for (const block of blocks.slice(0, limit)) {
    const title = extractTag(block, 'title');
    const url = extractTag(block, 'link') || extractAtomHref(block);
    const summary =
      extractTag(block, 'description') ||
      extractTag(block, 'summary') ||
      extractTag(block, 'content');
    const rawDate =
      extractTag(block, 'pubDate') ||
      extractTag(block, 'published') ||
      extractTag(block, 'updated');
    const parsedDate = rawDate && !Number.isNaN(Date.parse(rawDate))
      ? new Date(rawDate).toISOString()
      : new Date().toISOString();

    if (title && url && url.startsWith('http')) {
      items.push({
        title: title.slice(0, 240),
        url: url.slice(0, 1000),
        summary: summary.slice(0, 480),
        publishedAt: parsedDate,
      });
    }
  }

  return items;
}

export const parseRssXml = parseRssOrAtomXml;

/**
 * Fetches an RSS or Atom feed with DNS IP validation, manual redirect re-checks,
 * a 1 MB size cap, and an 8-second timeout.
 */
export async function fetchRssFeed(feedUrl: string, limit = 6): Promise<ParsedFeedItem[]> {
  try {
    const { text } = await safeServerFetchText(feedUrl, {
      requireHttps: true,
      timeoutMs: 8_000,
      maxRedirects: 3,
      maxBytes: 1_000_000,
      headers: {
        'User-Agent': 'AbhishekGargPortfolioBot/1.0',
        Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9',
      },
    });
    return parseRssOrAtomXml(text, limit);
  } catch {
    return [];
  }
}
