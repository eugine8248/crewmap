# Social Growth Engine: Quick-Start Implementation (Week 1-12)

**Operator:** Solo founder, Claude Code + agent hierarchy.  
**Goal:** Launch reusable engagement automation, test on first product, measure CAC.  
**Time Commitment:** 3-5 hrs/week initially, drop to 1-2 hrs/week by week 8.

---

## WEEK 1: FOUNDATION (VPS + CORE TOOLS)

### Step 1.1: Spin Up VPS ($10/mo)
```bash
# Create DigitalOcean Droplet or equivalent
# - Image: Ubuntu 22.04 LTS
# - Size: 2GB RAM, 50GB SSD ($10/mo)
# - Region: Closest to you (latency matters for monitoring)

# SSH in and setup:
sudo apt update && sudo apt upgrade -y
sudo apt install -y docker.io docker-compose git curl

# Add your user to docker group (relogin after)
sudo usermod -aG docker $USER

# Verify docker
docker --version   # Should be v24+ for compose v2
```

### Step 1.2: Deploy Postiz (5 min)
```bash
# Clone Postiz repo
git clone https://github.com/gitroomhq/postiz-app.git
cd postiz-app

# Follow official Docker Compose setup
# https://docs.postiz.com/deployment/docker-compose

# Example compose (check docs for latest):
docker-compose up -d

# Access at http://<your-vps-ip>:3000
```

### Step 1.3: Deploy n8n (5 min)
```bash
# Alongside Postiz, add n8n to the same docker-compose:

# Create n8n service definition (or use separate Droplet if RAM tight)
# Minimal: 2GB RAM shared between both is tight; upgrade to 4GB if budget allows

docker-compose up -d

# Access at http://<your-vps-ip>:5678
```

### Step 1.4: Register Social Accounts (30 min)
- Create/connect X (Twitter) account.
- Create/connect Instagram (or reuse existing).
- Create/connect Mastodon account (mastodon.social or self-host).
- Create Telegram bot (via @BotFather on Telegram).
- Create Discord test server (for your product announcements).

### Step 1.5: Postiz OAuth Setup (15 min)
- In Postiz UI, connect X, Instagram, LinkedIn (via OAuth).
- For Telegram: Add bot token (copy from @BotFather).
- For Discord: Add webhook URL (from your server settings).
- For Mastodon: Add personal access token (from Settings → Development).

**Time:** ~90 min.  
**Deliverable:** Postiz + n8n running. Social accounts connected.

---

## WEEK 2: SOCIAL LISTENING + SENTIMENT PIPELINE

### Step 2.1: Set Up RSS Aggregator
**Option A: Feedly (Cloud, Free Tier)**
- Go to feedly.com, sign up free.
- Subscribe to:
  - Your own product's announcement channel (if you have one).
  - 3-5 competitor product announcements.
  - 2-3 trending hashtag feeds (Twitter, Product Hunt).
  - Reddit r/SoloFounders or your niche subreddit (via RSS proxy).
- Create a "Monitoring" collection in Feedly.

**Option B: Miniflux (Self-Hosted, ~$5/mo)**
```bash
# Docker Compose add-on
# Follow https://miniflux.app/docs/installation.html

# Deploy miniflux + PostgreSQL
docker-compose up -d miniflux

# Access at http://<your-vps-ip>:8080
# Add RSS feeds in UI
```

**Recommendation:** Start with Feedly (zero ops). Move to miniflux if you want full control.

### Step 2.2: Build n8n Sentiment Workflow
1. **Trigger:** HTTP webhook (Feedly webhooks new items to n8n).
2. **Extract:** Parse RSS item (title, description, link, source).
3. **Sentiment:** Call MeaningCloud API (free tier).
   - Get free API key: meaningcloud.com → sign up.
   - n8n has built-in MeaningCloud node.
4. **Route:**
   - If sentiment = negative: Write to data store + send Slack notification to founder.
   - If sentiment = positive: Queue for Creator Agent review.
   - If sentiment = neutral: Archive.

**n8n Workflow Template:**
```
[HTTP Webhook: RSS Update]
  ↓
[Extract JSON: Parse RSS item]
  ↓
[MeaningCloud: Analyze sentiment]
  ↓
[IF sentiment < 0] → [Slack notification: "Negative mention: {{item.title}}"]
[IF sentiment >= 0] → [Data store: Append to "engagement_queue"]
```

### Step 2.3: Test with 5 RSS Items
- Manually add 5 test items to RSS feed (or wait for real mentions).
- Verify sentiment scores are reasonable (test on your own products).
- Check that n8n workflow runs without errors.

**Time:** ~90 min.  
**Deliverable:** Feedly/miniflux + n8n sentiment pipeline running. 10 test items processed.

---

## WEEK 3: ENGAGEMENT DRAFTING (CREATOR AGENT)

