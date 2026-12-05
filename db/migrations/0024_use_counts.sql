-- How many plays were started with a formula or a 設定配分, kept as one
-- count each rather than a row a use: the count is all that was ever
-- read, and rows a use would grow with every play everyone starts. No
-- device and no time is kept with a use any more. The counts are tables
-- of their own, not columns of `formulas` and `distributions`, whose
-- every update moves the catalog's version and would have every device
-- read the whole catalog again after each play started.

CREATE TABLE formula_use_counts (
  formula_id TEXT PRIMARY KEY NOT NULL REFERENCES formulas (id),
  uses INTEGER NOT NULL
) WITHOUT ROWID;

INSERT INTO formula_use_counts (formula_id, uses)
SELECT formula_id, COUNT(*) FROM formula_uses GROUP BY formula_id;

DROP TABLE formula_uses;

CREATE TABLE distribution_use_counts (
  distribution_id TEXT PRIMARY KEY NOT NULL REFERENCES distributions (id),
  uses INTEGER NOT NULL
) WITHOUT ROWID;

INSERT INTO distribution_use_counts (distribution_id, uses)
SELECT distribution_id, COUNT(*) FROM distribution_uses GROUP BY distribution_id;

DROP TABLE distribution_uses;
