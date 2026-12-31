-- One row per event, account and list. "v" goes up by one on every save, so two
-- people saving at the same moment can never overwrite each other.
CREATE TABLE docs (
  k TEXT PRIMARY KEY,
  v INTEGER NOT NULL,
  d JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
