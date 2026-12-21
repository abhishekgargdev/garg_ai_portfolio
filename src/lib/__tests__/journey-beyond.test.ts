import assert from 'node:assert/strict';
import sampleBeyondRaw from '@/data/samples/beyond.json';
import sampleJourneyRaw from '@/data/samples/journey.json';
import {
  filterBeyondItems,
  getBeyondCategoryCounts,
  getNextGalleryIndexFromSwipe,
  isSafeHttpUrl,
  sortJourneyItems,
  wrapGalleryIndex,
} from '@/lib/journey-beyond';
import { beyondItemSchema } from '@/lib/validators/beyond';
import { journeyItemSchema } from '@/lib/validators/journey';
import { BeyondItemModel } from '@/models/beyond.model';
import { JourneyItemModel } from '@/models/journey.model';
import { syncDomainUpsert } from '@/repositories/section-domain-sync';
import type { BeyondItemData } from '@/types/beyond';
import type { JourneyItemData } from '@/types/journey';

let passed = 0;

function test(name: string, fn: () => void) {
  fn();
  passed += 1;
}

test('sample journey.json validates cleanly with >= 5 items', () => {
  assert.ok(Array.isArray(sampleJourneyRaw));
  assert.ok(sampleJourneyRaw.length >= 5, 'Expected at least 5 journey sample items');
  for (const raw of sampleJourneyRaw) {
    const parsed = journeyItemSchema.safeParse(raw);
    assert.equal(parsed.success, true, `Invalid journey sample item: ${JSON.stringify(raw)}`);
  }
});

test('sample beyond.json validates cleanly with >= 5 items', () => {
  assert.ok(Array.isArray(sampleBeyondRaw));
  assert.ok(sampleBeyondRaw.length >= 5, 'Expected at least 5 beyond sample items');
  for (const raw of sampleBeyondRaw) {
    const parsed = beyondItemSchema.safeParse(raw);
    assert.equal(parsed.success, true, `Invalid beyond sample item: ${JSON.stringify(raw)}`);
  }
});

test('sortJourneyItems orders by explicit order ascending without mutating input', () => {
  const input: JourneyItemData[] = [
    {
      id: 'b',
      period: '2024',
      title: 'Second',
      story: 'Second milestone story text here.',
      milestoneType: 'job',
      image: null,
      tags: [],
      order: 20,
    },
    {
      id: 'a',
      period: '2022',
      title: 'First',
      story: 'First milestone story text here.',
      milestoneType: 'learning',
      image: null,
      tags: [],
      order: 5,
    },
  ];
  const sorted = sortJourneyItems(input);
  assert.deepEqual(
    sorted.map((x) => x.id),
    ['a', 'b'],
  );
  assert.equal(input[0]?.id, 'b');
});

test('filterBeyondItems filters by category and places featured items first', () => {
  const items: BeyondItemData[] = (sampleBeyondRaw as unknown[]).map((raw) =>
    beyondItemSchema.parse(raw),
  );
  const all = filterBeyondItems(items, 'all');
  assert.equal(all[0]?.featured, true);
  assert.equal(all[1]?.featured, true);

  const travelOnly = filterBeyondItems(items, 'travel');
  assert.equal(travelOnly.length, 1);
  assert.equal(travelOnly[0]?.category, 'travel');
});

test('getBeyondCategoryCounts omits empty categories and sums accurately', () => {
  const items: BeyondItemData[] = (sampleBeyondRaw as unknown[]).map((raw) =>
    beyondItemSchema.parse(raw),
  );
  const counts = getBeyondCategoryCounts(items);
  assert.ok(counts.every((entry) => entry.count > 0));
  const total = counts.reduce((sum, entry) => sum + entry.count, 0);
  assert.equal(total, items.length);
});

test('wrapGalleryIndex wraps cleanly in both directions', () => {
  assert.equal(wrapGalleryIndex(0, -1, 3), 2);
  assert.equal(wrapGalleryIndex(2, 1, 3), 0);
  assert.equal(wrapGalleryIndex(1, 1, 3), 2);
  assert.equal(wrapGalleryIndex(0, 1, 0), 0);
});

test('getNextGalleryIndexFromSwipe respects offset and velocity thresholds', () => {
  assert.equal(getNextGalleryIndexFromSwipe(0, 3, -80, 0), 1);
  assert.equal(getNextGalleryIndexFromSwipe(0, 3, 80, 0), 2);
  assert.equal(getNextGalleryIndexFromSwipe(1, 3, -10, -500), 2);
  assert.equal(getNextGalleryIndexFromSwipe(1, 3, 12, 20), 1);
  assert.equal(getNextGalleryIndexFromSwipe(0, 1, -120, -600), 0);
});

