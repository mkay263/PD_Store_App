set local search_path=pd,pg_catalog;

create or replace function in_department(team text) returns boolean
language sql stable security definer set search_path=pd,pg_catalog as $$
  select exists(select from profiles where id=actor() and dept=team and state=1 and not deleted)
$$;

alter policy work_read on repair_orders using (in_department('Kỹ thuật') and not deleted);
alter policy work_write on repair_orders with check
  (in_department('Kỹ thuật') and owner=actor() and not confirmed and not deleted);
alter policy work_edit on repair_orders using
  (in_department('Kỹ thuật') and not confirmed and not deleted)
  with check (in_department('Kỹ thuật') and not confirmed and not deleted);

alter policy work_read on marketing_tasks using (in_department('Marketing') and not deleted);
alter policy work_write on marketing_tasks with check
  (in_department('Marketing') and owner=actor() and not confirmed and not deleted);
alter policy work_edit on marketing_tasks using
  (in_department('Marketing') and not confirmed and not deleted)
  with check (in_department('Marketing') and not confirmed and not deleted);

alter policy own_detail on private_details using (
  (kind in ('sales','purchases') and owner=actor())
  or (kind='repair_orders' and owner=actor() and in_department('Kỹ thuật'))
  or (kind='marketing_tasks' and in_department('Marketing')
      and exists(select from marketing_tasks m where m.id=private_details.ref and not m.deleted))
);

create unique index if not exists monthly_sold_imei
  on sales(owner,left(data->>'at',7),upper(trim(data->>'imei'))) where not deleted;
drop index if exists owner_sold_imei;
