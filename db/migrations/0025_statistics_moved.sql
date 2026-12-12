-- The statistics moved to a database of their own (db/statistics-migrations):
-- devices present and uses counted are no part of the catalog. Applied only
-- once their rows have been copied there.

DROP TABLE presence;
DROP TABLE formula_use_counts;
DROP TABLE distribution_use_counts;
