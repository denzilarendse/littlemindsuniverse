import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const migration = fs.readFileSync(path.join(root, 'database/migrations/20261213120000_grade_aware_curriculum_foundation.sql'), 'utf8');

test('grade-aware fields are additive and preserve existing ungraded learners', () => {
  assert.match(migration, /add column if not exists grade_level text/i);
  assert.match(migration, /add column if not exists curriculum_grade text/i);
  assert.match(migration, /grade_level is null or grade_level in/i);
  assert.match(migration, /curriculum_grade is null or curriculum_grade in/i);
  assert.doesNotMatch(migration, /update public\.learners\s+set grade_level/i);
});

test('topic identifiers require a trusted grade and version', () => {
  assert.match(migration, /curriculum_topic_id is not null/i);
  assert.match(migration, /curriculum_grade is not null/i);
  assert.match(migration, /curriculum_version is not null/i);
});

test('session grade is read from the trusted learner row, not client metadata', () => {
  assert.match(migration, /select l\.stage_code, l\.curriculum_code, l\.grade_level/i);
  assert.match(migration, /where l\.id = p_learner_id[\s\S]*?l\.user_id = v_uid/i);
  assert.match(migration, /v_grade_level text/i);
  assert.match(migration, /p_metadata/i);
  assert.match(migration, /'curriculumGrade', v_grade_level/i);
});

test('assigned items enforce curriculum and grade compatibility', () => {
  assert.match(migration, /v_item_curriculum is distinct from v_curriculum_code/i);
  assert.match(migration, /v_item_grade is distinct from v_grade_level/i);
  assert.match(migration, /trusted school grade is required/i);
});

test('assigned learning-item skills receive the same validation as standalone skills', () => {
  assert.match(migration, /from public\.learning_item_skills lis[\s\S]*?where lis\.learning_item_id = p_learning_item_id/i);
  assert.match(migration, /s\.active = true[\s\S]*?s\.curriculum_code = v_curriculum_code[\s\S]*?s\.stage_code = v_stage_code/i);
  assert.match(migration, /assigned learning item contains a skill outside the learner curriculum or stage/i);
});

test('session and event records preserve curriculum traceability', () => {
  assert.match(migration, /'curriculumTopicId', v_item_topic_id/i);
  assert.match(migration, /'curriculumVersion', v_item_version/i);
  assert.match(migration, /'curriculumBound', v_skill_id is not null/i);
});

test('session RPC privileges remain restricted to authenticated callers', () => {
  assert.match(migration, /revoke all on function public\.start_milo_learning_session_v2[\s\S]*?from public/i);
  assert.match(migration, /revoke all on function public\.start_milo_learning_session_v2[\s\S]*?from anon/i);
  assert.match(migration, /grant execute on function public\.start_milo_learning_session_v2[\s\S]*?to authenticated/i);
});
