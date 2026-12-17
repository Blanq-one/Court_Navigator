# Setting up accounts and email reminders

Court Navigator works without any of this. Do these steps only if you want people to be able to sign in with their email, keep their plan, and get reminder emails. You need free accounts at three sites: **Supabase** (database and sign-in), **Resend** (sends the emails), and **Netlify** (where the site already lives). Allow about an hour. Dashboards change their wording now and then. If a menu name below does not match, use the dashboard's search box for the key words.

**Read this first.** Supabase's built-in email only sends to people who are members of your own Supabase organization. That is fine for testing with yourself, but it means other people will never get their sign-in link. To let anyone sign in you must set up **custom SMTP with a domain you own and have verified** (steps 5 and 6). Reminder emails also need that verified domain.

You will need a domain name you can edit DNS records for (for example `yourgroup.org`). A subdomain such as `mail.yourgroup.org` works too.

---

## 1. Create the Supabase project

1. Go to supabase.com and sign in (or create an account).
2. Click **New project**. Pick your organization.
3. **Name:** Court Navigator. **Database password:** click **Generate a password** and save it somewhere safe. **Region:** choose one in the United States (for example East US). Click **Create new project** and wait until it finishes.

## 2. Create the tables

1. In the left menu, click **SQL Editor**, then **New query**.
2. Open `supabase/schema.sql` from this repo, copy everything, and paste it into the editor.
3. Click **Run**. You should see "Success. No rows returned."
4. Check: left menu **Table Editor**. You should see `plans` and `reminder_log`. Each should show that Row Level Security is enabled.

**If you already ran an older `schema.sql`:** run these lines once in the same SQL editor. They add the two newer columns and are safe to run again.

```sql
alter table public.plans add column if not exists remote_request boolean not null default false;
alter table public.plans add column if not exists language text;
alter table public.plans drop constraint if exists plans_language_check;
alter table public.plans add constraint plans_language_check check (language is null or language in ('es', 'my', 'other'));
```

## 3. Turn on email sign-in

1. Left menu **Authentication**, then **Sign In / Providers** (older dashboards: **Providers**).
2. Open **Email** and make sure it is **Enabled**. Leave "Confirm email" on. Click **Save**.
3. Left menu **Authentication**, then **URL Configuration**:
   - **Site URL:** your live site, for example `https://court-nav.netlify.app`
   - **Redirect URLs:** click **Add URL** and enter the same address with `/**` on the end, for example `https://court-nav.netlify.app/**`. Add `http://localhost:8888/**` as well if you test on your own computer.
   - Click **Save changes**.

## 4. Copy your Supabase keys

1. Left menu **Project Settings** (the gear), then **API** (newer dashboards may call this **API Keys**).
2. Write down:
   - **Project URL** (looks like `https://abcdxyz.supabase.co`)
   - **anon public** key. This one is **public by design**, so it is safe in `config.js`.
   - **service_role** key. This one is **secret**. It goes only in Netlify (step 9). Never paste it into `config.js`, into the page, into chat, or into GitHub.

## 5. Resend: add and verify your domain

1. Go to resend.com and sign in (or create an account).
2. Left menu **Domains**, then **Add Domain**. Enter your domain (or subdomain) and choose a region in the United States. Click **Add**.
3. Resend shows a list of DNS records (SPF, DKIM, and sometimes MX). Sign in to wherever you manage your domain's DNS (your registrar or Cloudflare) and add each record exactly as shown.
4. Back in Resend, click **Verify DNS Records**. Verification can take a few minutes up to a day. Wait for the status to say **Verified**.

## 6. Create the Resend API key and connect it to Supabase sign-in emails

1. In Resend, left menu **API Keys**, then **Create API Key**. **Name:** court-navigator. **Permission:** Sending access. **Domain:** your verified domain. Click **Add** and copy the key now. Resend shows it only once.
2. In Supabase, go to **Authentication**, then **Emails**, then the **SMTP Settings** tab (older dashboards: **Project Settings**, then **Authentication**, then **SMTP Settings**). Turn on **Enable custom SMTP**.
3. Fill in:
   - **Sender email:** an address on your verified domain, for example `no-reply@yourgroup.org`
   - **Sender name:** Court Navigator
   - **Host:** `smtp.resend.com`
   - **Port number:** `465`
   - **Username:** `resend`
   - **Password:** the Resend API key from step 1
4. Click **Save changes**.
5. **Check these values against Resend's current guide.** Search for "Resend Supabase SMTP" on resend.com/docs, because hosts and ports can change.

## 7. Fill in `config.js`

Open `config.js` in the repo and paste your two **public** values:

```js
window.CN_CONFIG = { SUPABASE_URL: "https://abcdxyz.supabase.co", SUPABASE_ANON_KEY: "your anon public key" };
```

Save, commit, and push. Until both values are filled in, the site shows no account features at all.

## 8. Make a secret for unsubscribe links

