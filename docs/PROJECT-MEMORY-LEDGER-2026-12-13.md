# LMU Project Memory Ledger — 13 December 2026

## Objective
Safely extend the September LMU baseline with trusted school-grade support and curriculum-topic context for Milo. Keep the later Milo snapshot safeguarded and separate; keep Automate and the unified website layered-brain track outside LMU scope.

## Operating decisions
- LMU remains on the September production baseline until compatibility, security and release gates pass.
- Grade level is a trusted school-grade attribute and remains separate from Milo developmental `stage_code`.
- Existing ungraded learners remain valid; no age/stage grade inference or automatic backfill.
- Curriculum topics are navigation/tutoring context, not mastery skills.
- Only educator-approved topic records may be selected or published. Topic content must be loaded server-side by Milo.
- Keep Supabase on the free tier. No paid branch or service.
- No production database writes, migrations, Netlify setting changes or production deployment in this phase.

## Source and safeguard context
- Canonical repository: `denzilarendse/littlemindsuniverse`.
- September baseline: `274a74629c0fc354d4363dac00c88013bcac1c39`.
- Safeguarded latest Milo branch: `safeguard/milo-latest-20261213`, pointing at `5d2e7a244299347ce291cb705a66c5688ba47a7e`.
- Current isolated implementation branch: `feat/lmu-grade-aware-curriculum-20261213`.
- Draft PR: https://github.com/denzilarendse/littlemindsuniverse/pull/118
- No merge or production release has occurred.

## Completed in this phase
1. Grade-aware foundation migration adds nullable learner grade and learning-item grade/topic/version metadata.
2. Parent-managed learner onboarding accepts an optional school grade while preserving the legacy four-argument RPC identity through a defaulted fifth parameter.
3. Teacher draft creation accepts an optional grade. Publish and Milo session-start validation enforce learner curriculum/grade consistency and assigned skill curriculum/stage consistency.
4. Existing learner grade management added through `set_guardian_learner_grade`, restricted to a verified primary guardian. It blocks changes while conflicting grade-scoped work is assigned, started or submitted.
5. Parent dashboard displays the trusted grade and provides a grade editor; developmental stage is unchanged.
6. Versioned multilingual `curriculum_topics` catalogue created, separate from granular skills. It requires en/af/xh topic names and reviewer identity/time before approval.
7. Teacher topic browser returns approved topics only. Topic mapping is draft-only and publication is guarded by a trigger checking exact curriculum/version/grade/topic approval.
8. Milo retrieves approved topic names, learning outcomes, key concepts and cognitive levels from the server-side catalogue; unapproved/retired topic mappings are rejected.
9. Offline seed generator added: `scripts/prepare-curriculum-topic-seed.mjs`. It validates 13 grade files, versions, unique topic IDs and en/af/xh names, then emits draft-only SQL without connecting to a database.
10. Ingestion/approval boundaries documented in `docs/CURRICULUM-TOPIC-CATALOGUE-INGESTION.md`.

## Curriculum source audit
- Merged uploaded archives contain 13 grade files, 117 subject records and 140 unique topic records in English, Afrikaans and isiXhosa.
- Source version: `milo-curriculum-v1.0`.
- This is summary-level draft data, not a complete detailed CAPS/ATP corpus.
- Original Grade 4 file includes HL, FAL and Mathematics only; NST, Social Sciences and Life Skills are missing.
- Several Grade 10–12 subjects have one broad topic per subject.
- Afrikaans and isiXhosa require qualified educator review; CAPS labels are not precise official page/term/ATP citations.
- A local SQL seed was prepared with every row marked `draft`; it has not been applied to any database. The teacher topic selector remains empty until individual topic records are reviewed and approved.

## Verification evidence
- PostgreSQL 17 contract run #36: PASS, including legacy six-argument teacher draft compatibility and grade-change lockout for assigned, started and submitted work.\n- PostgreSQL 17 contract run #34: PASS. Tests cover parent grade onboarding, legacy ungraded compatibility, verified primary guardian grade edits, lockout for assigned/started/submitted grade-specific work, approved-only topic selection, grade/version topic mapping, publication/session enforcement and transaction rollback.
- Earlier PostgreSQL runs #8, #23, #25, #26, #28, #31 and #32 also passed their respective migration slices.
- Previous web/public release runs passed the web source check/build and shipped runtime dependency audit; unsigned Android release candidates were generated. Current full web and Android runs for the latest commit were still in progress at the last check.
- Runtime dependency audit: zero shipped-runtime vulnerabilities.
- Separate development dependency audit: 7 advisories (5 moderate, 1 high, 1 critical), including cross-spawn, glob/minimatch, tar and uuid. Do not force-upgrade; remediation remains open.
- No full canonical LMU migration-chain replay: authoritative historical bootstrap/schema baseline is still missing.
- Authenticated browser E2E for parent grade edit and teacher topic mapping/publishing remains outstanding.

## Local deliverables
- `/mnt/data/LMU_CAPS_Curriculum_Topic_Seed_v1.0_DRAFT.sql`
- `/mnt/data/LMU_CAPS_Curriculum_Topic_Seed_Package_v1.0_DRAFT.zip`
- `/mnt/data/LMU_CAPS_Curriculum_Topic_Seed_Audit_v1.0_DRAFT.md`
- `/mnt/data/LMU_CAPS_Curriculum_Topic_Seed_SHA256SUMS.txt`
- SQL seed SHA-256: `7e8792696dcd6bad534845154cde6e92f2e11cdc151c688c1654c04d8ec2b9bb`
- Package SHA-256: `ec887e0b679e2ba8045676862baf9ae2e780a4a84a6e2ef8af03aef8589525c3`

## Outstanding risks / blockers
- Development dependency advisories prevent the strict release-verification workflow from passing.
- Curriculum topic seed is draft-only; educator review and approval are mandatory before topic selection is enabled.
- Historical LMU schema baseline and complete migration chain remain unavailable.
- Existing-learner parent UI and topic UI have source/unit/contract coverage but still need authenticated browser E2E.
- Do not merge PR #118 or deploy production until these gates are resolved.

## Next phase brief
1. Finish the latest public-release and Android workflow runs and record exact outcomes.
2. Review generated draft topic seed, identify Grade 4 coverage corrections and FET topic granularity gaps, then obtain educator/source review before any approval.
3. Complete authenticated browser tests for parent grade management and teacher topic mapping/publishing.
4. Resolve development dependency advisories using safe, non-forced dependency updates and full regression.
5. Obtain authoritative schema baseline and replay the complete migration chain in a free isolated PostgreSQL 17 environment.
6. Only then reassess PR readiness. Keep production untouched until a separately gated release decision.
