-- Recover legacy admin assignments without replacing billing's effective plan.
INSERT INTO user_plans (user_id, plan_id)
SELECT id, plan FROM users WHERE plan IN ('pro', 'team')
ON CONFLICT (user_id) DO NOTHING;
