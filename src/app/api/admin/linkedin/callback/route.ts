import { NextRequest, NextResponse } from 'next/server';
import { getClientIp } from '@/lib/api';
import { logger } from '@/lib/logger';
import { hashIdentifier } from '@/lib/rateLimit';
import { linkedinService } from '@/services/linkedin.service';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildPopupCallbackHtml(payload: {
  ok: boolean;
  message: string;
  memberName?: string;
}): NextResponse {
  const safeJson = JSON.stringify({
    type: payload.ok ? 'LINKEDIN_OAUTH_SUCCESS' : 'LINKEDIN_OAUTH_ERROR',
    message: payload.message,
    memberName: payload.memberName ?? '',
  }).replace(/</g, '\\u003c');

  const html = `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <title>LinkedIn Connection</title>
    <style>
      body { font-family: system-ui, -apple-system, sans-serif; background: #050a14; color: #f8fafc; display: grid; place-items: center; min-height: 100vh; margin: 0; padding: 24px; text-align: center; }
      .card { max-width: 420px; border: 1px solid rgba(148,163,184,0.2); background: #0c1424; border-radius: 14px; padding: 24px; }
      h1 { font-size: 18px; margin: 0 0 8px; }
      p { font-size: 14px; color: #94a3b8; margin: 0 0 16px; line-height: 1.5; }
      a { color: #14b8a6; text-decoration: none; font-weight: 600; font-size: 13px; }
    </style>
  </head>
  <body>
    <div class="card">
      <h1>${payload.ok ? 'LinkedIn Connected' : 'LinkedIn Connection Failed'}</h1>
      <p>${escapeHtml(payload.message)}</p>
      <a href="/admin/linkedin">Return to LinkedIn Studio</a>
    </div>
    <script>
      (function () {
        var msg = ${safeJson};
        try {
          if (window.opener && !window.opener.closed) {
            window.opener.postMessage(msg, window.location.origin);
            window.close();
            return;
          }
        } catch (e) {}
        setTimeout(function () {
          window.location.replace('/admin/linkedin?oauth=' + encodeURIComponent(msg.type));
        }, 1200);
      })();
    </script>
  </body>
</html>`;

  return new NextResponse(html, {
    status: payload.ok ? 200 : 400,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

export async function GET(req: NextRequest): Promise<NextResponse> {
  const oauthError = req.nextUrl.searchParams.get('error');
  const oauthErrorDesc = req.nextUrl.searchParams.get('error_description');
  if (oauthError) {
    return buildPopupCallbackHtml({
      ok: false,
      message: oauthErrorDesc || `LinkedIn denied authorization (${oauthError}).`,
    });
  }

  const code = req.nextUrl.searchParams.get('code');
  const state = req.nextUrl.searchParams.get('state');
  if (!code || !state) {
    return buildPopupCallbackHtml({
      ok: false,
      message: 'Missing authorization code or state parameter from LinkedIn.',
    });
  }

  try {
    const result = await linkedinService.handleOAuthCallback(code, state, {
      ipHash: hashIdentifier(getClientIp(req)),
      userAgent: (req.headers.get('user-agent') ?? '').slice(0, 300),
    });

    return buildPopupCallbackHtml({
      ok: true,
      memberName: result.memberName,
      message: `Connected as ${result.memberName}. Closing window…`,
    });
  } catch (err) {
    logger.warn('LinkedIn OAuth callback failed', { error: err });
    return buildPopupCallbackHtml({
      ok: false,
      message: err instanceof Error ? err.message : 'Unable to complete LinkedIn OAuth handshake.',
    });
  }
}
