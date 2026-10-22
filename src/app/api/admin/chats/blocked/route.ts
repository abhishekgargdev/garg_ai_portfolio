import { ok, withAdmin } from '@/lib/api';
import {
  adminChatBlockVisitorSchema,
  adminChatUnblockVisitorSchema,
} from '@/lib/validators/chatbot';
import { adminChatService } from '@/services/adminChat.service';

export const dynamic = 'force-dynamic';

export const GET = withAdmin(async () => {
  const items = await adminChatService.listBlockedVisitors();
  return ok({ items });
});

export const POST = withAdmin(async (req, { actor }) => {
  const raw = await req.json();
  const body = adminChatBlockVisitorSchema.parse(raw);
  const created = await adminChatService.blockVisitor(body, actor);
  return ok(created, {}, 201);
});

export const DELETE = withAdmin(async (req, { actor }) => {
  const idFromQuery = req.nextUrl.searchParams.get('id');
  const raw = idFromQuery ? { id: idFromQuery } : await req.json();
  const body = adminChatUnblockVisitorSchema.parse(raw);
  const result = await adminChatService.unblockVisitor(body.id, actor);
  return ok(result);
});
