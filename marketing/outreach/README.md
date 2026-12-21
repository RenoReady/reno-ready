# Builder outreach: how it works

Goal: a first Reno Ready Pro sale (founding member, $29/month) before the end of 2026.

## Who we email (ICP, RIPE)
- **R — Revenue:** about $300k–$5M a year.
- **I — Industry:** bathroom and kitchen renovators first; then renovation builders and kitchen/cabinet makers.
- **P — Prospect:** posts before/afters, sells straight to homeowners, quotes in person, already uses some software.
- **E — Employees:** 1–15 (smaller is fine: the price is low).
- Area: Brisbane, Logan, Redlands, Ipswich, Gold Coast (estimates use QLD pricing).
- Only pick businesses with a clearly identifiable website of their own (not just an Oneflare/Houzz listing). More than 5 Google reviews is a bonus. (Braiden, 22 Nov: 3 of batch 5 were directory-only and had no email.)
- Skip: volume/new-home builders, commercial fit-outs, subcontract-only trades, franchises, anyone outside Australia.

The list: `brisbane-gold-coast-builders.csv` (A = core, B = secondary).

## Email style (Braiden's feedback)
- Open with one line about the business itself, from their website or listing (what they offer, family-run, design in-house). Not "I saw your post".
- Then: "I've been speaking with a few renovators/builders lately, and they all say the same thing: ..." with a pain that fits the business. (True: Braiden has had these conversations.)
- Then the solution in Braiden's words: "I'm a local founder and built Reno Ready to solve exactly that. Upload a photo of the room, select the features your client wants, and you get a before-and-after of their room in seconds, with a cost estimate for the whole project."
- Ask: reply with a photo of a room they're quoting, and Braiden mocks it up for free.
- No "quick question" openers (too salesy). No "with your logo on it". No price in the first email (the $29 founder offer goes in the second message).
- Always end with: Not for you? Just reply "no thanks" and I won't email again. (Spam Act opt-out.)
- Bold two phrases for skimmers, no more: the pain point and the free mock-up ask.
- Sign off "Cheers, Braiden", then the opt-out line. Create Gmail drafts with includeSignature: true so Gmail adds the saved signature (checked 11 Nov: it has the logo and no stray text). Don't paste the signature HTML into the draft: the Gmail tool strips external images, so the logo goes missing (batch 1 went out without it).

## Tracking link
- One link per email, in the solution paragraph: "You can see how it works at www.renoready.com.au/b/<business-code>" (e.g. /b/tpk-bathrooms). Clicks show in admin as source "outreach-<business-code>".
- The Gmail tool wraps every link in a google.com redirect (recipients outside Gmail can see a "Redirect notice" page). Before scheduling, Braiden clicks the link in the draft, chooses Change, and pastes the clean https://www.renoready.com.au/b/<code> address.

