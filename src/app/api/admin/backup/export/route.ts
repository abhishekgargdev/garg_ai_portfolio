import { NextResponse } from 'next/server';
import { BACKUP_COLLECTIONS, type BackupCollectionKey } from '@/constants/system';
import { ok, withAdmin } from '@/lib/api';
import { backupService } from '@/services/backup.service';

export const GET = withAdmin(async (req, ctx) => {
  const rawCollections = req.nextUrl.searchParams.get('collections');
  const download = req.nextUrl.searchParams.get('download') === '1';

  const requested = rawCollections
    ? (rawCollections
        .split(',')
        .map((c) => c.trim())
        .filter((c): c is BackupCollectionKey =>
          (BACKUP_COLLECTIONS as readonly string[]).includes(c),
        ) as BackupCollectionKey[])
    : undefined;

  const snapshot = await backupService.exportSnapshot(requested, ctx.actor);

  if (download) {
    const stamp = new Date().toISOString().slice(0, 10);
    const filename = `portfolio-backup-${stamp}.json`;
    return new NextResponse(JSON.stringify(snapshot, null, 2), {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Cache-Control': 'no-store',
      },
    });
  }

  return ok(snapshot);
});
