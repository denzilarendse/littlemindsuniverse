-- Versioned CAPS topic catalogue with explicit educator approval.
-- The catalogue is intentionally separate from granular mastery skills.
create table if not exists public.curriculum_topics (
  curriculum_code text not null,
  curriculum_version text not null,
  grade_level text not null,
  subject_code text not null,
  topic_id text not null,
  topic_names jsonb not null,
  topic_content jsonb not null default '{}'::jsonb,
  cognitive_levels text[] not null default '{}',
  caps_reference text not null,
  source_reference text,
  review_status text not null default 'draft',
  reviewed_by uuid references public.profiles(id) on delete restrict,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint curriculum_topics_pk primary key (curriculum_code,curriculum_version,grade_level,topic_id),
  constraint curriculum_topics_grade_valid check (grade_level in ('R','1','2','3','4','5','6','7','8','9','10','11','12')),
  constraint curriculum_topics_review_status_valid check (review_status in ('draft','in_review','approved','retired')),
  constraint curriculum_topics_names_valid check (
    jsonb_typeof(topic_names)='object'
    and topic_names ? 'en' and topic_names ? 'af' and topic_names ? 'xh'
    and length(btrim(coalesce(topic_names->>'en',''))) between 1 and 240
    and length(btrim(coalesce(topic_names->>'af',''))) between 1 and 240
    and length(btrim(coalesce(topic_names->>'xh',''))) between 1 and 240
  ),
  constraint curriculum_topics_reference_valid check (length(btrim(caps_reference)) between 1 and 500),
  constraint curriculum_topics_approval_audit_valid check (
    review_status <> 'approved' or (reviewed_by is not null and reviewed_at is not null)
  )
);

create index if not exists curriculum_topics_grade_subject_approved_idx
  on public.curriculum_topics(curriculum_code,grade_level,subject_code,topic_id)
  where review_status='approved';

alter table public.curriculum_topics enable row level security;
revoke all on public.curriculum_topics from public, anon, authenticated;
grant all on public.curriculum_topics to service_role;

create or replace function public.get_teacher_curriculum_topics(p_grade_level text)
returns table(
  topic_id text,
  curriculum_version text,
  subject_code text,
  topic_names jsonb,
  topic_content jsonb,
  cognitive_levels text[],
  caps_reference text
)
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_grade text := upper(trim(coalesce(p_grade_level,'')));
begin
  if (select auth.uid()) is null then raise exception 'You must be signed in.'; end if;
  if not public.is_current_user_teacher() then raise exception 'Teacher access required.'; end if;
  if v_grade not in ('R','1','2','3','4','5','6','7','8','9','10','11','12') then
    raise exception 'A valid school grade is required to browse curriculum topics.';
  end if;
  return query
  select ct.topic_id,ct.curriculum_version,ct.subject_code,ct.topic_names,ct.topic_content,ct.cognitive_levels,ct.caps_reference
  from public.curriculum_topics ct
  where ct.curriculum_code='CAPS'
    and ct.grade_level=v_grade
    and ct.review_status='approved'
  order by ct.subject_code,ct.topic_id;
end;
$function$;

revoke all on function public.get_teacher_curriculum_topics(text) from public, anon;
grant execute on function public.get_teacher_curriculum_topics(text) to authenticated;

create or replace function public.set_teacher_learning_item_topic(
  p_learning_item_id uuid,
  p_topic_id text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_item public.learning_items;
  v_topic public.curriculum_topics;
begin
  if (select auth.uid()) is null then raise exception 'You must be signed in.'; end if;
  if not public.is_current_user_teacher() then raise exception 'Teacher access required.'; end if;
  select * into v_item from public.learning_items where id=p_learning_item_id;
  if not found then raise exception 'Learning item not found.'; end if;
  if v_item.teacher_profile_id <> (select auth.uid())
     or not public.teacher_owns_classroom(v_item.classroom_id) then
    raise exception 'You are not authorized to manage this learning item.';
  end if;
  if v_item.status <> 'draft'::public.learning_item_status then
    raise exception 'Only a draft learning item can be mapped to a curriculum topic.';
  end if;
  if v_item.curriculum_grade is null then
    raise exception 'Set a school grade before selecting a curriculum topic.';
  end if;
  select * into v_topic
  from public.curriculum_topics ct
  where ct.curriculum_code=v_item.curriculum_code
    and ct.grade_level=v_item.curriculum_grade
    and ct.topic_id=p_topic_id
    and ct.review_status='approved';
  if not found then raise exception 'Approved topic not found for this grade and curriculum.'; end if;
  if nullif(trim(coalesce(v_item.subject,'')),'') is not null
     and lower(trim(v_item.subject)) not in (lower(v_topic.subject_code),lower(v_topic.topic_names->>'en')) then
    -- Topic selection is authoritative for subject; update subject from the approved catalogue.
    null;
  end if;
  update public.learning_items
  set subject=v_topic.subject_code,
      curriculum_topic_id=v_topic.topic_id,
      curriculum_version=v_topic.curriculum_version,
      updated_at=now()
  where id=v_item.id;
  return true;
end;
$function$;

revoke all on function public.set_teacher_learning_item_topic(uuid,text) from public, anon;
grant execute on function public.set_teacher_learning_item_topic(uuid,text) to authenticated;

create or replace function public.enforce_approved_curriculum_topic_on_publish()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if new.status='published'::public.learning_item_status and new.curriculum_topic_id is not null then
    if not exists (
      select 1 from public.curriculum_topics ct
      where ct.curriculum_code=new.curriculum_code
        and ct.curriculum_version=new.curriculum_version
        and ct.grade_level=new.curriculum_grade
        and ct.topic_id=new.curriculum_topic_id
        and ct.review_status='approved'
    ) then
      raise exception 'The selected curriculum topic is not approved for this grade and version.';
    end if;
  end if;
  return new;
end;
$function$;

drop trigger if exists enforce_approved_curriculum_topic_on_publish on public.learning_items;
create trigger enforce_approved_curriculum_topic_on_publish
before insert or update of status,curriculum_code,curriculum_grade,curriculum_topic_id,curriculum_version
on public.learning_items
for each row execute function public.enforce_approved_curriculum_topic_on_publish();
