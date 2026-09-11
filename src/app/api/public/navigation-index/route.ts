import { handleApiError, ok } from '@/lib/api';
import { publicPortfolioService } from '@/services/public-portfolio.service';

export async function GET() {
  try {
    const { index, cached } = await publicPortfolioService.getNavigationSearchIndex();
    const res = ok(index, { cached });
    res.headers.set('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');
    return res;
  } catch (err) {
    return handleApiError(err, { path: '/api/public/navigation-index', method: 'GET' });
  }
}
