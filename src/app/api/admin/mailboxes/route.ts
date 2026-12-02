import { getEnv } from '@/config/env';
import { API_ROUTES } from '@/constants/routes';
import { ok, withAdmin } from '@/lib/api';
import { mailboxConnectSchema } from '@/lib/validators/mailboxes';
import { extractMailboxTokenMap, mailboxService } from '@/services/mailbox.service';
import { resolveOAuthRedirectUri } from '@/services/token.service';

export const GET = withAdmin(async (req) => {
  const overview = await mailboxService.getOverview();
  const googleRedirectUri = resolveOAuthRedirectUri(
    API_ROUTES.ADMIN_CONNECTIONS_OAUTH_GOOGLE_CALLBACK,
    req.nextUrl.origin,
    getEnv().GOOGLE_OAUTH_REDIRECT_URI,
  );
  return ok(
    {
      ...overview,
      googleRedirectUri,
    },
    {
      accounts: overview.accounts.length,
      rules: overview.rules.length,
    },
  );
});

export const POST = withAdmin(async (req) => {
  const body = await req.json();
  const parsed = mailboxConnectSchema.parse(body);
  const tokenMap = extractMailboxTokenMap(req.headers);
  const account = await mailboxService.connectAccount(parsed, tokenMap);
  return ok(account, {}, 201);
});
