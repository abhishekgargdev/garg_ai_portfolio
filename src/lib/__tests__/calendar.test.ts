import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  INTERNAL_ONLY_CALENDAR_TYPES,
  PUBLIC_SAFE_CALENDAR_TYPES,
} from '@/constants/calendar';
import {
  CALENDAR_SOURCE_ADAPTERS,
  overlapsDateRange,
  toDateKeyInTz,
  type CalendarSourceAdapter,
} from '@/lib/calendar/adapters';
import { buildCalendarCsv, buildIcsFeed } from '@/lib/calendar/ics';
import { sha256Hex } from '@/lib/crypto';
import { CalendarService } from '@/services/calendar.service';
import type {
  CalendarEventDto,
  CalendarStoredSettings,
  CustomCalendarEventRecord,
} from '@/types/calendar';

function makeEvent(overrides: Partial<CalendarEventDto> = {}): CalendarEventDto {
  return {
    id: overrides.id ?? 'custom:ev1',
    type: overrides.type ?? 'custom',
    title: overrides.title ?? 'Architecture Talk',
    subtitle: overrides.subtitle ?? 'System design notes',
    description: overrides.description ?? 'Deep dive into distributed systems.',
    date: overrides.date ?? '2026-08-15',
    endDate: overrides.endDate ?? null,
    allDay: overrides.allDay ?? true,
    timestamp: overrides.timestamp ?? null,
    status: overrides.status ?? 'published',
    colorKey: overrides.colorKey ?? 'teal',
    iconKey: overrides.iconKey ?? 'calendar',
    tags: overrides.tags ?? ['architecture', 'ai'],
    url: overrides.url ?? '/activity',
    externalUrl: overrides.externalUrl ?? null,
    sourceModel: overrides.sourceModel ?? 'CalendarEvent',
    sourceId: overrides.sourceId ?? 'ev1',
    isPublic: overrides.isPublic ?? true,
    editable: overrides.editable ?? true,
    needsAttention: overrides.needsAttention ?? false,
  };
}

function makeMemoryRedis() {
  const store = new Map<string, string>();
  return {
    get: async <T>(key: string): Promise<T | null> => {
      const val = store.get(key);
      if (val === undefined) return null;
      try {
        return JSON.parse(val) as T;
      } catch {
        return val as unknown as T;
      }
    },
    set: async (key: string, value: unknown): Promise<string> => {
      store.set(key, typeof value === 'string' ? value : JSON.stringify(value));
      return 'OK';
    },
    incr: async (key: string): Promise<number> => {
      const next = (Number(store.get(key) ?? '0') || 0) + 1;
      store.set(key, String(next));
      return next;
    },
  };
}

function createFakeSettings(overrides: Partial<CalendarStoredSettings> = {}): CalendarStoredSettings {
  return {
    publicEnabled: true,
    publicTypes: [...PUBLIC_SAFE_CALENDAR_TYPES],
    timezone: 'Asia/Kolkata',
    icalTokenHash: null,
    icalTokenPrefix: null,
    icalTokenRotatedAt: null,
    savedPresets: [],
    ...overrides,
  };
}

describe('Calendar timezone & date range utilities', () => {
  it('computes Asia/Kolkata UTC+05:30 midnight boundary accurately without shifting bare dates', () => {
    // 18:29 UTC = 23:59 IST on Aug 14
    assert.equal(toDateKeyInTz('2026-08-14T18:29:00Z', 'Asia/Kolkata'), '2026-08-14');
    // 18:31 UTC = 00:01 IST on Aug 15
    assert.equal(toDateKeyInTz('2026-08-14T18:31:00Z', 'Asia/Kolkata'), '2026-08-15');
    // Bare YYYY-MM-DD date keys must never shift across timezones
    assert.equal(toDateKeyInTz('2026-08-15', 'Asia/Kolkata'), '2026-08-15');
    assert.equal(toDateKeyInTz('2026-08-15', 'America/Los_Angeles'), '2026-08-15');
  });

  it('detects inclusive multi-day range overlaps accurately', () => {
    assert.equal(overlapsDateRange('2026-08-10', '2026-08-15', '2026-08-14', '2026-08-20'), true);
    assert.equal(overlapsDateRange('2026-08-01', '2026-08-09', '2026-08-10', '2026-08-20'), false);
    assert.equal(overlapsDateRange('2026-08-15', null, '2026-08-15', '2026-08-15'), true);
  });
});