## Sending
- 5 a day, from braiden@renoready.com.au in Gmail. Not through Resend: Resend is for the site's own emails and doesn't allow cold email.
- With the Gmail connector: Claude creates the drafts; Braiden uses Schedule send.
- Time: weekdays 6:45–7:15am Brisbane time, a few minutes apart. (Gmail uses the laptop's time zone: NZ is 3 hours ahead of Brisbane in November.)
- Log each send in the CSV; follow up once after 4 days.

## Batches
- `batch-1.md`: the first 5 (style approved, waiting on email addresses).
- Batch 7 (13 Dec): The Kitchen Shop, Millennium, Verto, Peter Poulsen, rewritten in v4 with a project-page line, scheduled for Mon 14 Dec.
- Batch 8 (13 Dec): Brisbane Bathroom Builders, Redlands Renovations, DHS Builders, HEW Projects, Gold Class Renovations (new, emails from search results; websites aren't reachable from the cloud session).
- v4 now includes: "Each job also gets its own project page, so the design, estimate, questions and sign-off sit in one link instead of a string of texts."

## Template v2 (from batch 5): image in the email
No replies after ~17 businesses and 15 follow-ups with v1, so v2 shows the result inside the email.
- Subject: "Clients going quiet after the quote?"
- Opening line about the business, then: "I've been speaking with a few renovators lately, and the same thing keeps coming up: **clients go quiet after the quote because they can't picture the finished room.**"
- "So I built Reno Ready. Here's a real bathroom: the photo before, its Reno Ready preview, and the finished job:" then the inline image `proof-bathroom.jpg` (attach inline, `cid:att0`).
- "You upload a photo of the room, pick the finishes with your client, and they see their own room transformed in seconds, with an itemised cost estimate."
- "**Send me a photo of a room you're quoting and I'll mock it up for free.** Or try it yourself at www.renoready.com.au/b/<code>"
- Then sign-off, signature (includeSignature), opt-out line.
- `proof-bathroom.jpg` is before / preview / finished job (1220×540). The preview is a real Reno Ready render, with the rug changed to a plain teal mat in AI Studio (20 Nov). It matches the finished job: stone tiles, blue feature wall, gold-framed screen. The render on its own: `marketing/showreel/assets/preview-teal.jpg` (also on the home page slider).
- Prestige (info@prestigetilinganddesign.com.au) bounced: no such mailbox.

## Template v3 test: "your own job, mocked up" (week of 30 Nov)
Braiden approved trying this on about 5 of the most promising businesses.
- Take a "before" photo from the business's own website or Instagram (a job in progress or an old room), run it through Reno Ready, and send them the result: their own before beside the Reno Ready preview.
- One-to-one only. Never publish their photo or use it anywhere else.
- Short email: "I ran one of your before photos through Reno Ready. Here's what your client would have seen at the quote:" then the image, then the "try it on your next quote" line and the /b/<code> link.
- Compare replies and /b/ clicks with v2 (template v2, batches 5–7).

## Template v4 (from batch 8): short, with a yes/no question
After ~25 businesses with v1/v2: about 12% clicked, nobody replied. Interest is there, but "send me a photo" is too much effort for a first reply. v4 is about 4 lines and ends with a question that takes one word to answer.
- Subject: "Quick mock-up for {Business}?" (or keep "Clients going quiet after the quote?")
- Body:
  > Hi {Name / there},
  >
  > {One line about the business.} I built Reno Ready: you upload a photo of the room, pick the finishes, and the client sees their own room renovated in seconds, with an itemised estimate.
  >
  > Here's a real one: {inline proof-bathroom.jpg}
  >
  > **Worth a look for your next quote?** www.renoready.com.au/b/{code}
  >
  > Cheers, Braiden
  > Not for you? Just reply "no thanks" and I won't email again.
- Follow-up after 4 days: "Want me to mock up one of your current quotes, free? Just reply yes and I'll tell you what to send." Plus the founder line ("$29 a month instead of $49 for your first year"). Until 6 Dec 2026 it said "kept for as long as you stay on"; if anyone who got that version signs up, honour it.
- Anyone who clicks: they get the v3 "your own job, mocked up" email instead of the standard follow-up, and Braiden calls them if their number is listed.

## After the first email
Changes that only touch marketing/ don't trigger a Vercel build (vercel.json ignoreCommand), so they don't use up deployment storage.

Post-call emails, meeting invites, confirmations, texts, reschedules, replies and the January A/B/C test: `templates.md`.

## Making mock-ups from Claude (scripts/reno-render.ts)
The cloud environment has the Gemini key as GEMINI_API_KEY (added 5 Dec), so Claude can run a preview the same way the site's Generate does:
`npx tsx --tsconfig tsconfig.json scripts/reno-render.ts --photo before.jpg --room bathroom --style warm-minimalist --note "..." --out after.jpg`
Shrink the photo to about 1600px first. Each run uses Google AI credit, like one preview on the site.

## Template v5 (January 2027): free leads, one renovator per area
After ~35 businesses across v1–v4 (about 12% clicked, nobody replied), the problem looked like the offer, not the wording: every version asked a builder to try software. v5 offers jobs instead, which is what a builder Braiden spoke to said would be most valuable (Reno Ready as a lead platform).
- Honest about where we are: it doesn't claim leads we don't have yet. "I'm choosing the first renovators now."
- Free, one renovator per area (scarcity), and the answer is one word.
- No tracking link (nothing to fix before sending). Inline image: `example-lead.jpg`, an example lead card (our own sample bathroom s3, before and the Modern design), clearly labelled "Example".
- Subject: "Bathroom enquiries in {area}?" (or kitchen/renovation to suit the business)
- Body:
  > Hi {Name / there},
  >
  > {One line about the business.}
  >
  > I'm a Brisbane founder and I've built Reno Ready. Homeowners photograph their bathroom, design the new one and get a cost estimate. When they're ready for quotes, I pass them to one renovator in their area, with the photo, chosen finishes and budget already sorted. Here's what one looks like: {example-lead.jpg}
  >
  > **I'm choosing the first renovators now, and it's free while I'm getting started.** Would you like to be the one for {area}?
  >
  > Cheers, Braiden
  > Not for you? Just reply "no thanks" and I won't email again.
- Businesses that got an earlier version open with: "I emailed a few weeks back about Reno Ready. I've changed what I'm offering, and I think this suits {them} better."
- Follow-up after 4 days: "Just checking whether you'd like {area} bathroom enquiries from Reno Ready. It's free, with no lock-in. A one-word reply is fine."
- If they say yes, ask: the suburbs they cover, the jobs they want (bathrooms, kitchens or both), their minimum job size, and the best phone or email for leads.
- Areas are first in, first served. Keep each area to one business (split by suburb or job type if two overlap).

### Areas offered so far (v5 drafts, 14 Dec, to send in January)
| Business | Area offered |
|---|---|
| Brisbane Bathroom Builders | Ipswich |
| Redlands Renovations | the Redlands |
| DHS Builders | Brisbane's southside |
| HEW Projects | Logan |
| Gold Class Renovations | Gold Coast kitchen and home renos |
| Budget Bathrooms (clicked v2) | Gold Coast bathrooms |
| Craftbuilt Kitchens (clicked v2) | kitchens in Brisbane's inner south |
| ACC Building | Albany Creek and the Hills district |

The v4 drafts for batch 8 were deleted and replaced by these (never sent). Suggested send: Tue 12 Jan (the first 5) and Wed 13 Jan (Budget Bathrooms, Craftbuilt, ACC), 6:45–7:15am. Next: the other ~25 businesses from v1–v4 get v5 once the first replies show whether it works.
