# Court Navigator

Plain-English help for people facing eviction in Indiana, and a pre-sorted view for the court staff who support them. Built by Team 11 for the AI for Impact course at Northeastern University (Fall 2026).

> Student project, not run by any court or agency. Information only, not legal advice.

## Purpose

Many Indiana tenants lose eviction cases by default because they do not come to the first hearing. In 2024, about 16% of Indiana eviction cases disposed ended in default (Indiana Judicial Service Report). Court Navigator focuses on the understanding stage: the tenant has the papers but does not grasp what they require, especially that showing up is what the court requires.

The client is the Indiana Office of Judicial Administration, working with Allen County (Fort Wayne) magistrates.

## Live link

https://court-nav.netlify.app/

It deploys from the `main` branch through Netlify (`publish = "."`, functions in `netlify/functions`).

## For reviewers

- **No login is needed.** Open the link and use the site as a guest.
- **Demo case:** add `?demo=1` to the link (`https://court-nav.netlify.app/?demo=1`). That loads Jordan's demo case and a short demo script on the Ask page. Jordan's plan shows the Zoom or phone card and the directions box.
- **Court staff view:** it is in the top menu. It uses **sample data only**. It shows how a tenant's shared information could help court staff prepare. Nothing in it is connected to a court.
- **Ask a question:** what you type goes to an AI router that only picks which approved, team-written answer fits. It never writes answer text. Safety words (crisis, lockouts and utility shut-offs, danger, in English, Spanish and Portuguese) are answered on your device with no network call.
- **First visit:** a short tour opens for new visitors. It does not open with `?demo=1`. Add `?tour=1` to see it again, or `?notour=1` to skip it.
- **QR welcome note:** `?from=qr` shows the note people see after scanning the code on court papers.

## What is real, and what is demo

| Part | Status |
|---|---|
| Learn pages, My plan, calendar file, Ask a question | Working. Answers are written by the team from the sources listed below. |
| Get directions to court | Working. Opens Google Maps with an address the person types. The address is never saved. |
| Ask to appear by Zoom or phone | Working as information. The plan card says how a request is made. It never promises approval and never sends anything. |
| Assistant routing | Safety rules on the device, then an AI router (Groq), then keyword rules as the fallback. |
| Accounts and saved plans | Built, **off** until configured (`config.js` is empty). Saves plan answers only, never chat. |
| Email reminders | Built, **off** until configured. |
| Text message reminders | Not built. |
| Court staff view | **Sample data only.** |
| Court phone number and fill-in letter | Built but off, behind flags in the `COURT` block, until the court approves them. |

## How the assistant works

1. **Safety first, on the device (`rules.js`).** The message is normalized (lowercase, accents removed, curly quotes straightened). A clear emergency (Tier 1) gets the fixed crisis (988), urgent (lockout or utilities), or danger (911 and the domestic violence hotline) reply, with no network call. Words that might be everyday (Tier 2) are handled by topic: if a real topic is found, the topic is answered with a one-line safety note at the top. If crisis-type words are found and no topic, the crisis reply is shown. Spanish and Portuguese phrases are covered; those replies are in English plus, for crisis, "The 988 line also has Spanish. Press 2."
2. **AI router (`netlify/functions/chat.js`).** The last three messages go to Groq (`openai/gpt-oss-120b` by default, temperature 0, JSON mode). The function returns only an intent id from `intents.js` and a language code. It limits each IP to 20 requests per 10 minutes (kept in memory) and times out after 8 seconds. It logs a status and a duration, and when it falls back it logs a short reason code (never the key, the question or any message text) with `console.error`; the browser only ever sees `{"fallback":true}`.
   The model is set by `GROQ_MODEL`, and Groq retires models, so check Groq's deprecation page if answers fall back.
3. **Keyword rules (`rules.js`) as the fallback.** Used when the page is opened from disk, when the router fails or is rate limited, or after a 10-second timeout.
4. **Answer text is team-written.** It lives in `ANSWERS` in `index.html`. The AI only chooses an id. `intents.js`, `ANSWERS`, `LEAD` and `FOLLOW` are kept in sync.

When nothing fits, the assistant says "I don’t have that in the court sources, so I won’t guess."

## Privacy

**Without an account, nothing is saved.** Everything stays on the page. Chat is never saved.

**If accounts are turned on and a person signs in,** Supabase stores their email and one row of plan answers: what they received, the hearing date, what might get in the way, whether they plan to ask to appear by Zoom or phone, which interpreter language they need (a code: `es`, `my` or `other`), which documents they have, the sharing choice, and whether reminders are on. Reminder emails never include a date, case details or an "@".

**Sharing with court staff is the person's choice and is off by default.** If it is on, court staff may see: the hearing date, any accommodation or interpreter need (including the language), whether the tenant plans to ask to appear by Zoom or phone, and other things that might get in the way (like work or a ride). Court staff do not see documents, chat or contact details. This list is written once in `SHARE_FIELDS` in `index.html`, and the consent text, the plan notice, the staff view notice, the tour and "What we save" are all built from it. `tests/consent.test.js` fails if the staff packet shows a field that list does not name.