describe('CalendarSourceAdapter registry & public safety', () => {
  it('registers all expected adapters and marks internal sources internalOnly', () => {
    const byType = new Map(CALENDAR_SOURCE_ADAPTERS.map((a) => [a.eventType, a]));
    assert.ok(byType.has('linkedin_post'));
    assert.ok(byType.has('project'));
    assert.ok(byType.has('article'));
    assert.ok(byType.has('achievement'));
    assert.ok(byType.has('certification'));
    assert.ok(byType.has('custom'));

    for (const internalType of INTERNAL_ONLY_CALENDAR_TYPES) {
      const adapter = byType.get(internalType);
      assert.ok(adapter, `Expected adapter for ${internalType}`);
      assert.equal(adapter.internalOnly, true, `${internalType} must be internalOnly`);
    }
  });

  it('NEVER leaks internal types, private custom events, or draft LinkedIn posts to public visibility', async () => {
    const settings = createFakeSettings();
    const fakeAdapters: CalendarSourceAdapter[] = [
      {
        id: 'fake-linkedin',
        eventType: 'linkedin_post',
        sourceModel: 'LinkedinPost',
        internalOnly: false,
        fetchEvents: async () => [
          makeEvent({
            id: 'li:posted',
            type: 'linkedin_post',
            title: 'Published Architecture Post',
            status: 'posted',
            isPublic: true,
            sourceModel: 'LinkedinPost',
            externalUrl: 'https://www.linkedin.com/feed/update/urn:li:share:1',
          }),
          makeEvent({
            id: 'li:draft',
            type: 'linkedin_post',
            title: 'Unpublished Draft Secret',
            status: 'auto_draft',
            isPublic: false,
            sourceModel: 'LinkedinPost',
          }),
          makeEvent({
            id: 'li:scheduled',
            type: 'linkedin_post',
            title: 'Future Scheduled Post',
            status: 'scheduled',
            isPublic: false,
            sourceModel: 'LinkedinPost',
          }),
        ],
      },
      {
        id: 'fake-custom',
        eventType: 'custom',
        sourceModel: 'CalendarEvent',
        internalOnly: false,
        fetchEvents: async () => [
          makeEvent({ id: 'c:pub', title: 'Public Keynote', isPublic: true }),
          makeEvent({ id: 'c:priv', title: 'Private Doctor Appointment', isPublic: false }),
        ],
      },
      {
        id: 'fake-query',
        eventType: 'query',
        sourceModel: 'Query',
        internalOnly: true,
        fetchEvents: async () => [
          makeEvent({
            id: 'q:1',
            type: 'query',
            title: 'Private Visitor Inquiry',
            isPublic: true, // even if misflagged, internalOnly must block it!
            sourceModel: 'Query',
          }),
        ],
      },
      {
        id: 'fake-chat',
        eventType: 'chat',
        sourceModel: 'ChatSession',
        internalOnly: true,
        fetchEvents: async () => [
          makeEvent({
            id: 'chat:1',
            type: 'chat',
            title: 'Visitor Chat Transcript',
            isPublic: true,
            sourceModel: 'ChatSession',
          }),
        ],
      },
      {
        id: 'fake-token',
        eventType: 'token',
        sourceModel: 'ConnectedAccount',
        internalOnly: true,
        fetchEvents: async () => [
          makeEvent({
            id: 'tok:1',
            type: 'token',
            title: 'OAuth Token Expiring',
            isPublic: false,
            sourceModel: 'ConnectedAccount',
          }),
        ],
      },
    ];

    const service = new CalendarService({
      adapters: fakeAdapters,
      redis: makeMemoryRedis() as never,
      calendarRepo: {
        getSettings: async () => settings,
      } as never,
      schedulerRepo: {
        getSettings: async () => ({ quietDates: [] }),
      } as never,
    });

    const pub = await service.getEvents({
      from: '2026-08-01',
      to: '2026-08-31',
      visibility: 'public',
      // Attempt to request internal types explicitly from public caller
      types: ['linkedin_post', 'custom', 'query', 'chat', 'token'],
    });

    const ids = pub.events.map((e) => e.id).sort();
    assert.deepEqual(ids, ['c:pub', 'li:posted']);
    assert.equal(pub.attentionStrip, undefined);
    assert.equal(pub.presets, undefined);

    // When admin disables public calendar, public query returns empty
    settings.publicEnabled = false;
    const disabledService = new CalendarService({
      adapters: fakeAdapters,
      redis: makeMemoryRedis() as never,
      calendarRepo: {
        getSettings: async () => settings,
      } as never,
      schedulerRepo: {
        getSettings: async () => ({ quietDates: [] }),
      } as never,
    });
    const hidden = await disabledService.getEvents({
      from: '2026-08-01',
      to: '2026-08-31',
      visibility: 'public',
    });
    assert.equal(hidden.publicEnabled, false);
    assert.equal(hidden.events.length, 0);
  });
});

