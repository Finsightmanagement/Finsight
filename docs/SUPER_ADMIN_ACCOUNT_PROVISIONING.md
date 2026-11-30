# Administrator-controlled user provisioning (staged; not live)

## Product decision
- Super Admin is the sole account creator.
- Creating a company with an Owner Email provisions an Auth invitation, then creates the company and assigns the owner automatically.
- Existing registered owners can be assigned without creating a duplicate identity.
- Company users must no longer invite or register other users independently.
- Unknown-email password reset must not create an account.

## Changes on this branch
- `platform-admin.html`: Owner Email required and new provisioning endpoint invoked.
- `supabase/functions/finsight-super-admin-provision/index.ts`: checks authenticated caller against `finsight_platform_admins`, then invites an unregistered owner and invokes existing `finsight_platform_company_admin` RPC to create and assign company ownership.
- `supabase/functions/invite-finsight-user/index.ts`: staged server-side Super Admin-only invitation authorization; company owner/admin invitations are rejected.
- `modules/extracted/015-finsight-password-recovery.js`: generic password-recovery message with contact-administrator guidance. Supabase intentionally does not reveal whether an email exists; no account is provisioned through reset.

## Not yet enforced in production
**These source changes are development-branch only.** No Supabase functions have been deployed, existing data is unchanged, and `main` remains unchanged.

## Required release work
1. Disable public email signups in Supabase Auth project settings (do not disable email/password login or password recovery). There is no connected project Auth-settings write action available here.
2. Review all existing invite/createUser/signup endpoints and any POS invitations before declaring Super Admin the only source.
3. Deploy the new provisioning Edge Function with JWT verification ON.
4. Deploy the updated `invite-finsight-user` function preserving its prior invocation JWT behavior; the in-function permission gate is essential.
5. Deploy updated `platform-admin.html` and recovery module only after the backend endpoints are live.
6. Test owner invitation, account activation and password setup; existing-owner assignment; duplicate company; invalid email; unauthorized session and non-Super-Admin call; failed email invite; no duplication on retries; absent-email recovery; user/tenant isolation.
7. Provide Super Admin an equivalent secure mechanism for provisioning non-owner employees; the existing `assign_member` flow currently assigns only registered users and is not yet redesigned.
8. Decide how to deal with partially provisioned invitations if the company RPC fails (currently reports an error; no automatic deletion of the invited Auth user).
9. Use a secure, rate-limited reset-email lookup if explicit "not registered" feedback is required. Avoid creating a public email-enumeration API without anti-abuse controls.

## Important
This staged feature is a foundation, not the full completed exclusivity enforcement. Do not merge or deploy before all account creation paths have been audited and public signup is disabled.
