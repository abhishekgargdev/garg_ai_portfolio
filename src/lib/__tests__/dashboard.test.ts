import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  analyticsQuerySchema,
  notificationCreateSchema,
  notificationMarkReadSchema,
  quickReplySchema,
} from '@/lib/validators/dashboard';
import {
  buildContentChecklist,
  calculateDeltaPercent,
  dashboardService,
} from '@/services/dashboard.service';

describe('Dashboard Validators', () => {
  it('validates analytics range query parameters with default fallback', () => {
    assert.deepEqual(analyticsQuerySchema.parse({}), { range: '30d' });
    assert.deepEqual(analyticsQuerySchema.parse({ range: '7d' }), { range: '7d' });
    assert.deepEqual(analyticsQuerySchema.parse({ range: '90d' }), { range: '90d' });
    assert.equal(analyticsQuerySchema.safeParse({ range: '365d' }).success, false);
  });

  it('validates notification creation and blocks non-internal hrefs', () => {
    const valid = notificationCreateSchema.safeParse({
      type: 'query',
      severity: 'info',
      title: 'New inquiry received',
      message: 'Visitor asked about AI consulting.',
      href: '/admin/inbox',
    });
    assert.equal(valid.success, true);

    const externalHref = notificationCreateSchema.safeParse({
      type: 'query',
      severity: 'info',
      title: 'Phishing test',
      message: 'External link should be rejected.',
      href: 'https://evil.example',
    });
    assert.equal(externalHref.success, false);
  });

  it('requires either notification id or markAll when marking notifications read', () => {
    assert.equal(notificationMarkReadSchema.safeParse({ markAll: true }).success, true);
    assert.equal(notificationMarkReadSchema.safeParse({ id: 'notif-1' }).success, true);
    assert.equal(notificationMarkReadSchema.safeParse({}).success, false);
  });

  it('validates quick reply subject and minimum message length', () => {
    assert.equal(
      quickReplySchema.safeParse({
        subject: 'Re: Consulting',
        message: 'Thanks for reaching out, happy to connect next week.',
      }).success,
      true,
    );
    assert.equal(
      quickReplySchema.safeParse({ subject: 'Re', message: 'short' }).success,
      false,
    );
  });
});

describe('Dashboard Service Logic', () => {
  it('calculates period-over-period percentage deltas safely', () => {
    assert.equal(calculateDeltaPercent(120, 100), 20);
    assert.equal(calculateDeltaPercent(75, 100), -25);
    assert.equal(calculateDeltaPercent(10, 0), 100);
    assert.equal(calculateDeltaPercent(0, 0), 0);
  });

  it('flags missing about metrics, missing project video, and stale resume in content checklist', () => {
    const staleDate = new Date(Date.now() - 45 * 86_400_000);
    const checklist = buildContentChecklist({
      aboutHighlightsCount: 1,
      projectsCount: 4,
      projectsWithVideoCount: 0,
      draftArticlesCount: 2,
      resumeUpdatedAt: staleDate,
      resumeEnabled: true,
      hasTodoSocials: true,
      publishedProjectsCount: 4,
    });

    const byId = new Map(checklist.map((item) => [item.id, item]));
    assert.equal(byId.get('about-metrics')?.completed, false);
    assert.equal(byId.get('about-metrics')?.title, 'About missing metrics');
    assert.equal(byId.get('project-video')?.completed, false);
    assert.equal(byId.get('project-video')?.title, 'No project has a video');
    assert.equal(byId.get('resume-freshness')?.completed, false);
    assert.equal(byId.get('resume-freshness')?.title, 'Resume older than 30 days');
    assert.equal(byId.get('draft-articles')?.completed, false);
    assert.equal(byId.get('verify-socials')?.completed, false);
  });

  it('produces complete summary and 7d analytics payloads cleanly', async () => {
    const [summary, analytics] = await Promise.all([
      dashboardService.getSummary(),
      dashboardService.getAnalytics('7d'),
    ]);

    assert.ok(summary.kpis.pageViews7d >= 0);
    assert.ok(summary.kpis.pageViews30d >= summary.kpis.pageViews7d);
    assert.ok(summary.kpis.sectionPublishCounts.length >= 4);
    assert.ok(summary.queryCounts.all >= 0);
    assert.ok(summary.queryCounts.new >= 0);
    assert.equal(summary.aiUsageToday.length, 3);
    assert.ok(summary.contentChecklist.length >= 5);
    assert.ok(summary.learningToday.topics.length <= 5);

    assert.equal(analytics.range, '7d');
    assert.equal(analytics.visitsOverTime.length, 7);
    assert.equal(analytics.deviceBreakdown.length, 3);
  });
});
