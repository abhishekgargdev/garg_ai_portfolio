import { ok, withAdmin } from '@/lib/api';
import { previewTokenRequestSchema } from '@/lib/validators/common';
import { createSignedPreview } from '@/lib/preview-token';

export const POST = withAdmin(async (req, { session }) => {
  const raw = await req.json();
  const parsed = previewTokenRequestSchema.parse(raw);
  const preview = await createSignedPreview({
    section: parsed.section,
    draft: parsed.draft,
    adminEmail: session.email,
  });
  return ok(preview, null, 201);
});
