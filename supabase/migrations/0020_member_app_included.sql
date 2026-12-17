-- The Member Hub app is built (0016) and comes with every school's Admin Hub, so it's included rather than a paid add-on.
-- It's open to families unless the school closes it (hub_config.cfg.mh_open = false); families still need an app code.
update hub_systems set tier = 'included', blurb = 'Your families’ own app with your name and colours: belts, classes, absences, make-ups and the kids’ game.' where key = 'member_app';
