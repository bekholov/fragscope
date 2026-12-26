-- Questions people send to the admin through the bot. The words stay in
-- Telegram; the numbers here only tell whose question an answer belongs to.
CREATE TABLE IF NOT EXISTS support_group (
  id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  chat_id BIGINT NOT NULL,
  set_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS support_messages (
  chat_id BIGINT NOT NULL,
  group_message_id BIGINT NOT NULL,
  telegram_user_id VARCHAR(32) NOT NULL,
  user_message_id BIGINT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  answered_at TIMESTAMPTZ,
  PRIMARY KEY (chat_id, group_message_id)
);

CREATE INDEX IF NOT EXISTS support_messages_person_idx
  ON support_messages (telegram_user_id, created_at);

-- Until then, what the person writes to the bot goes to the admin.
ALTER TABLE telegram_bot_users
  ADD COLUMN IF NOT EXISTS asking_until TIMESTAMPTZ;
