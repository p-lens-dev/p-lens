-- A formula is no longer a hypothesis of another.
--
-- 仮説条件 was taken out of the app before anyone registered one: every
-- formula stored is one in its own right, so the two columns hold nothing
-- and go, and the trigger that kept hypotheses hanging one deep with them.
-- Apply it once the API that reads the columns no more is deployed.

DROP TRIGGER hypotheses_hang_one_deep;
DROP TRIGGER formulas_are_immutable;

ALTER TABLE formulas DROP COLUMN hypothesis_name;
ALTER TABLE formulas DROP COLUMN hypothesis_of;

CREATE TRIGGER formulas_are_immutable
BEFORE UPDATE OF id, machine_id, kind, figures_json, basis_json, normalized_spec_json, engine_schema_version, engine_version, sampling_json, bonuses_json, derived_from, content_hash, created_by, created_at, checked ON formulas
BEGIN SELECT RAISE(ABORT, 'formulas are immutable'); END;
