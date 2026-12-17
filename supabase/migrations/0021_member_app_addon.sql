-- The Member Hub app is a paid add-on after all (a done-for-you upgrade). A school that has it gets it working at once:
-- open to families by default, opened from its tile. Schools without it don't see it, and the app refuses them.
update hub_systems set tier = 'dfy' where key = 'member_app';

-- What each module costs a school: a monthly fee, and for done-for-you modules MAM sets up, a one-off setup fee.
-- MAM edits these in Hub content > Systems. The starting figures are samples to change.
alter table hub_systems add column if not exists price_month numeric(10,2) check (price_month is null or price_month >= 0);
alter table hub_systems add column if not exists price_setup numeric(10,2) check (price_setup is null or price_setup >= 0);
update hub_systems h set price_month = v.m, price_setup = v.s from (values
  ('instructor_hub', 149, null), ('admin_hub', 149, null),
  ('employment_pack', 29, 499), ('kids_curriculum', 49, 299), ('nurture', 59, 399), ('retention', 49, 299),
  ('birthday_party', 29, 199), ('holiday_camp', 29, 199), ('private_lessons', 29, 149), ('grading', 39, 249),
  ('member_app', 59, 299), ('child_safety', 19, 149), ('growth_planner', 39, 199),
  ('sales_lab', 199, null), ('instructor_academy', 199, null), ('mentoring', 499, null)
) as v(k, m, s) where h.key = v.k and h.price_month is null;