### Step 3.1: Prompt Template for Creator Agent
Save this in a shared doc or n8n data store:

```
You are a social media engagement specialist for {{PRODUCT_NAME}}.
Your job: Draft engaging, authentic replies to customer inquiries.

Guidelines:
- Keep replies under 280 characters (X limit).
- Link to {{PRODUCT_WEBSITE}} only if relevant.
- Match the tone of the original post (professional, casual, funny).
- If post is negative, acknowledge + offer help (e.g., "We're sorry. DM us details?").
- If post is positive, thank + add a call-to-action (e.g., "Glad you like it! Tell us what feature you'd use next.").

Reply to this post:
{{POST_CONTENT}}

Generate 3 reply options, ranked by likely engagement.
```

### Step 3.2: Manual Testing (Creator Agent)
1. Copy 10 recent posts from your product's mentions (hand-collected).
2. Paste into Claude with the template above.
3. Review 3 reply options per post.
4. Pick the best one. Save to a spreadsheet.

**Metrics to track:**
- Time to draft 1 reply: ___ min.
- Quality self-rating (1-5): ___.
- Would you post this? Yes/No.

### Step 3.3: Approval Gate Setup (Founder)
Create a simple approval workflow:
1. **Data Store (n8n):** Store drafted replies in a JSON file or Airtable.
2. **Friday Review:** 15-min founder session. Review 5-10 drafts.
3. **Decisions:** APPROVE / REWORK / SKIP.
4. **Output:** Move approved to "ready_to_publish" queue.

**n8n Automation:**
```
[Weekly Cron: Friday 3 PM]
  ↓
[Slack notification to founder: "5 engagement drafts ready for review"]
  ↓
[Wait for human action: founder approves in UI]
  ↓
[Move approved items to "ready_to_publish"]
```

**Time:** ~120 min (including manual testing).  
**Deliverable:** Creator Agent prompts documented. Manual drafting working. Approval gate blueprint.

---

## WEEK 4: MANUAL PUBLISHING + MEASUREMENT

### Step 4.1: Daily Publishing Routine (Founder)
**Morning (8 AM, 15 min):**
1. Open Postiz dashboard.
2. Schedule 1-2 posts for today + tomorrow (from approved queue or manually written).
3. Set time spreads (e.g., 9 AM, 12 PM, 6 PM to avoid spam appearance).

**Evening (6 PM, 10 min):**
1. Check @mentions via X search or Instagram DM inbox.
2. Review sentiment via n8n dashboard (count positive/negative).
3. If hot topic detected, consider manual reply or escalate to Creator Agent.

### Step 4.2: Measurement Sheet
Create a Google Sheet or Airtable with these columns:

| Date | Platform | Post Content (first 50 chars) | Impressions | Engagements | CTR | Sentiment | Notes |
|------|----------|-------------------------------|-------------|-------------|-----|-----------|-------|
| 2026-06-09 | X | "Introducing [product]" | 450 | 23 | 5.1% | Positive | Strong interest |

**Data Source:** Each platform's native analytics (X analytics, Instagram insights, etc.). Automate with API if possible; else manual entry 1x/week.

### Step 4.3: CAC Calculation (Week 4 Metrics)
```
Organic Sign-ups This Week: 3
Cost: $10 (VPS only, since founder time is sunk)
Organic CAC = $10 / 3 = $3.33 per sign-up

(This is artificially low; accounting for founder 3 hrs/week @ $50/hr = $150 labor.)
True CAC = ($10 + $150) / 3 = $53.33 per sign-up
(Matches target of $65-95.)
```

**Time:** ~50 min/week (30 min posting, 20 min measurement).  
**Deliverable:** 7-14 posts published. Measurement sheet started. Week 1 CAC estimate.

---

## WEEK 5-8: SEMI-AUTOMATED PUBLISHING

### Step 5.1: Automate Creator Agent (Claude Code)
Instead of manual Claude prompts, wire into n8n:

```
[n8n Webhook: "create_engagement_draft"]
  ↓
[Call Claude API: POST /v1/messages]
  (Pass template + post content)
  ↓
[Parse Claude response: Extract 3 reply options]
  ↓
[Data store: Append to "engagement_queue"]
  ↓
[Slack: Notify founder of new draft]
```

**n8n Node Setup:**
- HTTP Request node: Call Claude API.
- Body:
  ```json
  {
    "model": "claude-opus-4-5-20251001",
    "max_tokens": 500,
    "messages": [
      {
        "role": "user",
        "content": "{{ENGAGEMENT_DRAFT_PROMPT}}"
      }
    ]
  }
  ```

### Step 5.2: Auto-Publish Approved Replies (Safe Platforms Only)
Only MASTODON, TELEGRAM, DISCORD (zero ToS risk):

