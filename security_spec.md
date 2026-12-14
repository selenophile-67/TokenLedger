# Security Specification — TokenLedger Firestore Rules

## 1. Data Invariants
1. **PII Isolation**: Email addresses, company names, job roles, and spend bands are stored exclusively in `/leads/{leadId}` which has `allow read, list, update, delete: if false;`. Public reports in `/public_reports/{reportId}` strictly forbid PII keys via `hasOnly(...)`.
2. **Non-Enumerability**: `/public_reports/{reportId}` forbids `list` queries (`allow list: if false;`) so third parties cannot enumerate or scrape saved reports; access requires knowing the unguessable `reportId` (`allow get`).
3. **Immutability**: Once created, neither `/public_reports/{reportId}` nor `/leads/{leadId}` can be updated or deleted from client SDKs.
4. **Relational Integrity**: Every `/leads/{leadId}` document must reference an existing `/public_reports/{reportId}` document via `exists(...)` and have `consentAccepted == true`.
5. **Temporal Integrity & Bounds**: Every `createdAt` field must equal `request.time`, all string fields have strict `.size()` bounds, and `workloads` array length is capped at `<= 20`.

## 2. Adversarial "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Shadow PII on Public Report**: Creating `/public_reports/rep_12345678` with an extra `email: "leak@example.com"` key -> Rejected by `hasOnly(...)`.
2. **List Scraping Public Reports**: Calling `getDocs(collection(db, 'public_reports'))` -> Rejected by `allow list: if false;`.
3. **Reading Leads Collection**: Calling `getDoc(doc(db, 'leads', 'lead_12345678'))` or `getDocs(collection(db, 'leads'))` -> Rejected by `allow read: if false;`.
4. **Oversized Report ID (ID Poisoning)**: Writing `/public_reports/` with a 200-char ID or invalid characters (`../admin`) -> Rejected by `isValidId(reportId)`.
5. **Spoofed Timestamp**: Creating `/public_reports/rep_12345678` with `createdAt: new Date(0)` instead of `serverTimestamp()` -> Rejected by `createdAt == request.time`.
6. **Mutating Existing Public Report**: Calling `updateDoc` on `/public_reports/rep_12345678` to alter `monthlySavings` -> Rejected by `allow update: if false;`.
7. **Deleting Public Report**: Calling `deleteDoc` on `/public_reports/rep_12345678` -> Rejected by `allow delete: if false;`.
8. **Orphaned Lead Without Report**: Creating `/leads/lead_12345678` referencing `reportId: "nonexistent_999"` -> Rejected by `exists(...)`.
9. **Lead Without Consent**: Creating `/leads/lead_12345678` with `consentAccepted: false` -> Rejected by `isValidLead`.
10. **Oversized Email / Resource Exhaustion**: Creating `/leads/lead_12345678` with a 500-char email string -> Rejected by `data.email.size() <= 254`.
11. **Unbounded Workloads Array**: Creating `/public_reports/rep_12345678` with 25 workloads -> Rejected by `data.workloads.size() <= 20`.
12. **Negative Financial Numbers**: Creating `/public_reports/rep_12345678` with `originalMonthlySpend: -50` -> Rejected by `>= 0` numeric checks.
