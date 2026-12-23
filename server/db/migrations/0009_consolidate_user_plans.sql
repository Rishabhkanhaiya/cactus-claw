-- Recover legacy admin assignments without replacing billing's effective plan.
INSERT INTO cactusclaw.user_plans (user_id, plan_id)
SELECT id, plan FROM cactusclaw.users WHERE plan IN ('pro', 'team')
ON CONFLICT (user_id) DO NOTHING;
