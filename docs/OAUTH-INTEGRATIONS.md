# OAuth Integrations Guide: Google Cloud Console, Firebase & LinkedIn (`docs/OAUTH-INTEGRATIONS.md`)

Complete setup, environment configuration, security architecture, and troubleshooting reference for linking **Google (Gmail)** and **LinkedIn** accounts in this portfolio platform.

---

## 1. Architecture Summary

Every external account connection is managed centrally and encrypted at rest using **AES-256-GCM** (`src/lib/crypto.ts`).

| Integration | Admin Entry Points | Auth Flow | Persistence Models | Code Modules |
| --- | --- | --- | --- | --- |
| **Google OAuth 2.0 (PKCE)** | `/admin/connections`, `/admin/mailboxes` (**Connect with Google OAuth**) | Server-side Authorization Code + PKCE (`S256`) + Redis one-time `state` (`access_type=offline`, `prompt=consent`) | `ConnectedAccountModel` (encrypted access + refresh tokens) mirrored to `MailboxAccountModel` | `src/services/token.service.ts`, `src/app/api/admin/connections/oauth/google/**` |
| **Firebase Google Popup Auth** | `/admin/mailboxes` (**Firebase Popup (Session)**) | Client-side Firebase Auth (`GoogleAuthProvider` + `signInWithPopup`) | Short-lived (~1 hr) access token in browser memory; account metadata & optional refresh sync in `MailboxAccountModel` / `ConnectedAccountModel` | `src/lib/mailboxes/google-client-auth.ts`, `firebase-applet-config.json` |
| **LinkedIn OAuth 2.0 (3-Legged)** | `/admin/connections`, `/admin/linkedin` (**Connect LinkedIn**) | Server-side 3-legged OAuth 2.0 + Redis one-time `state` | `ConnectedAccountModel` mirrored to `LinkedinConnectionModel` | `src/services/token.service.ts`, `src/services/linkedin.service.ts`, `src/lib/linkedin/api.ts`, `src/app/api/admin/linkedin/**` |

> **Recommendation for Gmail Mailboxes:** Always prefer **Connect with Google OAuth** (`/api/admin/connections/oauth/google`) when connecting Gmail accounts. Unlike Firebase client popups (which only return a ~1-hour access token), server-side Google OAuth PKCE returns a persistent **offline `refresh_token`** so unified inbox sync and daily background cron cleanup continue working after your browser session closes.

---

## 2. Environment Variables & Redirect URLs

All server environment variables are validated in [`src/config/env.ts`](../src/config/env.ts). Templates live in [`.env.example`](../.env.example).

### 2.1 Google OAuth & Firebase Variables

| Variable | Scope | Local Development Value | Production (Vercel) Value | Purpose |
| --- | --- | --- | --- | --- |
| `GOOGLE_OAUTH_CLIENT_ID` | Server | `<client-id>.apps.googleusercontent.com` | Same or production OAuth Client ID | Google Cloud OAuth 2.0 Client ID |
| `GOOGLE_OAUTH_CLIENT_SECRET` | Server | `GOCSPX-...` | Same or production OAuth Client Secret | Google Cloud OAuth 2.0 Client Secret |
| `GOOGLE_OAUTH_REDIRECT_URI` | Server | `http://localhost:3000/api/admin/connections/oauth/google/callback` | `https://<your-domain>/api/admin/connections/oauth/google/callback` | Explicit callback override sent to Google; if left empty, auto-resolves to `<active-origin>/api/admin/connections/oauth/google/callback` |
| `NEXT_PUBLIC_FIREBASE_API_KEY` | Client (optional) | Defaults to `firebase-applet-config.json` | Optional override | Firebase Web API key for `/admin/mailboxes` popup auth |
| `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` | Client (optional) | Defaults to `firebase-applet-config.json` | Optional override | Firebase `authDomain` (`<project>.firebaseapp.com`) |
| `NEXT_PUBLIC_FIREBASE_PROJECT_ID` | Client (optional) | Defaults to `firebase-applet-config.json` | Optional override | Firebase project ID |
| `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET` | Client (optional) | Defaults to `firebase-applet-config.json` | Optional override | Firebase storage bucket |
| `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` | Client (optional) | Defaults to `firebase-applet-config.json` | Optional override | Firebase messaging sender ID |
| `NEXT_PUBLIC_FIREBASE_APP_ID` | Client (optional) | Defaults to `firebase-applet-config.json` | Optional override | Firebase web app ID |

