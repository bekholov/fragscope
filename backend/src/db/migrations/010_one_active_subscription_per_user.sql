CREATE UNIQUE INDEX IF NOT EXISTS user_subscriptions_one_current_idx
  ON user_subscriptions(user_id)
  WHERE status IN ('active', 'trialing');
