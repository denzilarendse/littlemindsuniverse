-- Guardian-managed school grade maintenance for existing LMU learner profiles.
-- Only the verified primary guardian may edit this non-sensitive education attribute.
create or replace function public.set_guardian_learner_grade(
  p_learner_id uuid,
  p_grade_level text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_grade text := nullif(upper(trim(coalesce(p_grade_level, ''))), '');
begin
  if v_uid is null then raise exception 'You must be signed in.'; end if;
  if not exists (
    select 1 from public.profiles p
    where p.id = v_uid and p.role = 'parent'::public.app_role
  ) then
    raise exception 'Parent or guardian account required.';
  end if;
  if v_grade is not null and v_grade not in ('R','1','2','3','4','5','6','7','8','9','10','11','12') then
    raise exception 'School grade must be R or a grade from 1 to 12.';
  end if;
  if not exists (
    select 1 from public.guardian_learner_links gl
    where gl.guardian_profile_id = v_uid
      and gl.learner_id = p_learner_id
      and gl.verified = true
      and gl.primary_guardian = true
  ) then
    raise exception 'Verified primary guardian access is required to update school grade.';
  end if;
  if exists (
    select 1
    from public.learning_item_recipients lir
    join public.learning_items li on li.id = lir.learning_item_id
    where lir.learner_id = p_learner_id
      and lir.status in ('assigned'::public.recipient_learning_status,'started'::public.recipient_learning_status,'submitted'::public.recipient_learning_status)
      and li.status = 'published'::public.learning_item_status
      and li.curriculum_grade is not null
      and li.curriculum_grade is distinct from v_grade
  ) then
    raise exception 'Complete or have the teacher update grade-specific assigned work before changing this learner grade.';
  end if;

  update public.learners
  set grade_level = v_grade,
      updated_at = now()
  where id = p_learner_id
    and active = true;

  if not found then raise exception 'Active learner profile not found.'; end if;
  return true;
end;
$function$;

revoke all on function public.set_guardian_learner_grade(uuid,text) from public, anon;
grant execute on function public.set_guardian_learner_grade(uuid,text) to authenticated;
