# Social Growth & Engagement Automation Engine for Solo Founders
## Research: Tooling, Techniques, ToS Limits, and Agentic Wiring

**Date:** June 2026  
**Operator Profile:** Solo developer, Claude/AI agent hierarchy, ships $0-deploy micro-SaaS, trilingual (EN/CN/MS), targets indie/global + SEA markets.  
**Mission:** Design reusable, mostly-automated marketing engine to acquire users cheaply + organically. Not product evaluation; pure automation engineering.

---

## EXECUTIVE SUMMARY

**Safe Automation = Posting Only. Engagement Automation is Account-Death.**

The global state of social media automation in 2025-2026 has bifurcated sharply:
1. **Official API + Content Scheduling** → Safe, within ToS, freemium pricing ($0-30/mo).
2. **Engagement Bots** (auto-replies, auto-likes, follow/unfollow, engagement pods) → Banned everywhere, 90%+ detection, instant suspension.

**Cost Reality:** Organic CAC via automation is $65-95/user (matches paid; automation saves founder TIME, not labor cost). Expect 60-day runway before first paid sign-ups from social.

**Best-in-Class Engine (Month 1-2, $10/mo):**
- **Posting:** Mastodon (federated, zero ToS risk) + Discord bot + Telegram bot. OR Postiz (open-source, 30+ platforms, MCP-ready for Claude Code).
- **Social Listening:** RSS aggregator (Feedly free) + sentiment analysis (MeaningCloud free API).
- **Engagement:** Claude Code drafts replies; founder copy-pastes (no automation here).
- **Scaling:** Unlock official APIs (X, Instagram, TikTok) ONE AT A TIME. Deploy on $10/mo VPS (n8n + Postiz self-hosted).

---

## PLATFORM-BY-PLATFORM TRUTH TABLE

### X / TWITTER
**Posting Automation:** ✅ Official, safe, cheap.  
- **Pricing:** Pay-per-use: $0.01/post, $0.005/read. No monthly minimum.
- **Rate Limits:** 2,400 posts/day (rolling 30-min window ~50), 400 follows/day (free), 1,000/day (Premium $8/mo).
- **Engagement Automation:** ❌ FORBIDDEN. AI-generated replies require pre-approval from Twitter (NOT via developer portal; email required). No guarantees approved.
- **Detection:** Real-time feed-scanning for inauthentic behavior. March 2026 ban wave: thousands suspended for engagement pod membership + bot-like timing.
- **Shadowban Triggers:** Follow/unfollow churn (100+/day), engagement pods, banned hashtags, auto-likes/retweets. Detection: Ask friend to search your hashtag; if your post doesn't appear, you're shadowbanned.
- **Safe Strategy:** Post 2-4x/week via official API. Monitor @mentions manually or via RSS. Draft replies in Claude, publish manually or via approved workflow.

### INSTAGRAM / META
**Posting Automation:** ✅ Partially safe (official APIs only).  
**DM Automation:** ⚠️ Heavily restricted as of Oct 2025.
- **Rate Limits:** DM cap dropped 96%: 5,000→200/hour (Oct 2025 reduction). Only send DMs to users who engaged with you in last 24h (comment, story reply, inbound DM).
- **Engagement Automation:** ❌ Browser bots + scrapers are instant ban. Official API messaging within rate limits + ToS is OK IF recipient recently engaged.
- **Cold DM Ban:** Unsolicited DMs to non-engagers = account restriction/ban.
- **Detection:** Meta AI flags password-shared bots, deprecated message tags, scraping, browser automation. No official detection % published, but enforcement is aggressive.
- **Safe Strategy:** Post 1-2x/day via Graph API scheduling. Respond to comments manually or via approved API (within 200/hour budget). Use Reels (video) for algorithmic lift.

