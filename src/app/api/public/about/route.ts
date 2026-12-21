import { handleApiError, ok } from '@/lib/api';
import { aboutService } from '@/services/about.service';

export async function GET() {
  try {
    const { about, cached } = await aboutService.getPublicAbout();
    const res = ok(about, { cached });
    res.headers.set('Cache-Control', 'no-store, max-age=0, must-revalidate');
    return res;
  } catch (err) {
    return handleApiError(err, { path: '/api/public/about', method: 'GET' });
  }
}