describe('Calendar filtering, search, and attention combinations', () => {
  it('filters by types, statuses, tags, visibilityFilter, onlyAttention, and search q', async () => {
    const dataset: CalendarEventDto[] = [
      makeEvent({
        id: '1',
        type: 'linkedin_post',
        title: 'Scaling RAG pipelines in production',
        status: 'blocked',
        isPublic: false,
        needsAttention: true,
        tags: ['rag', 'llm'],
        sourceModel: 'LinkedinPost',
      }),
      makeEvent({
        id: '2',
        type: 'project',
        title: 'Distributed Cache Architecture',
        status: 'published',
        isPublic: true,
        needsAttention: false,
        tags: ['redis', 'systems'],
        sourceModel: 'Project',
      }),
      makeEvent({
        id: '3',
        type: 'cron',
        title: 'Daily LinkedIn Cron Failed',
        status: 'failed',
        isPublic: false,
        needsAttention: true,
        tags: ['cron'],
        sourceModel: 'CronRun',
      }),
    ];

    const service = new CalendarService({
      adapters: [
        {
          id: 'mock-all',
          eventType: 'custom',
          sourceModel: 'Mock',
          internalOnly: false,
          fetchEvents: async () => dataset,
        },
      ],
      redis: makeMemoryRedis() as never,
      calendarRepo: {
        getSettings: async () => createFakeSettings(),
      } as never,
      schedulerRepo: {
        getSettings: async () => ({ quietDates: ['2026-08-20'] }),
      } as never,
    });

    const attentionOnly = await service.getEvents({
      from: '2026-08-01',
      to: '2026-08-31',
      visibility: 'admin',
      onlyAttention: true,
    });
    assert.deepEqual(
      attentionOnly.events.map((e) => e.id).sort(),
      ['1', '3'],
    );

    const searchAndTag = await service.getEvents({
      from: '2026-08-01',
      to: '2026-08-31',
      visibility: 'admin',
      tags: ['redis'],
      q: 'cache',
      visibilityFilter: 'public',
    });
    assert.deepEqual(
      searchAndTag.events.map((e) => e.id),
      ['2'],
    );
  });
});

describe('Calendar drag-and-drop reschedule rules', () => {
  it('validates LinkedIn post reschedules against scheduler rules (caps & quiet dates)', async () => {
    const calls: Array<{ id: string; date: string }> = [];
    const quietDates = new Set(['2026-08-25']);

    const service = new CalendarService({
      redis: makeMemoryRedis() as never,
      calendarRepo: {
        getSettings: async () => createFakeSettings(),
      } as never,
      linkedinRepo: {
        findPostById: async (id: string) => ({
          id,
          title: 'Scheduled Post',
          status: 'scheduled',
          scheduledDate: '2026-08-18',
          preferredTime: '09:30',
          autopilot: true,
          approved: true,
          postType: 'insight',
          hook: 'Hook',
          body: 'Body text here',
          hashtags: ['#AI'],
          linkedinUrl: null,
        }),
      } as never,
      schedulerService: {
        reschedulePost: async (id: string, input: { scheduledDate: string }) => {
          if (quietDates.has(input.scheduledDate)) {
            throw new Error('Target date is marked as a quiet date.');
          }
          calls.push({ id, date: input.scheduledDate });
          return {
            post: {
              id,
              title: 'Scheduled Post',
              status: 'scheduled',
              scheduledDate: input.scheduledDate,
              preferredTime: '09:30',
              autopilot: true,
              approved: true,
              postType: 'insight',
              hook: 'Hook',
              body: 'Body text here',
              hashtags: ['#AI'],
              linkedinUrl: null,
              createdAt: '2026-08-01T00:00:00Z',
              updatedAt: '2026-08-01T00:00:00Z',
            },
            warnings: [],
          };
        },
      } as never,
      auditRepo: { record: async () => undefined } as never,
    });

    const actor = { email: 'admin@example.com', ipHash: 'h', userAgent: 'test' };

    // Quiet date must fail
    await assert.rejects(
      () =>
        service.rescheduleEvent(
          { sourceModel: 'LinkedinPost', sourceId: 'p1', targetDate: '2026-08-25' },
          actor,
        ),
      /quiet date/i,
    );

    // Valid date succeeds
    const result = await service.rescheduleEvent(
      { sourceModel: 'LinkedinPost', sourceId: 'p1', targetDate: '2026-08-22' },
      actor,
    );
    assert.equal(result.previousDate, '2026-08-18');
    assert.equal(result.targetDate, '2026-08-22');
    assert.equal(calls.length, 1);
    assert.equal(calls[0]?.date, '2026-08-22');
  });

  it('preserves multi-day span when rescheduling a custom CalendarEvent', async () => {
    let savedPatch: Record<string, unknown> | null = null;
    const existing: CustomCalendarEventRecord = {
      id: 'ce1',
      title: 'Hackathon Sprint',
      description: '3-day AI hackathon',
      date: '2026-08-10',
      endDate: '2026-08-12', // 2-day span
      allDay: true,
      type: 'custom',
      tags: ['hackathon'],
      link: '',
      isPublic: true,
      color: 'teal',
      createdAt: '2026-08-01T00:00:00Z',
      updatedAt: '2026-08-01T00:00:00Z',
    };

    const service = new CalendarService({
      redis: makeMemoryRedis() as never,
      calendarRepo: {
        getSettings: async () => createFakeSettings(),
        findEventById: async () => existing,
        updateEvent: async (_id: string, patch: Record<string, unknown>) => {
          savedPatch = patch;
          return { ...existing, ...patch } as CustomCalendarEventRecord;
        },
      } as never,
      auditRepo: { record: async () => undefined } as never,
    });

    const res = await service.rescheduleEvent(
      { sourceModel: 'CalendarEvent', sourceId: 'ce1', targetDate: '2026-08-20' },
      { email: 'admin@example.com', ipHash: 'h', userAgent: 'test' },
    );

    assert.equal(res.targetDate, '2026-08-20');
    assert.equal(res.event.endDate, '2026-08-22');
    assert.equal((savedPatch as { endDate?: string } | null)?.endDate, '2026-08-22');
  });
});

