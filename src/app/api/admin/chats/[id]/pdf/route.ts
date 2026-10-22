import { NextResponse } from 'next/server';
import { withAdmin } from '@/lib/api';
import { renderChatTranscriptPdf } from '@/lib/chatbot/transcript-pdf';
import { adminChatService } from '@/services/adminChat.service';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export const GET = withAdmin<{ id: string }>(async (_req, { params, actor }) => {
  const detail = await adminChatService.getConversationDetail(params.id, actor);
  const pdfBuffer = await renderChatTranscriptPdf(detail);
  const safeId = detail.conversation.id.replace(/[^a-zA-Z0-9_-]/g, '');

  return new NextResponse(new Uint8Array(pdfBuffer), {
    status: 200,
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="chat-transcript-${safeId}.pdf"`,
      'Cache-Control': 'no-store',
    },
  });
});