```
[Approval Gate: Founder marks draft as APPROVED]
  ↓
[Platform === "Mastodon"]: Publish via Mastodon API
[Platform === "Telegram"]: Send via Telegram Bot API
[Platform === "Discord"]: Post via Discord webhook
  ↓
[Log: Post URL + publish time]
```

**Keep Manual:** X, Instagram (hand-paste approved replies).

### Step 5.3: Add Monitor Agent (Weekly)
```
[Weekly Cron: Monday 9 AM]
  ↓
[Check each platform for shadowban indicators]
  ↓
[X: Check if your posts appear in hashtag search]
[Instagram: Check if DM counts reset correctly]
[LinkedIn: Check if reach is trending up or flat]
  ↓
[Slack: Report to founder with 🟢 (good) or 🔴 (investigate)]
```

**Manual Checks:**
- X: Ask a friend to search for one of your recent posts by hashtag. If it doesn't appear, you're shadowbanned.
- Instagram: Check Insights → Reach trend. If flat for 3+ days + you posted daily, likely shadowban.
- LinkedIn: Check profile visit trend. If 0 visitors after 5 posts, investigate.

**Time:** ~30 min/week per platform (can be batched to 1h/week total).  
**Deliverable:** Claude API drafting integrated. Auto-publishing to safe platforms. Monitor agent running.

---

## WEEK 9-12: MULTI-PLATFORM SCALING

### Step 9.1: Choose Winning Platform (Week 9)
**Metrics to compare:**
1. Organic CAC (calculate per-platform breakdown).
2. Engagement rate (comments + shares / impressions).
3. Sentiment distribution (% positive replies).

**Example Scorecard:**

| Platform | Posts | Sign-ups | CAC | Engagement% | Sentiment | Verdict |
|----------|-------|----------|-----|-------------|-----------|---------|
| X        | 12    | 5        | $50 | 6%          | 78% positive | SCALE |
| Instagram| 8     | 1        | $150| 2%          | 85% positive | WATCH |
| Mastodon | 10    | 2        | $75 | 4%          | 90% positive | MAINTAIN |

**Decision Rule:**
- CAC < $100 + Engagement% > 2% = SCALE (add to 4x/week).
- CAC $100-150 + Engagement% = WATCH (keep at 2x/week).
- CAC > $150 or Engagement% < 1% = CUT (pause; reallocate time).

### Step 9.2: Scale Winner (Week 10-11)
**On Your Winning Platform (e.g., X):**
1. Increase posting frequency to 3-4x/day (but stagger over 12+ hours).
2. Add hashtag research (trending in your niche).
3. Unlock X Premium if CAC is positive (1,000 follows/day @ $8/mo).
4. Test different post types: threads, polls, video, text.

**Content Ideas to Test:**
- Founder commentary on industry news (2-3x/week).
- User testimonials / success stories (1x/week).
- Behind-the-scenes of product dev (1x/week).
- Direct CTAs (e.g., "We're hiring" / "Join beta") (1x/week).

### Step 9.3: Measure Attribution (Week 12)
**Tie Sign-ups to Social Channel:**
1. Add UTM params to all product links in social bios + posts.
   - Example: `yourproduct.com?utm_source=twitter&utm_campaign=organic_growth`
2. Check Google Analytics (or product analytics dashboard).
3. Calculate conversion funnel:
   - Click rate: (clicks / post impressions).
   - Sign-up rate: (sign-ups / clicks).
   - Trial-to-paid rate: (paid / sign-ups).

**Example Attribution (Week 12):**
- X: 2,500 impressions → 150 clicks (6% CTR) → 5 sign-ups (3.3% conversion) = $50 CAC.
- Instagram: 800 impressions → 16 clicks (2% CTR) → 1 sign-up (6% conversion) = $150 CAC.

**Decision:** Kill Instagram. Scale X. Launch TikTok if audience matches.

**Time:** ~5-10 hrs/week (content creation + analytics).  
**Deliverable:** 1 winning platform scaled. Attribution model live. Month 1-3 CAC validated.

---

## MONTH 4+: UPGRADE PATH

### Option A: Blotato Integration ($29/mo)
If shipping 2+ products/month:
1. Sign up for Blotato (7-day trial).
2. Connect to n8n via native Blotato node.
3. Workflow: Blog post → Blotato repurposing → multi-format output (Reel, carousel, thread, image).
4. Publish outputs via Postiz.

**Time Saved:** 2-3 hrs/week on content creation.  
**Cost:** $29/mo. **ROI:** Positive if shipping 2+ products/mo.

### Option B: Terraform to CI/CD (Advanced)
Move from manual VPS setup to Infrastructure-as-Code:
1. Terraform + GitHub Actions to auto-deploy n8n + Postiz updates.
2. GitHub Secrets for API keys (X, Instagram, MeaningCloud, Claude).
3. Automated backups (daily n8n workflows exported to GitHub).