test('isSafeHttpUrl allows http/https and rejects javascript/data URIs', () => {
  assert.equal(isSafeHttpUrl('https://github.com/abhishekgarg'), true);
  assert.equal(isSafeHttpUrl('http://example.com/blog'), true);
  assert.equal(isSafeHttpUrl('javascript:alert(1)'), false);
  assert.equal(isSafeHttpUrl('data:text/html,<script>alert(1)</script>'), false);
  assert.equal(isSafeHttpUrl(''), false);
});

async function runSyncTests(): Promise<void> {
  const updatedPayloads: Array<{ filter: unknown; update: unknown }> = [];
  const origBeyondFindById = BeyondItemModel.findById;
  const origBeyondFindOne = BeyondItemModel.findOne;
  const origBeyondUpdateOne = BeyondItemModel.updateOne;
  const origJourneyFindById = JourneyItemModel.findById;
  const origJourneyFindOne = JourneyItemModel.findOne;
  const origJourneyUpdateOne = JourneyItemModel.updateOne;

  try {
    (BeyondItemModel as unknown as Record<string, unknown>).findById = () => ({
      select: () => ({ lean: async () => null }),
    });
    (BeyondItemModel as unknown as Record<string, unknown>).findOne = () => ({
      select: () => ({ lean: async () => ({ _id: 'domain-beyond-id' }) }),
    });
    (BeyondItemModel as unknown as Record<string, unknown>).updateOne = async (
      filter: unknown,
      update: unknown,
    ) => {
      updatedPayloads.push({ filter, update });
      return { modifiedCount: 1 };
    };

    (JourneyItemModel as unknown as Record<string, unknown>).findById = () => ({
      select: () => ({ lean: async () => null }),
    });
    (JourneyItemModel as unknown as Record<string, unknown>).findOne = () => ({
      select: () => ({ lean: async () => ({ _id: 'domain-journey-id' }) }),
    });
    (JourneyItemModel as unknown as Record<string, unknown>).updateOne = async (
      filter: unknown,
      update: unknown,
    ) => {
      updatedPayloads.push({ filter, update });
      return { modifiedCount: 1 };
    };

    await syncDomainUpsert(
      'beyond',
      {
        _id: '507f1f77bcf86cd799439011',
        sectionKey: 'beyond',
        status: 'published',
        visible: true,
        order: 5,
        version: 2,
        versions: [],
        createdAt: '2026-12-01T00:00:00.000Z',
        updatedAt: '2026-12-21T00:00:00.000Z',
        category: 'hobby',
        title: 'AI Prototyping, Side Builds & Desk Craft',
        description: 'Building open-source NestJS/FastAPI boilerplates.',
        images: [
          {
            url: 'https://res.cloudinary.com/demo/image/upload/v1/desk.png',
            publicId: 'portfolio/beyond/desk',
            alt: 'Desk setup',
            caption: 'Warm desk lighting',
            aspectRatio: 'wide',
          },
        ],
        link: '',
        featured: false,
      },
      { title: 'AI Prototyping, Side Builds & Desk Craft' },
    );

    await syncDomainUpsert(
      'journey',
      {
        _id: '507f1f77bcf86cd799439012',
        sectionKey: 'journey',
        status: 'published',
        visible: true,
        order: 4,
        version: 2,
        versions: [],
        createdAt: '2026-12-01T00:00:00.000Z',
        updatedAt: '2026-12-21T00:00:00.000Z',
        period: 'Jan 2022 – Dec 2025',
        title: '5-Level Progression at Talentelgia Technologies',
        story: 'Progressed from Intern to Senior SE L1.',
        milestoneType: 'promotion',
        image: {
          url: 'https://res.cloudinary.com/demo/image/upload/v1/journey.png',
          publicId: 'portfolio/journey/img1',
          alt: 'Workspace',
          caption: 'Engineering milestone',
        },
        tags: ['Next.js'],
      },
      { title: '5-Level Progression at Talentelgia Technologies', period: 'Jan 2022 – Dec 2025' },
    );

    assert.equal(updatedPayloads.length, 2);
    const beyondUpdate = updatedPayloads[0].update as { $set: Record<string, unknown> };
    const journeyUpdate = updatedPayloads[1].update as { $set: Record<string, unknown> };
    assert.equal(
      (beyondUpdate.$set.images as Array<{ url: string }>)[0].url,
      'https://res.cloudinary.com/demo/image/upload/v1/desk.png',
    );
    assert.equal(
      (journeyUpdate.$set.image as { url: string }).url,
      'https://res.cloudinary.com/demo/image/upload/v1/journey.png',
    );
    passed += 1;
  } finally {
    BeyondItemModel.findById = origBeyondFindById;
    BeyondItemModel.findOne = origBeyondFindOne;
    BeyondItemModel.updateOne = origBeyondUpdateOne;
    JourneyItemModel.findById = origJourneyFindById;
    JourneyItemModel.findOne = origJourneyFindOne;
    JourneyItemModel.updateOne = origJourneyUpdateOne;
  }
}

runSyncTests()
  .then(() => {
    process.stdout.write(`journey-beyond tests passed: ${passed}/9\n`);
  })
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
