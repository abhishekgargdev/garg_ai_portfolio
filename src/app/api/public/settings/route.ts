import { ok, handleApiError } from '@/lib/api';
import { publicPortfolioService } from '@/services/public-portfolio.service';

export async function GET() {
  try {
    const { settings, cached } = await publicPortfolioService.getPublicSettings();
    const res = ok(settings, { cached });
    res.headers.set('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');
    return res;
  } catch (err) {
    return handleApiError(err, { path: '/api/public/settings', method: 'GET' });
  }
}
