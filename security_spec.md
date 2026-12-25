# rulf.pro Firestore Security Specification

## 1. Data Invariants
1. **Default Deny**: All unmatched document paths deny read and write access.
2. **Verified Identity**: Write operations and PII reads require `request.auth != null` and `request.auth.token.email_verified == true`.
3. **Owner Integrity**: A user document at `/users/{userId}` can only be created, updated, or deleted by the matching `request.auth.uid == userId`, with `ownerId == request.auth.uid` immutable across updates.
4. **PII Isolation**: Recovery email lives exclusively under `/users/{userId}/private/info` and is readable/writable only by `request.auth.uid == userId`. Parent existence is verified with `exists()`/`get()` on `/users/{userId}`.
5. **Username Uniqueness & Atomicity**: Creating a `/users/{userId}` profile or changing its `username` requires the matching `/usernames/{username}` document to be owned by `request.auth.uid` atomically (`getAfter()` / `existsAfter()`).
6. **No Client Timestamp Spoofing**: `createdAt` and `updatedAt` must equal `request.time`. `createdAt` is immutable on update.
7. **Strict Keys & Size Bounds**: Every write validates required + allowed keys via `hasAll` / `hasOnly`, enforces `affectedKeys().hasOnly(...)` on updates, checks types, regex patterns, and `.size()` limits on every string.
8. **No Blanket List Scraping**: `list` is disallowed on `/users`, `/users/{userId}/private`, and `/usernames`.

## 2. The "Dirty Dozen" Attack Payloads (All Must Return `PERMISSION_DENIED`)
1. Unauthenticated write to `/users/uid_alice`: `{ ownerId: "uid_alice", username: "alice", createdAt: NOW, updatedAt: NOW }`.
2. Unverified email user writing `/users/uid_alice` (`email_verified: false`).
3. Cross-user profile creation: `uid_bob` writing `/users/uid_alice`.
4. Owner spoofing: `uid_alice` writing `/users/uid_alice` with `ownerId: "uid_bob"`.
5. Shadow field injection on create: `{ ownerId: "uid_alice", username: "alice", createdAt: NOW, updatedAt: NOW, isAdmin: true }`.
6. Invalid username format: `{ ownerId: "uid_alice", username: "UPPER-BAD!", createdAt: NOW, updatedAt: NOW }`.
7. Client-forged timestamp: `createdAt: "2020-01-01T00:00:00Z"` (`!= request.time`).
8. Missing atomic username claim: creating `/users/uid_alice` with `username: "alice"` without creating `/usernames/alice` in the same batch.
9. Hijacking another user's username: `uid_bob` overwriting existing `/usernames/alice`.
10. Cross-user PII read: `uid_bob` calling `get` on `/users/uid_alice/private/info`.
11. Immutable field update: `uid_alice` changing `ownerId` or `createdAt` on `/users/uid_alice`.
12. Poisoned document ID: writing `/users/` + `"a".repeat(200)` or `/usernames/INVALID!ID`.

## 3. Buy Logs Storefront Invariants
1. **Catalog Access Control**: `/log_categories` and active `/log_products` are readable by signed-in non-anonymous users. Creating, editing, deleting categories/products, and updating `/site_settings/logs_store` require `isAdmin()`.
2. **Three-Way Atomic Purchase**: Purchasing a log item writes `/log_orders/{orderId}`, decrements `/log_products/{productId}` (`stock`, `soldCount`, `lastOrderId`, `updatedAt`), and debits `/wallets/{uid}` (`balance`, `lastLogOrderId`, `updatedAt`) inside one Firestore transaction verified via `existsAfter()` / `getAfter()`.
3. **Price & Stock Integrity**: Buyers cannot supply arbitrary `unitPrice`, `totalAmount`, `status` (must be `'Pending'`), or `deliveryContent` (must be `''`). Wallet balance cannot drop below zero or skip the matching order total.
4. **Admin Fulfillment & Refunds**: Only admins may transition `log_orders.status` (`Pending` / `Completed` / `Refunded`), populate `deliveryContent`, or credit the buyer's wallet back during a refund. Financial fields (`ownerId`, `productId`, `quantity`, `unitPrice`, `totalAmount`, `createdAt`) remain immutable.

