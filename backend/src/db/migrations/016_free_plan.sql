INSERT INTO subscription_plans (
  plan_code, display_name, monthly_highlight_limit,
  max_storage_bytes, max_concurrent_renders
) VALUES ('free', 'Free', 5, 2000000000, 1)
ON CONFLICT (plan_code) DO NOTHING;

INSERT INTO user_subscriptions (user_id, plan_id, status, period_start)
SELECT users.id, plan.id, 'active', NOW()
FROM users
JOIN subscription_plans plan ON plan.plan_code = 'free'
ON CONFLICT DO NOTHING;
