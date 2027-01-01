set local search_path=pd,pg_catalog;
alter policy work_read on sales using (owner=actor() and not deleted);
alter policy work_read on purchases using (owner=actor() and not deleted);
alter policy work_read on repair_orders using (owner=actor() and not deleted);
alter policy work_read on marketing_tasks using (owner=actor() and not deleted);
drop policy if exists repair_progress on repair_orders;
create unique index if not exists owner_sold_imei on sales(owner,upper(trim(data->>'imei'))) where not deleted;
drop index if exists sold_imei;
