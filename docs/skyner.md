# Skyner deployment

This fork runs Skyner's business mail at `https://mail.skyner.co.za` for skyner.co.za, skylog.co.za, nexion.africa, skynereng.co.za and nexiontech.co.za. The rest of `docs/` is upstream's generic guide; this page is what differs here.

## Split of ownership

- **This repo:** Worker code, `wrangler.jsonc` (vars, bindings, resource IDs) and D1 migrations.
- **[skyner-terraform](https://github.com/skynergroup/skyner-terraform):** everything Cloudflare-side, including D1/R2/queues, the custom domain, Access, MX/SPF/DMARC, Email Routing rules, Email Sending, DNSSEC and MTA-STS. Its [mail runbook](https://github.com/skynergroup/skyner-terraform/blob/main/docs/runbooks/mail.md) covers adding a mailbox, backups and restore, and reports.

The Worker holds no Cloudflare API token, so the in-app domain, DNS and routing setup flows don't apply. Add a mailbox in the UI, then add its routing rule in skyner-terraform.

## Deploy

Push to `main`. `.github/workflows/deploy.yml` builds, runs `wrangler d1 migrations apply DB --remote`, then `wrangler deploy`. The in-app updater is off (`ALLOW_IN_APP_UPDATE=false`); upstream changes come in as reviewed PRs.

## Access

- UI and web API routes sit behind Cloudflare Access (owner's Gmail).
- `/api/v1/*` bypasses Access and authenticates with Mailflare API keys.
- Mailbox import uses the Access service token in the 1Password item **mailflare-import access service token** (Skyner vault).

## Fork changes

| Change                                                                                                                                   | Where                                                                                         |
| ---------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Outbound send caps: 2,500/month, 100/hour, cycle resets on the 17th; 3,000 outbound jobs/month                                           | `MONTHLY_SEND_CAP`, `HOURLY_SEND_CAP`, `SEND_CAP_CYCLE_DAY`, `OUTBOUND_JOBS_MONTHLY_CAP` (#2) |
| Inbound never drops accepted mail: unroutable, unparsable or over-limit messages go to quarantine instead of being deleted               | `src/lib/email/inbound.ts`, migration `0104_inbound_admission.sql` (#5)                       |
| Inbound admission caps: 1,000 messages and 150 MB per day; 8 GiB stored                                                                  | `INBOUND_DAILY_CAP`, `INBOUND_DAILY_BYTES`, `STORED_BYTES_CAP` (#5)                           |
| Forwarding off unless `ALLOW_FORWARDING=true`                                                                                            | `src/lib/email/forwarding.ts` (#3)                                                            |
| In-app updates off unless `ALLOW_IN_APP_UPDATE=true`                                                                                     | `src/app/api/admin/update/` (#3)                                                              |
| Sending works without an API token: choosing the Cloudflare provider marks the domain sending-enabled, since Terraform already set it up | `src/app/api/domains/[id]/sending/route.ts` (#3)                                              |
| `APP_URL` is `https://mail.skyner.co.za`                                                                                                 | `wrangler.jsonc` (#4)                                                                         |

Shared inboxes are available without a paid licence. Service addresses such as `tls-reports@skyner.co.za` currently use personal mailboxes.

This single-tenant self-hosted fork intentionally unlocks Team entitlements, including unlimited account seats, in `toLicenseStatus()` (`src/lib/licenses/service.ts`) and shared-mailbox access in `isTeamMailboxSharingEnabled()` (`src/lib/mailboxes/access-utils.ts`). These overrides are fork policy.
