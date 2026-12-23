CREATE TABLE IF NOT EXISTS draws (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  draw_reference UUID NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  request_id     UUID NOT NULL UNIQUE,
  min_number     INTEGER NOT NULL,
  max_number     INTEGER NOT NULL,
  winning_number INTEGER NOT NULL,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT valid_range CHECK (min_number <= max_number),
  CONSTRAINT winner_in_range CHECK (winning_number BETWEEN min_number AND max_number)
);

CREATE INDEX IF NOT EXISTS idx_draws_created_at ON draws (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_draws_winning_number ON draws (winning_number);

-- Recorded results cannot be edited or deleted
CREATE OR REPLACE FUNCTION block_draw_changes() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'Draw records are permanent and cannot be changed';
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE TRIGGER draws_are_permanent
  BEFORE UPDATE OR DELETE OR TRUNCATE ON draws
  FOR EACH STATEMENT EXECUTE FUNCTION block_draw_changes();