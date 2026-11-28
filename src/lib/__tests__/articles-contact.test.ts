import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import sampleArticlesRaw from '@/data/samples/articles.json';
import { renderEmailBundle } from '@/emails/render';
import {
  buildArticleJsonLd,
  buildRssXml,
  calculateReadingTime,
  extractArticleHeadings,
  findAdjacentArticles,
  findRelatedArticles,
  queryArticles,
  slugifyArticleTitle,
} from '@/lib/articles';
import { computeContactSpamScore, sanitizeContactText } from '@/lib/contact';
import { articleSchema } from '@/lib/validators/articles';
import { contactFormSchema } from '@/lib/validators/contact';
import type { ArticleData } from '@/types/articles';

const sampleArticles: ArticleData[] = sampleArticlesRaw.map((item) => articleSchema.parse(item));

describe('Articles utilities & sample dataset', () => {
  it('validates all sample articles against articleSchema', () => {
    assert.ok(sampleArticles.length >= 4);
    for (const article of sampleArticles) {
      assert.match(article.slug, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
      assert.ok(article.readingTime >= 1);
    }
  });

  it('computes reading time accurately and enforces a 1-minute minimum', () => {
    assert.equal(calculateReadingTime('Short note'), 1);
    const words450 = Array.from({ length: 450 }, (_, i) => `word${i}`).join(' ');
    assert.equal(calculateReadingTime(words450), 3);
  });

  it('extracts h2 and h3 headings while ignoring headings inside fenced code blocks', () => {
    const md = [
      '## Architecture Overview',
      'Some text',
      '```bash',
      '## This is a comment inside code',
      '```',
      '### Core Layer',
      '### Core Layer',
    ].join('\n');

    const headings = extractArticleHeadings(md);
    assert.deepEqual(headings, [
      { id: 'architecture-overview', text: 'Architecture Overview', level: 2 },
      { id: 'core-layer', text: 'Core Layer', level: 3 },
      { id: 'core-layer-2', text: 'Core Layer', level: 3 },
    ]);
  });

  it('filters by search query, tag, and paginates while returning full facets', () => {
    const byTag = queryArticles(sampleArticles, { tag: 'Redis', page: 1, limit: 1 });
    assert.ok(byTag.total >= 2);
    assert.equal(byTag.items.length, 1);
    assert.equal(byTag.totalPages, byTag.total);
    assert.ok(byTag.facets.tags.includes('TypeScript'));

    const bySearch = queryArticles(sampleArticles, { q: 'compound indexes' });
    assert.equal(bySearch.items.length, 1);
    assert.equal(
      bySearch.items[0].slug,
      'mongodb-compound-indexes-aggregation-pipelines-at-scale',
    );
  });

  it('resolves related and adjacent articles cleanly', () => {
    const first = sampleArticles[0];
    const related = findRelatedArticles(first, sampleArticles, 2);
    assert.equal(related.length, 2);
    assert.ok(related.every((item) => item.slug !== first.slug));

    const { previousArticle, nextArticle } = findAdjacentArticles(first.slug, sampleArticles);
    assert.equal(nextArticle, null);
    assert.notEqual(previousArticle, null);
  });

  it('builds Schema.org Article JSON-LD and well-formed XML-escaped RSS feed', () => {
    const article = sampleArticles[0];
    const jsonLd = buildArticleJsonLd(article, 'https://abhishekgarg.dev');
    assert.equal(jsonLd['@type'], 'Article');
    assert.equal(jsonLd.headline, article.seo.title);

    const rss = buildRssXml(sampleArticles, 'https://abhishekgarg.dev');
    assert.ok(rss.includes('<?xml version="1.0" encoding="UTF-8"?>'));
    assert.ok(rss.includes('<rss version="2.0"'));
    assert.ok(rss.includes('&amp;'));
    assert.ok(rss.includes(`/articles/${article.slug}`));
    assert.equal(slugifyArticleTitle('Hello, World! Next.js 15'), 'hello-world-next-js-15');
  });
});

describe('Contact validation, spam scoring, sanitization & email templates', () => {
  it('validates a legitimate contact payload and rejects short message or unchecked consent', () => {
    const valid = contactFormSchema.safeParse({
      name: 'Priya Sharma',
      email: 'priya@example.com',
      phone: '+91 98765 43210',
      subject: 'Job Opportunity',
      message: 'Hi Abhishek, we would love to discuss a Principal Full Stack & AI role with you.',
      consent: true,
      website: '',
      source: 'contact-page',
    });
    assert.equal(valid.success, true);

    const invalid = contactFormSchema.safeParse({
      name: 'P',
      email: 'bad-email',
      subject: 'Other',
      message: 'Too short',
      consent: false,
    });
    assert.equal(invalid.success, false);
  });

  it('sanitizes HTML tags and control chars while computing spam score accurately', () => {
    assert.equal(
      sanitizeContactText('Hello <script>alert(1)</script> world'),
      'Hello alert(1) world',
    );

    const cleanScore = computeContactSpamScore({
      name: 'Alex Chen',
      email: 'alex@company.io',
      message: 'Looking to collaborate on a Next.js and LLM architecture review next month.',
      honeypot: '',
    });
    assert.ok(cleanScore < 20);

    const botScore = computeContactSpamScore({
      name: 'Promo Bot',
      email: 'promo@mailinator.com',
      message: 'BUY CHEAP SEO BACKLINKS https://a.test https://b.test https://c.test https://d.test',
      honeypot: 'https://bot.example',
    });
    assert.equal(botScore, 100);
  });

  it('renders both HTML and plain-text email templates with XSS escaping and admin deep link', () => {
    const notification = renderEmailBundle('contact-notification', {
      name: 'Alex <script>alert(1)</script>',
      email: 'alex@example.com',
      phone: '+1 555 0100',
      subject: 'Collaboration',
      message: 'Interested in building an AI workflow together.',
      source: 'contact-page',
      spamScore: 0,
      receivedAt: '2026-03-01T10:00:00.000Z',
      adminQueryUrl: 'https://abhishekgarg.dev/admin/queries/query-42',
    });

    assert.ok(notification.html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
    assert.ok(!notification.html.includes('<script>alert(1)</script>'));
    assert.ok(notification.html.includes('https://abhishekgarg.dev/admin/queries/query-42'));
    assert.ok(
      notification.text.includes(
        'Open in Admin Console: https://abhishekgarg.dev/admin/queries/query-42',
      ),
    );

    const confirmation = renderEmailBundle('contact-confirmation', {
      name: 'Alex',
      subject: 'Collaboration',
      receivedAt: '2026-03-01T10:00:00.000Z',
      referenceId: 'query-42',
      messagePreview: 'Interested in building an AI workflow together.',
    });
    assert.ok(confirmation.html.includes('Thanks for reaching out, Alex.'));
    assert.ok(confirmation.text.includes('Hi Alex,'));
    assert.ok(confirmation.text.includes('Reference ID: query-42'));
  });
});
