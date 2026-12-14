# Application Security Specification (Multi-Admin RBAC)

## Data Invariants
1. **Store Ownership & Admin Access**:
   - Store operational data lives under `/users/{ownerUid}/{collection}/{docId}`.
   - Only the Store Owner (`request.auth.uid == ownerUid`) OR an **active** Admin listed in `/adminAccess/{request.auth.token.email.lower()}` with `ownerUid == ownerUid` and `status == 'active'` may access operational data under `/users/{ownerUid}/...`.
   - Every access check requires `request.auth != null && request.auth.token.email_verified == true`.
2. **Admin Account Registry (`/adminAccess/{adminEmail}`)**:
   - Only a verified Owner can `create` an admin record with `ownerUid == request.auth.uid` and `role == 'admin'`.
   - An Owner cannot register their own email as an admin (`adminEmail != request.auth.token.email.lower()`).
   - An Admin can ONLY `get` their own document (`/adminAccess/{theirOwnEmail}`), and can NEVER `list`, `create`, `update`, or `delete` any `/adminAccess` document.
   - Only the Owner who created the admin record (`resource.data.ownerUid == request.auth.uid`) can `list`, `update`, or `delete` it.
   - `ownerUid`, `email`, `role`, and `createdAt` are immutable on update.
   - Revoking (`status: 'inactive'`) or deleting an admin record immediately terminates their access to `/users/{ownerUid}/...`.
3. **Owner-Only Financial Adjustment History (`/users/{ownerUid}/cashBankHistory`)**:
   - Only the Store Owner can create/update/delete `cashBankHistory` records; authorized active admins may read them for reports.
4. **Payload Validation & Path Hardening**:
   - All single-document operations validate document IDs (`isValidId` or `isValidEmailId`).
   - All string fields enforce `.size()` limits matching `firebase-blueprint.json`.
   - All document writes validate required & allowed keys (`hasAll` / `hasOnly`) and enforce `userId == ownerUid`.

## The Dirty Dozen Payloads (Must Return PERMISSION_DENIED)
1. **Self-Assigned Admin Escalation**: Uninvited user creates `/adminAccess/attacker@gmail.com` with `ownerUid: victimOwnerUid`.
2. **Cross-Owner Admin Hijack**: Owner B attempts to overwrite/update/delete Owner A's `/adminAccess/kasir@gmail.com`.
3. **Role Escalation via Update**: Owner or Admin tries to set `role: 'owner'` on `/adminAccess/{email}`.
4. **Inactive Admin Access**: An admin with `status: 'inactive'` attempts to read/write `/users/{ownerUid}/products`.
5. **Unverified Email Spoofing**: Request with matching `request.auth.token.email` but `email_verified == false`.
6. **Blanket Admin Scraping**: Any user runs `list` on `/adminAccess` without `where('ownerUid', '==', auth.uid)`.
7. **Admin Listing Other Admins**: Active admin runs `list` on `/adminAccess` with `where('ownerUid', '==', ownerUid)` (denied because `resource.data.ownerUid != request.auth.uid`).
8. **Shadow Field Injection**: Writing `/adminAccess/kasir@gmail.com` with extra ghost field `isSuperAdmin: true`.
9. **ID Poisoning**: Creating a document under `/users/{ownerUid}/products/{1500-char-id}`.
10. **Cross-Tenant Data Access**: Admin of Store A attempts to read `/users/{storeBOwnerUid}/transactions`.
11. **UserId Spoofing on Store Document**: Creating a product under `/users/{ownerUid}/products/p1` with `userId: 'otherUid'`.
12. **Admin Modifying Owner-Only Adjustment History**: Active admin attempts to create/delete `/users/{ownerUid}/cashBankHistory/adj1`.
