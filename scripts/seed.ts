import fsSync from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import mongoose, { type Model } from 'mongoose';

const ENV_FILE_PATH = path.resolve(process.cwd(), '.env');
if (!process.env.MONGODB_URI && fsSync.existsSync(ENV_FILE_PATH)) {
  process.loadEnvFile?.(ENV_FILE_PATH);
}

import { connectDB } from '../src/lib/db';
import { normalizeNavigationConfig } from '../src/lib/navigation/filter';
import { schedulerSettingsSchema } from '../src/lib/validators/linkedin';
import {
  AboutModel,
  AchievementItemModel,
  ArticleModel,
  BeyondItemModel,
  CareerClockModel,
  CertificationItemModel,
  ChatbotSettingsModel,
  ContentPlanRuleModel,
  EducationItemModel,
  ExperienceItemModel,
  JourneyItemModel,
  LearningProfileModel,
  ProfileModel,
  ProjectModel,
  ReplyTemplateModel,
  SchedulerSettingsModel,
  SectionItemModel,
  SettingsModel,
  SkillCategoryModel,
  TargetModel,
  TestimonialItemModel,
} from '../src/models';
import { CalendarEventModel } from '../src/models/calendar-event.model';
import { CelebrationDayModel } from '../src/models/celebration-day.model';
import { celebrationRepository } from '../src/repositories/celebration.repository';
import { getSectionConfig } from '../src/sections/registry';
import type { NavigationConfig } from '../src/types/navigation';

const SAMPLES_DIR = path.resolve(process.cwd(), 'src', 'data', 'samples');

/**
 * Maps sample JSON files to their registered CMS section key in `SectionItemModel`.
 */
const SECTION_FILE_MAP: Record<string, string> = {
  'achievements.json': 'achievements',
  'articles.json': 'articles',
  'beyond.json': 'beyond',
  'blueprints.json': 'blueprints',
  'certifications.json': 'certifications',
  'chatbot-knowledge.sample.json': 'chatbot-knowledge',
  'education.json': 'education',
  'experience.json': 'experience',
  'journey.json': 'journey',
  'profile-workspace.sample.json': 'profile',
  'projects.json': 'projects',
  'skills.json': 'skills',
  'testimonials.json': 'testimonials',
};

/**
 * Preview-only, alternate, or empty sample fixtures intentionally excluded from DB seeding.
 */
const NON_DB_SAMPLE_FILES: Record<string, string> = {
  'articles.sample.json': 'alternate fallback subset (covered by articles.json)',
  'audit-logs.sample.json': 'preview-only sample audit logs',
  'connections.sample.json': 'empty placeholder (no sample OAuth secrets shipped)',
  'dashboard-notifications.sample.json': 'preview-only sample notifications',
  'dashboard-widgets.sample.json': 'preview-only dashboard widget bundle',
  'linkedin-ideas.sample.json': 'preview-only LinkedIn content ideas',
  'linkedin-posts.sample.json': 'preview-only sample LinkedIn posts',
  'mailboxes.sample.json': 'preview-only sample mailbox cleanup rules',
  'news-engine.sample.json': 'preview-only news feed items',
  'queries.sample.json': 'preview-only sample contact inquiries',
  'resume.sample.json': 'preview-only metadata summary (requires full ResumeVersion snapshot)',
  'system.sample.json': 'reference metadata (defaults applied via SettingsModel)',
};

interface CollectionSeedSpec {
  label: string;
  file: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  model: Model<any>;
  portfolioFields?: boolean;
  uniqueField?: string;
  transform?: (record: Record<string, unknown>) => Record<string, unknown>;
}

const PORTFOLIO_COLLECTION_SEEDS: CollectionSeedSpec[] = [
  { label: 'achievements', file: 'achievements.json', model: AchievementItemModel, portfolioFields: true },
  {
    label: 'articles',
    file: 'articles.json',
    model: ArticleModel,
    portfolioFields: true,
    uniqueField: 'slug',
    transform: (record) => ({
      ...record,
      content: typeof record.content === 'string' ? record.content : '',
      publishedAt: record.publishedAt ? new Date(String(record.publishedAt)) : null,
    }),
  },
  { label: 'beyond', file: 'beyond.json', model: BeyondItemModel, portfolioFields: true },
  { label: 'certifications', file: 'certifications.json', model: CertificationItemModel, portfolioFields: true },
  { label: 'education', file: 'education.json', model: EducationItemModel, portfolioFields: true },
  { label: 'experience', file: 'experience.json', model: ExperienceItemModel, portfolioFields: true },
  { label: 'journey', file: 'journey.json', model: JourneyItemModel, portfolioFields: true },
  { label: 'projects', file: 'projects.json', model: ProjectModel, portfolioFields: true, uniqueField: 'slug' },
  { label: 'skills', file: 'skills.json', model: SkillCategoryModel, portfolioFields: true, uniqueField: 'name' },
  { label: 'testimonials', file: 'testimonials.json', model: TestimonialItemModel, portfolioFields: true },
  { label: 'calendar_events', file: 'calendar-events.sample.json', model: CalendarEventModel },
  { label: 'content_plan_rules', file: 'content-plan-rules.sample.json', model: ContentPlanRuleModel, uniqueField: 'name' },
  { label: 'targets', file: 'targets.sample.json', model: TargetModel, uniqueField: 'company' },
  { label: 'reply_templates', file: 'reply-templates.sample.json', model: ReplyTemplateModel, uniqueField: 'name' },
];

