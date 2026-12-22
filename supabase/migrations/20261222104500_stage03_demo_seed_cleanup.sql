begin;
-- The foundation fixtures carried display-only numbers before approval existed.
update public.documents set number=null,revision=revision+1,updated_at=now()
where status in ('draft','pending') and number in ('DEMO-02-IN-001','DEMO-02-OUT-001','DEMO-02-CTR-001','DEMO-02-PRO-001');
commit;
