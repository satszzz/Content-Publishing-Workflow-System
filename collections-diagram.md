# Collections and Relations — FSD-28 Content Publishing Workflow System

This document is the MongoDB entity-relationship reference for **PublishFlow** (`fsd28_content_workflow` database). Everything persists across **6 top-level MongoDB collections** and **3 embedded subdocument shapes** defined in [backend/models/](backend/models/).

| Collection | Model File | What It Holds |
| --- | --- | --- |
| `users` | [User.js](backend/models/User.js) | Author and Editor accounts (`role`, bcrypt password hash, `active`, `lastLoginAt`) |
| `contents` | [Content.js](backend/models/Content.js) | Articles (`contentNo`, `title`, `body`, `status`, embedded `authorRef`, `decision`, `history[]`) |
| `counters` | [Counter.js](backend/models/Counter.js) | Atomic sequence counter (`contentNo-2026`) issuing `PUB-2026-000001` IDs |
| `audit_logs` | [AuditLog.js](backend/models/AuditLog.js) | Append-only trail of auth, publishing, config changes, and blocked `403` immutability attempts |
| `revoked_tokens` | [RevokedToken.js](backend/models/RevokedToken.js) | Logged-out JWT IDs (`jti`) auto-purged by a MongoDB TTL index on `expiresAt` |
| `workflow_config` | [WorkflowConfig.js](backend/models/WorkflowConfig.js) | Runtime publishing rules (`maxDraftsPerAuthor`, `minRejectionReasonLength`) |

---

## Why Each Collection Exists

| Collection | Responsibility | Written When | Read When |
| --- | --- | --- | --- |
| `users` | Authentication, password hashing, and immutable RBAC (`AUTHOR` vs `EDITOR`) | Register (`AUTHOR` or invited `EDITOR`); login (`lastLoginAt`) | Every protected API request (`protect` middleware); login |
| `contents` | Core publishing state machine (`DRAFT` → `SUBMITTED` → `PUBLISHED` / `REJECTED`) with `403` post-publication immutability hooks | Create draft, edit, delete, submit/resubmit, publish, reject | Author dashboard/lists, Editor review queue, Content details |
| `counters` | Thread-safe sequential `PUB-YYYY-NNNNNN` numbering via atomic `$inc` | Every `POST /api/content` | Every `POST /api/content` |
| `audit_logs` | Immutable accountability trail (`403` on update/delete via Mongoose pre-hooks) | Register, login/fail, logout, CRUD, publish/reject, `IMMUTABILITY_BLOCKED`, config update | Editor **Audit & Rules** page (`GET /api/editor/audit-logs`) |
| `revoked_tokens` | Server-side JWT logout invalidation until natural token expiration | `POST /api/auth/logout` | Every authenticated request (`protect` checks `jti`) |
| `workflow_config` | Live editorial limits adjustable without redeploying backend code | `PUT /api/editor/config` | Draft creation (`maxDraftsPerAuthor`), rejection (`minRejectionReasonLength`), Editor settings |

---

## The Diagram

**How to read it:**
- **Blue headers** represent top-level MongoDB collections; **teal headers** represent embedded subdocument shapes inside `contents`.
- **Solid teal lines** indicate **embedded** data stored inside the `contents` document (fetched in a single read, no join required).
- **Dashed slate lines** indicate **cross-collection references** (`ObjectId` / `contentNo`) or atomic value generation (`counters` → `contents.contentNo`).
- `PK` = primary key (`_id`), `FK` = foreign reference, `UK` = unique index.

![FSD-28 Content Publishing Workflow System — MongoDB Collections ERD](collections-diagram.svg)

<details>
<summary><b>Mermaid ER Diagram Source</b></summary>

