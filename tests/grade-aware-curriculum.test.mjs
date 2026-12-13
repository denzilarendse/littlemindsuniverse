import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const migration = fs.readFileSync(path.join(root, 'database/migrations/20261213120000_grade_aware_curriculum_foundation.sql'), 'utf8');
const gradeManagement = fs.readFileSync(path.join(root, 'database/migrations/20261213130000_guardian_grade_management.sql'), 'utf8');
const topicCatalogue = fs.readFileSync(path.join(root, 'database/migrations/20261213140000_curriculum_topic_catalogue.sql'), 'utf8');
const api = fs.readFileSync(path.join(root, 'api/milo.js'), 'utf8');
const app = fs.readFileSync(path.join(root, 'assets/app.js'), 'utf8');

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

test('parent onboarding captures grade as an optional trusted learner field', () => {
  assert.match(app, /managedLearnerGrade/);
  assert.match(app, /p_grade_level:grade/);
  assert.match(migration, /create function public\.create_managed_learner[\s\S]*?p_grade_level text default null/i);
  assert.match(migration, /grade_level, active/i);
});

test('teacher drafts can be scoped to a school grade without changing developmental stage', () => {
  assert.match(app, /lessonGrade/);
  assert.match(app, /p_curriculum_grade:grade/);
  assert.match(migration, /create function public\.create_teacher_draft_with_skill[\s\S]*?p_curriculum_grade text default null/i);
  assert.match(migration, /curriculum_code, curriculum_grade, week_number/i);
});

test('Milo loads grade and topic metadata from trusted database fields', () => {
  assert.match(api, /grade_level/);
  assert.match(api, /curriculum_grade,curriculum_topic_id,curriculum_version/);
  assert.match(api, /School grade \(trusted learner record\)/);
  assert.match(api, /Assigned curriculum topic ID/);
});

test('teacher publishing blocks grade or curriculum mismatches before assigning learners', () => {
  assert.match(migration, /create or replace function public\.publish_teacher_learning_item/i);
  assert.match(migration, /l\.grade_level is distinct from v_item\.curriculum_grade/i);
  assert.match(migration, /l\.curriculum_code is distinct from v_item\.curriculum_code/i);
  assert.match(migration, /Every selected learner must have the item school grade and curriculum recorded/i);
});

test('teacher assignment picker shows each learner school grade before publishing', () => {
  assert.match(app, /select\('id,display_name,stage_code,grade_level'\)/);
  assert.match(app, /School grade not recorded/);
});

test('migration function definitions are complete and not interleaved', () => {
  const definitions = migration.match(/create (?:or replace )?function public\.[a-z_0-9]+/gi) || [];
  assert.equal(definitions.length, 4);
  assert.equal((migration.match(/\$function\$/g) || []).length, 8);
  assert.equal(migration.includes("if v_country !~ '^[A-Z]{2}\n  p_learner_id"), false);
  assert.equal(migration.includes("start_milo_learning_session_v2(create or replace"), false);
});

test('parent grade selector renders grades R through 12 without an out-of-scope loop variable', () => {
  assert.match(app, /Array\.from\(\{length:12\},\(_,i\)=>/);
  assert.doesNotMatch(app, /<option value="\$\{i\+1\}">Grade \$\{i\+1\}<\/option><option value="\$\{i\+1\}">/);
});

test('teacher assignment picker displays trusted grade or an explicit missing-grade label', () => {
  assert.match(app, /select\('id,display_name,stage_code,grade_level'\)/);
  assert.match(app, /l\.grade_level\?'Grade '\+esc\(l\.grade_level\):'School grade not recorded'/);
});

test('existing learner grade management is restricted to verified primary guardians', () => {
  assert.match(gradeManagement, /set_guardian_learner_grade/);
  assert.match(gradeManagement, /gl\.verified = true[\s\S]*?gl\.primary_guardian = true/i);
  assert.match(gradeManagement, /p\.role = 'parent'/i);
  assert.match(gradeManagement, /grade_level = v_grade/i);
  assert.match(gradeManagement, /revoke all on function public\.set_guardian_learner_grade[\s\S]*?from public, anon/i);
  assert.match(gradeManagement, /grant execute on function public\.set_guardian_learner_grade[\s\S]*?to authenticated/i);
});

test('parent dashboard exposes a school-grade editor without changing developmental stage', () => {
  assert.match(app, /data-action="edit-learner-grade"/);
  assert.match(app, /rpc\('set_guardian_learner_grade'/);
  assert.match(app, /does not change their LittleMinds developmental stage/i);
  assert.match(app, /state\.learner\.grade_level/);
});

test('curriculum topic catalogue exposes only educator-approved grade-scoped topics', () => {
  assert.match(topicCatalogue, /create table if not exists public\.curriculum_topics/i);
  assert.match(topicCatalogue, /review_status='approved'/i);
  assert.match(topicCatalogue, /get_teacher_curriculum_topics/i);
  assert.match(topicCatalogue, /ct\.grade_level=v_grade/i);
  assert.match(topicCatalogue, /enable row level security/i);
  assert.match(topicCatalogue, /revoke all on public\.curriculum_topics from public, anon, authenticated/i);
});

test('teacher topic mapping is draft-only and publish-time approval is enforced', () => {
  assert.match(topicCatalogue, /v_item\.status <> 'draft'/i);
  assert.match(topicCatalogue, /set_teacher_learning_item_topic/i);
  assert.match(topicCatalogue, /before insert or update of status,curriculum_code,curriculum_grade,curriculum_topic_id,curriculum_version/i);
  assert.match(topicCatalogue, /selected curriculum topic is not approved/i);
});

test('teacher UI exposes approved grade-specific CAPS topics and saves selected topic metadata', () => {
  assert.match(app, /get_teacher_curriculum_topics/);
  assert.match(app, /id="lessonTopic"/);
  assert.match(app, /No educator-approved CAPS topics are loaded for this grade yet/);
  assert.match(app, /set_teacher_learning_item_topic/);
});

test('Milo resolves only approved curriculum topic metadata from trusted server catalogue', () => {
  assert.match(api, /curriculum_topics\?select=topic_names,topic_content,cognitive_levels,caps_reference/);
  assert.match(api, /review_status=eq\.approved/);
  assert.match(api, /The assigned curriculum topic is no longer approved/);
  assert.match(api, /trusted\.curriculumTopicName/);
  assert.match(api, /CAPS source reference/);
});

test('teacher draft restoration preserves selected school grade and curriculum topic', () => {
  assert.match(app, /grade:String\(d\.grade\|\|''\)/);
  assert.match(app, /topicId:String\(d\.topicId\|\|''\)/);
  assert.match(app, /topicId:\$\('#lessonTopic'\)\?\.value\|\|''/);
});