### 2.2 LinkedIn OAuth Variables

| Variable | Scope | Local Development Value | Production (Vercel) Value | Purpose |
| --- | --- | --- | --- | --- |
| `LINKEDIN_CLIENT_ID` | Server | LinkedIn App Client ID | LinkedIn App Client ID | LinkedIn Developer App Client ID |
| `LINKEDIN_CLIENT_SECRET` | Server | LinkedIn App Primary Client Secret | LinkedIn App Primary Client Secret | LinkedIn Developer App Client Secret |
| `LINKEDIN_API_VERSION` | Server | `202502` | `202502` | `Linkedin-Version` header for REST Posts & Images APIs |
| `LINKEDIN_REDIRECT_URI` | Server | `http://localhost:3000/api/admin/linkedin/callback` | `https://<your-domain>/api/admin/linkedin/callback` | Explicit callback override sent to LinkedIn; if left empty, auto-resolves to `<active-origin>/api/admin/linkedin/callback` |

### 2.3 Required Encryption & Cache Variables (Shared by Both)

- `ENCRYPTION_KEY`: High-entropy 32-byte secret used by AES-256-GCM to encrypt stored OAuth tokens in MongoDB.
- `UPSTASH_REDIS_REST_URL` & `UPSTASH_REDIS_REST_TOKEN`: Stores short-lived (10-minute) OAuth CSRF `state` + PKCE `code_verifier` records (`oauth:state:<provider>:<stateId>`) and distributed token refresh locks (`lock:token:refresh:<accountId>`).
- `MONGODB_URI`: Persists `ConnectedAccount`, `MailboxAccount`, and `LinkedinConnection` documents.
- `NEXT_PUBLIC_SITE_URL` / `APP_URL`: Fallback base origin when explicit `*_REDIRECT_URI` overrides are omitted.

### 2.4 How Redirect URI Resolution Works (`resolveOAuthRedirectUri`)

Both Google and LinkedIn share `resolveOAuthRedirectUri(path, requestedOrigin, explicitOverride)` in [`src/services/token.service.ts`](../src/services/token.service.ts):
1. If `GOOGLE_OAUTH_REDIRECT_URI` or `LINKEDIN_REDIRECT_URI` is set to a valid `https://` or `http://localhost` / `http://127.0.0.1` URL, that exact URI is used.
2. Otherwise, if the browser passes a valid `origin` (`https://...` or `http://localhost:...`), it builds `${origin}${path}`.
3. Otherwise, it falls back to `${getPublicSiteUrl()}${path}`.

> **Tip:** Both `/admin/connections` and `/admin/linkedin` display the exact computed callback URL in the UI so you can verify it matches your Google Cloud Console and LinkedIn Developer Portal settings character-for-character.

---

## 3. Google Cloud Console Integration (OAuth 2.0 + Gmail API)

