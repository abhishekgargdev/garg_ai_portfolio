import { NextResponse } from 'next/server';
import { withAdmin } from '@/lib/api';
import { adminChatExportQuerySchema } from '@/lib/validators/chatbot';
import { adminChatService } from '@/services/adminChat.service';

export const dynamic = 'force-dynamic';

export const GET = withAdmin(async (req, { actor }) => {
  const rawQuery: Record<string, string> = {};
  req.nextUrl.searchParams.forEach((value, key) => {
    if (value !== '') rawQuery[key] = value;
  });

  const parsed = adminChatExportQuerySchema.parse(rawQuery);
  const exported = await adminChatService.exportConversations(parsed, actor);

  return new NextResponse(exported.body, {
    status: 200,
    headers: {
      'Content-Type': exported.contentType,
      'Content-Disposition': `attachment; filename="${exported.filename}"`,
      'Cache-Control': 'no-store',
    },
  });
});
