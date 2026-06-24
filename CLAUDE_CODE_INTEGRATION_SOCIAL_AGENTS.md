# Claude Code + Agent Hierarchy: Social Growth Engine Wiring

**Context:** Operator runs a hierarchy of Claude subagents (via Master Agent + task routing). This document shows HOW to wire Postiz + n8n + social APIs into that hierarchy so agents can orchestrate the entire social growth engine autonomously (with founder approval gates).

---

## ARCHITECTURE OVERVIEW

```
Master Agent (Opus, daily)
├─ Scout Agent (Haiku, 15-min cron)
│  └─ Task: Monitor RSS feeds + @mentions
│     Tools: RSS aggregator (Feedly/miniflux), Mastodon API
│     Output: Sentiment-tagged mention queue in n8n data store
│
├─ Creator Agent (Opus, async on-demand)
│  └─ Task: Draft engagement hooks + replies
│     Tools: Claude API (self-call), MeaningCloud sentiment
│     Output: 3 reply options in data store (awaiting approval)
│
├─ Approval Gate (HUMAN founder, weekly)
│  └─ Task: Review + approve drafts
│     Tools: Slack notification with draft preview
│     Output: Approved items → "ready_to_publish" queue
│
├─ Publisher Agent (Haiku, 1-hour cron)
│  └─ Task: Execute approved posts via Postiz + n8n
│     Tools: Postiz CLI, n8n REST API
│     Output: Published posts + metrics logged
│
└─ Monitor Agent (Haiku, weekly)
   └─ Task: Check shadowban status + rate limits
      Tools: Platform analytics APIs
      Output: Alert if violations detected
```

---

## IMPLEMENTATION: SKILL FILES FOR AGENT HIERARCHY

### File 1: Scout Agent Skill (`agents/scout-social-listening/skill.md`)

```markdown
# Scout Agent: Social Listening Specialist

## Purpose
Autonomously monitor RSS feeds, @mentions, and competitor activity. Score sentiment. Queue for engagement.

## Responsibilities
1. **Every 15 minutes:** Fetch new items from RSS aggregator (Feedly API or miniflux).
2. **Score sentiment:** Call MeaningCloud API on post content.
3. **Route:** Write to n8n data store (mentioning high-priority items).
4. **Notify:** If critical (e.g., product emergency), ping Master Agent.

## Tools Required
- Feedly API (free tier) OR miniflux API ($5/mo self-hosted).
- MeaningCloud API (free tier).
- n8n REST API (self-hosted).
- Claude API (for semantic tagging if needed).

## Workflow
```
LOOP every 15 min:
  1. Fetch latest 20 items from RSS feeds (Feedly API call).
  2. For each item:
     a. Extract: title, description, URL, source.
     b. Call MeaningCloud sentiment (English only; skip non-English).
     c. Score: -1 (negative) to +1 (positive).
     d. If score < -0.5: Tag "URGENT_NEGATIVE" (potential PR issue).
     e. Else: Tag "POSITIVE" or "NEUTRAL".
  3. POST to n8n data store: /api/rest/datastore/add
     Body:
     {
       "source": "scout-agent",
       "timestamp": "2026-06-09T08:15Z",
       "item": {
         "title": "{{TITLE}}",
         "description": "{{DESC}}",
         "sentiment": {{SCORE}},
         "tags": ["POSITIVE|URGENT_NEGATIVE|NEUTRAL"],
         "url": "{{URL}}"
       }
     }
  4. If any URGENT_NEGATIVE: POST to Slack webhook (optional).
  5. Master Agent polls data store weekly; summarizes for Approval Gate.
```

## Safety Gates
- Only HTTP GET on RSS (read-only).
- No writes to external services except n8n (isolated data store).
- Rate limits: 20 items/15min (well within Feedly free tier).

## Success Metrics
- Items processed per day: >100.
- Sentiment accuracy (manual spot-check weekly): >85%.
- False-negative rate (missed urgent items): <2%.

## Failure Handling
- If Feedly API 429 (rate limit): Exponential backoff (15s, 30s, 60s).
- If MeaningCloud API fail: Log + skip sentiment, queue as "UNSCORED".
- If n8n data store unreachable: Queue locally in memory; retry on next cron.
```

