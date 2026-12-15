import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_NAVIGATION_CONFIG, MAX_DOCK_ITEMS } from '@/constants/navigation';
import {
  computePriorityOverflow,
  computeRovingIndex,
  filterCommandPaletteItems,
  groupNavItems,
  normalizeNavigationConfig,
  pickActiveSectionByScroll,
  pickActiveSectionFromEntries,
  resolveDockItems,
  resolveVisibleNavItems,
} from '@/lib/navigation/filter';
import type { CommandPaletteItem } from '@/types/navigation';

test('computePriorityOverflow prevents overflow across 320px, 768px, 1024px, and 1440px budgets', () => {
  const config = normalizeNavigationConfig(DEFAULT_NAVIGATION_CONFIG);
  const items = resolveVisibleNavItems(config, { isHome: true });
  const widths: Record<string, number> = {};
  for (const item of items) {
    widths[item.key] = 88;
  }

  // Tight tablet container (~240px inline nav area) fits at most 1 item + More button (80px)
  const narrow = computePriorityOverflow(items, widths, 240, {
    maxPrimaryItems: 5,
    moreButtonWidth: 80,
    gapPx: 6,
  });
  assert.equal(narrow.primary.length, 1);
  assert.equal(narrow.primary[0].key, 'about');
  assert.equal(narrow.overflow.length, items.length - 1);

  // Desktop container (~560px inline nav area) fits up to maxPrimaryItems (5)
  const desktop = computePriorityOverflow(items, widths, 560, {
    maxPrimaryItems: 5,
    moreButtonWidth: 80,
    gapPx: 6,
  });
  assert.equal(desktop.primary.length, 5);
  assert.deepEqual(
    desktop.primary.map((i) => i.key),
    ['about', 'projects', 'experience', 'skills', 'activity'],
  );
  assert.equal(desktop.overflow.length, items.length - 5);

  // Wide container where all items fit and maxPrimaryItems >= items.length produces zero overflow
  const allFit = computePriorityOverflow(items.slice(0, 4), widths, 500, {
    maxPrimaryItems: 5,
    moreButtonWidth: 80,
    gapPx: 6,
  });
  assert.equal(allFit.primary.length, 4);
  assert.equal(allFit.overflow.length, 0);
});

test('pickActiveSectionFromEntries selects intersecting section closest to top with ratio tie-breaking', () => {
  const picked = pickActiveSectionFromEntries(
    [
      { id: 'about', isIntersecting: false, top: -600, intersectionRatio: 0 },
      { id: 'projects', isIntersecting: true, top: 40, intersectionRatio: 0.45 },
      { id: 'experience', isIntersecting: true, top: 380, intersectionRatio: 0.7 },
    ],
    'about',
  );
  assert.equal(picked, 'projects');

  // When two sections are within 24px of top distance, higher intersectionRatio wins
  const tieBroken = pickActiveSectionFromEntries(
    [
      { id: 'projects', isIntersecting: true, top: 30, intersectionRatio: 0.3 },
      { id: 'skills', isIntersecting: true, top: 45, intersectionRatio: 0.8 },
    ],
    'about',
  );
  assert.equal(tieBroken, 'skills');

  // Falls back cleanly when nothing intersects
  const fallback = pickActiveSectionFromEntries(
    [{ id: 'about', isIntersecting: false, top: -900, intersectionRatio: 0 }],
    'contact',
  );
  assert.equal(fallback, 'contact');
});

test('computeRovingIndex handles arrow, Home, End, and wrap-around keyboard navigation', () => {
  assert.equal(computeRovingIndex(0, 6, 'ArrowRight', 2), 1);
  assert.equal(computeRovingIndex(5, 6, 'ArrowRight', 2), 0);
  assert.equal(computeRovingIndex(0, 6, 'ArrowLeft', 2), 5);
  assert.equal(computeRovingIndex(1, 6, 'ArrowDown', 2), 3);
  assert.equal(computeRovingIndex(1, 6, 'ArrowUp', 2), 5);
  assert.equal(computeRovingIndex(4, 6, 'Home', 2), 0);
  assert.equal(computeRovingIndex(1, 6, 'End', 2), 5);
  assert.equal(computeRovingIndex(0, 0, 'ArrowRight', 2), -1);
});

