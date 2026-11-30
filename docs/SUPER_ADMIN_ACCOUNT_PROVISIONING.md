# FinSight Account Provisioning — corrected access policy

## Intended permissions
- **FinSight Super Admin** can create companies, provision a new company Owner using an email that has not registered before, and invite or assign users to any company.
- **Company Owner** retains the existing FinSight Accounting functionality to invite users for their own company.
- **Company Admin** retains the existing permission to invite non-Owner users for their own company. The existing server-side rule prevents a company Admin from assigning the Owner role.
- The general public cannot self-register an account. Password recovery must not create an account.

## Development branch status
- `platform-admin.html`: staged company creation requires Owner Email and calls a new protected provisioning endpoint; staged user assignment calls a separate protected Super Admin endpoint.
- `supabase/functions/finsight-super-admin-provision/index.ts`: staged endpoint lets an authenticated platform administrator invite a new Owner and create/assign the company using the existing RPC.
- `supabase/functions/finsight-super-admin-invite-user/index.ts`: staged endpoint lets an authenticated platform administrator invite or assign a company user.
- `supabase/functions/invite-finsight-user/index.ts`: **restored unchanged from the active original Edge Function** to preserve existing Company Owner/Admin invitations.
- `modules/extracted/015-finsight-password-recovery.js`: staged generic password-recovery notice.

## Not yet deployed
This branch is not production. No change to Supabase Authentication settings, Edge Functions, or live `main` has been made.

## Release checklist
1. Disable public self-signup through Supabase Auth configuration while preserving sign-in, Admin invitations, Company Owner/Admin invitations, and password recovery.
2. Deploy new Super Admin provisioning endpoints (with JWT verification), then stage-test company creation/invites and existing-account assignment.
3. Test existing Owner invitations and Admin non-Owner invitations end-to-end; confirm company isolation and roles remain correct.
4. Test wrong-user/invalid-Owner-email, duplicate company, invalid session, duplicate invitations and partial failures.
5. Ensure email invitation templates correctly deliver setup links and owner permissions.
6. Deploy the matching UI only when backends and settings are verified.
7. Do not remove the existing Owner/Admin account-management workflow.

## UX note
Password recovery should not publicly reveal whether a particular email is registered; a generic notice can direct users who have not received a reset link to their administrator.