**Benefits:** Portable. Reproducible. Safe.

### Option C: Delegate to Subagent (if using Master Agent architecture)
Spin up a dedicated "Social Growth PM" subagent:
- Runs on fixed schedule (e.g., 6 AM daily).
- Autonomously: Scouts RSS, drafts engagement, publishes to safe platforms.
- Founder approval gate still in place (sample 5-10% of actions).
- Reports CAC metrics weekly.

---

## GOTCHAS & FAILURE MODES

| Failure Mode | Cause | Recovery |
|--------------|-------|----------|
| "I got shadowbanned after 2 weeks." | Likely: auto-likes, engagement pod join, or banned hashtags. | STOP all automation. Wait 2-8 weeks + post manually. Check account health daily. |
| "My posts aren't reaching anyone." | Likely: timing (posting outside user active hours), or weak content. | Test different times (9 AM, 12 PM, 6 PM). Get feedback on post copy. |
| "n8n workflow ran 10,000 times overnight." | Bug: Webhook triggered in a loop (n8n → webhook → n8n). | Check workflow logs. Disable trigger. Debug. Re-enable. Add error handling. |
| "Instagram DM bot stopped working." | Oct 2025 rate cap (200/hour). You hit limit. | Monitor DM send count. Don't exceed 150/hour (buffer). Add backoff logic. |
| "Founder forgot to approve drafts for 2 weeks." | Approval gate is manual. No SLA. | Automate approval for "safe" replies (positive sentiment only). Keep human gate for negative. |

---

## SUCCESS CRITERIA

By **End of Week 12**, you should have:

- [ ] 3-5 posts published per week across 2-3 platforms.
- [ ] Organic CAC measured and < $150/sign-up.
- [ ] 1 winning platform identified (CAC < $100).
- [ ] Monitor agent catching shadowban warnings (if any).
- [ ] Approval gate working (founder 15 min/week to review).
- [ ] n8n + Postiz running on $10/mo VPS with zero downtime.
- [ ] Mastodon, Telegram, Discord auto-publishing working.
- [ ] Creator Agent drafting reliably (>80% usable).

**Then:** Choose upgrade path (Blotato, scale winner, or spin subagent).

---

## REPO / CODE CHECKLIST

**VPS Setup (terraform or bash script):**
```bash
# Save this as deploy.sh
#!/bin/bash

set -e

# Prerequisites
sudo apt update && sudo apt upgrade -y
sudo apt install -y docker.io docker-compose git curl jq

# Docker setup
sudo usermod -aG docker $USER
newgrp docker

# Clone Postiz
git clone https://github.com/gitroomhq/postiz-app.git
cd postiz-app
docker-compose up -d

# Clone n8n
cd /opt
git clone https://github.com/n8n-io/n8n.git
cd n8n
docker-compose up -d

# Verify
docker ps

echo "Postiz: http://$(hostname -I | awk '{print $1}'):3000"
echo "n8n: http://$(hostname -I | awk '{print $1}'):5678"
```

**n8n Workflows (export as JSON):**
1. `sentiment-pipeline.json` — RSS → sentiment → data store.
2. `creator-agent.json` — Webhook → Claude API → approval.
3. `auto-publish.json` — Approved drafts → safe platforms.
4. `monitor-agent.json` — Weekly shadowban check.

**Measurement Sheet:**
- Google Sheet or Airtable template linked above.

---

## FINAL CHECKLIST

- [ ] VPS provisioned ($10/mo).
- [ ] Postiz + n8n running.
- [ ] Social accounts connected (X, Instagram, Mastodon, Telegram, Discord).
- [ ] RSS feeds subscribed (Feedly or miniflux).
- [ ] n8n sentiment workflow tested.
- [ ] Creator Agent prompt documented.
- [ ] Approval gate designed (founder Friday review).
- [ ] Monitor agent workflow drafted.
- [ ] Measurement sheet created.
- [ ] Week 1-4 posts published + CAC calculated.
- [ ] Week 9-12 winning platform identified + scaled.
- [ ] Month 4+ upgrade path chosen.

**Total Time Investment:** ~40-50 hours over 12 weeks (3-5 hrs/week).  
**Expected Outcome:** 15-30 organic sign-ups. CAC $50-100. Reusable engine for next 5 products.

---

## NEXT PRODUCT REUSE

Once you ship product #2:
1. **Duplicate n8n workflows** (change product name + link).
2. **Reuse Creator Agent prompt** (edit product details).
3. **Measure CAC on new product** (should be faster; playbook known).
4. **Compare:** Product 1 CAC vs Product 2 CAC. Investigate if different.
5. **Optimize:** Consolidate winning channels across products (e.g., "General indie hacker audience" for both).

**Time per product #2+:** 2-3 hrs/week (no infra setup, just content + monitoring).

