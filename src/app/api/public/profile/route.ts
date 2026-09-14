import { handleApiError, ok } from '@/lib/api';
import { profileService } from '@/services/profile.service';

export async function GET() {
  try {
    const { profile, cached } = await profileService.getPublicProfile();
    const res = ok(profile, { cached });
    res.headers.set('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');
    return res;
  } catch (err) {
    return handleApiError(err, { path: '/api/public/profile', method: 'GET' });
  }
}
