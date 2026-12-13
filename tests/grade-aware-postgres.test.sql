-- Functional smoke tests for the grade-aware migration against the contract fixture.
do $$
declare
  v_parent uuid := '10000000-0000-0000-0000-000000000001';
  v_teacher uuid := '20000000-0000-0000-0000-000000000002';
  v_learner_user uuid := '30000000-0000-0000-0000-000000000003';
  v_learner_id uuid := '40000000-0000-0000-0000-000000000004';
  v_mismatch_user uuid := '50000000-0000-0000-0000-000000000005';
  v_mismatch_id uuid := '60000000-0000-0000-0000-000000000006';
  v_legacy_user uuid := '90000000-0000-0000-0000-000000000009';
  v_legacy_id uuid := '91000000-0000-0000-0000-000000000010';
  v_legacy_created uuid;
  v_legacy_item public.learning_items;
  v_legacy_session uuid;
  v_classroom uuid := '70000000-0000-0000-0000-000000000007';
  v_skill uuid := '80000000-0000-0000-0000-000000000008';
  v_item public.learning_items;
  v_session uuid;
  v_created uuid;
  v_rejected boolean;
  v_topic_count integer;
  v_recipient_status public.recipient_learning_status;
begin
  insert into public.profiles(id,role,display_name) values
    (v_parent,'parent','Parent'),
    (v_teacher,'teacher','Teacher'),
    (v_learner_user,'learner','Learner'),
    (v_mismatch_user,'learner','Other learner'),
    (v_legacy_user,'learner','Legacy learner');

  perform set_config('request.jwt.claim.sub',v_parent::text,true);
  v_created := public.create_managed_learner('Grade-aware child','F57','CAPS','ZA','5');
  if (select grade_level from public.learners where id=v_created) <> '5' then
    raise exception 'Parent onboarding did not persist trusted grade.';
  end if;
  if (select stage_code from public.learners where id=v_created) <> 'F57' then
    raise exception 'Developmental stage was not preserved separately.';
  end if;
  if not public.set_guardian_learner_grade(v_created,'6') then
    raise exception 'Verified primary guardian grade update returned false.';
  end if;
  if (select grade_level from public.learners where id=v_created) <> '6' then
    raise exception 'Existing learner grade was not updated.';
  end if;
  v_rejected := false;
  begin
    perform public.set_guardian_learner_grade(v_learner_id,'6');
  exception when others then
    v_rejected := true;
  end;
  if not v_rejected then
    raise exception 'Guardian must not update a learner without a verified primary link.';
  end if;
  if not public.set_guardian_learner_grade(v_created,'5') then
    raise exception 'Primary guardian could not restore the correct grade.';
  end if;
  v_legacy_created := public.create_managed_learner('Legacy RPC caller','F57','CAPS','ZA');
  if (select grade_level from public.learners where id=v_legacy_created) is not null then
    raise exception 'Four-argument onboarding call must remain compatible and ungraded.';
  end if;

  insert into public.learners(id,user_id,created_by,display_name,country_code,curriculum_code,stage_code,active,grade_level)
  values
    (v_learner_id,v_learner_user,v_teacher,'Grade five learner','ZA','CAPS','F57',true,'5'),
    (v_mismatch_id,v_mismatch_user,v_teacher,'Grade six learner','ZA','CAPS','F57',true,'6'),
    (v_legacy_id,v_legacy_user,v_teacher,'Legacy ungraded learner','ZA','CAPS','F57',true,null);
  insert into public.classrooms(id,teacher_profile_id,name,curriculum_code,active)
  values(v_classroom,v_teacher,'Grade-aware test class','CAPS',true);
  insert into public.classroom_members(classroom_id,learner_id,status) values
    (v_classroom,v_learner_id,'active'),
    (v_classroom,v_mismatch_id,'active'),
    (v_classroom,v_legacy_id,'active');
  insert into public.skills(id,curriculum_code,stage_code,active)
  values(v_skill,'CAPS','F57',true);
  insert into public.curriculum_topics(
    curriculum_code,curriculum_version,grade_level,subject_code,topic_id,topic_names,caps_reference,review_status,reviewed_by,reviewed_at
  ) values
    ('CAPS','milo-curriculum-v1.0','5','MATH','G5-MATH-01','{"en":"Fractions and Decimals","af":"Breuke en Desimale","xh":"Amaqhezu neeDesimali"}'::jsonb,'CAPS Grade 5 Mathematics','approved',v_teacher,now()),
    ('CAPS','milo-curriculum-v1.0','6','MATH','G6-MATH-01','{"en":"Algebra and Fractions","af":"Algebra en Breuke","xh":"I-algebra namaQhezu"}'::jsonb,'CAPS Grade 6 Mathematics','draft',null,null);

  perform set_config('request.jwt.claim.sub',v_teacher::text,true);
  v_item := public.create_teacher_draft_with_skill(
    v_classroom,'Grade five task','Mathematics','Complete the task.',2::smallint,v_skill,'5'
  );
  if v_item.curriculum_grade <> '5' then
    raise exception 'Teacher draft did not retain curriculum grade.';
  end if;
  v_legacy_item := public.create_teacher_draft_with_skill(
    v_classroom,'Legacy unscoped teacher task','Mathematics','Complete the task.',2::smallint,v_skill
  );
  if v_legacy_item.curriculum_grade is not null then
    raise exception 'Legacy six-argument teacher draft call must remain unscoped.';
  end if;
  select count(*) into v_topic_count from public.get_teacher_curriculum_topics('5');
  if v_topic_count <> 1 then
    raise exception 'Teacher topic browser must return approved grade topics only.';
  end if;
  select count(*) into v_topic_count from public.get_teacher_curriculum_topics('6');
  if v_topic_count <> 0 then
    raise exception 'Draft curriculum topics must not be selectable.';
  end if;
  if not public.set_teacher_learning_item_topic(v_item.id,'G5-MATH-01') then
    raise exception 'Teacher could not map the approved curriculum topic.';
  end if;
  select * into v_item from public.learning_items where id=v_item.id;
  if v_item.curriculum_topic_id <> 'G5-MATH-01' or v_item.curriculum_version <> 'milo-curriculum-v1.0' then
    raise exception 'Learning item did not retain topic and corpus version.';
  end if;
  v_rejected := false;
  begin
    perform public.set_teacher_learning_item_topic(v_item.id,'G6-MATH-01');
  exception when others then
    v_rejected := true;
  end;
  if not v_rejected then
    raise exception 'A draft topic from another grade must not be assignable.';
  end if;

  v_rejected := false;
  begin
    perform public.publish_teacher_learning_item(v_item.id,array[v_learner_id,v_mismatch_id]);
  exception when others then
    v_rejected := true;
  end;
  if not v_rejected then
    raise exception 'Publishing to mixed grades should have been rejected.';
  end if;

  perform public.publish_teacher_learning_item(v_item.id,array[v_learner_id]);
  insert into public.guardian_learner_links(guardian_profile_id,learner_id,primary_guardian,verified)
  values(v_parent,v_learner_id,true,true);

  perform set_config('request.jwt.claim.sub',v_parent::text,true);
  foreach v_recipient_status in array array[
    'assigned'::public.recipient_learning_status,
    'started'::public.recipient_learning_status,
    'submitted'::public.recipient_learning_status
  ] loop
    update public.learning_item_recipients
    set status=v_recipient_status
    where learning_item_id=v_item.id and learner_id=v_learner_id;
    v_rejected := false;
    begin
      perform public.set_guardian_learner_grade(v_learner_id,'6');
    exception when others then
      v_rejected := true;
    end;
    if not v_rejected then
      raise exception 'Grade change must be blocked while conflicting work is %.',v_recipient_status;
    end if;
  end loop;
  update public.learning_item_recipients
  set status='reviewed'::public.recipient_learning_status
  where learning_item_id=v_item.id and learner_id=v_learner_id;
  if not public.set_guardian_learner_grade(v_learner_id,'6') then
    raise exception 'Primary guardian grade change after assigned work completion failed.';
  end if;
  if not public.set_guardian_learner_grade(v_learner_id,'5') then
    raise exception 'Primary guardian could not restore grade after work completion.';
  end if;

  perform set_config('request.jwt.claim.sub',v_learner_user::text,true);
  v_rejected := false;
  update public.learners set grade_level='6' where id=v_learner_id;
  begin
    perform public.start_milo_learning_session_v2(
      v_learner_id,v_item.id,null,'adaptive_practice','practice',2::smallint,'{}'::jsonb
    );
  exception when others then
    v_rejected := true;
  end;
  if not v_rejected then
    raise exception 'Session start should reject a learner grade mismatch.';
  end if;

  update public.learners set grade_level='5' where id=v_learner_id;
  v_session := public.start_milo_learning_session_v2(
    v_learner_id,v_item.id,null,'adaptive_practice','practice',2::smallint,'{}'::jsonb
  );
  if (select metadata->>'curriculumGrade' from public.milo_learning_sessions where id=v_session) <> '5' then
    raise exception 'Session metadata did not preserve trusted grade.';
  end if;
  if not exists (
    select 1 from public.milo_learning_events
    where session_id=v_session and metadata->>'curriculumGrade'='5'
  ) then
    raise exception 'Learning event did not preserve trusted grade.';
  end if;

  perform set_config('request.jwt.claim.sub',v_teacher::text,true);
  v_legacy_item := public.create_teacher_draft_with_skill(
    v_classroom,'Unscoped legacy task','Mathematics','Complete the task.',2::smallint,v_skill,null
  );
  perform public.publish_teacher_learning_item(v_legacy_item.id,array[v_legacy_id]);

  perform set_config('request.jwt.claim.sub',v_legacy_user::text,true);
  v_legacy_session := public.start_milo_learning_session_v2(
    v_legacy_id,v_legacy_item.id,null,'adaptive_practice','practice',2::smallint,'{}'::jsonb
  );
  if (select metadata ? 'curriculumGrade' from public.milo_learning_sessions where id=v_legacy_session) then
    raise exception 'Legacy ungraded learner should not receive an inferred school grade.';
  end if;
end;
$$;
