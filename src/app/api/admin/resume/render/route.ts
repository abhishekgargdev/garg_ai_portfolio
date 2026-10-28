import { NextResponse } from 'next/server';
import { ok, withAdmin } from '@/lib/api';
import { renderResumeInputSchema } from '@/lib/validators/resume';
import { resumeService } from '@/services/resume.service';

export const runtime = 'nodejs';

export const POST = withAdmin(async (req) => {
  const body = await req.json();
  const parsed = renderResumeInputSchema.parse(body);
  const rendered = await resumeService.renderResume(parsed);

  if (parsed.download) {
    return new NextResponse(new Uint8Array(rendered.buffer), {
      status: 200,
      headers: {
        'Content-Type': rendered.mimeType,
        'Content-Disposition': `attachment; filename="${rendered.filename}"`,
        'Cache-Control': 'no-store',
        'X-ATS-Score': String(rendered.atsReport.score),
      },
    });
  }

  return ok(
    {
      filename: rendered.filename,
      mimeType: rendered.mimeType,
      format: parsed.format,
      fileBase64: rendered.buffer.toString('base64'),
      atsReport: rendered.atsReport,
      version: rendered.version,
      cloudinaryUploaded: rendered.cloudinaryUploaded,
    },
    {
      atsScore: rendered.atsReport.score,
      pages: rendered.atsReport.estimatedPages,
    },
  );
});
