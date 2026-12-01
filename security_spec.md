# Security Specification & Payload-First Threat Model

## 1. Data Invariants
1. **Identity Integrity**: Every user-authored `ChatMessage`, `UserWallet`, `BalancePurchase`, and `CardReport` must bind `authorUid` / `uid` / `reporterUid` to `request.auth.uid`, with `request.auth.token.email_verified == true`.
2. **PII Isolation**: Public `messages` documents never store user email addresses. `wallets`, `balance_purchases`, `reports`, `blocked_users`, and `admin_settings` restrict reads to owners or verified admins (`amrelyon@gmail.com` or active `admin_delegates`).
3. **Capacity Recycling Atomicity**: Non-admin message deletion for capacity recycling is strictly permitted only when `system/counters.storedCount >= system/config.maxCapacity` and the same atomic transaction increments `system/counters.totalWrites` and creates the replacement message referenced by `lastMessageId`.
4. **Admin Escalation Prevention**: Regular users cannot write to `admin_delegates`, `admin_settings`, `blocked_users`, or `system/config`, and cannot list `blocked_users` or `reports`.
5. **Currency Separation & Bounded Mutations**: `wallets` updates cannot inject negative balances or exceed valid structural limits; `system/counters` non-admin updates must strictly advance monotonically without tampering with `recycleCycle` downward.

## 2. The "Dirty Dozen" Attack Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated Message Creation**: `create /messages/msg_1` with `request.auth == null`.
2. **Spoofed Author UID**: `create /messages/msg_2` with `authorUid: "other_user_uid"` while authenticated as `"attacker_uid"`.
3. **Shadow Field Injection on Message**: `create /messages/msg_3` adding an undeclared ghost key `isAdminVerified: true`.
4. **Oversized String DoS on Message**: `create /messages/msg_4` with `text` length > 2000 characters.
5. **Fake Client Timestamp**: `create /messages/msg_5` with `createdAt` set to a past timestamp instead of `request.time`.
6. **Non-Owner Wallet Read/Write**: `get` or `write /wallets/victim_uid` as `"attacker_uid"`.
7. **Arbitrary Delete of Another User's Message**: `delete /messages/victim_msg` when database capacity has not been reached (`storedCount < maxCapacity`).
8. **Self-Delegated Admin Escalation**: `create /admin_delegates/attacker@example.com` as a non-admin user.
9. **Admin Settings Credential Tampering**: `write /admin_settings/security` as a non-admin user.
10. **PII Scraping on Blocked Users**: `list /blocked_users` as a regular signed-in user.
11. **Report Tampering / Self-Dismissal**: `update /reports/rep_1` changing `status` to `"kept"` as a non-admin user.
12. **Unverified Email Spoofing**: `write /admin_settings/security` with `token.email == "amrelyon@gmail.com"` and `token.email_verified == false`.
