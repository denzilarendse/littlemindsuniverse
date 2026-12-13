import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const EXPECTED = ['r', ...Array.from({ length: 12 }, (_, i) => String(i + 1))];
const LANGUAGES = ['en', 'af', 'xh'];

function sqlText(value) {
  return "'" + String(value ?? '').replaceAll("'", "''") + "'";
}
function sqlJson(value) {
  return sqlText(JSON.stringify(value ?? {})) + '::jsonb';
}
function sqlArray(values) {
  return 'array[' + (values || []).map(sqlText).join(',') + ']::text[]';
}

export function buildSeedSql(inputDir) {
  const seen = new Set();
  const rows = [];
  const versions = new Set();
  for (const gradeFile of EXPECTED) {
    const filename = `grade-${gradeFile}.json`;
    const fullPath = path.join(inputDir, filename);
    if (!fs.existsSync(fullPath)) throw new Error(`Missing curriculum source file: ${filename}`);
    const doc = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
    const metadata = doc.metadata || {};
    const expectedGrade = gradeFile === 'r' ? 0 : Number(gradeFile);
    if (Number(metadata.grade) !== expectedGrade) throw new Error(`Grade metadata mismatch in ${filename}`);
    if (!metadata.version) throw new Error(`Missing curriculum version in ${filename}`);
    versions.add(metadata.version);
    const languageCodes = metadata.language_codes || [];
    for (const lang of LANGUAGES) {
      if (!languageCodes.includes(lang)) throw new Error(`Missing language ${lang} in ${filename}`);
    }
    if (!Array.isArray(doc.subjects)) throw new Error(`Missing subjects array in ${filename}`);
    for (const subject of doc.subjects) {
      if (!subject.subject_code || !Array.isArray(subject.topics)) throw new Error(`Invalid subject in ${filename}`);
      for (const topic of subject.topics) {
        if (!topic.topic_id || seen.has(topic.topic_id)) throw new Error(`Missing or duplicate topic ID: ${topic.topic_id || '(blank)'}`);
        seen.add(topic.topic_id);
        const names = topic.topic_names || {};
        for (const lang of LANGUAGES) {
          if (typeof names[lang] !== 'string' || !names[lang].trim()) throw new Error(`Topic ${topic.topic_id} lacks ${lang} title`);
        }
        if (!topic.caps_topic || !Array.isArray(topic.cognitive_levels)) throw new Error(`Topic ${topic.topic_id} lacks CAPS reference or cognitive levels`);
        const content = {
          learning_outcomes: topic.learning_outcomes || {},
          key_concepts: topic.key_concepts || {}
        };
        rows.push({
          curriculum: 'CAPS',
          version: metadata.version,
          grade: expectedGrade === 0 ? 'R' : String(expectedGrade),
          subject: subject.subject_code,
          id: topic.topic_id,
          names,
          content,
          cognitive: topic.cognitive_levels,
          reference: topic.caps_topic,
          source: `uploaded:${filename}`
        });
      }
    }
  }
  if (versions.size !== 1) throw new Error('All grade files must use the same curriculum version');
  if (!rows.length) throw new Error('No curriculum topics found');
  const values = rows.map(row => `(
    ${sqlText(row.curriculum)}, ${sqlText(row.version)}, ${sqlText(row.grade)},
    ${sqlText(row.subject)}, ${sqlText(row.id)}, ${sqlJson(row.names)},
    ${sqlJson(row.content)}, ${sqlArray(row.cognitive)}, ${sqlText(row.reference)},
    ${sqlText(row.source)}, 'draft'
  )`).join(',\n');
  return `-- Generated from uploaded Grade R–12 JSON source files.
-- All imported rows remain DRAFT until qualified curriculum review and explicit approval.
-- This script only generates SQL; it does not connect to or modify any database.
begin;
insert into public.curriculum_topics (
  curriculum_code,curriculum_version,grade_level,subject_code,topic_id,
  topic_names,topic_content,cognitive_levels,caps_reference,source_reference,review_status
) values
${values}
on conflict (curriculum_code,curriculum_version,grade_level,topic_id) do update
set subject_code=excluded.subject_code,
    topic_names=excluded.topic_names,
    topic_content=excluded.topic_content,
    cognitive_levels=excluded.cognitive_levels,
    caps_reference=excluded.caps_reference,
    source_reference=excluded.source_reference,
    updated_at=now();
commit;
-- Imported rows intentionally remain DRAFT; do not bulk-approve this corpus.
-- Source completeness and translations must be reviewed before approval.
`;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const root = path.resolve(process.argv[2] || 'data/curriculum/source');
  const output = path.resolve(process.argv[3] || 'database/seeds/curriculum_topics_caps_draft.sql');
  const sql = buildSeedSql(root);
  fs.mkdirSync(path.dirname(output), { recursive: true });
  fs.writeFileSync(output, sql, 'utf8');
  console.log(`Prepared ${EXPECTED.length} grade files into ${output}. Review all generated rows; nothing was applied.`);
}
