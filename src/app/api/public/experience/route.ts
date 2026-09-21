import { handleApiError, ok } from '@/lib/api';
import { credentialsService } from '@/services/credentials.service';

export async function GET() {
  try {
    const { items, cached } = await credentialsService.getPublicExperience();
    const res = ok(items, { cached, total: items.length });
    res.headers.set('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');
    return res;
  } catch (err) {
    return handleApiError(err, { path: '/api/public/experience', method: 'GET' });
  }
}