Follow these exact steps in [Google Cloud Console](https://console.cloud.google.com/):

### Step 1: Select or Create a Project
1. Select your project (for this repo, the Firebase config points to project ID `gen-lang-client-0110711283`, or create/select your own GCP project).

### Step 2: Enable Required APIs
1. Go to **APIs & Services → Library**.
2. Search for **Gmail API** and click **Enable**.

### Step 3: Configure OAuth Consent Screen
1. Go to **APIs & Services → OAuth consent screen** (or **Google Auth Platform → Branding / Audience / Data Access**).
2. Choose **External** (for personal `@gmail.com` accounts) or **Internal** (Google Workspace org only).
3. Fill in **App name**, **User support email**, and **Developer contact email**.
4. Under **Scopes**, add:
   - `openid`
   - `email`
   - `profile`
   - `https://www.googleapis.com/auth/gmail.modify` *(default least-privilege scope: read, label, archive, trash with 30-day undo)*
   - *(Optional)* `https://mail.google.com/` *(only needed if you opt into permanent deletion in Mailboxes/Connections)*
5. Under **Publishing status / Audience**:
   - While in **Testing** mode, add every Gmail address you intend to link under **Test users**.
   - **Important Google limitation:** Refresh tokens issued while an External app is in **Testing** mode expire automatically after **7 days** (`invalid_grant`). Publish the app to **Production** (or keep it in Production for personal use; unverified apps simply show an "Advanced → Go to app" warning for personal accounts) for long-lived refresh tokens.

### Step 4: Create OAuth 2.0 Client ID
1. Go to **APIs & Services → Credentials → + Create Credentials → OAuth client ID**.
2. Application type: **Web application**.
3. Under **Authorized JavaScript origins**, add:
   - `http://localhost:3000`
   - `https://<your-production-domain>` (e.g. `https://abhishek-garg-portfolio-pearl.vercel.app`)
4. Under **Authorized redirect URIs**, add:
   - `http://localhost:3000/api/admin/connections/oauth/google/callback`
   - `https://<your-production-domain>/api/admin/connections/oauth/google/callback`
5. Copy the **Client ID** and **Client Secret** into:
   - Local `.env`: `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET`, `GOOGLE_OAUTH_REDIRECT_URI`
   - Vercel Project Settings → Environment Variables (for Production/Preview).

### Step 5: Link & Verify
1. Start the app (`npm run dev`), sign in to `/admin`, and open `/admin/connections` or `/admin/mailboxes`.
2. Click **Connect Google (Gmail)** / **Connect with Google OAuth**.
3. Complete the consent popup. Verify the account appears as **Active** in `/admin/connections` and **Connected** in `/admin/mailboxes`, and click **Test** in `/admin/connections` to confirm live Gmail API connectivity.

---

## 4. Firebase Console Integration (Popup Auth in `/admin/mailboxes`)

The `/admin/mailboxes` page also includes a client-side **Firebase Popup (Session)** flow in [`src/lib/mailboxes/google-client-auth.ts`](../src/lib/mailboxes/google-client-auth.ts) backed by [`firebase-applet-config.json`](../firebase-applet-config.json) (overridable via `NEXT_PUBLIC_FIREBASE_*` env vars).

### Step 1: Enable Google Sign-In Provider
1. Open [Firebase Console](https://console.firebase.google.com/) and select project **`gen-lang-client-0110711283`** (or your own Firebase project matching `firebase-applet-config.json` / `NEXT_PUBLIC_FIREBASE_*`).
2. Go to **Build → Authentication → Sign-in method**.
3. Click **Add new provider → Google** and toggle **Enable**.
4. Set a **Project support email** and click **Save**.
5. Under **Web SDK configuration** inside the Google provider panel, ensure your **Web client ID** & **Web client secret** match your Google Cloud OAuth 2.0 Web Client.

### Step 2: Configure Authorized Domains
1. Go to **Build → Authentication → Settings → Authorized domains**.
2. Ensure all hostnames where `/admin/mailboxes` runs are listed:
   - `localhost` (included by default)
   - `127.0.0.1` (add if testing on `127.0.0.1`)
   - `<your-project>.firebaseapp.com` (default)
   - Your Vercel production domain (e.g. `abhishek-garg-portfolio-pearl.vercel.app`) and any custom domain.

### Step 3: Content Security Policy (CSP) Requirements
In [`next.config.ts`](../next.config.ts), Firebase Auth popups require:
- `script-src`: `https://accounts.google.com https://apis.google.com https://www.gstatic.com`
- `connect-src`: `https://accounts.google.com https://oauth2.googleapis.com https://www.googleapis.com https://gmail.googleapis.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://apis.google.com`
- `frame-src`: `https://accounts.google.com https://*.firebaseapp.com`

*(Whenever `next.config.ts` changes, restart `npm run dev` or redeploy for updated headers to apply.)*

---

## 5. LinkedIn Developer Portal Integration (3-Legged OAuth 2.0)

Follow these exact steps in the [LinkedIn Developer Portal](https://www.linkedin.com/developers/apps):

### Step 1: Create an App
1. Click **Create app**.
2. Provide **App name**, link your **LinkedIn Page** (required by LinkedIn to enable API products; you can create a personal/brand page if you don't have one), upload an app logo, and accept the legal terms.

### Step 2: Request Required Products
In your app's **Products** tab, request/add both:
1. **Share on LinkedIn** → grants `w_member_social` (publishing posts & uploading images).
2. **Sign In with LinkedIn using OpenID Connect** → grants `openid` and `profile` (calling `GET https://api.linkedin.com/v2/userinfo` to retrieve `sub` -> `urn:li:person:<sub >` and display name/avatar).

> Without **Sign In with LinkedIn using OpenID Connect**, `/v2/userinfo` fails and LinkedIn cannot resolve your `memberUrn`. Without **Share on LinkedIn**, publishing posts fails with HTTP `403`.

### Step 3: Configure Authorized Redirect URLs
In your app's **Auth** tab → **OAuth 2.0 settings → Authorized redirect URLs for your app**, add:
- `http://localhost:3000/api/admin/linkedin/callback`
- `https://<your-production-domain>/api/admin/linkedin/callback`

*(Exact path must be `/api/admin/linkedin/callback` — do not use `/api/accounts/linkedin/callback`.)*

### Step 4: Copy Credentials & Verify Scopes
1. Under **Auth → Application credentials**, copy **Client ID** and **Primary Client Secret**.
2. Set in `.env` and Vercel Environment Variables:
   - `LINKEDIN_CLIENT_ID`
   - `LINKEDIN_CLIENT_SECRET`
   - `LINKEDIN_API_VERSION=202502`
   - `LINKEDIN_REDIRECT_URI=http://localhost:3000/api/admin/linkedin/callback` (local) or `https://<your-production-domain>/api/admin/linkedin/callback` (production)
3. Verify under **Auth → OAuth 2.0 scopes** that `openid`, `profile`, and `w_member_social` are all listed.

### Step 5: 60-Day Access Token Lifecycle
- Standard LinkedIn apps issue **60-day access tokens** and **do not issue refresh tokens** (refresh tokens are restricted to approved LinkedIn Marketing Developer Platform partners).
- The daily health check (`/api/cron/daily?task=all`) automatically checks remaining lifetime and sends deduplicated reconnect alerts at **14, 7, 3, 1, and 0 days** before expiry with a one-click reconnect link (`/admin/connections?reconnect=<accountId>`).
- Clicking **Reconnect** in `/admin/linkedin` or `/admin/connections` refreshes the token and automatically re-queues any `blocked` scheduled posts within `graceDays`.

---

## 6. Troubleshooting Reference

| Symptom / Error | Root Cause | Fix |
| --- | --- | --- |
| `Refused to connect` to `identitytoolkit.googleapis.com` or `Framing ...firebaseapp.com violates CSP` | Missing Firebase domains in `next.config.ts` CSP | Ensure `identitytoolkit.googleapis.com`, `securetoken.googleapis.com`, `apis.google.com` are in `connect-src` and `https://*.firebaseapp.com` is in `frame-src`, then restart `next dev` |
| `Error 400: redirect_uri_mismatch` (Google) or `Bummer, something went wrong / redirect_uri does not match` (LinkedIn) | Redirect URI in `.env` / runtime origin doesn't match Google Cloud Console or LinkedIn Developer Portal | Check `GOOGLE_OAUTH_REDIRECT_URI` / `LINKEDIN_REDIRECT_URI` in `.env` and compare with the callback URL shown in `/admin/connections` |
| `auth/unauthorized-domain` in Firebase popup | Current host (`localhost`, preview URL, or custom domain) not added in Firebase Console | Add the hostname under **Firebase Console → Authentication → Settings → Authorized domains** |
| Google refresh fails after 7 days with `invalid_grant` | Google OAuth Consent Screen is still in **Testing** mode | Publish the OAuth consent screen to **Production** in Google Cloud Console and reconnect |
| `Google OAuth state is missing or expired` / `LinkedIn OAuth state is invalid` | Upstash Redis unavailable/misconfigured or popup took > 10 minutes | Verify `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`, then retry |
| LinkedIn publish returns HTTP `403` | App missing **Share on LinkedIn** product (`w_member_social`) | Enable **Share on LinkedIn** in LinkedIn Developer Portal and reconnect account |
| Mailboxes background cron says `missing_token` / `needs_reconnect` | Account was only linked via Firebase Session Popup (no offline `refresh_token`) | Reconnect via **Connect with Google OAuth** in `/admin/mailboxes` or `/admin/connections` |
