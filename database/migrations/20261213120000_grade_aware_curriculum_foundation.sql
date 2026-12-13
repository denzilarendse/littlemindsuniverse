-- LMU grade-aware curriculum foundation.
-- Additive only: existing learner and learning-item rows remain valid and unclassified.
-- School grade is deliberately separate from Milo's developmental stage_code.

alter table public.learners
  add column if not exists grade_level text;

alter table public.learning_items
  add column if not exists curriculum_grade text,
  add column if not exists curriculum_topic_id text,
  add column if not exists curriculum_version text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.learners'::regclass
      and conname = 'learners_grade_level_valid'
  ) then
    alter table public.learners
      add constraint learners_grade_level_valid
      check (grade_level is null or grade_level in ('R','1','2','3','4','5','6','7','8','9','10','11','12'));
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.learning_items'::regclass
      and conname = 'learning_items_curriculum_grade_valid'
  ) then
    alter table public.learning_items
      add constraint learning_items_curriculum_grade_valid
      check (curriculum_grade is null or curriculum_grade in ('R','1','2','3','4','5','6','7','8','9','10','11','12'));
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.learning_items'::regclass
      and conname = 'learning_items_curriculum_topic_metadata_valid'
  ) then
    alter table public.learning_items
      add constraint learning_items_curriculum_topic_metadata_valid
      check (
        (curriculum_topic_id is null and curriculum_version is null)
        or (
          curriculum_grade is not null
          and curriculum_topic_id is not null
          and length(btrim(curriculum_topic_id)) between 1 and 160
          and curriculum_version is not null
          and length(btrim(curriculum_version)) between 1 and 80
        )
      );
  end if;
end
$$;

create index if not exists learners_grade_curriculum_idx
  on public.learners(grade_level, curriculum_code)
  where active = true and grade_level is not null;

create index if not exists learning_items_curriculum_grade_idx
  on public.learning_items(curriculum_code, curriculum_grade)
  where curriculum_grade is not null;

-- Keep the existing four-argument client call compatible through a defaulted fifth argument.
-- Dropping the old identity signature avoids PostgREST overload ambiguity.
drop function if exists public.create_managed_learner(text,text,text,text);

