import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import sampleProjectsRaw from '@/data/samples/projects.json';
import {
  buildProjectFaqJsonLd,
  findAdjacentProjects,
  findRelatedProjects,
  formatProjectDateRange,
  getAvailableProjectTocItems,
  groupTechStackByCategory,
  isSafeCloudinaryVideoUrl,
  parseSafeYouTubeEmbedUrl,
  queryProjects,
  slugifyProjectTitle,
} from '@/lib/projects';
import { projectSchema } from '@/lib/validators/projects';
import type { ProjectData } from '@/types/projects';

const parsedProjects: ProjectData[] = (sampleProjectsRaw as unknown[]).map((raw) =>
  projectSchema.parse(raw),
);

describe('projects domain utilities & sample data', () => {
  it('validates all 14 seeded sample projects (8 live, 6 personal) against Zod schema', () => {
    assert.equal(parsedProjects.length, 14);
    assert.equal(parsedProjects.filter((p) => p.type === 'live').length, 8);
    assert.equal(parsedProjects.filter((p) => p.type === 'personal').length, 6);
  });

  it('generates clean URL-safe slugs from arbitrary titles', () => {
    assert.equal(
      slugifyProjectTitle('Enterprise AI Chatbot (v2.0) — OpenAI & Claude!'),
      'enterprise-ai-chatbot-v2-0-openai-claude',
    );
  });

  it('filters by type, tag, tech, search query, and paginates accurately', () => {
    const liveOnly = queryProjects(parsedProjects, { type: 'live' });
    assert.equal(liveOnly.total, 8);
    assert.equal(liveOnly.facets.counts.all, 14);

    const ragFiltered = queryProjects(parsedProjects, { tag: 'RAG' });
    assert.equal(ragFiltered.total, 3);

    const claudeTech = queryProjects(parsedProjects, { tech: 'Claude API' });
    assert.equal(claudeTech.total, 1);

    const searchQ = queryProjects(parsedProjects, { q: 'bajaj' });
    assert.equal(searchQ.total, 1);
    assert.equal(searchQ.items[0]?.slug, 'enterprise-conversational-ai-chatbot-platform');

    const paged = queryProjects(parsedProjects, { page: 2, limit: 2 });
    assert.equal(paged.items.length, 2);
    assert.equal(paged.totalPages, 7);
  });

  it('groups tech stack items by category and computes related & adjacent projects', () => {
    const flagship = parsedProjects[0]!;
    const grouped = groupTechStackByCategory(flagship.techStack);
    assert.ok(grouped.length >= 3);

    const related = findRelatedProjects(flagship, parsedProjects, 2);
    assert.equal(related.length, 2);
    assert.ok(related.every((item) => item.slug !== flagship.slug));

    const { previousProject, nextProject } = findAdjacentProjects(flagship.slug, parsedProjects);
    assert.equal(previousProject, null);
    assert.notEqual(nextProject, null);
  });

  it('parses YouTube embed URLs strictly and rejects untrusted hosts', () => {
    assert.equal(
      parseSafeYouTubeEmbedUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ'),
      'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0&modestbranding=1',
    );
    assert.equal(
      parseSafeYouTubeEmbedUrl('https://youtu.be/dQw4w9WgXcQ'),
      'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0&modestbranding=1',
    );
    assert.equal(parseSafeYouTubeEmbedUrl('javascript:alert(1)'), null);
    assert.equal(parseSafeYouTubeEmbedUrl('https://evil.example/watch?v=dQw4w9WgXcQ'), null);
    assert.equal(
      isSafeCloudinaryVideoUrl('https://res.cloudinary.com/demo/video/upload/sample.mp4'),
      true,
    );
    assert.equal(isSafeCloudinaryVideoUrl('http://evil.example/video.mp4'), false);
  });

  it('computes dynamic TOC entries, date ranges, and FAQPage JSON-LD', () => {
    const flagship = parsedProjects[0]!;
    const toc = getAvailableProjectTocItems(flagship);
    assert.ok(toc.some((item) => item.id === 'architecture'));
    assert.ok(toc.some((item) => item.id === 'faqs'));
    assert.ok(!toc.some((item) => item.id === 'demo-video'));

    assert.equal(formatProjectDateRange('2026-06', null), 'Jun 2026 – Ongoing');
    assert.equal(formatProjectDateRange('2025-09', '2026-02'), 'Sep 2025 – Feb 2026');

    const jsonLd = buildProjectFaqJsonLd(flagship.faqs);
    assert.ok(jsonLd);
    assert.equal(jsonLd['@type'], 'FAQPage');
  });
});