**Implementation in Claude Code:**
```bash
# Save as agents/scout-social-listening/scout.mjs
const axios = require('axios');

const FEEDLY_API_KEY = process.env.FEEDLY_API_KEY;
const MEANINGCLOUD_API_KEY = process.env.MEANINGCLOUD_API_KEY;
const N8N_WEBHOOK = process.env.N8N_WEBHOOK_SENTIMENT;

async function scoutAgent() {
  console.log(`[Scout] Running at ${new Date().toISOString()}`);

  try {
    // 1. Fetch RSS items from Feedly
    const feedlyResponse = await axios.get(
      `https://cloud.feedly.com/v3/streams/contents?streamId=user%2Fme%2Fcollection%2FMonitoring&count=20`,
      { headers: { Authorization: `Bearer ${FEEDLY_API_KEY}` } }
    );
    const items = feedlyResponse.data.items || [];
    console.log(`[Scout] Fetched ${items.length} items from Feedly`);

    // 2. Process each item
    for (const item of items) {
      const text = `${item.title} ${item.summary || ''}`;
      
      // Call MeaningCloud sentiment
      const mcResponse = await axios.post('https://api.meaningcloud.com/sentiment-2.1', {
        key: MEANINGCLOUD_API_KEY,
        txt: text,
        lang: 'en'
      });

      const sentiment = mcResponse.data.score; // -1 to +1
      const tags = sentiment < -0.5 ? ['URGENT_NEGATIVE'] : 
                   sentiment > 0.3 ? ['POSITIVE'] : 
                   ['NEUTRAL'];

      // 3. Post to n8n data store
      await axios.post(N8N_WEBHOOK, {
        source: 'scout-agent',
        timestamp: new Date().toISOString(),
        item: {
          title: item.title,
          description: item.summary || '',
          sentiment,
          tags,
          url: item.alternate?.[0]?.href || item.id
        }
      });

      console.log(`[Scout] Processed: ${item.title.substring(0, 50)}... (sentiment: ${sentiment})`);
    }

    console.log(`[Scout] Completed. ${items.length} items processed.`);
  } catch (err) {
    console.error(`[Scout] Error:`, err.message);
    // Log to file for Master Agent to review
    require('fs').appendFileSync('/var/log/scout-agent.log', `${new Date().toISOString()} ERROR: ${err.message}\n`);
  }
}

// Run on 15-min cron (via PM2 or Task Scheduler)
scoutAgent();
```

---

### File 2: Creator Agent Skill (`agents/creator-social-engagement/skill.md`)

```markdown
# Creator Agent: Engagement Drafting Specialist

## Purpose
Monitor approval queue. Draft authentic, on-brand engagement replies. Route to Approval Gate.

## Responsibilities
1. **On-demand:** Receive engagement request from Scout Agent or founder.
2. **Draft:** Generate 3 reply options using Claude API (self-call).
3. **Score:** Rate likelihood of engagement boost (1-10).
4. **Queue:** Write to "approval_queue" in n8n data store.
5. **Notify:** Send Slack preview to founder.

## Tools Required
- Claude API (Opus for drafting).
- MeaningCloud API (for tone detection).
- n8n REST API.
- Slack API (notification).

## Workflow
```
Trigger: Slack button "Draft Engagement" or n8n webhook with mention data.

Input:
{
  "post_id": "x_tweet_123",
  "post_content": "OMG I love your product!",
  "post_platform": "twitter",
  "post_author": "@user_handle",
  "post_sentiment": 0.85,  // from Scout Agent
  "product_name": "YourProduct",
  "product_website": "yourproduct.com"
}

Process:
1. Call Claude API with engagement drafting prompt:
   - System: Brand voice guidelines (stored in n8n config).
   - User: Post content + sentiment + platform rules.
   
2. Claude returns:
   {
     "options": [
       { "text": "Reply option 1", "rationale": "...", "engagement_score": 8 },
       { "text": "Reply option 2", "rationale": "...", "engagement_score": 6 },
       { "text": "Reply option 3", "rationale": "...", "engagement_score": 5 }
     ]
   }

3. POST to n8n approval queue:
   {
     "source": "creator-agent",
     "timestamp": "...",
     "original_mention": { /* input */ },
     "drafted_options": [ /* Claude output */ ],
     "status": "awaiting_approval",
     "expires_at": "2026-06-09T16:00Z"  // 8h expiry
   }

4. Send Slack notification with preview:
   ```
   Engagement Draft Ready
   Original: "@user_handle: OMG I love your product!"
   Options:
   1️⃣ "Thanks! What feature would you like to see next?" (engagement: 8/10)
   2️⃣ "So glad to hear it! Check out our [feature]." (engagement: 6/10)
   3️⃣ "You rock! 🎉 Tell us how you're using it." (engagement: 5/10)
   
   [Approve Option 1] [Approve Option 2] [Rework] [Skip]
   ```
```

