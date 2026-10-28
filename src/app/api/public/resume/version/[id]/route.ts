import { NextResponse, type NextRequest } from 'next/server';
import { ERROR_CODES } from '@/constants/errors';
import { handleApiError } from '@/lib/api';
import { AppError } from '@/lib/errors';
import { resumeService } from '@/services/resume.service';

export const runtime = 'nodejs';

/**
 * Streams the active public default ResumeVersion PDF directly when Cloudinary is not configured.
 * Only serves versions explicitly marked as `isDefault: true` so draft/tailored resumes remain private.
 */
export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const version = await resumeService.getVersion(id);
    if (!version.isDefault) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Public resume version not found.', 404);
    }

    const { buffer, filename } = await resumeService.renderVersionPdfBuffer(version.id);
    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `inline; filename="${filename}"`,
        'Cache-Control': 'public, max-age=300',
      },
    });
  } catch (err) {
    return handleApiError(err, { path: '/api/public/resume/version/[id]', method: 'GET' });
  }
}
