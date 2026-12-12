-- How many devices opened the app, estimated: a HyperLogLog sketch for
-- each business day (turning over at 05:00 in Japan), one register a
-- bucket. A device sends a bucket and a rank worked out from an id it
-- keeps for this alone, never the id, and a register keeps the highest
-- rank sent to it. A span's devices are the highest rank of each bucket
-- across its days, so a device that came on several days is counted once.
--
-- The statistics are a database of their own, apart from the catalog's,
-- so that the catalog is backed up, restored and published without them.

CREATE TABLE presence (
  day TEXT NOT NULL,
  bucket INTEGER NOT NULL,
  rank INTEGER NOT NULL,
  PRIMARY KEY (day, bucket)
) WITHOUT ROWID;