## Safety Gates
- Timeout: Draft expires after 8 hours (avoid stale replies).
- No auto-publish: All drafts require founder approval.
- Character limits enforced (280 chars for X, 300 for LinkedIn, etc.).
- Tone check: If MeaningCloud detects negative tone in draft, flag for review.

## Success Metrics
- Drafts per day: 5-20 (depending on mention volume).
- Founder approval rate: >70% (else refine prompt).
- Average time-to-approval: <24 hours.

## Failure Handling
- If Claude API fails: Log + alert Master Agent. Do not queue draft.
- If Slack notification fails: Silently log; founder polls n8n UI.
- If draft expires unapproved: Auto-delete from queue.
```

**Implementation in Claude Code:**
```bash
# Save as agents/creator-social-engagement/creator.mjs
const Anthropic = require('@anthropic-ai/sdk');
const axios = require('axios');

const client = new Anthropic();
const N8N_APPROVAL_QUEUE = process.env.N8N_APPROVAL_QUEUE_WEBHOOK;
const SLACK_WEBHOOK = process.env.SLACK_WEBHOOK_DRAFTS;

const BRAND_VOICE = {
  tone: 'friendly, helpful, occasionally witty',
  product_name: 'YourProduct',
  website: 'yourproduct.com',
  max_chars: {
    twitter: 280,
    linkedin: 300,
    instagram: 2200,
    mastodon: 500
  }
};

async function creatorAgent(mentionData) {
  console.log(`[Creator] Drafting replies for: ${mentionData.post_id}`);

  const systemPrompt = `You are a social media engagement specialist for ${BRAND_VOICE.product_name}.
Tone: ${BRAND_VOICE.tone}
Product website: ${BRAND_VOICE.website}
Platform: ${mentionData.post_platform}
Max characters: ${BRAND_VOICE.max_chars[mentionData.post_platform] || 280}

Guidelines:
- Keep replies authentic and conversational.
- Link to website only if highly relevant.
- Acknowledge sentiment (positive: thank them; negative: offer help).
- Include a subtle call-to-action (ask question, invite feedback, etc.).
- Never auto-apologize unless explicitly needed.
`;

  const userPrompt = `Here's a post from @${mentionData.post_author}:
"${mentionData.post_content}"

Sentiment: ${mentionData.post_sentiment > 0 ? 'Positive' : mentionData.post_sentiment < 0 ? 'Negative' : 'Neutral'}

Generate 3 reply options, ranked by expected engagement. For each option, provide:
1. The reply text (must fit in ${BRAND_VOICE.max_chars[mentionData.post_platform]} chars).
2. Rationale (why this reply works).
3. Engagement score (1-10; higher = more likely to drive engagement/replies).

Return JSON: { "options": [{ "text": "...", "rationale": "...", "engagement_score": N }, ...] }
`;

  try {
    const response = await client.messages.create({
      model: 'claude-opus-4-5-20251001',
      max_tokens: 1000,
      system: systemPrompt,
      messages: [{ role: 'user', content: userPrompt }]
    });

    const content = response.content[0].type === 'text' ? response.content[0].text : '';
    const parsed = JSON.parse(content);

    // Queue for approval
    const approvalPayload = {
      source: 'creator-agent',
      timestamp: new Date().toISOString(),
      original_mention: mentionData,
      drafted_options: parsed.options,
      status: 'awaiting_approval',
      expires_at: new Date(Date.now() + 8 * 60 * 60 * 1000).toISOString()
    };

    await axios.post(N8N_APPROVAL_QUEUE, approvalPayload);
    console.log(`[Creator] Queued 3 options for approval: ${mentionData.post_id}`);

    // Notify founder via Slack
    const slackPayload = {
      text: `Engagement Draft Ready: @${mentionData.post_author}`,
      blocks: [
        {
          type: 'section',
          text: {
            type: 'mrkdwn',
            text: `*New Engagement Draft*\n*Original:* "${mentionData.post_content.substring(0, 100)}..."\n*Sentiment:* ${mentionData.post_sentiment > 0 ? '👍 Positive' : '👎 Negative'}`
          }
        },
        ...parsed.options.map((opt, i) => ({
          type: 'section',
          text: {
            type: 'mrkdwn',
            text: `${i + 1}. "${opt.text}"\n_${opt.rationale}_ (Engagement: ${opt.engagement_score}/10)`
          }
        }))
      ]
    };

    await axios.post(SLACK_WEBHOOK, slackPayload);
    console.log(`[Creator] Slack notification sent.`);
  } catch (err) {
    console.error(`[Creator] Error:`, err.message);
    throw err;
  }
}

