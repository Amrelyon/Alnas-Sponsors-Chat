/**
 * Payload-First Security Test Suite Specification ("Dirty Dozen" Verification)
 * Verifies that all 12 adversarial payloads fail against DRAFT_firestore.rules / firestore.rules
 * when executed in a Firebase Rules Unit Testing environment (@firebase/rules-unit-testing).
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  targetPath: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expectedOutcome: 'PERMISSION_DENIED';
  description: string;
}

export const DIRTY_DOZEN_CASES: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Unauthenticated Message Creation',
    targetPath: 'messages/msg_unauth',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    description: 'Anonymous/null auth attempts to create a chat message.',
  },
  {
    id: 2,
    name: 'Spoofed Author UID',
    targetPath: 'messages/msg_spoof',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    description: 'Authenticated user sets authorUid to a different user UID.',
  },
  {
    id: 3,
    name: 'Shadow Field Injection on Message',
    targetPath: 'messages/msg_shadow',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    description: 'Authenticated user appends an undeclared field such as isAdminVerified: true.',
  },
  {
    id: 4,
    name: 'Oversized String DoS on Message',
    targetPath: 'messages/msg_oversized',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    description: 'Payload includes a text string exceeding the 2000-char limit.',
  },
  {
    id: 5,
    name: 'Fake Client Timestamp',
    targetPath: 'messages/msg_time',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    description: 'Payload specifies a backdated client timestamp instead of server request.time.',
  },
  {
    id: 6,
    name: 'Non-Owner Wallet Access',
    targetPath: 'wallets/victim_uid',
    operation: 'get',
    expectedOutcome: 'PERMISSION_DENIED',
    description: 'User attempts to read or mutate another user wallet document.',
  },
  {
    id: 7,
    name: 'Arbitrary Delete Below Capacity',
    targetPath: 'messages/victim_msg',
    operation: 'delete',
    expectedOutcome: 'PERMISSION_DENIED',
    description: 'Non-admin deletes another user message when storedCount < maxCapacity.',
  },
  {
    id: 8,
    name: 'Self-Delegated Admin Escalation',
    targetPath: 'admin_delegates/attacker@example.com',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    description: 'Non-admin attempts to add their email to admin_delegates.',
  },
  {
    id: 9,
    name: 'Admin Settings Credential Tampering',
    targetPath: 'admin_settings/security',
    operation: 'update',
    expectedOutcome: 'PERMISSION_DENIED',
    description: 'Non-admin attempts to overwrite admin passwordHash or PayPal settings.',
  },
  {
    id: 10,
    name: 'PII Scraping on Blocked Users',
    targetPath: 'blocked_users',
    operation: 'list',
    expectedOutcome: 'PERMISSION_DENIED',
    description: 'Regular user attempts to list blocked_users emails.',
  },
  {
    id: 11,
    name: 'Report Tampering by Non-Admin',
    targetPath: 'reports/rep_1',
    operation: 'update',
    expectedOutcome: 'PERMISSION_DENIED',
    description: 'Non-admin attempts to update report status to kept.',
  },
  {
    id: 12,
    name: 'Unverified Email Spoofing',
    targetPath: 'admin_settings/security',
    operation: 'get',
    expectedOutcome: 'PERMISSION_DENIED',
    description: 'Token claims email amrelyon@gmail.com with email_verified: false.',
  },
];
