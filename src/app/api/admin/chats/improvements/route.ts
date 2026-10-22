import { ok, withAdmin } from '@/lib/api';
import {
  adminChatImprovementCreateSchema,
  adminChatImprovementDraftSchema,
  adminChatImprovementResolveSchema,
} from '@/lib/validators/chatbot';
import { adminChatService } from '@/services/adminChat.service';

export const dynamic = 'force-dynamic';

export const GET = withAdmin(async (req) => {
  const statusParam = req.nextUrl.searchParams.get('status');
  const status =
    statusParam === 'open' || statusParam === 'resolved' ? statusParam : undefined;
  const items = await adminChatService.listImprovements(status);
  return ok({ items });
});

export const POST = withAdmin(async (req, { actor }) => {
  const raw = (await req.json()) as Record<string, unknown>;
  if (raw?.mode === 'draft_faq') {
    const parsed = adminChatImprovementDraftSchema.parse(raw);
    const draft = await adminChatService.draftFaqAnswer(parsed.question, parsed.wrongAnswer);
    return ok(draft);
  }

  const body = adminChatImprovementCreateSchema.parse(raw);
  const created = await adminChatService.createImprovement(body, actor);
  return ok(created, {}, 201);
});

export const PATCH = withAdmin(async (req, { actor }) => {
  const raw = await req.json();
  const body = adminChatImprovementResolveSchema.parse(raw);
  const updated = await adminChatService.resolveImprovement(body.id, body.status, actor);
  return ok(updated);
});