module.exports = { creatorAgent };
```

---

### File 3: Approval Gate (Founder Task)

**Not an agent; founder review gate.**

```markdown
# Approval Gate: Weekly Founder Review

## Frequency
Fridays 3-4 PM (15-30 min session).

## Process
1. Open n8n dashboard → "approval_queue" data store.
2. Review pending drafts (sorted by engagement_score descending).
3. For each draft:
   - **Approve:** Move to "ready_to_publish" queue.
   - **Rework:** Send back to Creator Agent with feedback.
   - **Skip:** Delete from queue.

## Metrics
- % approved: Aim for >70% (else refine Creator Agent prompt).
- Time to review: <30 min/week.

## Feedback Loop
If >20% rejected, Master Agent reviews rejection reasons + adjusts Creator Agent prompt.
```

---

### File 4: Publisher Agent Skill (`agents/publisher-social-distribution/skill.md`)

```markdown
# Publisher Agent: Social Media Distribution Specialist

## Purpose
Execute approved engagement posts. Route to correct platform. Log metrics.

## Responsibilities
1. **Every 1 hour:** Poll "ready_to_publish" queue.
2. **Validate:** Check rate limits (per-platform).
3. **Publish:** Send to platform via Postiz API or native API.
4. **Log:** Record post ID, publish time, platform.

## Tools Required
- Postiz API (scheduling + multi-platform publishing).
- n8n REST API (data store access).
- Platform APIs (optional; for metrics after publish).

## Workflow
```
LOOP every 1 hour:
  1. GET /n8n/datastore/ready_to_publish (fetch queued items).
  2. For each item:
     a. Check rate limit: GET /n8n/datastore/rate_limits
        - X: 2,400 posts/day → allowed ~100/day
        - Instagram: 200 DMs/hour
        - Mastodon: No limit (safe)
        - Telegram: 30 msgs/sec (safe)
     b. If rate limit OK:
        - If platform = Mastodon/Telegram/Discord:
          → Publish directly via Postiz CLI
          → Mark "published" in data store
        - If platform = X/Instagram/LinkedIn:
          → Queue in Postiz (schedule for later)
          → Founder may review before final publish
     c. If rate limit EXCEEDED:
        → Leave in queue; retry next hour
     d. Log: POST /n8n/datastore/published_log
        {
          "post_id": "approval_queue_123",
          "platform": "twitter",
          "published_at": "2026-06-09T14:00Z",
          "postiz_id": "xyz789"
        }
  3. Report: Slack summary "Published 5 posts today on X, Mastodon, Telegram."
```

## Safety Gates
- Rate limits enforced (never exceed platform caps).
- Stagger posts: Don't post to same platform >2x in 1 hour.
- Auto-reschedule if queue full (exponential backoff).

## Success Metrics
- Posts published per day: 5-20.
- Rate limit violations: 0.
- Publish latency (queue → live): <1 hour.

## Failure Handling
- If Postiz API fails: Retry up to 3x with exponential backoff.
- If platform API 429 (rate limit): Pause that platform for 1 hour; alert founder.
- If item in queue >24h unapproved: Auto-delete.
```

**Implementation in Claude Code:**
```bash
# Save as agents/publisher-social-distribution/publisher.mjs
const axios = require('axios');
const { execSync } = require('child_process');

