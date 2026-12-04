# Court Navigator

Plain-English help for people facing eviction in Indiana, and a pre-sorted view for the court staff who support them. Built by Team 11 for the AI for Impact course at Northeastern University.

**Live site:** https://court-nav.netlify.app/

> Student project, not run by any court. Information only, not legal advice.

## The problem

Tenants can lose eviction cases by default before a judge hears their side, often because they do not realize that showing up is what the court requires. In 2024, about 16% of Indiana eviction cases disposed ended in default (Indiana Office of Court Services, Judicial Service Report). Court Navigator focuses on the understanding stage: the tenant has the papers but does not grasp what they require.

## How it works

1. **Scan or open the page.** A QR code printed on court papers opens the site. The code is in this repo as `qr-court-navigator.svg` and `qr-court-navigator.png` and points to `https://court-nav.netlify.app/?from=qr`.
2. **Read the basics (Learn).** Plain-English guides on the 10-day notice, court papers, the first hearing, diversion, and missing a hearing, with source tags.
3. **Make your plan (My plan).** Four short questions produce a hearing countdown, tips for what might get in the way, and a document checklist. Any one answer can be changed without redoing the rest.
4. **Add the hearing to your calendar.** Downloads a standard calendar (.ics) file with the date and three reminders. It contains no name or case details.
5. **Ask a question (assistant).** Answers come only from a small set of court sources and show which. It does not give legal advice, points to 911 and 988 when someone is in danger or distress, and gives an urgent-help reply for lockouts and utility shut-offs.
6. **Court staff view.** An opt-in queue of upcoming hearings with hearing date, accommodation or interpreter needs, reported barriers, flags, and suggested next steps (sample data).

## Accessibility

Text size controls, high contrast, dark mode, read-aloud, large tap targets, keyboard navigation, and a skip link. On desktop the page uses three columns (guide, content, QR code and help). On a phone it stacks.

## What is real today, and what is not

| Part | Status |
|---|---|
| Landing page, guide, plan, calendar download | Working |
| QR code to the live site | Working |
| Assistant | An AI service (Groq) matches each question to an answer written and approved by our team. If it is unavailable, a built-in matcher answers instead. |
| Accounts and saved plans | Optional email sign-in. Saves only plan answers, never chat. Needs setup (see docs/setup-accounts.md). |
| Email reminders | A week before, the day before, and the morning of. Needs setup. |
| Text message reminders | Not built |
| Court staff view | Sample data only. Shows hearing date, accommodation or interpreter needs, and reported barriers. |

## Sources

1. Allen Superior Court, New Eviction Protocol memo (October 10, 2022)
2. Public Allen County eviction dockets (sample cases)
3. Class scenario facts: Indiana 10-day notice, possession decided first, Allen County settlement conference
4. Indiana Small Claims Rule 10(B): default judgment when a defendant does not appear

A court would need to review and approve all wording before real use. Court contact details are placeholders.

## Run it locally

It is a single self-contained file. Open `index.html` in a browser.

## Files

```
index.html               the app (HTML, CSS, and JavaScript)
qr-court-navigator.svg   QR code for printing (vector)
qr-court-navigator.png   QR code (image)
README.md                this file
```

## Team

Team 11: Rutuj Rajesh Bhise, Ryan Cai, Daniel Katz, Hyun Jin Kim, Linger Li, Krish Nagaral, Ethan Tang.