**Never shared or saved:** what a person types in the "Something else" box or the other-language box, and the address typed for directions. These stay on the page.

Logs never include message text, emails or dates.

## The full file list

```
index.html                         the app: HTML, CSS and JavaScript
rules.js                           on-device safety tiers and keyword routing (also used by the tests)
config.js                          public Supabase settings (empty, so accounts are off). Do not fill it in.
manifest.webmanifest               app manifest
icon-192.png, icon-512.png,
apple-touch-icon.png               icons
qr-court-navigator.svg/.png        QR code for printing (points to the live site with ?from=qr)
netlify.toml                       Netlify settings and the daily reminder schedule
.env.example                       names of the environment variables (no values)
.gitignore
netlify/functions/chat.js          the AI router (Groq)
netlify/functions/intents.js       the answer ids and one-line descriptions (no answer text)
netlify/functions/send-reminders.js  daily reminder emails and plan cleanup
netlify/functions/unsubscribe.js   confirm page on GET; turns reminders off only on POST
netlify/functions/delete-account.js  deletes an account and its plan
netlify/lib/_lib.js                shared helpers (plan validation, dates, tokens, Supabase calls)
supabase/schema.sql                tables and row-level security
docs/setup-accounts.md             step-by-step setup for accounts and reminders
tests/rules.test.js                safety and routing tests for rules.js
tests/chat.test.js                 router tests (mocked Groq)
tests/accounts.test.js             plan validation, reminders and account function tests
tests/consent.test.js              consent text matches what court staff see
tests/contrast.test.js, contrast-check.mjs  AA contrast for notice, tag, gold and focus colors (docs/contrast-check.md)
tests/eval-cases.json              the 86 evaluation questions with expected ids
tests/router-eval.mjs              router evaluation against the live site (not part of node --test)
tests/build-eval-report.mjs        builds docs/evaluation-results.md
docs/evaluation-results.md         evaluation results (keyword rules, and the live router run of December 17, 2026)
docs/evaluation-notes.md           hand-written findings included in the results
tests/court.test.js                COURT flags stay off, no unapproved phone numbers
tests/eval-questions.md            questions to try by hand on the live site, with expected results
README.md                          this file
```

## Running it locally

- **Keyword-rules mode:** open `index.html` in a browser. The functions do not run from disk, so every question is answered by the rules in `rules.js`.
- **With the functions:** use `netlify dev` (needs the Netlify CLI and the environment variables from `.env.example`). Without `GROQ_API_KEY`, the router returns a fallback and the page uses the rules.

## Running the tests

```
node --test
```

This needs only Node 18 or newer. There are no dependencies and no network calls (Groq and Supabase are mocked). The suite covers the safety outcome table, routing for every question in `tests/eval-questions.md`, the router, the account functions and the consent check.

The router evaluation against the live AI is separate, because it calls the live site and takes about 45 minutes (86 questions, 31 seconds apart): `node tests/router-eval.mjs`, then `node tests/build-eval-report.mjs`. The router was evaluated on December 17, 2026 against the production site: 86 questions answered, 0 fallbacks, 72 of 86 expected ids returned (see `docs/evaluation-results.md`).

## Setup for accounts and reminders

See [docs/setup-accounts.md](docs/setup-accounts.md). Accounts and reminders stay off until that setup is done.

## Sources

1. **S1** Allen Superior Court, New Eviction Protocol memo (October 10, 2022). A 2022 memo; the team is waiting for the court to confirm it still applies.
2. **S2** Public Allen County eviction dockets (sample cases, 2023 and 2024)
3. **S3** Class scenario facts: Indiana 10-day notice, possession decided first, Allen County settlement conference
4. **S4** Indiana Small Claims Rule 10(B): default judgment when a defendant does not appear
5. **S5** Fox & Wines (2024), Coding evictions: St. Joseph County court watch eviction study
6. **S6** Indiana Judicial Branch, "How court staff can and cannot assist with your case"
7. **S7** Allen Superior Court, Frequently asked questions: https://www.allencounty.in.gov/1052/Frequently-Asked-Questions (the court moved this page from allensuperiorcourt.us/faq, which now returns 404)
8. **S8** Indiana Office of Court Technology, "Remote Hearings via Zoom: FAQs for the Public" (June 23, 2020)
9. **S9** Indiana Judicial Branch, Self-Service Legal Center, "Preparing for Court"
10. **S10** Indiana Legal Help, "Eviction Frequently Asked Questions"
11. **S11** Indiana Legal Services, "Eviction Court Guide" (2.2026)
12. **S12** Allen Superior Court, Language Access: https://www.allencounty.in.gov/1114/Language-Access (moved from allensuperiorcourt.us/language-access, which now returns 404)
13. **S13** Indiana Judicial Branch, court interpreter information in Burmese

The links are in the footer of the site. The team checked the source pages on December 15, 2026. A court would need to review and approve all wording before real use.

## Known limitations