### LINKEDIN
**Posting Automation:** ✅ Official API safe.  
**Engagement Automation:** ❌ All third-party bots banned. Engagement pods 97% detected.
- **Rate Limits:** Not published; inference: 5-10 posts/day safe. No DM automation available.
- **Pod Detection:** 97% ML accuracy. Sequential engagement + reciprocity patterns + timing consistency = instant shadow ban + reach suppression.
- **Connection Request Spam:** >5 daily cold requests = temporary action ban (can't send messages/requests for 1-7 days).
- **Scraping:** Explicitly forbidden. Browser-based bots = account suspension.
- **Safe Strategy:** Publish 2-3x/week via official API. NO engagement automation. NO bots. Grow through genuine content + organic engagement.
- **Organic CAC Expected:** $65-95 per signup (same as paid; automation saves time, not spend).

### REDDIT
**Posting Automation:** ⚠️ Gated behind 2-4 week pre-approval (as of Nov 2025).  
**Engagement Automation:** ❌ Banned.
- **Pre-Approval Mandatory:** All API access (even personal hobby projects) requires explicit approval since Nov 2025. Application time: 2-4 weeks. Approval not guaranteed.
- **Rate Limits:** 60 req/min OAuth baseline. 1 post per 5.5 min for accounts <30 days old.
- **Vote Manipulation:** 10+ rapid votes in 60s = permanent flagging.
- **Data Training Ban:** No ML training on Reddit data allowed, commercial or non-commercial. Applies to AI fine-tuning.
- **Community Rules:** Each subreddit has unique culture + enforcement. No universal automation strategy works.
- **Verdict for Solo Founder:** SKIP. Pre-approval friction + subreddit-specific rules + no engagement automation = not worth the time. Exception: If subreddit is explicitly your user base (e.g., r/SoloFounders for a founder tool).

### TELEGRAM
**Posting + Engagement Automation:** ✅ Fully safe if within rate limits. No ToS bans on bots.
- **Rate Limits:** 30 msgs/sec global per bot token. 1 msg/sec per individual chat. Adaptive rate-windowing coming 2026-Q3 (bot score 0-1000 reputation system).
- **Cold DM Rules:** Lax compared to X/Instagram. No "recent engagement" requirement. BUT 20% report-to-impression ratio kills bot reputation score.
- **Setup:** Self-hosted via python-telegram-bot or telebot. Zero approval required.
- **Safe Strategy:** Use for owned communities (product Discord mirror, user chat group). Post 2-3x/day. Monitor replies + auto-reply templates OK (e.g., "Thanks for interest, follow link X").
- **Multi-Account:** Possible (separate bot tokens per account).

### TIKTOK
**Posting Automation:** ⚠️ Official API exists but severely limited.  
**Engagement Automation:** ❌ Undocumented; do not automate.
- **Content Posting API:** 25 videos/account/day max. OAuth 2.0. Video files ≤1GB MP4.
- **Engagement Data:** Research API academic-only (non-commercial). ToS bans automated access, but courts ruled ToS ≠ CFAA.
- **Engagement Automation:** Zero official API. TikTok algorithm is opaque; no engagement automata documented.
- **Safe Strategy:** Post 2-3x/week manually. Focus on organic algorithm (duets, sounds, trends). Engagement automation = too risky + effort > reward.
- **Verdict:** Use TikTok as a content DUMPING GROUND from Reels/YouTube Shorts (repurposed). Don't build TikTok-first campaigns.

### DISCORD
**Posting + Engagement Automation:** ✅ Safe inside owned communities.
- **Rate Limits:** No published limits on bot-to-channel messaging. Per-user DM limits exist but undocumented.
- **Setup:** discord.js, discord.py. No approval required.
- **Engagement Automation:** OK inside your own servers. Cold DMs to other users = risky (spam perception).
- **Safe Strategy:** Build bot for your product's Discord community. Auto-welcome, auto-role assignment, command responses. NO unsolicited DMs to other communities.

### MASTODON / ACTIVITYPUB
**Posting + Engagement Automation:** ✅ Fully safe. Federation = zero ToS enforcement.
- **Setup:** Join public instance (mastodon.social, etc.) or self-host ($10-20/mo VPS). ActivityPub protocol = open, no proprietary bans.
- **Growth Reality:** Instance size 1k-10k users (vs X 300M+). Audience density 100x lower.
- **Bot Automation:** Fully permitted. No ToS bans on bots.
- **Federation:** Posts federate to 1,000+ compatible platforms. BUT engagement limited to Mastodon network + small instances.
- **Use Case:** Niche communities (indie hackers, engineers, privacy advocates, devs). NOT for mass growth.
- **Verdict:** Include in multi-platform strategy but expect 10% CAC conversion vs X/TikTok. Good for BRAND PRESENCE in decentralized web.

### WEIBO / DOUYIN / XIAOHONGSHU (China)
**Automation Status:** ❌ No REST APIs for engagement. Enterprise partnerships only.
- **Weibo:** Official Sina API exists but is legacy + enterprise-only. No open automation layer.
- **Douyin:** ToS explicitly bans automated access. Requires enterprise Qianchuan ads platform (ByteDance partner ecosystem).
- **Xiaohongshu (RED):** No public API.
- **Verdict for Solopreneur:** SKIP automation. If entering China market, post manually 1-2x/week or hire CM ($200-400/mo locally). Automation ROI negative.

---

## TOOLING LANDSCAPE: BUILD vs USE vs SKIP

### SCHEDULING + CONTENT DISTRIBUTION

**POSTIZ** (Open-Source, github.com/gitroomhq/postiz-app)
- **What:** Agentic social media scheduler. Supports 30+ platforms (X, Bluesky, Mastodon, Discord, TikTok, LinkedIn, Instagram). Self-hosted on Docker.
- **MCP Integration:** Ready for Claude Code. CLI agent-compatible.
- **Cost:** $0 (software). $5-10/mo VPS (DigitalOcean, Vultr).
- **Verdict:** USE. This is the CORE tool. Wire it into Claude Code via Postiz CLI commands.
- **Example Command:** `postiz schedule --content "Hello world" --platform twitter --time "2026-06-09T08:00Z"`

**N8N** (Open-Source, n8n.io)
- **What:** Visual automation platform. 574+ social media templates built-in. Self-hosted on $5-10/mo VPS.
- **Comparison to Zapier/Make:** Zero per-task pricing (unlike Zapier $0.50+ per action, Make similar). No usage caps.
- **Cost:** $0 (software) + $5-10/mo VPS.
- **Verdict:** USE. Deploy alongside Postiz for complex workflows (routing, delays, multi-step orchestration).
- **Example Use:** RSS feed → sentiment analysis → route to founder inbox if negative, else queue for automated reply.

**BLOTATO** ($29-499/mo)
- **What:** AI content engine. Auto-generates captions, carousels, videos (with ElevenLabs voiceovers). Native n8n/Make nodes. MCP-ready for Claude.
- **Cost:** $29/mo Starter, $97/mo Creator, $499/mo Agency. 7-day trial.
- **Verdict:** USE for solopreneurs shipping 5+ micro-SaaS per year. SKIP if shipping <2 per year (ROI unclear).
- **Reasoning:** Blotato saves 2-3 hrs/week on creative. At $29/mo, break-even is ~60 hrs of content creation / year. Most solo founders don't clear that.

**ZAPIER** ($20-50/mo)
- **What:** 7,000+ integrations. Simple UX. Best for one-off automations.
- **Cost:** $20-50/mo (per-task pricing on free tier is $0.50/action; adds up fast).
- **Verdict:** SKIP for social media automation. n8n or Make is cheaper at scale.

**MAKE.COM** ($15-99/mo)
- **What:** Visual canvas (better than Zapier). 60% cheaper than Zapier for complex logic.
- **Cost:** $15-99/mo depending on execution volume.
- **Verdict:** USE if founder wants cloud-hosted (no server ops). Otherwise, n8n is cheaper long-term.

---

### SOCIAL LISTENING + SENTIMENT ANALYSIS

**MEANINGCLOUD** (Free tier, no trial required)
- **What:** Sentiment analysis API. Text classification, entity extraction. Free tier covers ~10k API calls/month.
- **Cost:** Free (generous, continuous free tier, not time-limited trial).
- **Accuracy:** English >85%. Non-ASCII/slang: 60-70% (test on real data first).
- **Verdict:** USE for engagement routing. Example: If comment sentiment = negative, route to founder inbox instead of auto-replying.

**APPHERA** (Open-Source, github.com/nikoma/apphera-core)
- **What:** Monitoring + engagement + reputation management. AGPL v3 (includes SaaS clause).
- **Cost:** $0 (software). $10/mo VPS if self-hosted.
- **Verdict:** USE alongside Postiz for comprehensive listening.

**SOCIOBOARD CORE** (Open-Source, github.com/socioboard/Socioboard-5.0)
- **What:** Social management + analytics. Supports 9 networks. MongoDB-backed. 20,000+ users.
- **Cost:** $0 (software). $10/mo VPS.
- **Verdict:** USE as lightweight alternative to Apphera if UI matters to founder.

**URL ENGAGEMENT MONITOR** (Open-Source, github.com/kasperwelbers/url_engagement_monitor)
- **What:** Real-time tracking of social media engagement scores for URLs on RSS feeds.
- **Cost:** $0.
- **Verdict:** BUILD into Postiz pipeline for tracking which product announcements resonated.

**SPROUT SOCIAL / HOOTSUITE / MELTWATER** ($100-500/mo)
- **What:** Enterprise listening tools. Historical data, team collaboration, reporting.
- **Cost:** High. Only justified for multi-person teams or 10+ social accounts.
- **Verdict:** SKIP for solo founder.

---

### MULTI-ACCOUNT MANAGEMENT + ANTI-DETECTION

**ROTATING RESIDENTIAL PROXIES** ($20-50/mo)
- **Providers:** NodeMaven, PlainProxies, Multilogin, ProxySight.
- **What:** Hourly IP rotation + geo-targeting. Mitigates platform tracking if running multiple accounts.
- **Verdict:** SKIP if using only official APIs (no need; platforms don't penalize). USE only if running 5+ accounts per platform without API support (risky edge case).

**ANTI-DETECT BROWSERS** ($15-30/mo, e.g., Multilogin, NestBrowser)
- **What:** Isolated browser sessions with per-account device fingerprints.
- **Verdict:** SKIP. Anti-detect is only needed for scraping / browser automation, which are banned anyway. Official APIs don't care about fingerprints.

---

### DIRECT API INTEGRATIONS

**X (TWITTER) API v2**
- **Posting:** $0.01/post, $0.005/read. Freemium.
- **Engagement Automation:** Requires pre-approval (not guaranteed).
- **Verdict:** USE for posting. SKIP engagement automation.
- **Build or Use:** Integrate via Postiz (USE) + n8n REST node (USE).

**INSTAGRAM GRAPH API**
- **Posting:** Free, rate-limited.
- **DM Automation:** 200/hour, recent engagers only.
- **Verdict:** USE for posting. SKIP cold DM campaigns.
- **Build or Use:** Integrate via Postiz (USE).

**LINKEDIN API (Content)**
- **Posting:** Free, no published rate limit.
- **Verdict:** USE for posting. SKIP all engagement.
- **Build or Use:** Integrate via Postiz (USE).

**TELEGRAM BOT API**
- **Posting:** 30 msgs/sec global, 1 msg/sec per chat.
- **Verdict:** USE for owned communities.
- **Build or Use:** Build custom bot in Python (BUILD) or use existing libraries + Claude Code orchestration.

**DISCORD BOT API**
- **Verdict:** USE for owned communities.
- **Build or Use:** BUILD using discord.py + Claude Code orchestration.

**TIKTOK CONTENT POSTING API**
- **Limit:** 25 videos/day.
- **Verdict:** USE for scheduling only. SKIP engagement.
- **Build or Use:** Integrate via Postiz if it supports TikTok (check latest; integration may be sparse).

**REDDIT API**
- **Pre-Approval:** Mandatory (2-4 week wait).
- **Verdict:** SKIP for most solo founders.

---

## ARCHITECTURE: WIRING INTO CLAUDE AGENT HIERARCHY

### CONTROL FLOW

```
┌─────────────────────────────────────────────────────┐
│ Master Agent (Claude Opus, daily sync)              │
│ Role: Orchestrate workflow + human approval gates   │
└────────┬────────────────────────────────────────────┘
         │
         ├─→ Scout Agent (Haiku, every 15 min)
         │   Role: Monitor RSS feeds + @mentions
         │   Output: Sentiment-tagged mentions to n8n inbox
         │
         ├─→ Creator Agent (Opus, async on demand)
         │   Role: Draft engagement hooks + replies
         │   Tools: Claude API + MeaningCloud sentiment
         │   Output: Draft queued in n8n data store
         │
         ├─→ Approval Gate (HUMAN, founder review)
         │   Role: Sample 5-10% of drafts daily
         │   Decision: APPROVE / REWORK / SKIP
         │
         ├─→ Publisher Agent (Haiku CLI, every 1 hour)
         │   Role: Execute approved posts via Postiz + n8n
         │   Tools: Postiz CLI, n8n REST API
         │   Output: Posts published + metrics logged
         │
         └─→ Monitor Agent (Haiku weekly)
             Role: Check shadowban status, rate limits, health
             Tools: Platform APIs (read-only)
             Action: Alert if restrictions detected
```

### IMPLEMENTATION CHECKLIST

**Week 1: Foundation**
1. Deploy Postiz on DigitalOcean $10/mo VPS.
2. Deploy n8n on same VPS.
3. Wire Postiz + n8n to Claude Code via MCP (Postiz CLI + n8n REST nodes).
4. Test: Schedule 1 test post via `postiz schedule --content "Test" --platform twitter`.

**Week 2: Social Listening**
1. Set up RSS aggregator (Feedly free or miniflux).
2. Subscribe to 5-10 sources (competitor product announcements, trending hashtags, @mentions).
3. Build n8n workflow: RSS feed → MeaningCloud sentiment → data store.
4. Test: Manually review 10 items, verify sentiment tagging.

**Week 3: Engagement Routing**
1. Build Creator Agent (Haiku) that reads inbox + drafts replies.
2. Draft templates for 3 reply types (product inquiry, bug report, compliment).
3. Approval gate: Founder reviews all drafts on Friday (5-10 min / week).
4. Test: Manually copy-paste 2 approved replies to social platforms.

**Week 4: Scaling**
1. Auto-publish approved replies via n8n webhook (only to safe platforms: Mastodon, Telegram, Discord).
2. Add weekly monitor agent (shadowban check).
3. Measure: Track # drafts/week, approval rate, organic CAC.

**Week 5+: Unlock Official APIs**
1. Choose 1 winning platform (X, Instagram, or TikTok).
2. Get API access (apply if needed).
3. Integrate via Postiz or custom n8n node.
4. Scale posting to 2-3x/day on winning platform.
5. Measure CAC on that platform. If positive, expand.

---

## COST BREAKDOWN: YEAR 1

| Item | Cost | Notes |
|------|------|-------|
| Postiz + n8n VPS | $120/yr | DigitalOcean $10/mo |
| Blotato (optional) | $348/yr | $29/mo Starter; only if shipping 5+ products/yr |
| Rotating proxy (skip initially) | $0 | Only add if running 5+ accounts per platform |
| X Premium (optional) | $96/yr | $8/mo for 1,000 follows/day; only if growth-focused |
| **TOTAL** | **$120-564/yr** | Depending on product velocity + growth strategy |

**Organic CAC:** $65-95/user (from research; not spend, but time-equivalent labor).  
**Breakeven:** 20-30 sign-ups from organic social = time investment paid for by software costs.

---

## WHAT NOT TO BUILD (SKIP)

1. **Custom scraper for X/Instagram/LinkedIn:** Banned. Use official APIs.
2. **Engagement pod bot:** Instant suspension. 97% detection on LinkedIn; >90% on X/Instagram.
3. **Follow/unfollow automation:** Account death. SKIP entirely.
4. **Multi-account browser automation:** Anti-detect browsers + proxies don't help if ToS is violated. SKIP.
5. **TikTok engagement bot:** Undocumented API. Too risky. SKIP.
6. **Reddit automation pre-approval:** 2-4 week friction. Unless subreddit is core user base, SKIP.
7. **AI-generated DM campaigns (cold outreach):** Shadowban + detection >90%. SKIP.
8. **Upvote/retweet automation:** Instant flags. SKIP.

---

## ANTI-PATTERNS: WHERE AUTOMATION DIES

### SHADOWBAN DEATH SPIRAL
- **Trigger:** Auto-likes, auto-retweets, engagement pods, banned hashtags, follow/unfollow churn >100/day.
- **Detection:** X real-time, LinkedIn >97% accuracy, Instagram aggressive.
- **Recovery:** 2-8 weeks if you stop + don't appeal. Permanent if repeated.
- **Safe Path:** Post only. Manual engagement. No bots.

### RATE LIMIT CLIFF
- **Oct 2025:** Instagram DM cap: 5,000→200/hour (96% reduction).
- **Q3 2026:** Telegram adaptive windows (bot score 0-1000).
- **No "Burst" Strategy:** Rate limits are hard. No way to "batch" requests to avoid.
- **Monitoring:** Daily check remaining quota. Alert if >80% consumed.

### COLD DM BAN
- **X, Instagram, LinkedIn:** DMs to non-engagers = shadowban + account restriction.
- **Telegram:** Lax but 20% report ratio kills reputation.
- **Reddit:** Pre-approval needed; still can't cold DM.
- **Safe:** Only reply to recent engagers (last 24h) or opt-in lists.

### APPROVAL TRAP
- **X:** AI-reply automation needs pre-approval; no SLA, no guarantee.
- **Reddit:** All API access pre-approval since Nov 2025 (2-4 weeks).
- **TikTok:** Research API academic-only.
- **Plan:** Lead time. Apply 4 weeks before product launch if planning engagement bots.

### COST BLEED
- **Proxies ($20-50/mo) + anti-detect ($15-30/mo) + API overage ($100+/mo) = $200+/mo fast.**
- **Multi-account not worth it:** If running 10+ accounts per platform, infrastructure cost > CAC benefit.
- **Minimize:** 1-2 accounts per platform. Use official APIs. SKIP anti-detect if not doing browser automation.

### SENTIMENT FALSE POSITIVES
- **MeaningCloud English:** >85% accuracy. Non-ASCII/slang: 60-70%.
- **Impact:** False-negative sentiment → auto-reply to angry customer, worse outcome.
- **Fix:** Test on 50 real comments from your product before trusting routing.

### WEBHOOK INVISIBILITY
- **n8n failures:** Can fail silently if payload >6MB or API key rotates.
- **Fix:** Set up dead-letter queue + daily error summary in founder inbox.

---

## SAFE PLAYBOOK: DAY 1 TO MONTH 3

### PHASE 1: MANUAL + FOUNDER REVIEW (WEEK 1-2)
- Post 2-3x/week manually via web UI.
- Monitor @mentions manually (set Gmail alerts).
- Draft replies in Claude; founder pastes them manually.
- Cost: $0. Time: 3-5 hrs/week.

### PHASE 2: SEMI-AUTOMATED DRAFTING (WEEK 3-4)
- Deploy Scout Agent (Haiku) to monitor RSS feeds.
- Deploy Creator Agent to draft replies (human approval gate).
- Founder reviews 5-10 drafts/week (Friday, 10 min).
- Still manual copy-paste to social platforms.
- Cost: $10/mo VPS. Time: 4-6 hrs/week.

### PHASE 3: FULL ORCHESTRATION (WEEK 5-8)
- Wire Postiz + n8n for posting automation.
- Auto-publish approved replies to safe platforms (Mastodon, Telegram, Discord).
- X/Instagram: Manual or API (if approved).
- Add Monitor Agent (weekly shadowban check).
- Cost: $10/mo VPS. Time: 2-3 hrs/week.

### PHASE 4: MULTI-PLATFORM SCALING (WEEK 9-12)
- Measure CAC on each platform (organic CAC target: $65-95/user).
- Kill platforms with negative ROAS.
- Scale winner (X or TikTok) to 3-4 posts/day.
- Add premium tier if founder wants (X Premium $8/mo for 1,000 follows/day).
- Cost: $10-40/mo. Time: 2-3 hrs/week.

### PHASE 5: BLOTATO GRADUATION (MONTH 4+)
- If shipping 2+ products/month, add Blotato ($29/mo) for video/carousel generation.
- Repurpose long-form content (blog, YouTube) → short-form (Reels, Shorts, TikTok).
- Expect 3x faster content pipeline.
- Cost: $40/mo. Time: 1-2 hrs/week.

---

## GLOBAL SOURCING: BEST-IN-CLASS BY REGION

### NORTH AMERICA
- **X/Twitter:** Posting API native, engagement bans strong.
- **Instagram:** DM caps aggressive (200/hr), good for repurposed Reels.
- **TikTok:** 25-video/day cap; best for UGC creators.
- **Reddit:** Pre-approval friction; most solo founders skip.
- **Mastodon:** Niche but growing; indie hacker audience.

### EUROPE
- **LinkedIn:** Stricter enforcement (97% pod detection). Use official API only.
- **Bluesky:** Decentralized, open protocol (similar to Mastodon). Growing niche.
- **Mastodon:** Strong presence (FOSDEM 2026 engagement high).
- **X:** Still dominant but regulatory pressure increasing.

### ASIA (EXCLUDING CHINA)
- **Telegram:** Dominant in SE Asia (VN, TH, ID). STRONG alternative to social media.
- **WhatsApp Business API:** Official API for messaging; not social but good for product updates.
- **LINE (Japan):** Official API, niche but strong in JP market.
- **WeChat (International):** Official partners only; most solopreneurs can't access.

### CHINA
- **Weibo / Douyin / Xiaohongshu:** No REST automation. Hire CM ($200-400/mo) or don't enter.
- **Enterprise Only:** ByteDance Qianchuan, Weibo Official Partner Portal.

### RECOMMENDATION FOR TRILINGUAL FOUNDER (EN/CN/MS)
1. **Launch in EN first** (global indie market). Use X + Discord + Mastodon + Telegram.
2. **Add MS (Malaysia/Singapore)** at 50 sign-ups. Add Telegram broadcast + WhatsApp Business (if SMS budget exists).
3. **Skip China** unless market traction justifies hiring CM + translation work.

---

## MEASUREMENT: WHAT TO TRACK

**Weekly:**
- # Posts published (by platform).
- Engagement rate (likes/comments per post).
- CTR to product (clicks in bio links).
- Sentiment distribution (positive/neutral/negative replies).

**Monthly:**
- Organic sign-ups from social (by platform).
- Organic CAC = (total software cost + founder time-value) / sign-ups.
- Shadowban/rate-limit alerts (count + cause).
- Draft approval rate (% drafts approved vs rejected).

**Target Benchmarks (Month 1-3):**
- Organic CAC: $65-95 per sign-up (same as paid social).
- Engagement rate: >2% on X, >5% on Telegram/Discord (platform-dependent).
- Shadowban events: 0 (if zero, security posture is correct).

---

## CONCLUSION: THE REUSABLE ENGINE

**Core Stack (Production Ready):**
1. **Postiz** (scheduling, 30+ platforms, MCP-ready).
2. **n8n** (orchestration, routing, sentiment analysis).
3. **MeaningCloud** (sentiment API, free tier sufficient).
4. **Claude Code** (drafting, orchestration, human approval).
5. **Mastodon/Discord/Telegram** (safe initial platforms, zero ToS risk).

**Wiring into Agent Hierarchy:**
- Scout Agent (RSS listening) → Creator Agent (drafting) → Approval Gate (founder) → Publisher Agent (execution) → Monitor Agent (health check).

**Cost:** $120/yr (VPS only). Scales to $40/mo with Blotato (optional).

**Time:** 2-3 hrs/week after week 5. Includes 10 min approval gate + 30 min monitoring.

**CAC Reality:** Organic social automation matches paid CAC ($65-95/user) but founder controls every message. Best used for brand presence + niche community growth, not mass acquisition.

**Safe Automation Path:** Post only. Engagement drafting OK. Engagement automation (auto-replies, auto-follows, pods) = account death.

**Scaling:** 1 winning platform at a time. Measure CAC. Kill losers. Expand winners.

---

## SOURCES

1. [Sprout Social - 13 Effective Social Media Automation Tools for Your Brand in 2026](https://sproutsocial.com/insights/social-media-automation-tools/)
2. [Blotato - X (Twitter) API Pricing: Complete Guide for 2026](https://www.blotato.com/blog/twitter-api-pricing)
3. [ConnectSafely.ai - Is LinkedIn Automation Safe in 2026?](https://connectsafely.ai/articles/is-linkedin-automation-safe-tos-scraping-guide-2026)
4. [CreatorFlow - Instagram API Rate Limits: The 200 DM/Hour Cap Explained (2026)](https://creatorflow.so/blog/instagram-api-rate-limits-explained/)
5. [X Platform - Rate Limits Documentation](https://docs.x.com/fundamentals/rate-limits)
6. [Digidop - n8n vs Make vs Zapier [2026 Comparison]](https://www.digidop.com/blog/n8n-vs-make-vs-zapier)
7. [Postiz - The All-in-One Agentic Social Media Scheduling Tool](https://postiz.com/)
8. [GitHub - gitroomhq/postiz-app](https://github.com/gitroomhq/postiz-app)
9. [ClaudeFast - Social Media Automation with Claude Code](https://claudefa.st/blog/tools/mcp-extensions/social-media-mcps)
10. [Unfollr - Twitter/X Automation Rules in 2026](https://www.unfollr.com/blog/twitter-automation-rules)
11. [ConnectSafely.ai - LinkedIn Engagement Pods Crackdown 2026](https://connectsafely.ai/articles/linkedin-engagement-pods-crackdown-2026)
12. [OpenTweet - Twitter Shadowban: How to Check, Fix, and Avoid It in 2026](https://opentweet.io/blog/twitter-shadowban-check-fix-avoid-2026)
13. [Telega - Telegram API Limits & Rate Limits in 2026](https://telega.to/blog/telegram-rate-limits-for-automation-2026)
14. [Zernio - TikTok API Guide 2026](https://zernio.com/blog/tiktok-api)
15. [PainOnSocial - Reddit API Rate Limits 2026](https://painonsocial.com/blog/reddit-api-rate-limits-guide)
16. [ReplyDaddy - Reddit's 2025 API Crackdown](https://replydaddy.com/blog/reddit-api-pre-approval-2025-personal-projects-crackdown)
17. [Sprout Social - Top 16 Sentiment Analysis Tools to Consider in 2026](https://sproutsocial.com/insights/sentiment-analysis-tools/)
18. [Hootsuite - Best Social Listening Tools for 2026](https://blog.hootsuite.com/social-listening-tools/)
19. [GitHub - Kuew/social-media-monitoring-open-source](https://github.com/Kuew/social-media-monitoring-open-source)
20. [GitHub - socioboard/Socioboard-5.0](https://github.com/socioboard/Socioboard-5.0)
21. [LinkstartAI - Blotato Review 2026](https://www.linkstartai.com/en/agents/blotato)
22. [NodeMaven - Top 7 Best Proxies for Multi-Accounting in 2026](https://nodemaven.com/blog/proxies-for-multi-accounting/)
23. [Mastodon Blog - FOSDEM 2026 Recap](https://blog.joinmastodon.org/2026/02/fosdem-2026-recap/)
24. [WebProNews - Mastodon Surges as Decentralized Alternative to X, Doubles Users by 2026](https://www.webpronews.com/mastodon-surges-as-decentralized-alternative-to-x-doubles-users-by-2026)
25. [Mastodon Documentation](https://docs.joinmastodon.org/)
26. [UserPilot - Average Customer Acquisition Cost (CAC) Benchmarks 2026](https://userpilot.com/blog/average-customer-acquisition-cost/)
27. [Quimby Digital - Social Media Marketing Cost in 2025](https://quimbydigital.com/social-media-marketing-cost-in-2025-pricing-roi-strategy/)
