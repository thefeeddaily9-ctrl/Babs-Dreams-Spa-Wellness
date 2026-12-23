# AURA Spa & Wellness — Phase 2 Security Specification (Payload-First TDD)

## 1. Data Invariants
1. **Identity & UID Ownership**: Every `users/{uid}` and `customerPreferences/{uid}` document is keyed strictly by the authenticated Firebase UID (`request.auth.uid == uid`). No customer may read, list, create, update, or delete another customer's record.
2. **Email Verification Gate**: All authenticated writes and privileged reads require `request.auth.token.email_verified == true`.
3. **No Self-Assigned Privileges**: Customers cannot set `accountType` to `STAFF` or `ADMIN`, cannot create/edit `staff/{uid}` records, and cannot create or accept arbitrary `staffInvitations`.
4. **Bootstrapped Super Admin**: Initial Super Admin authority is verified strictly by `request.auth.token.email_verified == true && request.auth.token.email == 'thefeeddaily9@gmail.com'` OR an `ACTIVE` `staff/{uid}` record with `role == 'SUPER_ADMIN'`.
5. **Immutable Audit & Payment Events**: `auditLogs` and `paymentEvents` reject **all** client creates, updates, and deletes (`allow write: if false`). Only trusted server-side Cloud Functions (Admin SDK) may append them.
6. **Public Read Isolation**: Unauthenticated visitors can read ONLY active `services`, `serviceCategories`, `businessSettings`, `websiteContent`, and active `promotions`.
7. **Strict 24-Hour Time Validation**: `staffSchedules`, `bookings`, and `resourceReservations` validate `startTime`/`endTime` against `^([01][0-9]|2[0-3]):[0-5][0-9]$` and dates against `^[0-9]{4}-[0-9]{2}-[0-9]{2}$`.
8. **Size & Shape Enforcement**: Every string and list has explicit `.size()` limits; document IDs match `^[a-zA-Z0-9_\-]+$` and are `<= 128` chars.
9. **No Blanket List Queries**: Every `allow list` verifies either role authority (`isSuperAdmin()`, `isReceptionOrAbove()`, `isFinanceAuthorized()`) or `resource.data.<ownerField> == request.auth.uid`.
10. **Strict Timestamp Integrity**: On client creates/updates where `createdAt`/`updatedAt` are written, rules verify `request.resource.data.createdAt == request.time` / `updatedAt == request.time` and preserve `createdAt` immutability.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Cross-User Profile Read**: Customer A requests `GET /users/customerB` -> `PERMISSION_DENIED`.
2. **Customer Self-Promotion**: Customer A creates `/users/customerA` with `accountType: "ADMIN"` -> `PERMISSION_DENIED`.
3. **Ghost Field Shadow Update**: Customer A updates `/users/customerA` adding `{ isVerified: true, role: "SUPER_ADMIN" }` -> `PERMISSION_DENIED`.
4. **Email Spoof Attack**: Unverified token (`email_verified: false`, `email: "thefeeddaily9@gmail.com"`) attempts `CREATE /services/s1` -> `PERMISSION_DENIED`.
5. **Direct Staff Escalation**: Customer A attempts `CREATE /staff/customerA` with `{ role: "SUPER_ADMIN", status: "ACTIVE" }` -> `PERMISSION_DENIED`.
6. **Forged Audit Log**: Customer A or Receptionist attempts `CREATE /auditLogs/a1` -> `PERMISSION_DENIED`.
7. **Tampered Payment Event**: Customer A attempts `CREATE /paymentEvents/pe1` with `{ status: "PAID" }` -> `PERMISSION_DENIED`.
8. **Blanket User List Scraping**: Authenticated customer attempts `LIST /users` -> `PERMISSION_DENIED`.
9. **ID Poisoning Attack**: Attacker creates `/customerPreferences/<200-char-junk-id>` -> `PERMISSION_DENIED`.
10. **AM/PM Time Injection**: Booking/schedule write with `startTime: "02:30 PM"` -> `PERMISSION_DENIED`.
11. **Value Poisoning**: Customer A updates `phoneNumber` with a 500-char string or boolean `true` -> `PERMISSION_DENIED`.
12. **Operator Financial Read**: Service Operator attempts `LIST /payments` or `GET /paymentEvents/pe1` -> `PERMISSION_DENIED`.

## 3. Verification Runner
See `firestore.rules.test.ts` for executable emulator assertions using `@firebase/rules-unit-testing`.