async function readSampleJson<T = unknown>(file: string): Promise<T> {
  const fullPath = path.join(SAMPLES_DIR, file);
  const raw = await fs.readFile(fullPath, 'utf8');
  return JSON.parse(raw) as T;
}

function stripClientMeta(
  record: Record<string, unknown>,
  portfolioFields = false,
): Record<string, unknown> {
  const cleaned = { ...record };
  delete cleaned.id;
  delete cleaned._id;
  delete cleaned.createdAt;
  delete cleaned.updatedAt;

  if (portfolioFields) {
    cleaned.status = cleaned.status === 'draft' ? 'draft' : 'published';
    cleaned.visible = typeof cleaned.visible === 'boolean' ? cleaned.visible : true;
  }
  return cleaned;
}

async function seedSectionItems(file: string, sectionKey: string): Promise<void> {
  const config = getSectionConfig(sectionKey);
  if (!config) {
    process.stdout.write(`Skipping "${file}" — section "${sectionKey}" is not registered.\n`);
    return;
  }

  const raw = await readSampleJson<unknown>(file);
  const items = Array.isArray(raw)
    ? raw
    : raw && typeof raw === 'object'
      ? [raw]
      : null;

  if (!items) {
    process.stderr.write(`Skipping "${file}" — JSON value must be an array or object.\n`);
    return;
  }

  const existingCount = await SectionItemModel.countDocuments({ sectionKey });
  if (existingCount > 0) {
    process.stdout.write(
      `Section "${sectionKey}" already has ${existingCount} item(s). Skipping duplicate seed.\n`,
    );
    return;
  }

  let inserted = 0;
  for (let idx = 0; idx < items.length; idx += 1) {
    const record = items[idx] as Record<string, unknown>;
    const { status, visible, order, ...payloadCandidate } = record;
    const parsed = config.zodSchema.safeParse(payloadCandidate);

    if (!parsed.success) {
      process.stderr.write(
        `Validation error in ${file} row ${idx + 1}: ${parsed.error.issues
          .map((i) => `${i.path.join('.')}: ${i.message}`)
          .join(', ')}\n`,
      );
      continue;
    }

    await SectionItemModel.create({
      sectionKey,
      payload: parsed.data as Record<string, unknown>,
      status: status === 'draft' ? 'draft' : 'published',
      visible: typeof visible === 'boolean' ? visible : true,
      order: typeof order === 'number' ? order : idx,
      version: 1,
      versions: [],
    });
    inserted += 1;
  }

  process.stdout.write(`Seeded ${inserted} item(s) into section "${sectionKey}".\n`);
}

async function seedSingletonModel(
  label: string,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  model: Model<any>,
  singletonKey: string,
  payload: Record<string, unknown>,
): Promise<void> {
  const exists = await model.exists({ singletonKey });
  if (exists) {
    process.stdout.write(`Singleton "${label}" already exists. Skipping duplicate seed.\n`);
    return;
  }

  await model.create({
    ...payload,
    singletonKey,
  });
  process.stdout.write(`Seeded singleton "${label}".\n`);
}

async function seedCollection(spec: CollectionSeedSpec): Promise<void> {
  const raw = await readSampleJson<unknown>(spec.file);
  if (!Array.isArray(raw)) {
    process.stderr.write(`Skipping collection "${spec.label}" (${spec.file}) — expected JSON array.\n`);
    return;
  }

  const existingCount = await spec.model.countDocuments();
  if (existingCount > 0) {
    process.stdout.write(
      `Collection "${spec.label}" already has ${existingCount} item(s). Skipping duplicate seed.\n`,
    );
    return;
  }

  const seenKeys = new Set<string>();
  let inserted = 0;

  for (let idx = 0; idx < raw.length; idx += 1) {
    const rawItem = raw[idx];
    if (!rawItem || typeof rawItem !== 'object') continue;

    let doc = stripClientMeta(rawItem as Record<string, unknown>, spec.portfolioFields);
    if (spec.portfolioFields && typeof doc.order !== 'number') {
      doc.order = idx;
    }
    if (spec.transform) {
      doc = spec.transform(doc);
    }

    if (spec.uniqueField) {
      const keyVal = String(doc[spec.uniqueField] ?? '').trim().toLowerCase();
      if (keyVal) {
        if (seenKeys.has(keyVal)) continue;
        seenKeys.add(keyVal);
      }
    }

    await spec.model.create(doc);
    inserted += 1;
  }

  process.stdout.write(`Seeded ${inserted} item(s) into collection "${spec.label}".\n`);
}