Pick a long random string, at least 32 characters (a password manager's "generate" button works). This is `UNSUB_SECRET`. If you ever change it, old unsubscribe links in sent emails stop working.

## 9. Add the environment variables in Netlify

1. In Netlify, open your site, then **Site configuration**, then **Environment variables**.
2. Click **Add a variable** and add each of these (the names are also listed in `.env.example`):

| Name | Value |
| --- | --- |
| `SUPABASE_URL` | Your Project URL from step 4 |
| `SUPABASE_ANON_KEY` | The anon public key from step 4 |
| `SUPABASE_SERVICE_ROLE_KEY` | The secret service_role key from step 4 |
| `RESEND_API_KEY` | The Resend API key from step 6 |
| `REMINDER_FROM` | For example `Court Navigator <reminders@yourgroup.org>` (an address on your verified domain) |
| `UNSUB_SECRET` | The long random string from step 8 |
| `SITE_URL` | Your live site address with no slash on the end, for example `https://court-nav.netlify.app` |
| `GROQ_API_KEY` | Your Groq API key (see "Groq: the assistant's question matching" below). Mark it as a secret. |
| `GROQ_MODEL` | Optional. Leave it out (or empty) to use the default model, `openai/gpt-oss-120b`. |

3. Make sure each variable is available to **Functions** (leave the scopes on their default of "All scopes", or tick **Functions**).

### Groq: the assistant's question matching

The assistant uses Groq's API only to match what someone types to one of our pre-written, approved answers. The AI never writes answer text. This part is optional and separate from accounts.

1. Create a Groq API key at console.groq.com (**API Keys**).
2. Add `GROQ_API_KEY` in Netlify under **Environment variables** and mark it as a secret.
3. Optionally set `GROQ_MODEL` (default `openai/gpt-oss-120b`) if the default model is retired. When answers fall back, the Netlify function log for `chat` shows a `fallback_reason` (for example `no_key` or `groq_http_400` with Groq's error code and the model name).

Free-tier Groq has rate limits per minute and per day. When a limit is hit, or Groq is unreachable or the key is missing, the site silently uses the built-in rule-based assistant, so people still get an approved answer.

## 10. Redeploy

In Netlify, **Deploys**, then **Trigger deploy**, then **Deploy site**. Wait for **Published**. Environment variables only take effect on a new deploy. Netlify also reads `netlify.toml` and schedules `send-reminders` to run every day at 13:00 UTC (8 or 9 in the morning Eastern time).

## 11. Test it

**Sign-in and saving**
1. Open your live site, go to **My plan**, answer the questions, and open your plan.
2. Under "Save your plan and get reminders", enter **an email address that belongs to a member of your Supabase organization** the first time (or any address, if custom SMTP is working), tick the reminders box, and click **Email me a sign-in link**.
3. Open the email and click the link. You should land on your plan, signed in. In Supabase, **Table Editor**, `plans` now has one row.

**Reminder email**
1. Make sure your saved hearing date is exactly 1 day from today and the Reminders switch is on.
2. In Netlify, go to **Logs & metrics**, then **Functions**, click **send-reminders**, and click **Run now** (older dashboards: **Functions**, **send-reminders**, **Run now**).
3. The function log should show a line like `{"fn":"send-reminders","status":"done","sent":1, ...}`. Counts only; no email addresses are ever logged.
4. Check your inbox for "Reminder: your court hearing". It should say "tomorrow", should not show a date, and should have an unsubscribe link. Click **Run now** again: `sent` should be 0, because the reminder was already logged.

**Delete**
Click **Delete my account and data** on the plan page and confirm. In Supabase, **Authentication**, **Users** should no longer list you, and `plans` is empty.

## What is stored, and what happens to it

- Supabase stores your email (in its own `auth.users` table) and one row per person in `plans`: what they received, hearing date, what might get in the way, whether they plan to ask to appear by Zoom or phone, and which interpreter language they need (a code: `es`, `my` or `other`), which documents they have, the sharing choice, and whether reminders are on. Nothing else: no chat, no name, no address, no case number. What a person types in the "Something else" box or the other-language box is never saved.
- If the person turns on sharing, court staff may see: the hearing date, any accommodation or interpreter need (including the language), whether the tenant plans to ask to appear by Zoom or phone, and other things that might get in the way (like work or a ride). (In this prototype the staff view uses sample data only.)
- Row level security means a signed-in person can only read and change their own row. `reminder_log` has no policies, so only the server key can use it.
- Each day the reminder function also deletes any plan whose hearing was more than 30 days ago.
- Resend's free plan allows 100 emails a day. The function stops at 90 per run to stay under that.

## If something goes wrong

- **"We couldn't send the link just now."** Check step 6 (custom SMTP) and that your Resend domain says Verified. Look at Supabase, **Authentication**, **Logs**.
- **The link opens but you are not signed in.** Check step 3: the Site URL and Redirect URLs must match your live address exactly.
- **No account section on the page.** `config.js` still has an empty value, or the latest deploy has not finished.
- **`send-reminders` logs `missing_env`.** One of the reminder variables in step 9 is missing. The log shows only how many, not which. Compare against the table.
- **Resend errors (a status code in the log).** Check that `REMINDER_FROM` uses your verified domain.

## Netlify build fails with a secrets scan error

Netlify scans your site's files for the values of your environment variables and fails the build if a value that you marked as a secret shows up in the published files. To keep that protection and still deploy:

1. In Netlify, **Site configuration**, then **Environment variables**. Mark **only** these four as secrets (open each variable, tick **Contains secret values**): `SUPABASE_SERVICE_ROLE_KEY`, `RESEND_API_KEY`, `UNSUB_SECRET`, and `GROQ_API_KEY`.
2. Do **not** mark `SUPABASE_URL` or `SUPABASE_ANON_KEY` as secrets. They are public by design, and they are meant to appear in `config.js`.
3. If the scan still flags `config.js` (it contains the same public URL and anon key), add one more variable: `SECRETS_SCAN_OMIT_PATHS` with the value `config.js`. This tells the scan to skip that one file only.
4. **Never** set `SECRETS_SCAN_ENABLED` to `false`. That turns off the check for the whole site, including the check that keeps your service role key out of your pages.
5. Trigger a new deploy: **Deploys**, **Trigger deploy**, **Deploy site**.

If the scan flags any file other than `config.js`, do not omit it. A real secret has ended up in a published file. Remove it, rotate that key (create a new one in Supabase or Resend and update it in Netlify), and redeploy.

