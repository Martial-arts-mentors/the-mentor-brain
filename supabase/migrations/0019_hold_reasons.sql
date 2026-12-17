-- Hold reasons are now the school's own (Admin Hub > Settings > Holds), so a hold keeps the reason's name.
-- Holds saved before keep medical, away or other, which the app shows as before.
alter table fd_holds drop constraint if exists fd_holds_reason_check;
alter table fd_holds add constraint fd_holds_reason_check check (char_length(reason) between 1 and 60);