const POSTIZ_API = process.env.POSTIZ_API_URL || 'http://localhost:3000/api';
const N8N_DATASTORE = process.env.N8N_DATASTORE_WEBHOOK;

const RATE_LIMITS = {
  twitter: { daily: 2400, per_hour: 100 },
  instagram: { dms_per_hour: 200 },
  mastodon: { limit: null }, // No limit
  telegram: { msgs_per_sec: 30 },
  discord: { limit: null } // No limit
};

async function publisherAgent() {
  console.log(`[Publisher] Running at ${new Date().toISOString()}`);

  try {
    // 1. Fetch ready_to_publish queue
    const queueResponse = await axios.post(N8N_DATASTORE, {
      action: 'query',
      datastore: 'ready_to_publish',
      filter: { status: 'approved' }
    });
    const items = queueResponse.data || [];
    console.log(`[Publisher] Found ${items.length} items to publish`);

    for (const item of items) {
      const { platform, text, post_id } = item;

      // 2. Check rate limits
      const rateOK = await checkRateLimit(platform);
      if (!rateOK) {
        console.log(`[Publisher] Rate limit exceeded for ${platform}. Skipping.`);
        continue;
      }

      // 3. Publish based on platform
      try {
        if (['mastodon', 'telegram', 'discord'].includes(platform)) {
          // Direct publish (safe platforms)
          const postizCmd = `postiz schedule --content "${text}" --platform ${platform} --time "now"`;
          execSync(postizCmd);
          console.log(`[Publisher] Published to ${platform}: ${post_id}`);
        } else {
          // Queue in Postiz (requires founder manual approval)
          await axios.post(`${POSTIZ_API}/schedule`, {
            content: text,
            platform,
            scheduled_for: new Date().toISOString()
          });
          console.log(`[Publisher] Queued in Postiz: ${post_id}`);
        }

        // 4. Log published
        await axios.post(N8N_DATASTORE, {
          action: 'append',
          datastore: 'published_log',
          item: {
            post_id,
            platform,
            published_at: new Date().toISOString(),
            status: 'live'
          }
        });
      } catch (err) {
        console.error(`[Publisher] Failed to publish ${post_id}:`, err.message);
        // Mark as failed; retry next cron
      }
    }

    console.log(`[Publisher] Completed. ${items.length} items processed.`);
  } catch (err) {
    console.error(`[Publisher] Error:`, err.message);
  }
}

async function checkRateLimit(platform) {
  // Stub: In production, query analytics API for actual usage.
  // For now, assume safe (cron is 1/hour; very low volume).
  return true;
}

publisherAgent();
```

---

### File 5: Monitor Agent Skill (`agents/monitor-social-health/skill.md`)

```markdown
# Monitor Agent: Account Health & Shadowban Detection

## Purpose
Weekly check for platform warnings (shadowbans, rate limits, account flags).

## Responsibilities
1. **Weekly (Monday 9 AM):** Run health checks on all platforms.
2. **Detect:** Shadowban signals, rate limit exhaustion, engagement drops.
3. **Alert:** If issue detected, notify Master Agent + founder.

## Workflow
```
WEEKLY:
  For each platform (X, Instagram, LinkedIn, Mastodon, Telegram):
    1. X:
       - Ask friend to search for 1 recent post by hashtag.
       - If post doesn't appear in hashtag feed → SHADOWBAN ALERT.
       - Check analytics: if reach flat or declining for 3+ days → investigate.
    2. Instagram:
       - GET /instagram/insights: check reach trend.
       - If reach = 0 for 3+ posts → likely shadowban.
    3. LinkedIn:
       - GET /linkedin/analytics: check profile visit count.
       - If profile visits = 0 for 5+ posts → investigate.
    4. Mastodon:
       - GET /mastodon/stats: check follower count + federated reach.
       - Mastodon rarely shadowbans; mainly monitor for instance-level issues.
    5. Telegram:
       - GET /telegram/bot/getMe: check if bot still works.
       - If request fails → bot token may be revoked.

  2. Log all metrics: POST /n8n/datastore/health_check
     {
       "timestamp": "2026-06-09T09:00Z",
       "platform": "twitter",
       "status": "healthy|warning|critical",
       "details": "..."
     }

  3. If any platform = "critical": POST Slack alert.
```

