alter table auth.users disable trigger user;
create or replace function u(n int) returns uuid language sql immutable as $$ select ('00000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid $$;
insert into auth.users(id,email) select u(i),'u'||i||'@test.local' from generate_series(1,9) i;
insert into people(id,user_id,email,name,mobile,mam_role,super) values
 (u(1),u(1),'u1@test.local','Super','0400000001','owner',true),(u(2),u(2),'u2@test.local','Coach','0400000002','coach',false),(u(3),u(3),'u3@test.local','MamAdmin','0400000003','admin',false),
 (u(4),u(4),'u4@test.local','OwnerA','0400000004',null,false),(u(5),u(5),'u5@test.local','OwnerB','0400000005',null,false),(u(6),u(6),'u6@test.local','LimitedA','0400000006',null,false),(u(7),u(7),'u7@test.local','StrangerC','0400000007',null,false);
insert into schools(id,name,notes) values (u(100),'School A','PRIVATE MAM NOTE'),(u(200),'School B','PRIVATE B');
insert into school_people(school_id,person_id,role) values (u(100),u(4),'owner'),(u(200),u(5),'owner'),(u(100),u(6),'instructor');
insert into school_setup(school_id,brand_name,slug) values (u(100),'A','school-a'),(u(200),'B','school-b');
insert into school_systems(school_id,system_key) select u(100),key from hub_systems on conflict do nothing;
insert into school_systems(school_id,system_key) select u(200),key from hub_systems on conflict do nothing;
insert into fd_families(id,school_id,first_name,last_name,mobile) values (u(300),u(100),'Fam','A','0411111111');
insert into os_students(id,school_id,family_id,name,medical) values (u(400),u(100),u(300),'Kid A','Asthma');
insert into calls(school_id,status,notes,summary) values (u(100),'done','PRIVATE COACH NOTES','Public summary');
grant execute on function u(int) to public;
insert into hub_config(school_id,cfg) values (u(100),'{"join_on":true,"mh_open":true,"quest":{"prizes":[{"name":"Sticker","cost":100}]}}') on conflict(school_id) do update set cfg=excluded.cfg;
update os_students set status='active' where id=u(400);
insert into pay_accounts(school_id,stripe_account,charges_enabled,details_submitted) values (u(100),'acct_x',true,true) on conflict do nothing;
insert into hc_camps(id,school_id,name,days,start_time,end_time,places,price_day,open) values (u(500),u(100),'Camp',array[current_date+30,current_date+31],'09:00','15:00',20,50,true) on conflict do nothing;
insert into mh_game(student_id,school_id,save) values (u(400),u(100),'{"coins":100}') on conflict(student_id) do update set save=excluded.save;
insert into mh_devices(school_id,family_id,token_hash) values (u(100),u(300),encode(sha256(repeat('a',64)::bytea),'hex')) on conflict do nothing;
insert into billing_products(provider,ref,label,program_key,active) select 'stripe','price_1','Plan','platinum',true where not exists(select 1 from billing_products where ref='price_1');
alter table auth.users enable trigger user;
