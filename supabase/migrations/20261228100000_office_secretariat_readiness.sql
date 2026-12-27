begin;

create or replace function public.office_release_status() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare release office_private.release_state;
begin
  if office_private.actor_role() is null then
    raise exception 'Akses ditolak';
  end if;
  select * into release from office_private.release_state where singleton;
  return jsonb_build_object(
    'environment', release.environment,
    'writes_enabled', release.writes_enabled,
    'updated_at', release.updated_at,
    'secretariat_modules_ready', (
      to_regclass('office_private.disposition_links') is not null
      and to_regclass('public.office_tasks') is not null
      and to_regclass('public.office_agenda') is not null
      and to_regclass('public.office_meeting_minutes') is not null
      and to_regclass('public.office_contacts') is not null
      and to_regclass('public.office_document_monitoring') is not null
    )
  );
end $$;

commit;
