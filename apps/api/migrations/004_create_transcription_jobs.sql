CREATE TABLE transcription_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  recording_id uuid NOT NULL UNIQUE REFERENCES recordings(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'queued'
    CHECK (status IN ('queued', 'processing', 'completed', 'failed')),
  transcript text,
  lease_token uuid,
  lease_expires_at timestamptz,
  CHECK (status <> 'completed' OR transcript IS NOT NULL)
);

-- The trigger keeps recording publication and job creation in the same transaction,
-- including recordings inserted by administrative tools.
CREATE FUNCTION enqueue_recording_transcription() RETURNS trigger AS $$
BEGIN
  INSERT INTO transcription_jobs (recording_id) VALUES (NEW.id)
  ON CONFLICT (recording_id) DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER recordings_enqueue_transcription
AFTER INSERT ON recordings
FOR EACH ROW EXECUTE FUNCTION enqueue_recording_transcription();

INSERT INTO transcription_jobs (recording_id)
SELECT id FROM recordings
ON CONFLICT (recording_id) DO NOTHING;
