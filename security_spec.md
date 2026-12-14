# Security Specification — IjroNazorat

## 1. Data Invariants
1. **Identity & Privilege Invariant**: A user cannot self-assign `director` or `manager` roles on registration (`staffDirectory` create), except for the verified bootstrapped director (`rovodevai@gmail.com` with `email_verified == true`). Only an existing `director` can promote/demote roles or toggle `active`.
2. **Task Visibility Isolation Invariant**: An `employee` can `get` or `list` `/tasks/{taskId}` ONLY when `resource.data.assigneeId == request.auth.uid`. A `manager` can read tasks only where `assignerId == request.auth.uid || assigneeId == request.auth.uid`. Only a `director` can read all tasks.
3. **PII Isolation Invariant**: Emails and phone numbers live exclusively in `/usersPrivate/{userId}`, readable only by `userId == request.auth.uid` or `isDirector()`.
4. **Task Lifecycle & Terminal Lock Invariant**:
   - Creation: Only `director` or `manager` can create tasks with `status == 'new'`, `assignerId == request.auth.uid`, `revisionCount == 0`, and a valid existing `assigneeId` in `staffDirectory`.
   - Employee Acknowledge: Only `assigneeId` can transition `new -> in_progress` while setting `acknowledgedAt == request.time`.
   - Employee Submit: Only `assigneeId` can transition `in_progress | revision_requested -> submitted` while setting `submittedAt == request.time` and non-empty `resultNote`.
   - Supervisor Reject (Kamchilik bilan qaytarish): Only `director` or task `assignerId` can transition `submitted -> revision_requested` with non-empty `rejectionReason`, `reviewedAt == request.time`, and `revisionCount == existing().revisionCount + 1`.
   - Supervisor Approve (Qabul qilish): Only `director` or task `assignerId` can transition `submitted -> approved` with `reviewedAt == request.time` and `approvedAt == request.time`.
   - Terminal Lock: Once `status == 'approved'`, no employee or manager can modify the task (only `director` can override if administrative correction is required).
5. **Audit Trail Master Gate**: `/tasks/{taskId}/events/{eventId}` derives access strictly from the parent `/tasks/{taskId}` via `get()` and is immutable (`update, delete: if false`).

## 2. Dirty Dozen Attack Payloads (Expected: PERMISSION_DENIED)
1. **Self-Role Escalation**: Employee creates `/staffDirectory/{uid}` with `{ role: "director" }`.
2. **Role Tampering on Update**: Employee updates `/staffDirectory/{uid}` changing `{ role: "manager" }`.
3. **Cross-Employee Snooping (Get)**: Employee A reads `/tasks/{taskOfEmployeeB}`.
4. **Cross-Employee Scraping (List)**: Employee A queries `/tasks` without `where('assigneeId', '==', uidA)`.
5. **PII Harvesting**: Manager or Employee queries `/usersPrivate` or reads `/usersPrivate/{otherUid}`.
6. **Unauthorized Task Creation**: Employee creates a task in `/tasks` pretending to be an assigner.
7. **Assigner Spoofing**: Manager A creates a task with `assignerId: uidOfDirector`.
8. **Shadow Field Injection**: Employee updates task with extra ghost field `{ isVerified: true }`.
9. **State Shortcutting**: Employee updates task directly from `new` to `approved`.
10. **Reject Without Reason**: Manager rejects a submitted task (`submitted -> revision_requested`) with empty `rejectionReason: ""`.
11. **Terminal State Tampering**: Employee modifies `resultNote` or `status` after task reached `status == 'approved'`.
12. **Resource Poisoning / Timestamp Spoofing**: User writes a 200-char `taskId` or client-forged `createdAt` not equal to `request.time`.
