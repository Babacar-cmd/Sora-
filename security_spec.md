# Security Specification — Sora+ Firestore

## 1. Data Invariants
1. Every document lives strictly inside `/users/{userId}/...` and is readable/writable only by that authenticated, email-verified user (`request.auth.uid == userId`).
2. `ownerId` (or `uid` on `/users/{userId}`) must equal `request.auth.uid` on create and remain immutable on update.
3. No extra/shadow fields are allowed on create (`keys().hasAll(...) && keys().hasOnly(...)`) or update (`affectedKeys().hasOnly(...)`).
4. Every UE (`ues/{ueId}`) must reference an existing parent semester under the same user (`exists(/databases/$(database)/documents/users/$(userId)/semesters/$(incoming().semesterId))`) on create.
5. Every note (`notes/{noteId}`) and document (`documents/{documentId}`) must reference an existing parent UE under the same user on create.
6. All `createdAt` / `savedAt` fields must equal `request.time` on create and remain immutable on update; all `updatedAt` fields must equal `request.time` on create and update.
7. All document ID path variables satisfy `isValidId(id)` (`^[a-zA-Z0-9_\-]+$`, max 128 chars).
8. Every string field enforces strict `.size()` bounds; `credits` is bounded `0..30`; `docType` and chapter `status` are strictly enum-checked.
9. `thesis/meta` only allows document ID `meta`.
10. No PII (`email`, `phone`, `address`) is stored in public collections.

## 2. The "Dirty Dozen" Attack Payloads (must all be rejected)
1. **Unauthenticated read**: `GET /users/u1/semesters` with `request.auth == null` -> `PERMISSION_DENIED`.
2. **Cross-user access**: User `u2` reading or writing `/users/u1/semesters/s1` -> `PERMISSION_DENIED`.
3. **Unverified email write**: Verified `false` user creating `/users/u1/semesters/s1` -> `PERMISSION_DENIED`.
4. **Identity spoofing**: User `u1` creating `/users/u1/semesters/s1` with `ownerId: "u2"` -> `PERMISSION_DENIED`.
5. **Shadow field injection**: Creating `/users/u1/semesters/s1` with extra field `isAdmin: true` -> `PERMISSION_DENIED`.
6. **Orphaned UE**: Creating `/users/u1/ues/ue1` with non-existent `semesterId: "ghost"` -> `PERMISSION_DENIED`.
7. **Orphaned Note**: Creating `/users/u1/notes/n1` with non-existent `ueId: "ghost"` -> `PERMISSION_DENIED`.
8. **ID poisoning**: Creating `/users/u1/semesters/` with 200-char or `../` ID -> `PERMISSION_DENIED`.
9. **Value poisoning (credits)**: Updating UE `credits: 999` or `"four"` -> `PERMISSION_DENIED`.
10. **Invalid enum**: Updating chapter `status: "hacked"` or document `docType: "exe"` -> `PERMISSION_DENIED`.
11. **Timestamp tampering**: Creating a note with client-forged `createdAt: 2020-01-01` -> `PERMISSION_DENIED`.
12. **Immutable field tampering**: Updating a semester to change `ownerId`, `createdAt`, or an UE's `semesterId` -> `PERMISSION_DENIED`.
