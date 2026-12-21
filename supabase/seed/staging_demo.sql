-- Run in staging only after a real, active administrator profile exists.
-- Repeatable synthetic records; no historical numbers or production contacts.
begin;
do $$ begin
 if not exists(select 1 from public.profiles where role_id='administrator' and active) then
  raise exception 'Create an active administrator profile before loading staging demo data';
 end if;
end $$;
with owner as (
 select p.id,p.division_id from public.profiles p join public.divisions d on d.id=p.division_id
 where p.role_id='administrator' and p.active and d.active order by p.created_at,p.id limit 1
), demo(category,kind,number,subject,party,status) as (values
 ('incoming','undangan','DEMO-02-IN-001','Undangan koordinasi (contoh)','Mitra A (fiktif)','pending'),
 ('outgoing','surat-dinas','DEMO-02-OUT-001','Permohonan kerja sama (contoh)','Mitra B (fiktif)','draft'),
 ('director','sk-direktur','DEMO-02-DIR-001','Penetapan tim contoh','Tim internal (fiktif)','approved'),
 ('contract','ppp','DEMO-02-CTR-001','Perjanjian program contoh','Mitra C (fiktif)','draft'),
 ('proposal','pendidikan','DEMO-02-PRO-001','Usulan bantuan pendidikan contoh','Komunitas D (fiktif)','pending')
)
insert into public.documents(category_id,type_code,division_id,created_by,number,subject,party,document_date,status,note)
select d.category,d.kind,o.division_id,o.id,d.number,d.subject,d.party,current_date,d.status,'Data sintetis untuk pengujian staging Tahap 02.'
from demo d cross join owner o on conflict(number) do nothing;
commit;
