# Security Specification & Payload-First TDD (`security_spec.md`)

## 1. Data Invariants
1. **Zero-Trust Default Deny**: Any unmatched path returns `PERMISSION_DENIED`.
2. **Zero PII in Public Collections**: `/members/{memberId}` stores only pen names, avatars, cities, mottos, bios, and genres—never emails, phone numbers, or addresses.
3. **Verified Identity for All Writes**: Every mutation requires `request.auth != null && request.auth.token.email_verified == true`.
4. **Strict Ownership & Immutability**: Authors can only create documents with their own `uid`/`authorId`/`reviewerId`/`recommenderId`/`userId == request.auth.uid`, and ownership + `createdAt` fields are strictly immutable on update.
5. **Relational Integrity**: Creating a `work` requires an existing parent `round`; creating a `highlight` or `review` requires an existing `work`; creating a `reply` requires an existing `work` AND existing parent `highlight`/`review`; creating a `like` requires an existing target doc (`work`, `highlight`, or `recommendation`).
6. **Terminal State Locking**: A `round` begins in `status == 'blind'`. Once transitioned to `status == 'revealed'`, non-admins cannot mutate the round further.
7. **Server Timestamps**: Every `createdAt` on create and `updatedAt` on update must equal `request.time`.
8. **Scoped List Queries**: Every `allow list` explicitly evaluates `resource.data.visibility == 'public'` (no blanket `allow list: if isSignedIn()` or `allow read: if true`).
9. **Bounded Arrays & Strings**: Every string enforces `.size()` bounds; every array enforces `.size() <= MAX` and validates element types.

## 2. The "Dirty Dozen" Adversarial Payloads

| # | Attack Vector | Target Collection | Malicious Payload Summary | Expected Outcome |
|---|--------------|-------------------|---------------------------|------------------|
| 1 | **Identity Spoofing on Work** | `/works/w-spoof` | `authorId: "victim-uid"` while signed in as `"attacker-uid"` | `PERMISSION_DENIED` |
| 2 | **Unverified Email Write** | `/members/attacker-uid` | Valid member payload with `email_verified: false` | `PERMISSION_DENIED` |
| 3 | **Shadow Field Injection (Ghost Field)** | `/members/attacker-uid` | Adds extra `"isAdmin": true` ghost key on create/update | `PERMISSION_DENIED` |
| 4 | **Privilege Escalation via Role** | `/members/attacker-uid` | Sets `"role": "管理员"` on self-registration | `PERMISSION_DENIED` |
| 5 | **ID Poisoning** | `/works/bad$id..with spaces` | Document ID fails `^[a-zA-Z0-9_\-]+$` regex | `PERMISSION_DENIED` |
| 6 | **Orphaned Manuscript** | `/works/w-orphan` | `roundId: "nonexistent-round"` (parent missing) | `PERMISSION_DENIED` |
| 7 | **Client-Forged Timestamp** | `/reviews/rev-backdate` | `createdAt: Timestamp(2020-01-01)` != `request.time` | `PERMISSION_DENIED` |
| 8 | **Terminal State Bypass** | `/rounds/r-13` | Non-admin attempts to revert `status: "revealed"` -> `"blind"` | `PERMISSION_DENIED` |
| 9 | **Cross-Owner Work Edit** | `/works/w-victim` | Non-author attempts to edit `title` or `paragraphs` | `PERMISSION_DENIED` |
| 10 | **Value Poisoning on Update** | `/works/w-mine` | Whitelisted `title` updated to a 200-char string (exceeds `80` limit) | `PERMISSION_DENIED` |
| 11 | **Array Bound / Type Poisoning** | `/works/w-mine` | `tags: [123, 456]` or `tags` length > 8 | `PERMISSION_DENIED` |
| 12 | **Admin Email Spoof & Direct Admin Write** | `/admins/attacker-uid` | Attacker with unverified admin email attempts to write `/admins/{uid}` | `PERMISSION_DENIED` |