async function seedDedicatedSingletons(): Promise<void> {
  const [
    profileRaw,
    aboutRaw,
    careerClockRaw,
    settingsRaw,
    navigationRaw,
    chatbotSettingsRaw,
    schedulerSettingsRaw,
    learningRaw,
  ] = await Promise.all([
    readSampleJson<Record<string, unknown>>('profile.json'),
    readSampleJson<Record<string, unknown>>('about.json'),
    readSampleJson<Record<string, unknown>>('career-clock.json'),
    readSampleJson<Record<string, unknown>>('settings.sample.json'),
    readSampleJson<Partial<NavigationConfig>>('navigation.sample.json'),
    readSampleJson<Record<string, unknown>>('chatbot-settings.sample.json'),
    readSampleJson<Record<string, unknown>>('scheduler-settings.sample.json'),
    readSampleJson<{ profile?: Record<string, unknown> }>('learning.sample.json'),
  ]);

  await seedSingletonModel('profile', ProfileModel, 'profile', stripClientMeta(profileRaw));
  await seedSingletonModel('about', AboutModel, 'about', stripClientMeta(aboutRaw));
  await seedSingletonModel('career-clock', CareerClockModel, 'career-clock', stripClientMeta(careerClockRaw));
  await seedSingletonModel('settings', SettingsModel, 'global', {
    ...stripClientMeta(settingsRaw),
    navigation: normalizeNavigationConfig(navigationRaw),
  });
  await seedSingletonModel(
    'chatbot-settings',
    ChatbotSettingsModel,
    'chatbot',
    stripClientMeta(chatbotSettingsRaw),
  );
  await seedSingletonModel(
    'scheduler-settings',
    SchedulerSettingsModel,
    'linkedin-scheduler',
    schedulerSettingsSchema.parse(schedulerSettingsRaw),
  );

  if (learningRaw.profile && typeof learningRaw.profile === 'object') {
    await seedSingletonModel(
      'learning-profile',
      LearningProfileModel,
      'primary',
      stripClientMeta(learningRaw.profile),
    );
  }
}

async function seedCelebrations(): Promise<void> {
  const builtInRes = await celebrationRepository.ensureSeeded();
  const sampleData = await readSampleJson<{ items?: Array<Record<string, unknown>> }>(
    'celebrations.sample.json',
  );
  const sampleItems = Array.isArray(sampleData.items) ? sampleData.items : [];

  let upsertedCustom = 0;
  for (const item of sampleItems) {
    const key = typeof item.key === 'string' ? item.key.trim().toLowerCase() : '';
    if (!key) continue;

    const res = await CelebrationDayModel.updateOne(
      { key },
      {
        $setOnInsert: {
          ...stripClientMeta(item),
          key,
          isBuiltIn: false,
        },
      },
      { upsert: true },
    );
    if (res.upsertedCount > 0) {
      upsertedCustom += 1;
    }
  }

  process.stdout.write(
    `Celebrations synced (${builtInRes.seededDays} built-in day(s), ${upsertedCustom} sample day(s) added).\n`,
  );
}

async function runSeed(): Promise<void> {
  await connectDB();

  let entries: string[];
  try {
    entries = await fs.readdir(SAMPLES_DIR);
  } catch {
    process.stdout.write('No src/data/samples directory found. Nothing to seed.\n');
    return;
  }

  const jsonFiles = entries.filter((file) => file.endsWith('.json')).sort();
  if (jsonFiles.length === 0) {
    process.stdout.write('No sample JSON files found in src/data/samples.\n');
    return;
  }

  const handledDedicatedFiles = new Set<string>([
    'profile.json',
    'about.json',
    'career-clock.json',
    'settings.sample.json',
    'navigation.sample.json',
    'chatbot-settings.sample.json',
    'scheduler-settings.sample.json',
    'learning.sample.json',
    'celebrations.sample.json',
    ...PORTFOLIO_COLLECTION_SEEDS.map((s) => s.file),
  ]);

  // 1. Seed CMS section engine items (SectionItemModel)
  for (const file of jsonFiles) {
    const sectionKey = SECTION_FILE_MAP[file];
    if (sectionKey) {
      await seedSectionItems(file, sectionKey);
    }
  }

  // 2. Seed dedicated singleton & collection models
  await seedDedicatedSingletons();
  for (const spec of PORTFOLIO_COLLECTION_SEEDS) {
    await seedCollection(spec);
  }
  await seedCelebrations();

  // 3. Report non-DB / unrecognized sample files explicitly
  for (const file of jsonFiles) {
    if (SECTION_FILE_MAP[file] || handledDedicatedFiles.has(file)) continue;
    const reason = NON_DB_SAMPLE_FILES[file];
    if (reason) {
      process.stdout.write(`Ignored "${file}" — ${reason}.\n`);
    } else {
      process.stdout.write(`Unmapped sample file "${file}" — add mapping in scripts/seed.ts if needed.\n`);
    }
  }
}

runSeed()
  .catch((err) => {
    process.stderr.write(`Seed failed: ${err instanceof Error ? err.message : String(err)}\n`);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
