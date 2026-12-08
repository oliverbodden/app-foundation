-- Applied to app-foundation-dev on 2026-12-08 (not prod yet).
-- Indexes for the foreign keys the advisor flagged (joins and cascading deletes).
create index if not exists families_created_by_idx         on public.families (created_by);
create index if not exists consents_granted_by_idx         on public.consents (granted_by, family_id);
create index if not exists consents_subject_idx            on public.consents (subject_member, family_id);
create index if not exists family_invites_invited_by_idx   on public.family_invites (invited_by, family_id);
create index if not exists member_context_consent_idx      on public.member_context (consent_id);
create index if not exists member_context_member_fam_idx   on public.member_context (member_id, family_id);
create index if not exists member_context_superseded_idx   on public.member_context (superseded_by);
create index if not exists plan_members_member_fam_idx     on public.plan_members (member_id, family_id);
create index if not exists plan_members_plan_fam_idx       on public.plan_members (plan_id, family_id);
create index if not exists plans_activity_idx              on public.plans (activity_id);
create index if not exists plans_created_by_idx            on public.plans (created_by, family_id);
create index if not exists points_member_fam_idx           on public.points_ledger (member_id, family_id);
create index if not exists points_reward_idx               on public.points_ledger (reward_id);
create index if not exists points_stamp_idx                on public.points_ledger (stamp_id);
create index if not exists reward_unlocks_member_fam_idx   on public.reward_unlocks (member_id, family_id);
create index if not exists reward_unlocks_reward_fam_idx   on public.reward_unlocks (reward_id, family_id);
create index if not exists rewards_created_by_idx          on public.rewards (created_by, family_id);
create index if not exists rewards_for_member_idx          on public.rewards (for_member, family_id);
create index if not exists stamps_plan_fam_idx             on public.stamps (plan_id, family_id);
