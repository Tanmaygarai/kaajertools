# Kaajer Tools Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Default-Deny Catch-All**: All unspecified Firestore paths (including `/test/connection` or arbitrary paths) MUST deny `read` and `write`.
2. **Verified Bootstrapped Admin + DB Role Lookup**: Admin access is granted ONLY when `request.auth != null && request.auth.token.email_verified == true` AND either `request.auth.token.email == 'quicktakeiqchannel@gmail.com'` OR `exists(/databases/$(database)/documents/admins/$(request.auth.uid))`. Unverified emails and custom token claims (`request.auth.token.role`) are strictly ignored.
3. **PII Isolation on `submissions` and `admins`**:
   - `/submissions/{submissionId}` holds visitor emails/messages and MUST deny `get` and `list` to everyone except verified admins (`isAdmin()`).
   - Public `create` on `/submissions/{submissionId}` MUST force `status == 'new'`, `adminNote == ''`, `createdAt == request.time`, `updatedAt == request.time`, and exact key allowlisting (`hasAll` + `hasOnly`).
   - `/admins/{uid}` MUST deny `list` to non-admins and allow `get` only to `request.auth.uid == uid || isAdmin()`.
4. **Query Enforcer on Public Lists**:
   - `/blogPosts` `allow list` MUST check `resource.data.published == true || isAdmin()` so unpublished drafts cannot be scraped by non-admins.
   - `/photoPresets` `allow list` MUST check `resource.data.enabled == true || isAdmin()` so disabled presets cannot be scraped by non-admins.
5. **Anti-Update-Gap & Immutable Fields**:
   - Every `create` and `update` MUST call its standalone `isValid[Entity](incoming())` helper with strict `hasAll` + `hasOnly` keys and `.size()` bounds on all strings and lists.
   - `createdAt` on `/blogPosts`, `/submissions`, and `/admins` MUST remain immutable (`incoming().createdAt == existing().createdAt`).
   - `updatedAt` MUST equal `request.time`, and `updatedBy` MUST equal `request.auth.uid`.
   - Single-document operations (`get`, `create`, `update`, `delete`) MUST enforce `isValidId()` (`^[a-zA-Z0-9_\-]+$`, max 128 chars).

## 2. The "Dirty Dozen" Payloads (Expected: `PERMISSION_DENIED`)
1. **Unverified Admin Email Spoof**: Auth token `{ email: 'quicktakeiqchannel@gmail.com', email_verified: false }` trying to write `/siteConfig/main`.
2. **Public PII Read on Submissions**: Unauthenticated or non-admin user calling `getDoc` or `getDocs` on `/submissions`.
3. **Non-Admin Self-Escalation**: Non-admin authenticated user writing `/admins/{theirUid}` with `role: 'superadmin'`.
4. **Shadow Field Injection on Submission**: Public visitor creating `/submissions/sub1` with extra ghost field `isApproved: true`.
5. **Status Shortcutting on Submission Create**: Public visitor creating `/submissions/sub1` with `status: 'resolved'` instead of `'new'`.
6. **AdminNote Injection on Submission Create**: Public visitor creating `/submissions/sub1` with non-empty `adminNote: 'Approved'`.
7. **Forged Timestamp on Submission Create**: Public visitor creating `/submissions/sub1` with client timestamp instead of `request.time`.
8. **Oversized Denial-of-Wallet Message**: Public visitor sending a `5000`-char `message` to `/submissions/sub1` (exceeds 1500 cap).
9. **Path ID Poisoning**: Request targeting `/toolOverrides/invalid%20id%20with%20spaces` or 200-char ID.
10. **Unpublished Blog Scraping**: Non-admin running `getDocs(collection(db, 'blogPosts'))` without `where('published', '==', true)`.
11. **Immutable `createdAt` Tampering**: Admin updating `/blogPosts/post1` while altering `createdAt`.
12. **Unbounded Blog Steps Array**: Admin writing `/blogPosts/post1` with `steps: []` or `16` items or non-map elements.