create function public.create_managed_learner(
  p_display_name text,
  p_stage_code text default 'EE24',
  p_curriculum_code text default 'CAPS',
  p_country_code text default 'ZA',
  p_grade_level text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_id uuid;
  v_name text := trim(coalesce(p_display_name, ''));
  v_stage text := upper(trim(coalesce(p_stage_code, 'EE24')));
  v_curriculum text := upper(trim(coalesce(p_curriculum_code, 'CAPS')));
  v_country text := upper(trim(coalesce(p_country_code, 'ZA')));
  v_grade text := nullif(upper(trim(coalesce(p_grade_level, ''))), '');
begin
  if v_uid is null then raise exception 'You must be signed in.'; end if;
  if not exists (
    select 1 from public.profiles p
    where p.id = v_uid and p.role = 'parent'::public.app_role
  ) then
    raise exception 'Parent or guardian account required.';
  end if;
  if char_length(v_name) < 1 or char_length(v_name) > 80 then
    raise exception 'Learner name must contain between 1 and 80 characters.';
  end if;
  if v_stage not in ('EE24','F57','DB810','CA1113','PA1415','EDGE1618') then
    raise exception 'Unsupported LittleMinds stage.';
  end if;
  if v_country !~ '^[A-Z]{2}
  p_learner_id uuid,
  p_learning_item_id uuid,
  p_skill_id uuid,
  p_engine text,
  p_session_mode text,
  p_assistance_level smallint,
  p_metadata jsonb default '{}'::jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_role public.app_role;
  v_skill_id uuid;
  v_session_id uuid;
  v_stage_code text;
  v_curriculum_code text;
  v_grade_level text;
  v_item_curriculum text;
  v_item_grade text;
  v_item_topic_id text;
  v_item_version text;
  v_session_metadata jsonb;
begin
  if v_uid is null then raise exception 'You must be signed in.'; end if;

  select p.role into v_role
  from public.profiles p
  where p.id = v_uid;

  if v_role <> 'learner'::public.app_role then
    raise exception 'Learner session required.';
  end if;

  select l.stage_code, l.curriculum_code, l.grade_level
  into v_stage_code, v_curriculum_code, v_grade_level
  from public.learners l
  where l.id = p_learner_id
    and l.user_id = v_uid
    and l.active = true;

  if v_stage_code is null then
    raise exception 'Active learner access required.';
  end if;

  if p_engine not in (
    'early_learning','play_story','ai_literacy','reasoning_missions',
    'voice_language','adaptive_practice','coding_ai','brilliant_tutor'
  ) then raise exception 'Unsupported Milo engine.'; end if;

  if v_stage_code = 'EE24' and p_engine not in ('early_learning','play_story','voice_language') then
    raise exception 'This Milo learning mode is not available for the learner stage.';
  elsif v_stage_code = 'F57' and p_engine not in (
    'early_learning','play_story','voice_language','reasoning_missions','adaptive_practice','ai_literacy'
  ) then
    raise exception 'This Milo learning mode is not available for the learner stage.';
  elsif v_stage_code in ('DB810','CA1113','PA1415','EDGE1618') and p_engine not in (
    'voice_language','reasoning_missions','adaptive_practice','ai_literacy','coding_ai','brilliant_tutor'
  ) then
    raise exception 'This Milo learning mode is not available for the learner stage.';
  end if;

  if p_session_mode not in ('learn','practice','assessment','project') then
    raise exception 'Unsupported session mode.';
  end if;

  if p_assistance_level is null or p_assistance_level not between 0 and 5 then
    raise exception 'Assistance level must be between 0 and 5.';
  end if;

  if octet_length(coalesce(p_metadata, '{}'::jsonb)::text) > 8192 then
    raise exception 'Session metadata is too large.';
  end if;

  if p_learning_item_id is not null then
    select li.curriculum_code, li.curriculum_grade,
           li.curriculum_topic_id, li.curriculum_version
    into v_item_curriculum, v_item_grade, v_item_topic_id, v_item_version
    from public.learning_item_recipients lir
    join public.learning_items li on li.id = lir.learning_item_id
    where lir.learning_item_id = p_learning_item_id
      and lir.learner_id = p_learner_id
      and li.status = 'published'::public.learning_item_status;

    if not found then
      raise exception 'This learning item is not assigned to the learner.';
    end if;

    if v_item_curriculum is not null
       and v_item_curriculum is distinct from v_curriculum_code then
      raise exception 'This learning item belongs to a different curriculum.';
    end if;

    if v_item_grade is not null then
      if v_grade_level is null then
        raise exception 'A trusted school grade is required for this curriculum item.';
      end if;
      if v_item_grade is distinct from v_grade_level then
        raise exception 'This curriculum item is not assigned to the learner grade.';
      end if;
    end if;

    select lis.skill_id
    into v_skill_id
    from public.learning_item_skills lis
    where lis.learning_item_id = p_learning_item_id
    order by lis.is_primary desc, lis.created_at
    limit 1;

    if v_skill_id is not null and not exists (
      select 1
      from public.skills s
      where s.id = v_skill_id
        and s.active = true
        and s.curriculum_code = v_curriculum_code
        and s.stage_code = v_stage_code
    ) then
      raise exception 'The assigned learning item contains a skill outside the learner curriculum or stage.';
    end if;
  elsif p_skill_id is not null then
    select s.id
    into v_skill_id
    from public.skills s
    where s.id = p_skill_id
      and s.active = true
      and s.curriculum_code = v_curriculum_code
      and s.stage_code = v_stage_code;

    if v_skill_id is null then
      raise exception 'This curriculum skill is not available for the learner.';
    end if;
  end if;

  v_session_metadata := jsonb_strip_nulls(
    coalesce(p_metadata, '{}'::jsonb)
    || jsonb_build_object(
      'stageCode', v_stage_code,
      'curriculumGrade', v_grade_level,
      'curriculumTopicId', v_item_topic_id,
      'curriculumVersion', v_item_version,
      'curriculumBound', v_skill_id is not null
    )
  );

  if octet_length(v_session_metadata::text) > 8192 then
    raise exception 'Session metadata is too large.';
  end if;

  insert into public.milo_learning_sessions(
    profile_id, learner_id, learning_item_id, primary_skill_id,
    engine, session_mode, assistance_level, metadata
  ) values (
    v_uid, p_learner_id, p_learning_item_id, v_skill_id,
    p_engine, p_session_mode, p_assistance_level, v_session_metadata
  )
  returning id into v_session_id;

  insert into public.milo_learning_events(
    session_id, profile_id, learner_id, learning_item_id, skill_id,
    engine, activity_type, assistance_level, independence, metadata
  ) values (
    v_session_id, v_uid, p_learner_id, p_learning_item_id, v_skill_id,
    p_engine, 'session_started', p_assistance_level, 'unknown',
    jsonb_build_object(
      'stageCode', v_stage_code,
      'curriculumGrade', v_grade_level,
      'curriculumTopicId', v_item_topic_id,
      'curriculumVersion', v_item_version,
      'curriculumBound', v_skill_id is not null
    )
  );

  return v_session_id;
end;
$function$;

revoke all on function public.start_milo_learning_session_v2(uuid,uuid,uuid,text,text,smallint,jsonb) from public;
revoke all on function public.start_milo_learning_session_v2(uuid,uuid,uuid,text,text,smallint,jsonb) from anon;
grant execute on function public.start_milo_learning_session_v2(uuid,uuid,uuid,text,text,smallint,jsonb) to authenticated;
 then
    raise exception 'Country code must contain two letters.';
  end if;
  if v_grade is not null and v_grade not in ('R','1','2','3','4','5','6','7','8','9','10','11','12') then
    raise exception 'School grade must be R or a grade from 1 to 12.';
  end if;

  insert into public.learners(
    user_id, created_by, display_name, country_code,
    curriculum_code, stage_code, grade_level, active
  )
  values (
    null, v_uid, v_name, v_country,
    v_curriculum, v_stage, v_grade, true
  )
  returning id into v_id;

  insert into public.guardian_learner_links(
    guardian_profile_id, learner_id, relationship, primary_guardian,
    can_receive_reports, can_approve_evidence,
    can_receive_evidence_requests, can_receive_class_messages,
    child_facing_label, verified, verified_at, verified_by
  )
  values (
    v_uid, v_id, 'parent', true,
    true, true, true, true,
    'Parent', true, now(), v_uid
  );

  return v_id;
end;
$function$;

revoke all on function public.create_managed_learner(text,text,text,text,text) from public, anon;
grant execute on function public.create_managed_learner(text,text,text,text,text) to authenticated;

-- Extend teacher draft creation with an optional school-grade scope.
-- The grade is not inferred from classroom age band or Milo developmental stage.
drop function if exists public.create_teacher_draft_with_skill(uuid,text,text,text,smallint,uuid);

create function public.create_teacher_draft_with_skill(
  p_classroom_id uuid,
  p_title text,
  p_subject text,
  p_instructions text,
  p_help_level smallint,
  p_skill_id uuid,
  p_curriculum_grade text default null
)
returns public.learning_items
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_item public.learning_items;
  v_week smallint;
  v_grade text := nullif(upper(trim(coalesce(p_curriculum_grade, ''))), '');
begin
  if (select auth.uid()) is null then raise exception 'You must be signed in.'; end if;
  if not public.is_current_user_teacher() then raise exception 'Teacher access required.'; end if;
  if not public.teacher_owns_classroom(p_classroom_id) then
    raise exception 'You are not authorized to manage this classroom.';
  end if;
  if trim(coalesce(p_title, '')) = '' then raise exception 'A title is required.'; end if;
  if trim(coalesce(p_instructions, '')) = '' then raise exception 'Instructions are required.'; end if;
  if p_help_level is null or p_help_level not between 0 and 5 then raise exception 'Help level must be between 0 and 5.'; end if;
  if p_skill_id is null then raise exception 'Select a curriculum skill.'; end if;
  if v_grade is not null and v_grade not in ('R','1','2','3','4','5','6','7','8','9','10','11','12') then
    raise exception 'School grade must be R or a grade from 1 to 12.';
  end if;

  if not exists (
    select 1
    from public.skills s
    join public.classrooms c on c.id = p_classroom_id
    where s.id = p_skill_id and s.active = true
      and s.curriculum_code = c.curriculum_code
      and (
        s.stage_code is null or s.stage_code in (
          select distinct l.stage_code
          from public.classroom_members cm
          join public.learners l on l.id = cm.learner_id
          where cm.classroom_id = c.id and cm.status = 'active'
        )
      )
  ) then
    raise exception 'Selected skill is not available for this classroom.';
  end if;

  select coalesce(max(lwp.week_number) filter (where lwp.week_number between 1 and 40), 1)::smallint
  into v_week
  from public.classroom_members cm
  join public.classrooms c on c.id = cm.classroom_id
  left join public.learner_week_progress lwp
    on lwp.learner_id = cm.learner_id
   and lwp.curriculum_code = c.curriculum_code
  where cm.classroom_id = p_classroom_id
    and cm.status = 'active';

  insert into public.learning_items(
    classroom_id, teacher_profile_id, item_type, title, subject, instructions,
    content_json, curriculum_code, curriculum_grade, week_number,
    day_role, source, status
  )
  select c.id, (select auth.uid()), 'lesson', trim(p_title),
         nullif(trim(coalesce(p_subject, '')), ''),
         trim(p_instructions),
         jsonb_build_object('helpLevel', p_help_level, 'authentic', true),
         coalesce(c.curriculum_code, 'CAPS'), v_grade, v_week,
         'teaching', 'teacher', 'draft'
  from public.classrooms c
  where c.id = p_classroom_id
  returning * into v_item;

  insert into public.learning_item_skills(learning_item_id, skill_id, is_primary)
  values (v_item.id, p_skill_id, true);

  return v_item;
end;
$function$;

revoke all on function public.create_teacher_draft_with_skill(uuid,text,text,text,smallint,uuid,text) from public, anon;
grant execute on function public.create_teacher_draft_with_skill(uuid,text,text,text,smallint,uuid,text) to authenticated;

-- Publishing a grade-scoped item is limited to recipients whose trusted grade
-- and curriculum match the item. Session-start validation remains defense in depth.
create or replace function public.publish_teacher_learning_item(
  p_learning_item_id uuid,
  p_learner_ids uuid[]
)
returns public.learning_items
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_item public.learning_items;
  v_expected integer;
  v_valid integer;
begin
  if v_uid is null then raise exception 'You must be signed in.'; end if;
  if not public.is_current_user_teacher() then raise exception 'Teacher access required.'; end if;
  if p_learning_item_id is null then raise exception 'Learning item is required.'; end if;

  v_expected := coalesce(cardinality(p_learner_ids), 0);
  if v_expected < 1 then raise exception 'Select at least one learner.'; end if;
  if v_expected > 200 then raise exception 'Too many learners selected.'; end if;
  if exists (select 1 from unnest(p_learner_ids) as x(id) where x.id is null) then
    raise exception 'Learner selection is invalid.';
  end if;
  if (select count(distinct x.id) from unnest(p_learner_ids) as x(id)) <> v_expected then
    raise exception 'Learner selection contains duplicates.';
  end if;

  select li.* into v_item
  from public.learning_items li
  where li.id = p_learning_item_id
  for update;

  if v_item.id is null then raise exception 'Learning item not found.'; end if;
  if v_item.teacher_profile_id <> v_uid then
    raise exception 'You are not authorized to publish this learning item.';
  end if;
  if not public.teacher_owns_classroom(v_item.classroom_id) then
    raise exception 'You are not authorized to manage this classroom.';
  end if;
  if v_item.status not in ('draft'::public.learning_item_status, 'published'::public.learning_item_status) then
    raise exception 'This learning item cannot be published from its current status.';
  end if;
  if not exists (
    select 1 from public.learning_item_skills lis
    where lis.learning_item_id = v_item.id
  ) then
    raise exception 'Map at least one curriculum skill before publishing.';
  end if;

  select count(*) into v_valid
  from public.classroom_members cm
  join public.learners l on l.id = cm.learner_id
  where cm.classroom_id = v_item.classroom_id
    and cm.status = 'active'::public.membership_status
    and l.active = true
    and cm.learner_id = any(p_learner_ids);

  if v_valid <> v_expected then
    raise exception 'One or more learners are not active members of this classroom.';
  end if;

  if v_item.curriculum_grade is not null and exists (
    select 1
    from public.classroom_members cm
    join public.learners l on l.id = cm.learner_id
    where cm.classroom_id = v_item.classroom_id
      and cm.status = 'active'::public.membership_status
      and l.active = true
      and cm.learner_id = any(p_learner_ids)
      and (
        l.grade_level is distinct from v_item.curriculum_grade
        or l.curriculum_code is distinct from v_item.curriculum_code
      )
  ) then
    raise exception 'Every selected learner must have the item school grade and curriculum recorded on their profile.';
  end if;

  insert into public.learning_item_recipients(learning_item_id, learner_id, status)
  select v_item.id, x.id, 'assigned'::public.recipient_learning_status
  from unnest(p_learner_ids) as x(id)
  on conflict (learning_item_id, learner_id) do update
  set status = case
    when public.learning_item_recipients.status = 'assigned'::public.recipient_learning_status
      then excluded.status
    else public.learning_item_recipients.status
  end;

  update public.learning_items
  set status = 'published'::public.learning_item_status,
      approved_by = coalesce(approved_by, v_uid),
      approved_at = coalesce(approved_at, now()),
      published_at = coalesce(published_at, now()),
      updated_at = now()
  where id = v_item.id
  returning * into v_item;

  return v_item;
end;
$function$;

create or replace function public.start_milo_learning_session_v2(
  p_learner_id uuid,
  p_learning_item_id uuid,
  p_skill_id uuid,
  p_engine text,
  p_session_mode text,
  p_assistance_level smallint,
  p_metadata jsonb default '{}'::jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_role public.app_role;
  v_skill_id uuid;
  v_session_id uuid;
  v_stage_code text;
  v_curriculum_code text;
  v_grade_level text;
  v_item_curriculum text;
  v_item_grade text;
  v_item_topic_id text;
  v_item_version text;
  v_session_metadata jsonb;
begin
  if v_uid is null then raise exception 'You must be signed in.'; end if;

  select p.role into v_role
  from public.profiles p
  where p.id = v_uid;

  if v_role <> 'learner'::public.app_role then
    raise exception 'Learner session required.';
  end if;

  select l.stage_code, l.curriculum_code, l.grade_level
  into v_stage_code, v_curriculum_code, v_grade_level
  from public.learners l
  where l.id = p_learner_id
    and l.user_id = v_uid
    and l.active = true;

  if v_stage_code is null then
    raise exception 'Active learner access required.';
  end if;

  if p_engine not in (
    'early_learning','play_story','ai_literacy','reasoning_missions',
    'voice_language','adaptive_practice','coding_ai','brilliant_tutor'
  ) then raise exception 'Unsupported Milo engine.'; end if;

  if v_stage_code = 'EE24' and p_engine not in ('early_learning','play_story','voice_language') then
    raise exception 'This Milo learning mode is not available for the learner stage.';
  elsif v_stage_code = 'F57' and p_engine not in (
    'early_learning','play_story','voice_language','reasoning_missions','adaptive_practice','ai_literacy'
  ) then
    raise exception 'This Milo learning mode is not available for the learner stage.';
  elsif v_stage_code in ('DB810','CA1113','PA1415','EDGE1618') and p_engine not in (
    'voice_language','reasoning_missions','adaptive_practice','ai_literacy','coding_ai','brilliant_tutor'
  ) then
    raise exception 'This Milo learning mode is not available for the learner stage.';
  end if;

  if p_session_mode not in ('learn','practice','assessment','project') then
    raise exception 'Unsupported session mode.';
  end if;

  if p_assistance_level is null or p_assistance_level not between 0 and 5 then
    raise exception 'Assistance level must be between 0 and 5.';
  end if;

  if octet_length(coalesce(p_metadata, '{}'::jsonb)::text) > 8192 then
    raise exception 'Session metadata is too large.';
  end if;

  if p_learning_item_id is not null then
    select li.curriculum_code, li.curriculum_grade,
           li.curriculum_topic_id, li.curriculum_version
    into v_item_curriculum, v_item_grade, v_item_topic_id, v_item_version
    from public.learning_item_recipients lir
    join public.learning_items li on li.id = lir.learning_item_id
    where lir.learning_item_id = p_learning_item_id
      and lir.learner_id = p_learner_id
      and li.status = 'published'::public.learning_item_status;

    if not found then
      raise exception 'This learning item is not assigned to the learner.';
    end if;

    if v_item_curriculum is not null
       and v_item_curriculum is distinct from v_curriculum_code then
      raise exception 'This learning item belongs to a different curriculum.';
    end if;

    if v_item_grade is not null then
      if v_grade_level is null then
        raise exception 'A trusted school grade is required for this curriculum item.';
      end if;
      if v_item_grade is distinct from v_grade_level then
        raise exception 'This curriculum item is not assigned to the learner grade.';
      end if;
    end if;

    select lis.skill_id
    into v_skill_id
    from public.learning_item_skills lis
    where lis.learning_item_id = p_learning_item_id
    order by lis.is_primary desc, lis.created_at
    limit 1;

    if v_skill_id is not null and not exists (
      select 1
      from public.skills s
      where s.id = v_skill_id
        and s.active = true
        and s.curriculum_code = v_curriculum_code
        and s.stage_code = v_stage_code
    ) then
      raise exception 'The assigned learning item contains a skill outside the learner curriculum or stage.';
    end if;
  elsif p_skill_id is not null then
    select s.id
    into v_skill_id
    from public.skills s
    where s.id = p_skill_id
      and s.active = true
      and s.curriculum_code = v_curriculum_code
      and s.stage_code = v_stage_code;

    if v_skill_id is null then
      raise exception 'This curriculum skill is not available for the learner.';
    end if;
  end if;

  v_session_metadata := jsonb_strip_nulls(
    coalesce(p_metadata, '{}'::jsonb)
    || jsonb_build_object(
      'stageCode', v_stage_code,
      'curriculumGrade', v_grade_level,
      'curriculumTopicId', v_item_topic_id,
      'curriculumVersion', v_item_version,
      'curriculumBound', v_skill_id is not null
    )
  );

  if octet_length(v_session_metadata::text) > 8192 then
    raise exception 'Session metadata is too large.';
  end if;

  insert into public.milo_learning_sessions(
    profile_id, learner_id, learning_item_id, primary_skill_id,
    engine, session_mode, assistance_level, metadata
  ) values (
    v_uid, p_learner_id, p_learning_item_id, v_skill_id,
    p_engine, p_session_mode, p_assistance_level, v_session_metadata
  )
  returning id into v_session_id;

  insert into public.milo_learning_events(
    session_id, profile_id, learner_id, learning_item_id, skill_id,
    engine, activity_type, assistance_level, independence, metadata
  ) values (
    v_session_id, v_uid, p_learner_id, p_learning_item_id, v_skill_id,
    p_engine, 'session_started', p_assistance_level, 'unknown',
    jsonb_build_object(
      'stageCode', v_stage_code,
      'curriculumGrade', v_grade_level,
      'curriculumTopicId', v_item_topic_id,
      'curriculumVersion', v_item_version,
      'curriculumBound', v_skill_id is not null
    )
  );

  return v_session_id;
end;
$function$;

revoke all on function public.start_milo_learning_session_v2(uuid,uuid,uuid,text,text,smallint,jsonb) from public;
revoke all on function public.start_milo_learning_session_v2(uuid,uuid,uuid,text,text,smallint,jsonb) from anon;
grant execute on function public.start_milo_learning_session_v2(uuid,uuid,uuid,text,text,smallint,jsonb) to authenticated;
