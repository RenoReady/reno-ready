# Ads kit: first homeowner campaign (Facebook + Instagram)

Goal: the first sale, most likely the **$19 7-Day Project Pass**, from homeowners in South East Queensland planning a bathroom over the Christmas break.

## 1. Switch on the Meta Pixel (once, about 10 minutes)
The site already sends the events; it just needs your pixel ID.
1. Go to business.facebook.com → **Events Manager** → **Connect data** → **Web** → **Meta Pixel**. Name it "Reno Ready" and enter `renoready.com.au`.
2. Copy the **Pixel ID** (a long number). Skip Meta's "install code" steps.
3. In **Vercel** → reno-ready → **Settings → Environment Variables**, add `NEXT_PUBLIC_META_PIXEL_ID` = that number (Production), then **Redeploy**.
4. Tell Claude: it checks the live site sends the events.

What Meta sees: ViewContent (opened the design tool), CustomizeProduct (added a photo), Lead (got a preview), InitiateCheckout, Purchase (with the amount). Never photos, designs or anything typed. Only on the live site, never on admin, share links or My Account.

## 2. The campaign (Ads Manager → Create)
- **Objective:** Leads. Conversion location: Website. Conversion event: **Lead** (got a preview). With no sales yet, Meta needs a more frequent event to learn from; switch to Purchase once there are a few sales.
- **Budget:** $12 a day, ad set level, for 14 days (about $170).
- **Location:** Brisbane, Logan, Ipswich, Redland City, Moreton Bay and Gold Coast (people living in, not travelling).
- **Age:** 30–65+. Advantage+ audience on (let Meta find homeowners); no interests needed.
- **Placements:** Advantage+ (automatic).
- **No special ad category** (renovation design isn't housing, credit or employment).

## 3. The ads (one ad set, 3 ads; Meta shows the best one more)
Images are in `creatives/` (rebuild with `python3 marketing/ads/make_creatives.py`).

**Ad A: Proof**: `creatives/proof-4x5.jpg` (+ `story-9x16.jpg` for Stories/Reels)
- Primary text: Thinking about redoing the bathroom? Upload a photo and see your own bathroom renovated in about 30 seconds, with an itemised cost estimate. This one's a real bathroom: the photo, the Reno Ready preview, and the finished job. Your first preview is free.
- Headline: See your bathroom renovated first
- Description: First preview free
- Button: Learn more
- Link: `https://www.renoready.com.au/bathroom?utm_source=facebook&utm_medium=paid&utm_campaign=bathroom-dec&utm_content=proof`

**Ad B: Picture it**: `creatives/before-after-1x1.jpg`
- Primary text: Hard to picture new tiles, a walk-in shower or a floating vanity in your bathroom? Snap a photo, pick the finishes, and Reno Ready shows you your own room done, before you spend a cent on builders.
- Headline: Your bathroom, renovated in 30 seconds
- Description: Try it free
- Button: Learn more
- Link: `https://www.renoready.com.au/bathroom?utm_source=facebook&utm_medium=paid&utm_campaign=bathroom-dec&utm_content=picture`

**Ad C: What will it cost?**: `creatives/proof-4x5.jpg`
- Primary text: Most bathroom renos in Brisbane land between $18,000 and $28,000, but what would yours cost? Upload a photo, choose your finishes, and get a preview of your bathroom plus an itemised estimate you can take to builders.
- Headline: What would your bathroom cost?
- Description: Free preview and estimate
- Button: Learn more
- Link: `https://www.renoready.com.au/bathroom?utm_source=facebook&utm_medium=paid&utm_campaign=bathroom-dec&utm_content=cost`

## 4. Watching it (the daily email does the work)
Visitors from these ads show as source **facebook** in the daily email and admin. "Why people stopped" shows where they drop off.
- **After about $40 (3–4 days):** if nobody has added a photo, the ad isn't the problem to fix first; tell Claude and we look at the landing page together.
- **An ad with clicks but no photos:** pause it; keep the others.
- **Cost per Lead (preview) under ~$5:** good. Under ~$10: OK for now. Over $15: change the image or headline.
- **First sales:** switch the conversion event to Purchase, and consider raising the budget.

## 5. Not yet
- Google Search ads on "bathroom renovation cost Brisbane": next, once Facebook has shown which message works. The cost guides (/costs/…) are the landing pages.
- Builder ads: outreach stays the builder channel for now.
