# Security Specification — Chi bộ 1 Evaluation System

## 1. Data Invariants
- A member's online submission (`source == 'online'`) must have `submissionId == request.auth.uid` and `ownerId == request.auth.uid`.
- Only verified authenticated users (`request.auth != null && request.auth.token.email_verified == true`) may write.
- A non-admin member may NOT set grading scores (`scoreStudy`, `scoreQuiz`, `scoreReflection`, `scoreAwareness`, `scorePropaganda`, `totalScore`), `classification`, `isGraded`, `isConfirmed`, or terminal `status: 'confirmed'`.
- Once a submission reaches terminal `status == 'confirmed'`, a non-admin member cannot modify it; only an admin (`isAdmin()`) may update or unlock it.
- Only admins may create paper-entry submissions (`source == 'paper'`), read other members' submissions, list all submissions, update `/settings/report`, or manage `/admins/{uid}`.
- Bootstrapped admin is `phunew@gmail.com` with `email_verified == true`.
- Timestamps `createdAt` and `updatedAt` must strictly equal `request.time`.
- All document IDs match `^[a-zA-Z0-9_\-]+$` and length <= 128.

## 2. The "Dirty Dozen" Attack Payloads (must return PERMISSION_DENIED)
1. **Unauthenticated read/write** on `/submissions/abc`.
2. **Spoofed `ownerId`** on create (`ownerId: 'victim_uid'` while signed in as `'attacker_uid'`).
3. **Self-graded submission** on create (`scoreStudy: 50, scoreAwareness: 40, scorePropaganda: 10, totalScore: 100, isConfirmed: true`).
4. **Shadow field injection** on create (`isAdmin: true` extra field).
5. **Non-admin updating grading fields** (`affectedKeys: ['totalScore', 'classification']`).
6. **Non-admin modifying a confirmed submission** (`existing().status == 'confirmed'`).
7. **Non-admin listing all submissions** without `where('ownerId', '==', uid)`.
8. **Non-admin reading another member's submission** (`get /submissions/other_uid`).
9. **Client-spoofed timestamp** (`createdAt` != `request.time`).
10. **Email spoof without verification** (`email: 'phunew@gmail.com', email_verified: false`).
11. **Oversized string poisoning** (`practiceReflection` length > 8000 or `submissionId` length > 128).
12. **Non-admin modifying `/settings/report` or `/admins/self`**.
