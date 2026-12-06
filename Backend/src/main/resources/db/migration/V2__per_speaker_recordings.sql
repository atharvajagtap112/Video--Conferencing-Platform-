-- Every participant's browser records only their own microphone, so a meeting has one recording per speaker (more if someone rejoins).
-- Each row keeps that speaker's Whisper segments; the meeting transcript is rebuilt from all rows, in time order.
ALTER TABLE meeting_recordings DROP CONSTRAINT meeting_recordings_meeting_id_key;
ALTER TABLE meeting_recordings ALTER COLUMN recording_path DROP NOT NULL;
ALTER TABLE meeting_recordings
    ADD COLUMN user_id       BIGINT       NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    ADD COLUMN speaker       VARCHAR(255) NOT NULL,
    ADD COLUMN started_at    TIMESTAMPTZ(6) NOT NULL,
    ADD COLUMN segments_json TEXT         NOT NULL;
CREATE INDEX meeting_recordings_meeting_id_idx ON meeting_recordings (meeting_id);