```mermaid
erDiagram
    USERS {
        ObjectId _id PK
        string name "2-100 chars"
        string email UK "unique, lowercase"
        string password "bcrypt, select:false"
        string role "AUTHOR | EDITOR (immutable)"
        bool active "default true"
        date lastLoginAt "nullable"
        date createdAt
        date updatedAt
        long version
    }

    CONTENTS {
        ObjectId _id PK
        string contentNo UK "PUB-2026-000001 (immutable)"
        string title "3-200 chars"
        string body "10-50000 chars"
        ObjectId author FK "users._id (immutable)"
        object authorRef "embedded user_ref"
        string status "DRAFT | SUBMITTED | PUBLISHED | REJECTED"
        string rejectionReason "max 1000 chars"
        object decision "embedded content_decision"
        array history "embedded content_history_entry[]"
        date submittedAt
        date publishedAt
        ObjectId publishedBy FK "users._id"
        date rejectedAt
        ObjectId rejectedBy FK "users._id"
        date createdAt
        date updatedAt
        long version
    }

    user_ref {
        ObjectId userId FK "users._id"
        string name "extended ref copy"
    }

    content_decision {
        string outcome "PUBLISHED | REJECTED"
        object by FK "userId, name, role"
        string reason
        date at
    }

    content_history_entry {
        string action "CREATED | EDITED | SUBMITTED | RESUBMITTED | PUBLISHED | REJECTED"
        string fromStatus
        string toStatus
        object performedBy FK "userId, name, role"
        string remarks
        date at
    }

    COUNTERS {
        string _id PK "contentNo-2026"
        long seq
    }

    AUDIT_LOGS {
        ObjectId _id PK
        string action
        object actor FK "userId, email, role"
        string entityType "USER | CONTENT | AUTH | CONFIG"
        string entityId "contentNo | userId | config"
        object details
        date at
    }

    REVOKED_TOKENS {
        ObjectId _id PK
        string jti UK
        ObjectId userId FK "users._id"
        date revokedAt
        date expiresAt "TTL expireAfterSeconds:0"
    }

    WORKFLOW_CONFIG {
        string _id PK "PUBLISHING_WORKFLOW"
        int maxDraftsPerAuthor
        int minRejectionReasonLength
        object updatedBy FK "userId, name"
        date updatedAt
        long version
    }

    CONTENTS ||--|| user_ref : "1:1 authorRef (embedded)"
    CONTENTS ||--o| content_decision : "0..1 decision (embedded)"
    CONTENTS ||--|{ content_history_entry : "1:M history[] (embedded)"

    USERS ||..o{ CONTENTS : "1:M author (immutable)"
    USERS |o..o{ CONTENTS : "0..1:M publishedBy / rejectedBy"
    USERS ||..o{ REVOKED_TOKENS : "1:M userId (TTL logout)"
    USERS |o..o{ WORKFLOW_CONFIG : "1:1 updatedBy"
    USERS |o..o{ AUDIT_LOGS : "0..1:M actor.userId"
    CONTENTS ||..o{ AUDIT_LOGS : "1:M entityId = contentNo"
    COUNTERS ||..o{ CONTENTS : "1:M $inc seq -> contentNo"
```

</details>

---

## Every Relation

| # | Relation | Cardinality | Field | Mechanism |
| --- | --- | --- | --- | --- |
| 1 | `users` → `contents` (creator) | `1:M` | `contents.author` | Immutable `ObjectId` ref (`users._id`) |
| 2 | `users` → `contents` (extended ref) | `1:M` | `contents.authorRef` | Embedded `{ userId, name }` for fast list display |
| 3 | `users` → `contents` (publisher / rejector) | `0..1:M` | `contents.publishedBy`, `rejectedBy` | Nullable `ObjectId` refs set by `EDITOR` |
| 4 | `contents` → `content_decision` | `0..1` | `contents.decision` | Embedded outcome snapshot (cleared on resubmit) |
| 5 | `contents` → `content_history_entry` | `1:M` | `contents.history[]` | Embedded bounded timeline array |
| 6 | `users` ↔ `contents` (collaborators) | `M:M` | `history[].performedBy` | Authors & Editors linked per workflow transition |
| 7 | `counters` → `contents` | `1:M` | `contents.contentNo` | Atomic `$inc` sequence (`PUB-YYYY-NNNNNN`) |
| 8 | `users` → `revoked_tokens` | `1:M` | `revoked_tokens.userId` | `ObjectId` ref + TTL auto-cleanup on `expiresAt` |
| 9 | `users` → `workflow_config` | `1:1` | `workflow_config.updatedBy` | Extended ref `{ userId, name }` |
| 10 | `users` → `audit_logs` | `0..1:M` | `audit_logs.actor` | `{ userId, email, role }` (`SYSTEM` on unknown login) |
| 11 | `contents` → `audit_logs` | `1:M` | `audit_logs.entityType` + `entityId` | Polymorphic link (`CONTENT` + `contentNo`) |

---

## Critical Integrity & Immutability Rules

1. **Published Content Immutability (`contents`):** Once `status === 'PUBLISHED'`, Mongoose `post('init')` / `post('save')` track `_wasPublished`, and `pre('save')`, `pre(['findOneAndUpdate', 'updateOne', 'updateMany'])`, and `pre(['findOneAndDelete', 'deleteOne', 'deleteMany'])` throw `403` on any modification or deletion attempt — even bypassing controllers.
2. **Append-Only Audit Trail (`audit_logs`):** `pre(['findOneAndUpdate', 'updateOne', 'updateMany'])` and `pre(['findOneAndDelete', 'deleteOne', 'deleteMany'])` reject all edits or deletes with `403`.
3. **Automatic Token Cleanup (`revoked_tokens`):** TTL index `{ expiresAt: 1 }` with `expireAfterSeconds: 0` removes expired entries automatically.

---

## Verify Relations in `mongosh`

```js
use fsd28_content_workflow

// 1. Inspect a content document with its embedded history and decision
db.contents.findOne({}, { contentNo: 1, title: 1, status: 1, authorRef: 1, decision: 1, history: 1 })

// 2. Join contents to users via $lookup
db.contents.aggregate([
  { $lookup: { from: "users", localField: "author", foreignField: "_id", as: "authorDoc" } },
  { $project: { contentNo: 1, title: 1, status: 1, authorEmail: { $first: "$authorDoc.email" } } }
])

// 3. Inspect audit trail for a specific article
db.audit_logs.find({ entityType: "CONTENT" }).sort({ at: -1 }).limit(10)

// 4. Integrity check: ensure zero broken author references
db.contents.aggregate([
  { $lookup: { from: "users", localField: "author", foreignField: "_id", as: "u" } },
  { $match: { u: { $size: 0 } } },
  { $count: "brokenAuthorLinks" }
])
```
