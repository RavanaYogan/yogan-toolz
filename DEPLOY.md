# Deploying the hosted site

The hosted version runs in three places, all free (no credit card):

| Part | Service | What it does |
|---|---|---|
| Website and UI (Next.js) | Vercel | Public pages, SEO, sign-in screens, the tools |
| Accounts | Supabase | Google, GitHub and email + password sign-in |
| API (FastAPI, ffmpeg) | Your own PC in Docker, published with Tailscale Funnel | Processes files. Every request needs a signed-in user, and each user only sees their own files |

Self-hosting with `docker compose up` is unaffected: without the settings below
there is no login and files stay on the machine.

Do the steps in order. Placeholders: `<project-ref>` is your Supabase project id,
`<api>` the API's public URL from step 2 (for example
`https://yogan-toolz-api.<tailnet>.ts.net`), `<site>` your site's domain (for example
`yogan-toolz.vercel.app`, or a custom domain).

## 1. Supabase (accounts)

1. Create a project at https://supabase.com/dashboard. Pick a region near your users.
2. **Project Settings > API**: copy the **Project URL** and the **Publishable key**.
3. **Authentication > Sign In / Providers**:
   - **Email**: enabled, with "Confirm email" on. Keep it on: the invite list trusts the
     address, so it must be proven.
   - **Google**: in [Google Cloud Console](https://console.cloud.google.com/apis/credentials),
     create an OAuth client ID (type "Web application"). Authorized redirect URI:
     `https://<project-ref>.supabase.co/auth/v1/callback`. Paste the client ID and
     secret into Supabase. The OAuth consent screen asks for a privacy policy URL:
     use `https://<site>/privacy`.
   - **GitHub**: in GitHub > Settings > Developer settings > OAuth Apps, create an app.
     Homepage `https://<site>`, callback `https://<project-ref>.supabase.co/auth/v1/callback`.
     Paste the client ID and secret into Supabase.
4. **Authentication > URL Configuration**:
   - Site URL: `https://<site>`
   - Redirect URLs: `https://<site>/**` (covers `/auth/callback`, `/auth/confirm` and
     `/reset-password`), and for local testing `http://localhost:3000/**`.
5. Email sending: Supabase's built-in sender only allows 2 emails per hour, and free
   projects cannot edit the email templates without custom SMTP. The default
   templates work as they are: invite and reset links land on `/auth/confirm`, which
   signs the user in and asks for a password. For more than a handful of emails, free
   fixes, pick one:
   - Make Google and GitHub the main sign-in buttons (they need no email), and keep
     email + password for the few who want it.
   - Plug a free SMTP service into **Authentication > Emails > SMTP Settings**, for
     example Brevo (300 emails a day free, verify a single sender address) or Resend
     (100 a day free, needs your own domain).
6. Free-tier note: a Supabase free project pauses after 7 days with no activity at all.
   Any sign-in counts as activity; if it does pause, click **Restore** in the dashboard.

## 2. API on your own PC (Docker + Tailscale Funnel)

The API runs in Docker on a PC that stays on, and Tailscale Funnel gives it a fixed
public HTTPS URL without opening router ports. Cost: $0. The site works only while
the PC is on and online.

1. Build the image: `docker build -t yogan-toolz-hosted-api backend`. The `hosted`
   name keeps it apart from the local `docker compose` stack, whose API image is
   `yogan-toolz-api`; rebuilding one never replaces the other.
2. Write the settings to a private file, for example `~/.config/yogan-deploy/api.env`
   (`chmod 600`):

   ```
   YOGAN_AUTH_REQUIRED=true
   YOGAN_SUPABASE_URL=https://<project-ref>.supabase.co
   YOGAN_ENABLE_DOWNLOADS=false
   YOGAN_MAX_UNCHECKED_UPLOAD_BYTES=104857600
   YOGAN_CORS_ORIGINS=["https://<site>"]
   YOGAN_ALLOWED_EMAILS=["you@example.com"]
   YOGAN_DOWNLOAD_TOKEN_SECRET=<output of openssl rand -hex 32>
   ```

   Add `YOGAN_SUPABASE_JWT_SECRET` only if the project still uses the legacy JWT secret.
3. Run it, bound to localhost only (Funnel is the public door):

   ```
   docker run -d --name yogan-toolz-hosted-api --restart unless-stopped \
     --memory 8g --memory-swap 8g \
     -p 127.0.0.1:8010:8000 -v yogan-toolz-hosted-data:/data \
     --env-file ~/.config/yogan-deploy/api.env yogan-toolz-hosted-api:latest
   ```

   Set the memory limit to about half of what the PC has. A job that needs more is
   then stopped, instead of slowing down the whole machine. A PDF or image job takes the
   API down with it: Docker starts it again, and jobs running at that moment are lost.

4. Install Tailscale (https://tailscale.com/download), then once:
   `sudo tailscale up --operator=$USER --hostname=yogan-toolz-api`. Open the printed
   link signed in with the Tailscale account that should own the node.
5. `tailscale funnel --bg 8010`. The first time it prints a link to enable Funnel on
   the tailnet: open it with the same Tailscale account (another account shows "node
   not found"), approve, and run the command again.
6. Check `https://yogan-toolz-api.<tailnet>.ts.net/health` returns `{"status":"ok"}`.
   That URL is `<api>`.

Keep it running: Docker and `tailscaled` start at boot and Funnel stays on after a
restart. Turn off automatic suspend on the PC. After changing `api.env`, remove and
re-run the container (step 3); after code changes, rebuild the image first.
The local stack (`docker compose`, ports 8000 and 3000, volume `yogan-data`) and the
hosted container (port 8010, volume `yogan-toolz-hosted-data`) share nothing, so
either can be rebuilt or stopped without touching the other.

### Faster downloads (two more Funnel ports)

Funnel slows every connection, not the total. From India it goes through Paris, and one
connection got 16 KB/s where 16 at once got 486 KB/s. So the site can fetch a result in
pieces over many connections. That needs HTTP/1.1, because over HTTP/2 (port 443) a
browser puts all pieces into one connection.

1. On the PC, open the two other ports Funnel allows. Port 443 stays as it is:

   ```
   tailscale funnel --bg --tls-terminated-tcp=8443 tcp://127.0.0.1:8010
   tailscale funnel --bg --tls-terminated-tcp=10000 tcp://127.0.0.1:8010
   ```

2. Set `NEXT_PUBLIC_DOWNLOAD_BASES=<api>:8443,<api>:10000` on Vercel and redeploy the site.

Without the setting, or when a port does not answer, downloads use the normal link.
To close a port again: `tailscale funnel --tls-terminated-tcp=8443 off`.

### Fast Pinterest videos (Cloudflare Worker, optional)

Pinterest's server lets no other site fetch its videos, so they go through the Funnel. A
small Worker can pass them on instead. It only answers links that the API signed for a
signed-in user. Each works for one video and one hour, for whoever has it. The free plan has no charge for traffic and allows 100,000
requests a day. Past that it answers with an error, and the site uses the Funnel again.

1. Make a secret and add it to `api.env`, with the full path of that file. It never
   belongs in the repo:

   ```
   printf '\nYOGAN_PINTEREST_RELAY_SECRET=%s\n' "$(openssl rand -hex 32)" >> ~/.config/yogan-deploy/api.env
   ```

2. In the Cloudflare dashboard open **Workers & Pages** and create a Worker. Replace its
   code with `cloudflare/pinterest-relay.js` and deploy it.
3. In the Worker's **Settings > Variables and Secrets** add `RELAY_SECRET`, type
   **Secret**, with the value from `api.env`, and deploy.
4. Add the Worker's address to `api.env`, without quotes, then re-run the container:

   ```
   YOGAN_PINTEREST_RELAY_URL=https://<worker>.<account>.workers.dev
   ```

Without both settings pins go through the Funnel, as they do whenever the Worker fails.
The site only lets the browser fetch from `*.workers.dev`. A Worker on its own domain must
be added to `connect-src` in `frontend/next.config.ts`.
To test the Worker's rules: `node --test cloudflare/*.test.mjs`.

### Large videos (Cloudflare R2, optional)

Videos over 100 MB skip the Funnel: the browser sends them to an R2 bucket in 16 MB
parts, the API fetches the finished file from there and deletes it from the bucket.
Without these settings the limit stays 100 MB everywhere.

1. In the Cloudflare dashboard open **R2 object storage** and create a bucket, for
   example `yogan-toolz-uploads`. Leave public access off.
2. Bucket **Settings > CORS policy**, with the site's own origin:

   ```json
   [
     {
       "AllowedOrigins": ["https://<site>"],
       "AllowedMethods": ["PUT"],
       "AllowedHeaders": ["Content-Type"],
       "MaxAgeSeconds": 3600
     }
   ]
   ```

3. Bucket **Settings > Object lifecycle rules**: delete objects after 1 day, and abort
   incomplete multipart uploads after 1 day. The API deletes both itself (a finished
   video at once, an abandoned one after an hour); this covers a server that is off.
4. R2 overview, **API Tokens > Manage**: create a token with **Object Read & Write** on
   this bucket only. Add to `api.env`, then re-run the container:

   ```
   YOGAN_R2_ENDPOINT_URL=https://<account-id>.r2.cloudflarestorage.com
   YOGAN_R2_BUCKET=yogan-toolz-uploads
   YOGAN_R2_ACCESS_KEY_ID=<access key id>
   YOGAN_R2_SECRET_ACCESS_KEY=<secret access key>
   ```

5. Set `NEXT_PUBLIC_LARGE_VIDEO_MAX_MB=500` on Vercel and redeploy the site. The limit
   on the API is `YOGAN_LARGE_VIDEO_MAX_BYTES` (500 MB), and one tool can have its own:
   `YOGAN_LARGE_VIDEO_TOOL_LIMITS={"reverse-video": 104857600, "compress-video": 314572800}`.

The server needs free disk space of three times the video, or it refuses the upload.

### Alternative: Hugging Face Spaces

Docker Spaces now need a Hugging Face PRO plan, so this path is no longer free. The
workflow `.github/workflows/deploy-api.yml` still deploys there when the variable
`HF_SPACE` is set.

1. Create an account at https://huggingface.co/join.
2. **New Space** (https://huggingface.co/new-space): name `<space>` (for example
   `yogan-toolz-api`), SDK **Docker**, template **Blank**, hardware **CPU basic (free)**,
   visibility **Public**. The code is already open source; secrets stay hidden.
3. In the Space, **Settings > Variables and secrets**:

   | Type | Name | Value |
   |---|---|---|
   | Variable | `YOGAN_AUTH_REQUIRED` | `true` |
   | Variable | `YOGAN_ENABLE_DOWNLOADS` | `false` |
   | Variable | `YOGAN_MAX_UNCHECKED_UPLOAD_BYTES` | `104857600` |
   | Variable | `YOGAN_CORS_ORIGINS` | `["https://<site>"]` |
   | Variable | `YOGAN_SUPABASE_URL` | `https://<project-ref>.supabase.co` |
   | Secret | `YOGAN_DOWNLOAD_TOKEN_SECRET` | output of `openssl rand -hex 32` |
   | Secret | `YOGAN_SUPABASE_JWT_SECRET` | only if the project still uses the legacy JWT secret |

4. Create a token at https://huggingface.co/settings/tokens: type **Write** (or
   fine-grained with write access to this Space only).
5. In GitHub, repo **Settings > Secrets and variables > Actions**:
   - Secret `HF_TOKEN`: the token from step 4.
   - Variable `HF_SPACE`: `<hf-user>/<space>`.
6. **Actions > Deploy API to Hugging Face > Run workflow**. From now on every push to
   `main` that changes `backend/` redeploys automatically once all tests pass.
7. Watch the build in the Space's **Logs** tab, then check
   `https://<hf-user>-<space>.hf.space/health` returns `{"status":"ok"}`.

With this path `<api>` is `https://<hf-user>-<space>.hf.space`.

## 3. Vercel (website)

1. https://vercel.com/new > import `RavanaYogan/yogan-toolz`.
2. **Root Directory**: `frontend`. Framework preset: Next.js.
3. **Environment Variables** (Production):

   | Name | Value |
   |---|---|
   | `NEXT_PUBLIC_API_BASE` | `<api>` |
   | `NEXT_PUBLIC_SITE_URL` | `https://<site>` |
   | `NEXT_PUBLIC_SUPABASE_URL` | `https://<project-ref>.supabase.co` |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | the publishable key |
   | `NEXT_PUBLIC_ENABLE_DOWNLOADS` | `false` |
   | `NEXT_PUBLIC_LARGE_VIDEO_MAX_MB` | `500`, only once the API has the R2 settings (see "Large videos") |
   | `NEXT_PUBLIC_DOWNLOAD_BASES` | `<api>:8443,<api>:10000`, only once those ports are open (see "Faster downloads") |

4. Deploy. If the final domain differs from what you used above, update the Supabase
   URL configuration, `YOGAN_CORS_ORIGINS` on the API (then restart it) and
   `NEXT_PUBLIC_SITE_URL` (then redeploy on Vercel).

All `NEXT_PUBLIC_` values are baked in at build time: change one, redeploy.

## Invite-only launch

To open the site to a known list of people first:

1. Supabase **Authentication > Sign In / Providers**: turn off **Allow new users to
   sign up**. Then **Authentication > Users > Invite user** for each address. The
   invite link opens `/auth/confirm`, which signs them in and sends them to
   `/reset-password` to choose a password. Invited users can also use Google or
   GitHub with the same email. The built-in sender allows 2 emails an hour.
2. API setting `YOGAN_ALLOWED_EMAILS`, a JSON list of addresses or
   whole domains: `["friend@gmail.com", "@yourcompany.com"]`. The API refuses every
   other account with 403, even if sign-up is switched back on by mistake.
3. Vercel variable `NEXT_PUBLIC_INVITE_ONLY=true`: the site hides "Create account" and
   shows "Request an invite" instead. Redeploy after changing it.

To also let a limited number of strangers in, first come, first served: turn sign-up
back on in Supabase and set `YOGAN_OPEN_SEATS=50` and `YOGAN_SEAT_EMAILS=["@gmail.com"]`
(`[]` for any email) on the API. The first 50 accounts with a matching email get a
seat (kept in `/data/seats.json`); while all 50 are live, later ones get 403. A seat
sign-in lasts `YOGAN_SEAT_HOURS` (default 24) counted from the sign-in. Then the site
signs that user out on its own, and signing in again takes a fresh seat if one is free.
Invited addresses never use a seat and never time out. Email sign-ups must confirm their address
first, so a seat always belongs to the real owner of that email. On Google's OAuth
consent screen, set the publishing status to **In production**, or only its test users
can sign in. Free a seat by removing its entry from `seats.json` and restarting the API.

### Admins and Instagram Stories

YouTube download and Instagram Story download are for admins only; YouTube to MP3
and the other tools stay open to every signed-in user. Name the admins on the API
only, never in the frontend or the repo:

```
YOGAN_ADMIN_EMAILS=["admin@example.com","second-admin@example.com"]
```

Exact addresses only (any case). An address counts when Supabase has confirmed it
or the account came from Google or GitHub, so keep "Confirm email" on. Restart
the API after changing it. Everyone else gets 403 from those two tools, and the
site hides them from their lists.

These are the owners. Once signed in, an admin finds **Manage people** in the
account menu: add an address as a normal user or an admin, change it, or remove
it. The list lives in `/data/people.json` (`YOGAN_PEOPLE_FILE`), so it survives
restarts. An address on it also gets in on an invite-only site; with Supabase
sign-up switched off, also invite it in Supabase so it can create its account.
Owners can only be changed here in `api.env`, and nobody can change their own
access from the site.

Instagram Story download also needs an Instagram sign-in. Sign in to a spare
Instagram account in a browser, export its cookies in Netscape `cookies.txt`
format with a cookies-export extension, and put the file in the data volume:

```
docker cp instagram-cookies.txt yogan-toolz-hosted-api:/data/instagram-cookies.txt
```

Then add `YOGAN_INSTAGRAM_COOKIES_FILE=/data/instagram-cookies.txt` to `api.env`
and recreate the container. The file is a login: keep it out of the repo, and
export it again when the tool says Instagram refused the sign-in. Without it the
tool answers "not set up on this server yet". YouTube's JavaScript runtime (Deno)
comes with the Python packages; nothing to install.

To open up later: turn sign-up back on in Supabase, delete `YOGAN_ALLOWED_EMAILS`, set
`NEXT_PUBLIC_INVITE_ONLY=false` and redeploy. A commercial site (ads, paid plans) also
needs Vercel Pro, because Hobby is for non-commercial use only.

## 4. Smoke test

- [ ] `https://<site>` loads, **Sign in** shows in the header.
- [ ] Create an account with email, confirm it, sign in.
- [ ] Sign in with Google and with GitHub.
- [ ] Compress a PDF, preview and download the result.
- [ ] Sign in as a second user in a private window: the first user's download link
      does not work there after it expires, and the API refuses their file ids.
- [ ] `/social` and `/pinterest-download` return 404 (downloads are off).
- [ ] `https://<site>/sitemap.xml` and `/robots.txt` load.

## 5. SEO launch checklist

Code-side SEO is built in: keyword titles and descriptions per tool, canonical URLs,
`sitemap.xml`, `robots.txt`, Open Graph image, JSON-LD (WebApplication, FAQ,
breadcrumbs) and how-to content on every tool page. Ranking then depends on
off-site signals:

1. **Domain**: the free `<project>.vercel.app` works. A custom domain (about $10 a
   year, the only optional cost) ranks and gets shared better. Add it in Vercel >
   Domains, then update every URL above.
2. **Google Search Console**: add the domain, verify with the HTML-tag method by
   setting `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION` on Vercel and redeploying, then
   submit `https://<site>/sitemap.xml`. Use "Request indexing" for `/`,
   `/compress-pdf`, `/merge-pdf`.
3. **Bing Webmaster Tools**: import from Search Console (also feeds DuckDuckGo).
   Bing, Yandex and others also accept IndexNow pings with the key file in
   `frontend/public/<key>.txt`: POST the sitemap URLs to `https://api.indexnow.org/indexnow`
   after a deploy that adds or changes pages.
4. **Links**: set the GitHub repo homepage to the site; list it on AlternativeTo as
   an alternative to iLovePDF and Smallpdf; post on Product Hunt, Reddit
   (r/opensource, r/selfhosted) and dev.to.
5. Expect weeks to months before ranking for broad terms like "compress pdf". Long
   phrases ("compress pdf free no watermark", "merge pdf online free private") come
   first.

## Costs

$0 a month:

| Service | Free tier | Watch out for |
|---|---|---|
| Vercel Hobby | Free hosting, HTTPS, `*.vercel.app` domain | Non-commercial use only: no ads or paid plans on the site |
| Supabase Free | 50,000 monthly users | Pauses after 7 days of zero activity; built-in email is rate limited |
| Cloudflare Workers Free | 100,000 requests a day, no charge for traffic | Only for fast Pinterest videos. Cloudflare's terms forbid general proxy services |
| Your PC + Tailscale Personal | Funnel gives a public HTTPS URL | The site's tools are down whenever the PC is off or offline |
| GitHub Actions | Free for public repos | |

If traffic outgrows the free API, `backend/fly.toml` is ready for Fly.io (paid,
about $10-15 a month): `cd backend && fly launch --copy-config`, set the same
variables with `fly secrets set`, then `fly deploy`.
