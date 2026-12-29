-- A formula may be a hypothesis of another.
--
-- A 仮説条件 is a formula like any other: whole, with figures and a basis of
-- its own, never changed. What makes it one is the formula it is a
-- hypothesis of, which is of the same machine and never a hypothesis
-- itself, so that hypotheses hang one deep; and it may be given a name.
-- Both are part of the formula, and neither is changed once stored. Every
-- formula stored before is a hypothesis of none.

ALTER TABLE formulas ADD COLUMN hypothesis_of TEXT REFERENCES formulas (id);
ALTER TABLE formulas ADD COLUMN hypothesis_name TEXT CHECK (hypothesis_name IS NULL OR hypothesis_of IS NOT NULL);

DROP TRIGGER formulas_are_immutable;

CREATE TRIGGER formulas_are_immutable
BEFORE UPDATE OF id, machine_id, kind, figures_json, basis_json, normalized_spec_json, engine_schema_version, engine_version, sampling_json, bonuses_json, derived_from, content_hash, created_by, created_at, checked, hypothesis_of, hypothesis_name ON formulas
BEGIN SELECT RAISE(ABORT, 'formulas are immutable'); END;

CREATE TRIGGER hypotheses_hang_one_deep
BEFORE INSERT ON formulas
WHEN NEW.hypothesis_of IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM formulas f WHERE f.id = NEW.hypothesis_of AND f.machine_id = NEW.machine_id AND f.hypothesis_of IS NULL)
BEGIN SELECT RAISE(ABORT, 'a hypothesis is of a formula of its own machine that is none itself'); END;
