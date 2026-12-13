-- Isolated contract fixture derived from read-only live PostgreSQL catalog metadata.
-- This is intentionally not a full LMU bootstrap or production schema dump.
create role anon;
create role authenticated;
create role service_role;

create schema auth;
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;

create type public.app_role as enum ('parent','teacher','learner','admin');
create type public.learning_item_status as enum ('draft','published','archived');
create type public.membership_status as enum ('active','inactive');
create type public.recipient_learning_status as enum ('assigned','started','submitted','reviewed');
create type public.learning_item_type as enum ('lesson','activity');
create type public.learning_item_source as enum ('teacher','milo');

create table public.profiles (
  id uuid primary key,
  role public.app_role not null default 'parent',
  display_name text not null default ''
);
create table public.learners (
  id uuid primary key default gen_random_uuid(),
  user_id uuid,
  created_by uuid not null,
  display_name text not null,
  country_code text not null default 'ZA',
  curriculum_code text not null default 'CAPS',
  stage_code text not null default 'EE24',
  active boolean not null default true,
  updated_at timestamptz not null default now()
);
create table public.guardian_learner_links (
  guardian_profile_id uuid not null,
  learner_id uuid not null,
  relationship text default 'guardian',
  primary_guardian boolean not null default false,
  can_receive_reports boolean not null default false,
  can_approve_evidence boolean not null default false,
  can_receive_evidence_requests boolean not null default false,
  can_receive_class_messages boolean not null default false,
  child_facing_label text,
  verified boolean not null default false,
  verified_at timestamptz,
  verified_by uuid
);
create table public.classrooms (
  id uuid primary key default gen_random_uuid(),
  teacher_profile_id uuid not null,
  name text not null,
  curriculum_code text not null default 'CAPS',
  active boolean not null default true
);
create table public.classroom_members (
  classroom_id uuid not null,
  learner_id uuid not null,
  status public.membership_status not null default 'active',
  joined_at timestamptz not null default now()
);
create table public.learner_week_progress (
  learner_id uuid not null,
  curriculum_code text not null,
  week_number integer not null
);
create table public.skills (
  id uuid primary key default gen_random_uuid(),
  curriculum_code text not null,
  stage_code text not null,
  active boolean not null default true
);
create table public.learning_items (
  id uuid primary key default gen_random_uuid(),
  classroom_id uuid not null,
  teacher_profile_id uuid not null,
  item_type public.learning_item_type not null,
  title text not null,
  subject text,
  instructions text not null default '',
  content_json jsonb not null default '{}'::jsonb,
  curriculum_code text not null default 'CAPS',
  week_number smallint not null,
  day_role text not null default 'teaching',
  source public.learning_item_source not null default 'teacher',
  status public.learning_item_status not null default 'draft',
  approved_by uuid,
  approved_at timestamptz,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.learning_item_skills (
  learning_item_id uuid not null,
  skill_id uuid not null,
  is_primary boolean not null default false,
  created_at timestamptz not null default now()
);
create table public.learning_item_recipients (
  learning_item_id uuid not null,
  learner_id uuid not null,
  status public.recipient_learning_status not null default 'assigned',
  assigned_at timestamptz not null default now(),
  unique (learning_item_id, learner_id)
);
create table public.milo_learning_sessions (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null,
  learner_id uuid not null,
  learning_item_id uuid,
  primary_skill_id uuid,
  engine text not null,
  session_mode text not null,
  assistance_level smallint not null default 2,
  metadata jsonb not null default '{}'::jsonb
);
create table public.milo_learning_events (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null,
  profile_id uuid not null,
  learner_id uuid not null,
  learning_item_id uuid,
  skill_id uuid,
  engine text not null,
  activity_type text not null,
  attempt_number smallint not null default 0,
  assistance_level smallint not null default 0,
  independence text not null default 'unknown',
  metadata jsonb not null default '{}'::jsonb,
  occurred_at timestamptz not null default now()
);

create function public.is_current_user_teacher() returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.profiles p where p.id=auth.uid() and p.role='teacher')
$$;
create function public.teacher_owns_classroom(p_classroom_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.classrooms c where c.id=p_classroom_id and c.teacher_profile_id=auth.uid() and c.active)
$$;

-- Pre-existing function identities are represented so replacement/drop paths are exercised.
create function public.create_managed_learner(text,text,text,text) returns uuid language sql as $$ select null::uuid $$;
create function public.create_teacher_draft_with_skill(uuid,text,text,text,smallint,uuid)
returns public.learning_items language sql as $$ select null::public.learning_items $$;
create function public.publish_teacher_learning_item(uuid,uuid[]) returns public.learning_items
language sql as $$ select null::public.learning_items $$;
create function public.start_milo_learning_session_v2(uuid,uuid,uuid,text,text,smallint,jsonb)
returns uuid language sql as $$ select null::uuid $$;