- English only, apart from links to official translated pages ("Help in your language" links to Spanish, Burmese and Hakha Chin pages from Indiana Legal Help, the Indiana Judicial Branch and the court; we do not machine-translate legal content).
- Allen County details only.
- The court staff view uses sample data. It has no live connection to any court.
- Sign-in and reminders are off until configured.
- Court contacts are placeholders until the court supplies them. The coordinator phone number and the fill-in letter to the judge are built but switched off.
- **S3 is a class scenario, not a public source.**
- The first-hearing rule comes from a 2022 court memo (S1). The tool says so and tells people to check their papers. It has not been confirmed that the rule still applies, or whether tenants can ask for Zoom or phone for first hearings.
- Interpreter cost statements come from two Allen Superior Court pages that differ; the team has asked the client to confirm. The FAQ (S7) says an interpreter will be provided at no cost. The language access page (S12) lists specific case types and does not list eviction. The tool reports each page's words with attribution and never says eviction hearings are covered.
- The hearing place is unknown, so the directions box asks the person to type the address from their court papers.
- The rate limit on the AI router is kept in memory, so it resets when the function restarts and is not shared across servers.
- The AI router needs a Groq key. Without it, the keyword rules answer.
- The keyword rules are weaker than the router for some questions (for example "Who can help me for free?" and "Can the clerk give me legal advice?" fall through to "I don’t have that in the court sources" offline). `tests/rules.test.js` records exactly what the rules return.
- Safety words are matched for English, Spanish and Portuguese. Other languages rely on the AI router.
- The on-device safety rules can give a safety reply to everyday messages ("I don't want to live in this apartment anymore", "I'm in danger of losing my home") and can miss distress or utility problems with no keyword ("The heat is not working", "I feel desperate"). See `docs/evaluation-results.md`. The live router was evaluated on December 17, 2026 (see `docs/evaluation-results.md`).
- The Burmese label in step 3 uses the device's Myanmar font. It was checked on one Windows computer.
- Text message reminders are not built.

## Questions waiting on the client

The team has asked the client (Indiana Office of Judicial Administration). Until answered, the related features stay off and the wording stays cautious.

1. Does the 2022 rule that first eviction hearings are held in person still apply? Can tenants ask to appear by Zoom or phone for them?
2. Which building and room are eviction hearings held in? (This would fill in `COURT.hearingPlaceName` and `COURT.hearingAddress`.)
3. Can the site show the coordinator's phone number and the fill-in letter to the judge? Does a tenant's letter to the judge also have to go to the landlord or their lawyer?
4. Are interpreters free in eviction cases, and how should tenants request one: who to contact, and how far ahead?
5. Do eviction hearings take place at 1 West Superior St. (Small Claims Division)?
6. Does the Allen Superior Court FAQ statement that interpreters are provided at no cost cover eviction hearings?

## Adding another county

All county details used by the newer features are in one `COURT` block near the top of the script in `index.html`.

1. Copy the `COURT` block and replace the values with that county's verified details (name, clerk address for letters, filing place, hearing place, transit planner, FAQ and language access pages, free legal line).
2. Have that court review `TOPICS`, `ANSWERS` and `SOURCES`. Older content still mentions Allen County in its text.
3. Keep `showCoordinatorPhone` and `showRemoteLetter` off until the court approves them.
4. Leave `hearingPlaceName` and `hearingAddress` empty until the court confirms the building.
5. `tests/court.test.js` checks that the flags are off, the hearing place is empty, and no unapproved phone number appears. Update it when a court approves something.

## Reminders: how unsubscribe works

The unsubscribe link in a reminder email opens a confirm page ("Stop court hearing reminders?"). **A GET never changes anything.** Email security scanners open links automatically, and they would otherwise switch reminders off. Only the button on that page (a POST) turns reminders off and shows "You are unsubscribed." A mail app's one-click unsubscribe (a POST with `List-Unsubscribe=One-Click`) also works and returns `{ok:true}`. Bad or missing tokens get 400, and other methods get 405.

## Text reminders (not built)

Text message reminders are not built. They would need:

- a paid texting provider
- carrier registration for automated texts (check the current US rules for registering a campaign)
- opt-in consent wording, shown before any text is sent
- STOP and HELP handling
- a budget (per-message and monthly fees)

The Fishbane et al. study in the team's research found that text reminders reduced missed court dates. That is the reason to consider them, once a court or funder can support the cost and the consent rules.

## Real sharing with court staff (not built)

Today the court staff view shows sample data. A tenant's "share" choice is kept on the page (and in the saved plan, if accounts are on), but nothing is sent to a court. Real sharing would need:

- court staff accounts and roles (who may see which cases)
- the tenant's clear consent, recorded and easy to withdraw
- an audit log of who opened which packet and when
- retention rules (how long a shared packet is kept, and who deletes it)
- row-level security rules for staff, so staff see only shared fields for their own court
- approval from the court's IT and the court itself

The list of fields staff could see is already fixed in `SHARE_FIELDS` in `index.html`, and a test keeps the packet and the consent text in step.

## Team

Team 11: Rutuj Rajesh Bhise, Ryan Cai, Daniel Katz, Hyun Jin Kim, Linger Li, Krish Nagaral, Ethan Tang.
