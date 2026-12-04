-- The other model names a machine was approved under (型式名): the same
-- machine, by the same spec, certified more than once — L東京喰種CT and
-- L東京喰種FT — so that one machine is found by each and its formulas are
-- registered once. The model name in `machines` stays the one a machine
-- goes into a book under; these are found, shown and matched against a
-- book beside it, and never written into one.
--
-- A model name is one machine's, whichever of its names it is: the API
-- asks before writing, across both tables, since no index reaches over
-- two. Only an administrator writes these, describing a machine.

CREATE TABLE machine_other_model_names (
  machine_id TEXT NOT NULL REFERENCES machines (id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  model_name TEXT NOT NULL,
  comparable_model_name TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (machine_id, comparable_model_name)
);

CREATE INDEX machine_other_model_names_by_model_name ON machine_other_model_names (comparable_model_name);

CREATE TRIGGER machine_other_model_names_insert_moves_catalog_version AFTER INSERT ON machine_other_model_names BEGIN UPDATE catalog_version SET version = lower(hex(randomblob(16))); END;
CREATE TRIGGER machine_other_model_names_update_moves_catalog_version AFTER UPDATE ON machine_other_model_names BEGIN UPDATE catalog_version SET version = lower(hex(randomblob(16))); END;
CREATE TRIGGER machine_other_model_names_delete_moves_catalog_version AFTER DELETE ON machine_other_model_names BEGIN UPDATE catalog_version SET version = lower(hex(randomblob(16))); END;