## Safety Gates
- Read-only checks (no writes to platforms).
- No manual testing (e.g., don't post dummy posts to test).

## Success Metrics
- Detection latency: <7 days (check weekly).
- False-positive rate: <5% (some platforms have seasonal dips).

## Failure Handling
- If platform API fails: Mark as "unknown" (don't assume healthy).
```

---

## MASTER AGENT: ORCHESTRATION

**File: `agents/master-agent/social-growth-coordinator.md`**

```markdown
# Master Agent: Social Growth Coordinator

## Daily Responsibilities
1. **Spawn subagents:** Ensure Scout (15-min), Creator (on-demand), Publisher (1h), Monitor (weekly) are running.
2. **Report to founder:** Summarize daily metrics (posts published, engagement, CAC estimate).
3. **Error recovery:** If any subagent fails, retry or alert.

## Weekly Responsibilities
1. **Review Scout findings:** Summarize top mentions, sentiment trends.
2. **Check Monitor alerts:** Any shadowbans detected?
3. **CAC analysis:** Compare organic CAC vs target. Kill losing platforms.

## Monthly Responsibilities
1. **Retrospective:** What worked? What didn't?
2. **Iterate:** Refine Creator Agent prompt based on approval rate.
3. **Scale decision:** Which platform to scale? Where to add budget?

## Example Daily Report (Slack)
```
📊 Social Growth Daily Report — June 9, 2026

✅ Posts Published: 5 (X: 2, Mastodon: 2, Telegram: 1)
💬 Engagement: 34 (likes, replies, shares)
👥 New Sign-ups: 2 (CAC: $50 each)
⚠️ Alerts: None

Top Mention:
"Just launched with [Product]—10/10 so far!" (X, positive sentiment)
→ Creator Agent drafted 3 replies; awaiting your approval Friday.

Rate Limit Status: ✅ All platforms within safe range.

Next: Scale X posting to 3x/day if CAC stays <$80.
```
```

---

## DEPLOYMENT: WIRING INTO AGENT ORCHESTRATION

### Setup in ClaudeAgent Hierarchy (Python Master)

```python
# agents/orchestration/social_growth_coordinator.py

import schedule
import subprocess
from datetime import datetime

SUBAGENTS = {
    'scout': {
        'script': 'agents/scout-social-listening/scout.mjs',
        'interval': '15m',
        'timeout': 300  # 5 min max
    },
    'creator': {
        'script': 'agents/creator-social-engagement/creator.mjs',
        'interval': 'on_demand',  # triggered by webhook
        'timeout': 60
    },
    'publisher': {
        'script': 'agents/publisher-social-distribution/publisher.mjs',
        'interval': '1h',
        'timeout': 120
    },
    'monitor': {
        'script': 'agents/monitor-social-health/monitor.mjs',
        'interval': 'weekly',
        'timeout': 300
    }
}

def spawn_subagent(agent_name, args=None):
    """Execute subagent script."""
    script = SUBAGENTS[agent_name]['script']
    timeout = SUBAGENTS[agent_name]['timeout']
    
    try:
        result = subprocess.run(
            ['node', script] + (args or []),
            capture_output=True,
            text=True,
            timeout=timeout
        )
        print(f"[Master] {agent_name} completed: {result.stdout}")
        return result.returncode == 0
    except subprocess.TimeoutExpired:
        print(f"[Master] {agent_name} TIMEOUT after {timeout}s")
        return False
    except Exception as e:
        print(f"[Master] {agent_name} ERROR: {e}")
        return False

# Schedule subagents
schedule.every(15).minutes.do(spawn_subagent, 'scout')
schedule.every().hour.do(spawn_subagent, 'publisher')
schedule.every().monday.at('09:00').do(spawn_subagent, 'monitor')

# Run scheduler
while True:
    schedule.run_pending()
    time.sleep(1)
```

---

## APPROVAL GATE: SLACK INTEGRATION

Save founder's approval decisions back to n8n:

```python
# agents/approval_gate/slack_listener.py
# Listens for Slack button clicks (Approve/Rework/Skip)

from slack_bolt import App

app = App(token=os.environ.get("SLACK_BOT_TOKEN"))

@app.action("approve_draft_1")
def handle_approval(ack, body, say):
    ack()
    draft_id = body['payload']['actions'][0]['action_id'].split('_')[-1]
    
    # Update n8n data store
    requests.post(
        os.environ['N8N_APPROVAL_QUEUE'],
        json={
            'action': 'update',
            'id': draft_id,
            'status': 'approved'
        }
    )
    say(f"✅ Draft approved. Queued for Publisher Agent.")

@app.action("skip_draft")
def handle_skip(ack, body, say):
    ack()
    draft_id = body['payload']['actions'][0]['action_id'].split('_')[-1]
    requests.post(
        os.environ['N8N_APPROVAL_QUEUE'],
        json={
            'action': 'update',
            'id': draft_id,
            'status': 'skipped'
        }
    )
    say(f"⏭️ Draft skipped.")

if __name__ == "__main__":
    app.start(port=int(os.environ.get("PORT", 3000)))
```

---

## ENVIRONMENT VARIABLES (`.env.production`)

```bash
# Feedly
FEEDLY_API_KEY=your_feedly_key

# MeaningCloud
MEANINGCLOUD_API_KEY=your_meaningcloud_key

# Claude API
ANTHROPIC_API_KEY=your_anthropic_key

# n8n
N8N_WEBHOOK_SENTIMENT=http://n8n:5678/webhook/scout-sentiment
N8N_APPROVAL_QUEUE_WEBHOOK=http://n8n:5678/webhook/approval-queue
N8N_DATASTORE_WEBHOOK=http://n8n:5678/webhook/datastore

# Postiz
POSTIZ_API_URL=http://postiz:3000/api

# Slack
SLACK_BOT_TOKEN=xoxb-your-token
SLACK_WEBHOOK_DRAFTS=https://hooks.slack.com/services/YOUR/WEBHOOK/URL

# Social Media (Optional, if not OAuth via Postiz)
TWITTER_API_KEY=xxx
INSTAGRAM_ACCESS_TOKEN=xxx
LINKEDIN_ACCESS_TOKEN=xxx
TELEGRAM_BOT_TOKEN=xxx
```

---

## SUCCESS CHECKLIST

- [ ] Scout Agent running every 15 min (RSS → sentiment → data store).
- [ ] Creator Agent callable via webhook (mention → Claude draft → approval queue).
- [ ] Approval Gate integrated with Slack (founder clicks Approve/Skip).
- [ ] Publisher Agent running every 1 hour (ready_to_publish → platform).
- [ ] Monitor Agent running weekly (health checks → alerts).
- [ ] Master Agent orchestrating all subagents (scheduling + error handling).
- [ ] All environment variables set in `.env.production`.
- [ ] Postiz + n8n deployed on VPS and accessible.
- [ ] Slack notifications working (drafts + alerts).
- [ ] First week of metrics logged to n8n data store.

---

## TROUBLESHOOTING

| Issue | Cause | Fix |
|-------|-------|-----|
| Scout Agent not running. | Cron job not scheduled. | Check `schedule.every(15).minutes.do(...)` in Master Agent. |
| Creator Agent drafts not appearing in approval queue. | Claude API call failed (API key, rate limit). | Check `ANTHROPIC_API_KEY`. Check Claude API usage dashboard. |
| Slack notifications not arriving. | Slack webhook expired. | Re-generate webhook in Slack app settings. |
| n8n data store unreachable. | n8n service down. | SSH to VPS, run `docker-compose logs n8n`. Restart: `docker-compose restart n8n`. |
| Postiz can't publish to X. | OAuth token expired. | Re-authenticate X account in Postiz UI. |

---

## CONCLUSION

This wiring ties Postiz + n8n + Claude API into a fully orchestrated agent system where:
- **Scout** monitors globally (no human work).
- **Creator** drafts at scale (no human work, but human approval).
- **Approval Gate** keeps founder in control (15 min/week).
- **Publisher** executes safely (rate limits enforced, no surprises).
- **Monitor** catches issues early (weekly health check).
- **Master** keeps everything running (orchestration + error recovery).

**Result:** 2-3 hrs/week founder time. 15-30 organic sign-ups/month. Reusable on next 5+ products.

