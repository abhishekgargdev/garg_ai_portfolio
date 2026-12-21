import { handleApiError, ok } from '@/lib/api';
import { profileService } from '@/services/profile.service';

export async function GET() {
  try {
    const { profile, cached } = await profileService.getPublicProfile();
    const res = ok(profile, { cached });
    res.headers.set('Cache-Control', 'no-store, max-age=0, must-revalidate');
    return res;
  } catch (err) {
    return handleApiError(err, { path: '/api/public/profile', method: 'GET' });
  }
}