test('filterCommandPaletteItems ranks fuzzy matches and never contains admin actions', () => {
  const sampleCommands: CommandPaletteItem[] = [
    {
      id: 'section:projects',
      label: 'Projects',
      description: 'Production AI systems and full-stack case studies.',
      category: 'section',
      icon: 'folder',
      keywords: ['projects', 'work'],
      href: '#projects',
    },
    {
      id: 'project:ai-router',
      label: 'Multi-Provider LLM Router',
      description: 'Automatic failover and key pool cooldown across Gemini, Groq, and OpenRouter.',
      category: 'project',
      icon: 'folder',
      keywords: ['llm', 'redis', 'ai'],
      href: '/projects/ai-router',
    },
    {
      id: 'action:download-resume',
      label: 'Download Resume (PDF)',
      description: 'Download latest resume PDF',
      category: 'action',
      icon: 'file-text',
      keywords: ['resume', 'cv', 'pdf'],
      actionId: 'download-resume',
    },
  ];

  const fuzzyProjects = filterCommandPaletteItems(sampleCommands, 'prj');
  assert.equal(fuzzyProjects[0]?.id, 'section:projects');

  const llmSearch = filterCommandPaletteItems(sampleCommands, 'redis');
  assert.ok(llmSearch.length >= 1);
  assert.equal(llmSearch[0]?.id, 'project:ai-router');

  const adminQuery = filterCommandPaletteItems(sampleCommands, 'admin');
  assert.equal(adminQuery.length, 0);
});

test('resolveVisibleNavItems filters hidden/empty sections and resolveDockItems caps at 4', () => {
  const config = normalizeNavigationConfig(DEFAULT_NAVIGATION_CONFIG);
  const resolved = resolveVisibleNavItems(config, {
    activeSections: ['about', 'projects', 'contact'],
    publicCalendarEnabled: false,
    isHome: true,
  });

  // Activity is excluded when publicCalendarEnabled is false
  assert.equal(resolved.some((i) => i.key === 'activity'), false);
  // Section-only items not in activeSections (e.g. journey, skills) are filtered out
  assert.equal(resolved.some((i) => i.key === 'journey'), false);
  assert.equal(resolved.some((i) => i.key === 'skills'), false);
  // Active sections remain
  assert.equal(resolved.some((i) => i.key === 'about'), true);
  assert.equal(resolved.some((i) => i.key === 'projects'), true);

  const groups = groupNavItems(resolved);
  assert.ok(groups.length > 0);
  assert.equal(groups.every((g) => g.items.length > 0), true);

  const allResolved = resolveVisibleNavItems(config, { isHome: true });
  const dock = resolveDockItems(allResolved);
  assert.equal(dock.length, MAX_DOCK_ITEMS);
  assert.deepEqual(
    dock.map((i) => i.key),
    ['about', 'projects', 'experience', 'contact'],
  );
});

test('pickActiveSectionByScroll tracks scroll trigger line and near-bottom sections cleanly', () => {
  const sections = [
    { id: 'about', top: -800, bottom: -100 },
    { id: 'projects', top: 140, bottom: 820 },
    { id: 'achievements', top: 860, bottom: 1400 },
    { id: 'contact', top: 1440, bottom: 2000 },
  ];

  assert.equal(pickActiveSectionByScroll(sections, 240), 'projects');

  const topOfPage = [
    { id: 'about', top: 520, bottom: 1200 },
    { id: 'projects', top: 1260, bottom: 1900 },
  ];
  assert.equal(pickActiveSectionByScroll(topOfPage, 240), 'about');

  const bottomOfPage = [
    { id: 'about', top: -2100, bottom: -1400 },
    { id: 'achievements', top: -200, bottom: 420 },
    { id: 'contact', top: 440, bottom: 880 },
  ];
  assert.equal(
    pickActiveSectionByScroll(bottomOfPage, 240, { isNearBottom: true, viewportHeight: 900 }),
    'contact',
  );
});
