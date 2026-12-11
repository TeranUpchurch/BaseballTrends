CREATE TABLE daily_activity (
  day_utc TEXT PRIMARY KEY,
  page_loads INTEGER NOT NULL DEFAULT 0,
  free_agents INTEGER NOT NULL DEFAULT 0,
  player_fits INTEGER NOT NULL DEFAULT 0,
  organization_roster INTEGER NOT NULL DEFAULT 0,
  compare_systems INTEGER NOT NULL DEFAULT 0,
  organization_targets INTEGER NOT NULL DEFAULT 0,
  international INTEGER NOT NULL DEFAULT 0,
  transactions INTEGER NOT NULL DEFAULT 0,
  profile_opens INTEGER NOT NULL DEFAULT 0
);
