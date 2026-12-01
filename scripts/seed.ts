import fsSync from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import mongoose from 'mongoose';

const ENV_FILE_PATH = path.resolve(process.cwd(), '.env');
if (!process.env.MONGODB_URI && fsSync.existsSync(ENV_FILE_PATH)) {
  process.loadEnvFile?.(ENV_FILE_PATH);
}

import { connectDB } from '../src/lib/db';
import { SectionItemModel } from '../src/models/section-item.model';
import { getSectionConfig } from '../src/sections/registry';

const SAMPLES_DIR = path.resolve(process.cwd(), 'src', 'data', 'samples');

async function runSeed(): Promise<void> {
  await connectDB();

  let entries: string[];
  try {
    entries = await fs.readdir(SAMPLES_DIR);
  } catch {
    process.stdout.write('No src/data/samples directory found. Nothing to seed.\n');
    return;
  }

  const jsonFiles = entries.filter((file) => file.endsWith('.json'));
  if (jsonFiles.length === 0) {
    process.stdout.write('No sample JSON files found in src/data/samples.\n');
    return;
  }

  for (const file of jsonFiles) {
    const sectionKey = path.basename(file, '.json').toLowerCase();
    const config = getSectionConfig(sectionKey);

    if (!config) {
      process.stdout.write(`Skipping "${file}" — section "${sectionKey}" is not registered yet.\n`);
      continue;
    }

    const fullPath = path.join(SAMPLES_DIR, file);
    const raw = await fs.readFile(fullPath, 'utf8');
    const items = JSON.parse(raw) as unknown;

    if (!Array.isArray(items)) {
      process.stderr.write(`Skipping "${file}" — root JSON value must be an array.\n`);
      continue;
    }

    const existingCount = await SectionItemModel.countDocuments({ sectionKey });
    if (existingCount > 0) {
      process.stdout.write(
        `Section "${sectionKey}" already has ${existingCount} item(s). Skipping duplicate seed.\n`,
      );
      continue;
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
        status: status === 'published' ? 'published' : 'draft',
        visible: typeof visible === 'boolean' ? visible : true,
        order: typeof order === 'number' ? order : idx,
        version: 1,
        versions: [],
      });
      inserted += 1;
    }

    process.stdout.write(`Seeded ${inserted} item(s) into section "${sectionKey}".\n`);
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
