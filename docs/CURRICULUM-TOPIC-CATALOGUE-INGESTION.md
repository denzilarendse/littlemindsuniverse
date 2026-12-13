# LMU CAPS topic catalogue ingestion

## Purpose
The grade-aware LMU schema now separates curriculum topics from granular mastery skills. Topics are curriculum navigation and tutoring context; skills remain assessable mastery units.

## Current state
- The database migration creates a versioned, multilingual topic catalogue.
- Only rows explicitly marked `approved` are visible to teacher topic selection.
- Publishing a topic-mapped learning item is rejected unless its exact curriculum, version, grade and topic remain approved.
- Milo loads topic names, learning outcomes, key concepts and cognitive levels from the trusted server-side catalogue. Client-supplied topic descriptions are not authoritative.
- The uploaded source archive merge provides Grade R and Grades 1–12, with Grade 5 supplied by the second archive. The original source version is `milo-curriculum-v1.0`.
- The original Grade 4 file contains only Home Language, First Additional Language and Mathematics. It is missing Natural Sciences and Technology, Social Sciences and Life Skills.
- Senior Phase and FET topic coverage is summary-level; several Grade 10–12 subjects have one broad topic each. This is not a complete CAPS/ATP corpus.
- Afrikaans and isiXhosa strings are retained from the supplied source and still require qualified language and curriculum educator review.

## Prepare an offline seed
1. Extract the two uploaded archives into `data/curriculum/source`.
2. Copy the Grade 5 file from the second archive into that directory.
3. Confirm the directory contains `grade-r.json` and `grade-1.json` through `grade-12.json`.
4. Run:

```bash
node scripts/prepare-curriculum-topic-seed.mjs
```

The script validates grade metadata, version consistency, unique topic IDs, and en/af/xh names. It writes `database/seeds/curriculum_topics_caps_draft.sql`. It does not connect to a database or apply SQL.

## Approval boundary
Generated rows are always inserted as `draft`. Do not bulk-approve. A qualified CAPS educator must review each topic, translation, grade/subject coverage, CAPS source trace and current ATP alignment. Only then should an authorized database operator approve specific rows and record reviewer identity/time.

## Release limitation
No curriculum-topic seed has been applied to the live database. Until reviewed rows are seeded and approved, the teacher topic selector correctly reports that no approved topics are loaded. Existing skill mapping remains available. The September LMU baseline and live production database remain untouched.
