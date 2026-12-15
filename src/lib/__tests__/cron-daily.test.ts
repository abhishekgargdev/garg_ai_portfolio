import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  DAILY_CRON_BATCH_FILTERS,
  runDailyJobBodySchema,
} from '@/lib/validators/connections';
import {
  DAILY_CRON_BATCH_GROUPS,
  DAILY_CRON_TASK_ORDER,
  resolveDailyCronTasks,
  runUnifiedDailyCron,
} from '@/services/tokenHealth.service';

describe('Unified Daily Cron Orchestrator', () => {
  it('defines the exact canonical 10-task pipeline order', () => {
    assert.deepEqual([...DAILY_CRON_TASK_ORDER], [
      'token-health',
      'celebration-verify',
      'linkedin-ideas',
      'linkedin-generate',
      'linkedin-publish',
      'mailbox-cleanup',
      'learning-daily',
      'chatbot-retention',
      'linkedin-housekeeping',
      'backup-weekly',
    ]);
  });

  it('includes backup-weekly on Sunday UTC and omits it on weekdays for task=all', () => {
    const wednesdayUtc = new Date('2026-04-08T03:30:00.000Z'); // Wednesday
    const sundayUtc = new Date('2026-04-12T03:30:00.000Z'); // Sunday

    const weekdayTasks = resolveDailyCronTasks('all', wednesdayUtc);
    assert.equal(weekdayTasks.includes('backup-weekly'), false);
    assert.equal(weekdayTasks.length, 9);

    const sundayTasks = resolveDailyCronTasks('all', sundayUtc);
    assert.equal(sundayTasks.includes('backup-weekly'), true);
    assert.equal(sundayTasks.length, 10);

    const explicitBackup = resolveDailyCronTasks('backup-weekly', wednesdayUtc);
    assert.deepEqual(explicitBackup, ['backup-weekly']);
  });

  it('executes dryRun with zero external side effects and returns planned tasks', async () => {
    const sundayUtc = new Date('2026-04-12T03:30:00.000Z');
    const result = await runUnifiedDailyCron('all', {
      dryRun: true,
      now: sundayUtc,
    });

    assert.equal(result.dryRun, true);
    assert.equal(result.skippedByLock, false);
    assert.equal(result.status, 'success');
    assert.equal(result.cronRun, null);
    assert.deepEqual(result.plannedTasks, [...DAILY_CRON_TASK_ORDER]);
    assert.equal(result.tasks.length, DAILY_CRON_TASK_ORDER.length);
    for (const task of result.tasks) {
      assert.equal(task.status, 'success');
      assert.equal(task.errors.length, 0);
      assert.ok(task.summary.includes('[dry-run]'));
    }
  });

  it('validates all 10 task names and dryRun in runDailyJobBodySchema', () => {
    for (const task of ['all', ...DAILY_CRON_TASK_ORDER]) {
      const parsed = runDailyJobBodySchema.parse({ task, dryRun: true });
      assert.equal(parsed.task, task);
      assert.equal(parsed.dryRun, true);
    }

    const defaults = runDailyJobBodySchema.parse({});
    assert.equal(defaults.task, 'all');
    assert.equal(defaults.batch, 'all');
    assert.equal(defaults.dryRun, false);
    assert.equal(defaults.resumeFromCursor, true);
  });

  it('resolves batch-1, batch-2, and batch-3 subsets and executes dry-run batch cleanly', async () => {
    const wednesdayUtc = new Date('2026-04-08T03:30:00.000Z');
    assert.deepEqual(
      resolveDailyCronTasks('all', wednesdayUtc, 'batch-1'),
      [...DAILY_CRON_BATCH_GROUPS['batch-1']],
    );
    assert.deepEqual(
      resolveDailyCronTasks('all', wednesdayUtc, 'batch-2'),
      [...DAILY_CRON_BATCH_GROUPS['batch-2']],
    );
    assert.deepEqual(
      resolveDailyCronTasks('all', wednesdayUtc, 'batch-3'),
      [...DAILY_CRON_BATCH_GROUPS['batch-3']],
    );

    for (const batch of DAILY_CRON_BATCH_FILTERS) {
      const parsed = runDailyJobBodySchema.parse({ batch, dryRun: true });
      assert.equal(parsed.batch, batch);
    }

    const dryBatch = await runUnifiedDailyCron('all', {
      dryRun: true,
      batch: 'batch-1',
      now: wednesdayUtc,
    });
    assert.equal(dryBatch.batch, 'batch-1');
    assert.equal(dryBatch.hasMoreBatches, false);
    assert.deepEqual(dryBatch.deferredTasks, []);
    assert.deepEqual(dryBatch.plannedTasks, [...DAILY_CRON_BATCH_GROUPS['batch-1']]);
  });
});