describe('RFC 5545 iCal feed, token auth, and formula-safe CSV export', () => {
  it('generates valid RFC 5545 iCal with CRLF, escaped characters, and exclusive DTEND', () => {
    const ics = buildIcsFeed(
      [
        makeEvent({
          id: 'ev,special;1',
          title: 'Ship v2, Q3; Launch',
          subtitle: 'Line 1\nLine 2',
          date: '2026-08-15',
          endDate: '2026-08-17',
          tags: ['release', 'ai'],
        }),
      ],
      {
        timezone: 'Asia/Kolkata',
        siteUrl: 'https://abhishekgarg.dev',
        now: new Date('2026-08-01T12:00:00Z'),
      },
    );

    assert.ok(ics.includes('BEGIN:VCALENDAR\r\n'));
    assert.ok(ics.includes('VERSION:2.0\r\n'));
    assert.ok(ics.includes('END:VCALENDAR\r\n'));
    assert.ok(ics.includes('DTSTART;VALUE=DATE:20260815\r\n'));
    // RFC 5545 all-day DTEND is exclusive (+1 day after inclusive 2026-08-17 -> 20260818)
    assert.ok(ics.includes('DTEND;VALUE=DATE:20260818\r\n'));
    assert.ok(ics.includes('SUMMARY:[Event] Ship v2\\, Q3\\; Launch\r\n'));
    assert.ok(ics.includes('Line 1\\nLine 2'));
  });

  it('verifies private iCal token using constant-time SHA-256 hash comparison', async () => {
    const rawToken = 'cal_valid_secret_token_for_testing_123456';
    const hashed = sha256Hex(rawToken);
    const stored = createFakeSettings({
      icalTokenHash: hashed,
      icalTokenPrefix: rawToken.slice(0, 8),
    });
    const service = new CalendarService({
      adapters: [],
      redis: makeMemoryRedis() as never,
      calendarRepo: {
        getSettings: async () => stored,
        getStoredSettings: async () => stored,
      } as never,
      schedulerRepo: {
        getSettings: async () => ({ quietDates: [] }),
      } as never,
    });

    await assert.rejects(() => service.getIcsFeedByToken(''), /invalid|missing|token/i);
    await assert.rejects(() => service.getIcsFeedByToken('wrong_token_000000000000'), /invalid|token/i);

    const validFeed = await service.getIcsFeedByToken(rawToken);
    assert.ok(validFeed.startsWith('BEGIN:VCALENDAR\r\n'));
  });

  it('neutralizes spreadsheet formula injection in CSV export', () => {
    const csv = buildCalendarCsv([
      makeEvent({
        title: '=CMD("calc")',
        subtitle: '+SUM(A1:A5)',
        tags: ['@HYPERLINK("http://evil.example")'],
      }),
    ]);

    assert.ok(csv.includes('"\'=CMD(""calc"")"'));
    assert.ok(csv.includes('"\'+SUM(A1:A5)"'));
    assert.ok(csv.includes('"\'@HYPERLINK(""http://evil.example"")"'));
  });
});
