-- How many plays were started with a formula or a 設定配分: one count
-- each, with no device and no time. A count names its target by the id
-- the catalog gave it; the catalog is another database, so nothing here
-- refers to it, and the API counts only a target the catalog shows. No
-- count is served or ranked by: it is the deployment's statistic alone.

CREATE TABLE formula_use_counts (
  formula_id TEXT PRIMARY KEY NOT NULL,
  uses INTEGER NOT NULL
) WITHOUT ROWID;

CREATE TABLE distribution_use_counts (
  distribution_id TEXT PRIMARY KEY NOT NULL,
  uses INTEGER NOT NULL
) WITHOUT ROWID;
