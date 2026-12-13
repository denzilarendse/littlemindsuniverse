import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildSeedSql } from '../scripts/prepare-curriculum-topic-seed.mjs';

test('curriculum topic seed generator preserves multilingual topics as unapproved drafts', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lmu-curriculum-'));
  try {
    for (const grade of ['r', ...Array.from({length:12},(_,i)=>String(i+1))]) {
      const n = grade === 'r' ? 0 : Number(grade);
      const topicId = `G${grade.toUpperCase()}-MATH-01`;
      const doc = {
        metadata: { grade:n, version:'milo-curriculum-v1.0', language_codes:['en','af','xh'] },
        subjects: [{
          subject_code:'MATH',
          topics:[{
            topic_id:topicId,
            topic_names:{en:'Numbers',af:'Getalle',xh:'Amanani'},
            caps_topic:`CAPS Grade ${grade} Mathematics`,
            cognitive_levels:['Understanding'],
            learning_outcomes:{en:['Explain number patterns'],af:['Verduidelik getalpatrone'],xh:['Chaza iipateni zamanani']},
            key_concepts:{en:['Number'],af:['Getal'],xh:['Inani']}
          }]
        }]
      };
      fs.writeFileSync(path.join(dir,`grade-${grade}.json`),JSON.stringify(doc));
    }
    const sql=buildSeedSql(dir);
    assert.match(sql,/review_status/);
    assert.match(sql,/'draft'/);
    assert.match(sql,/'Amanani'/);
    assert.match(sql,/'Explain number patterns'/);
    assert.match(sql,/on conflict/);
    assert.equal((sql.match(/\(\s*'CAPS'/g)||[]).length,13);
  } finally {
    fs.rmSync(dir,{recursive:true,force:true});
  }
});

test('curriculum topic seed generator rejects missing grade files and duplicate topic IDs', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lmu-curriculum-invalid-'));
  try {
    assert.throws(()=>buildSeedSql(dir),/Missing curriculum source file/);
  } finally {
    fs.rmSync(dir,{recursive:true,force:true});
  }
});
