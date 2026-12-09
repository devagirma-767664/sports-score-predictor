ALTER TABLE staff_users
  ADD COLUMN telegram_username VARCHAR(32);

COMMENT ON COLUMN staff_users.telegram_username IS
  'Telegram username confirmed from a private /start message before the numeric chat ID is saved.';
