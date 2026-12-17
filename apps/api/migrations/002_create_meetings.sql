CREATE TABLE meetings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title varchar(255) NOT NULL,
  date timestamptz NOT NULL,
  participants text[] NOT NULL
);

CREATE INDEX meetings_user_id_date_id_idx ON meetings (user_id, date, id);
