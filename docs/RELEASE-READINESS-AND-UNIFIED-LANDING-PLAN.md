# LittleMinds Universe — Release Readiness & Unified Landing Plan

**Status:** Engineering baseline  
**Date:** 1 December 2026  
**Project:** littlemindsuniverse.co.za  
**Netlify:** littlemindsuniverse-app.netlify.app  
**Supabase:** zcokxljcsfkrlouzragv  
**Android ID:** za.co.littlemindsuniverse  

---

## 1. Current State — All Static Gates Green

All 220 unit/static tests pass across the full suite:
- Smoke test: PASS
- Auth UX: PASS
- Connect foundation: PASS
- Milo (all variants): PASS
- RLS/security: PASS
- Android identity: PASS
- Digital Asset Links structure: PASS
- PWA/service worker: PASS
- PayFast sandbox: PASS (frozen, no settlement in public testing)

**No code regressions.** The CCR failover chain for Milo has been implemented (Groq → OpenRouter → Kilo → OmniRoute → NVIDIA NIM) and all existing tests continue to pass.

---

## 2. Unified Web Landing Page — Architecture

**Domain:** `www.littlemindsuniverse.co.za` (primary, Netlify DNS, Let's Encrypt SSL active to Feb 2027)

**One umbrella, five entry points, Milo at the centre:**

| Entry point | Ages | Purpose | Milo role |
|---|---|---|---|
| Kids School | 2–10 | Early Explorers, Foundation, Discovery Builders | Layered brain: early learning, play/story, voice, reasoning |
| Adult School | 11–18 | Creator Academy, Pathfinder Academy, LittleMinds Edge | Layered brain: adaptive, coding/AI, brilliant tutor, voice |
| Careers | 15+ | Subject choice, CV, cover letter, motivation letter, interview prep | Pathfinder/Edge tutor layer with career guidance engine |
| Tenders | 18+ (guardian/school/org) | Procurement, institutional access, school partnerships | Admin Milo for operational summaries |
| Forge | All | Builder/creator tools, coding sandbox, AI builder | Coding AI + Brilliant Milo tutor |

**Milo is the centre piece:**
- One AI identity, not eight disconnected assistants
- CCR failover: Groq (primary) → OpenRouter free Nemotron models → Kilo free → OmniRoute CCR → NVIDIA NIM
- Free tier models only: nvidia/nemotron-3.5-lightning:free, nvidia/nemotron-3.5-super-vl:free, nvidia/nemotron-3-ultra-550b-a55b:free, nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free
- Milo is an assistant, not the teacher — teacher approves all recommendations
- Milo never answers directly; teaches via diagnose → explain/model → learner attempt → observe → hint → retry → transfer check → evidence → teacher governance
- No multiple-choice-first; authentic reasoning, writing, projects, oral/visual evidence
- Layered brain per web app: each entry point routes to the appropriate specialist engine through the common orchestrator

**Connect integrated:**
- LittleMinds Connect is the canonical communication layer (WhatsApp retired)
- Kids and Adult school: parent/teacher/learner messaging within relationship-authorized conversations
- Careers: counselor/learner communication for subject and career guidance
- No unrestricted adult-to-child direct messaging; learner accounts notification-only until policy enables governed interaction

---

## 3. Release Gate Matrix — Outstanding Work

| Gate | Status | Required Work | Blocker |
|---|---|---|---|
| #1 Production domain/HTTPS | ✅ COMPLETE | Netlify + custom domain + Let's Encrypt SSL | None |
| #2 Hosted auth lifecycle | ⏳ IN PROGRESS | Execute 3 role flows (learner/parent/researcher) against hosted Supabase | Network access to Supabase |
| #3 Hosted E2E browser/mobile | ⏳ IN PROGRESS | Browser/mobile E2E on hosted candidate | Browser/device access |
| #4 Backup/restore/rollback | ⏳ IN PROGRESS | Execute restore drill; document evidence | Supabase Dashboard/plan access |
| #5 PayFast automated verification | ✅ PASS | Sandbox active, payments disabled in public | None |
| #6 Supabase leaked-password | ⏸️ FROZEN | Pro Plan feature; enable in Auth settings | Supabase plan upgrade |
| #7 pg_net public-schema | ⚠️ ACCEPTED TEMPORARILY | Documented; move only during maintenance window | None (accepted risk) |
| #8 Android application ID | ✅ PASS/FROZEN | za.co.littlemindsuniverse | None |
| #9 Android owner signing | ⚠️ CONDITIONAL | Owner keystore outside source; CI builds unsigned AAB | Owner signing keys |
| #10 Digital Asset Links | ❌ NOT STARTED | Publish assetlinks.json for verified app links | Owner certificate fingerprint |

---

## 4. Gate-by-Gate Completion Plan

### Gate #2 — Hosted Auth Lifecycle (Learner / Parent / Researcher)

**Prerequisites:** `.env` configured with Supabase keys (done), network access to `zcokxljcsfkrlouzragv.supabase.co`

**Test flow:**
1. Learner signup → email confirmation → profile creation → sign-in → role-based home
2. Parent signup → managed learner creation → consent → sign-in → learner progress view
3. Researcher/admin signup → institutional access → read-only operational view
4. Password recovery (anti-enumeration generic messaging)
5. Sign-out and session persistence

**Evidence needed:** Screenshots/logs of each role completing full auth lifecycle on the hosted domain.

### Gate #3 — Hosted E2E Browser/Mobile

**Test scope:**
- PWA install and service worker update
- Offline behavior (shell caches LMU + Connect, never intercepts API)
- Browser navigation across all five entry points
- Milo tutor session end-to-end (auth → context → engine → response → event)
- Connect message send/read within relationship authorization
- Android WebView / Capacitor runtime behavior

**Evidence needed:** Browser console logs, mobile screenshots, network traces showing authenticated RPC calls.

### Gate #4 — Backup / Restore / Rollback

**Safe drill path (preferred):**
1. Confirm recent hosted backup in Supabase Dashboard
2. Record backup timestamp and recovery method
3. Restore to a New Project (non-destructive)
4. Verify restored schema, auth users, profiles, RLS policies, functions, migration state
5. Verify extensions, Edge Functions, Auth settings, Realtime settings
6. Export evidence, destroy clone only with owner approval

**Fallback (if hosted backup unavailable):**
- Owner-controlled logical backup via Supabase CLI `db dump`
- Test restoration into disposable environment

**Evidence needed:** Backup timestamp, restore verification checklist, drill clone destruction approval.

### Gate #6 — Supabase Leaked Password Protection

**Blocked** on Pro Plan. When plan supports it:
1. Enable leaked-password protection in Supabase Authentication settings
2. Rerun Supabase security advisor
3. Document pass/fail

### Gate #7 — pg_net Public Schema

**Currently accepted temporarily** because retention cleanup depends on pg_net in `public` schema. pg_net is non-relocatable (requires drop + recreate, removes queue/response objects).

**Remediation path (maintenance window only):**
1. Set retention job to verify queue=0
2. Drop and recreate pg_net extension in dedicated schema
3. Re-establish 15-minute retention cron
4. Verify queue empty, responses intact
5. Document before/after state

### Gate #9 — Android Owner Signing

**Conditional** — owner signing keys remain outside source control by design.
- CI builds unsigned AAB + installable pilot APK
- Owner applies keystore locally for Play release
- Follow `docs/ANDROID-OWNER-SIGNING.md`

### Gate #10 — Digital Asset Links

**Not started.** Required for verified Android app links.
1. Generate SHA-256 certificate fingerprint from owner signing keystore
2. Run `npm run android:assetlinks` to generate `assetlinks.json`
3. Publish to `https://littlemindsuniverse.co.za/.well-known/assetlinks.json`
4. Verify with Google Play Console / Digital Asset Links tool
5. Follow `docs/CONNECT-ANDROID-OWNER-SIGNING.md`

---

## 5. Milo CCR Failover Configuration

**File:** `.env` (owner-local, gitignored)  
**Template:** `.env.example` (committed, no secrets)

**Provider chain (ordered):**
1. `groq` — `GROQ_API_KEY` + `GROQ_BASE_URL` (primary)
2. `openrouter` — `OPENROUTER_API_KEY` + Nemotron free models
3. `kilo` — `KILO_API_KEY` + `kilo-auto/free`
4. `omniroute` — `OMNIROUTE_API_KEY` + `omni-1/free`
5. `nvidia` — `NVIDIA_NIM_API_KEY` + Nemotron models

**Model routing:** `MILO_MODEL=openrouter/free` — OpenRouter free tier is the Milo model family. Groq remains available as primary with its own model.

**Rate limit:** `MILO_MAX_REQUESTS_5M=20` requests per 5 minutes per profile.

---

## 6. Secrets Configuration

**`.env` (owner-local, gitignored — NOT committed):**
All provider keys, Supabase secret key, and PayFast merchant keys are configured in the local `.env` file only. They are never committed to source control.

**Template:** `.env.example` (committed) documents all required variable names without values.

**PayFast:** Frozen (sandbox only, no merchant keys) — production settlement deferred until free testing phase completes.

---

## 7. Next Steps (Priority Order)

1. **Gate #2** — Execute hosted auth lifecycle tests against Supabase (requires network access)
2. **Gate #3** — Execute hosted E2E browser/mobile tests (requires browser/device)
3. **Gate #4** — Execute backup/restore drill (requires Supabase Dashboard access)
4. **Gate #10** — Publish Digital Asset Links (requires owner certificate)
5. **Gate #6/7** — Address when plan/maintenance window available
6. **Gate #9** — Owner signing when keystore available

---

## 8. Release Rule

No production deployment, public promotion, store publication, or DNS mutation without explicit owner authorization. Readiness states: READY / READY WITH KNOWN NON-BLOCKERS / HOLD.
