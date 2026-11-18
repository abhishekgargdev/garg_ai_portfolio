/**
 * Idempotent migration script: migrates all 17 legacy BUILTIN_CELEBRATION_DAYS entries
 * into MongoDB CelebrationDay + CelebrationOccurrence collections, reclassifying:
 * - Holi -> variable (Hindu lunar; 2025-03-14, 2026-03-04 + Holika Dahan 2026-03-03)
 * - Diwali -> variable (Hindu lunar)
 * - Programmers' Day -> computed (day-of-year: 256)
 * - Ada Lovelace Day -> computed (2nd Tuesday of October)
 * - All other 13 entries -> fixed
 * Plus seeds the 17 suggested starter festivals marked `active: false`.
 *
 * Run with: npx tsx scripts/migrate-celebrations.ts
 */
import 'dotenv/config';
import {
  ALL_SEED_CELEBRATIONS,
  CELEBRATION_ROLLING_YEARS_AHEAD,
} from '../src/constants/celebrations';
import {
  generateRollingOccurrences,
  resolveObservanceDates,
} from '../src/lib/celebrations/dates';
import { connectDB, isDatabaseConfigured } from '../src/lib/db';
import { CelebrationDayModel } from '../src/models/celebration-day.model';
import { CelebrationOccurrenceModel } from '../src/models/celebration-occurrence.model';

async function main() {
  if (!isDatabaseConfigured()) {
    console.error(
      'MONGODB_URI is not configured. Dry-run preview of migration definitions:',
    );
    console.log(
      `Total celebration definitions ready: ${ALL_SEED_CELEBRATIONS.length} (${ALL_SEED_CELEBRATIONS.filter((c) => c.active).length} active built-ins, ${ALL_SEED_CELEBRATIONS.filter((c) => !c.active).length} inactive starters).`,
    );
    const rolling = generateRollingOccurrences(
      ALL_SEED_CELEBRATIONS,
      new Date(),
      CELEBRATION_ROLLING_YEARS_AHEAD,
    );
    console.log(`Deterministic rolling occurrences computed: ${rolling.length}`);
    process.exit(0);
  }

  await connectDB();

  let insertedDays = 0;
  let updatedDays = 0;

  for (const seed of ALL_SEED_CELEBRATIONS) {
    const existing = await CelebrationDayModel.findOne({ key: seed.key });
    if (!existing) {
      await CelebrationDayModel.create({
        key: seed.key,
        title: seed.title,
        category: seed.category,
        kind: seed.kind,
        fixed: seed.fixed ?? null,
        rule: seed.rule ?? null,
        variableInfo: seed.variableInfo ?? null,
        observances: seed.observances,
        summary: seed.summary,
        postPolicy: seed.postPolicy,
        imageHints: seed.imageHints,
        regions: seed.regions,
        active: seed.active,
        isBuiltIn: seed.isBuiltIn,
      });
      insertedDays += 1;
    } else if (existing.isBuiltIn) {
      // Fix legacy misclassifications on re-run without overriding admin active toggle
      await CelebrationDayModel.updateOne(
        { _id: existing._id },
        {
          $set: {
            kind: seed.kind,
            fixed: seed.fixed ?? null,
            rule: seed.rule ?? null,
            variableInfo: seed.variableInfo ?? null,
            observances: seed.observances,
            imageHints: existing.imageHints?.motifs?.length ? existing.imageHints : seed.imageHints,
          },
        },
      );
      updatedDays += 1;
    }
  }

  const allDays = await CelebrationDayModel.find().lean();
  const rolling = generateRollingOccurrences(
    allDays.map((d) => ({
      key: d.key,
      kind: d.kind,
      fixed: d.fixed ?? null,
      rule: d.rule ?? null,
      observances: d.observances ?? [],
    })),
    new Date(),
    CELEBRATION_ROLLING_YEARS_AHEAD,
  );

  let upsertedOccurrences = 0;
  const now = new Date();
  for (const occ of rolling) {
    const existing = await CelebrationOccurrenceModel.findOne({
      celebrationKey: occ.celebrationKey,
      year: occ.year,
    });
    if (existing?.lockedByAdmin) continue;

    await CelebrationOccurrenceModel.updateOne(
      { celebrationKey: occ.celebrationKey, year: occ.year },
      {
        $set: {
          date: occ.date,
          observanceDates: occ.observanceDates,
          status: 'computed',
          confidence: 1,
          verifiedAt: now,
          verifiedBy: 'rules',
        },
        $setOnInsert: {
          sources: [],
          previousDate: null,
          changeLog: [],
          lockedByAdmin: false,
        },
      },
      { upsert: true },
    );
    upsertedOccurrences += 1;
  }

  // Seed baseline variable dates (Holi 2025/2026/2027, Diwali 2025/2026/2027)
  let seededVariableOccurrences = 0;
  for (const seed of ALL_SEED_CELEBRATIONS) {
    if (seed.kind !== 'variable' || !seed.seedDatesByYear) continue;
    for (const [yrStr, entry] of Object.entries(seed.seedDatesByYear)) {
      const year = Number(yrStr);
      const existing = await CelebrationOccurrenceModel.findOne({
        celebrationKey: seed.key,
        year,
      });
      if (existing?.lockedByAdmin) continue;
      if (!existing) {
        await CelebrationOccurrenceModel.create({
          celebrationKey: seed.key,
          year,
          date: entry.date,
          observanceDates: resolveObservanceDates(entry.date, seed.observances),
          status: entry.status,
          confidence: entry.status === 'verified' ? 0.9 : 0.4,
          sources: [],
          verifiedAt: entry.status === 'verified' ? now : null,
          verifiedBy: 'rules',
          previousDate: null,
          changeLog: [
            {
              at: now,
              from: null,
              to: entry.date,
              reason: 'Initial migration baseline date',
              by: 'rules',
            },
          ],
          lockedByAdmin: false,
        });
        seededVariableOccurrences += 1;
      }
    }
  }

  console.log(
    `Celebration migration complete: ${insertedDays} days inserted, ${updatedDays} built-ins updated, ${upsertedOccurrences} computed occurrences synced, ${seededVariableOccurrences} variable baseline occurrences seeded.`,
  );
  process.exit(0);
}

main().catch((err) => {
  console.error('Celebration migration failed:', err);
  process.exit(1);
});
