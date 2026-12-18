# PublishFlow — FSD-28 Content Publishing Workflow System (Project Documentation)

> **Assignment ID:** FSD-28  
> **Organization:** T.I.M.E. Placement Training Programme  
> **Live Frontend (Vercel):** https://content-publishing-workflow-system.vercel.app  
> **Live Backend (Render):** https://content-publishing-workflow-system.onrender.com  
> **Full-Stack Repository:** https://github.com/satszzz/Content-Publishing-Workflow-System  
> **Frontend Repository:** https://github.com/satszzz/Mern_FSD_Frontend  
> **Backend Repository:** https://github.com/satszzz/Mern_fsd_Backend  

---

## Table of Contents

1. [Executive Summary & Objectives](#1-executive-summary--objectives)
2. [System Architecture](#2-system-architecture)
3. [Authentication, Authorization & Security Model](#3-authentication-authorization--security-model)
4. [Content Publishing State Machine](#4-content-publishing-state-machine)
5. [Critical Business Rule: Post-Publication Immutability](#5-critical-business-rule-post-publication-immutability)
6. [Database Design (6 MongoDB Collections)](#6-database-design-6-mongodb-collections)
7. [REST API Reference](#7-rest-api-reference)
8. [Frontend Architecture & Page Guide](#8-frontend-architecture--page-guide)
9. [Testing & Quality Assurance](#9-testing--quality-assurance)
10. [Deployment & Operations Guide](#10-deployment--operations-guide)

---

## 1. Executive Summary & Objectives

**PublishFlow** is a full-stack MERN (MongoDB, Express.js, React.js, Node.js) **Content Publishing Workflow System** designed for **FSD-28**. It separates content creation (**Authors**) from editorial approval (**Editors**) through a stateful publishing lifecycle backed by MongoDB persistence.

### Core Design Goals
- **Database-Driven State:** Zero in-memory or mock storage; every user, article, status transition, counter, revoked JWT, workflow rule, and audit log persists in MongoDB.
- **Role-Based Access Control (RBAC):** Strict separation between `AUTHOR` and `EDITOR` enforced server-side via JWT verification and role middleware.
- **Secure Role Escalation Prevention:** `EDITOR` accounts cannot be created through unrestricted frontend requests; they require a server-verified `EDITOR_INVITE_CODE`.
- **Post-Publication Immutability:** Once published (`PUBLISHED`), content becomes permanently read-only at both the application service layer and the Mongoose schema/query hook layer (`403 Forbidden`).

---

## 2. System Architecture

### High-Level Deployment Architecture

```mermaid
flowchart LR
    U[Author / Editor Browser] -->|HTTPS| V[Vercel Static SPA<br/>React 18 + Vite + Tailwind]
    V -->|Axios REST + Bearer JWT<br/>60s timeout| R[Render Web Service<br/>Node.js + Express 4]
    R -->|Mongoose 8 ODM| A[(MongoDB Atlas<br/>6 Collections)]
```

### Backend Layered Architecture

```text
backend/
├── app.js                  # CORS, JSON body parser, /api/health, route mounting, error middleware
├── server.js               # Env validation, MongoDB connection, HTTP listener, graceful shutdown
├── config/
│   ├── env.js              # Dynamic env loader (test-safe) & startup required-var validation
│   └── db.js               # Mongoose connectDB / disconnectDB helpers
├── middleware/
│   ├── authMiddleware.js   # protect (JWT verify + revoked_tokens check + active check) & authorizeRoles
│   └── errorMiddleware.js  # notFound (404) & centralized Mongoose/JWT/AppError handler
├── models/
│   ├── User.js             # users collection (bcrypt hooks, immutable role, lastLoginAt)
│   ├── Content.js          # contents collection (embedded refs/history/decision + 403 immutability hooks)
│   ├── Counter.js          # counters collection (atomic $inc sequence for PUB-YYYY-NNNNNN)
│   ├── AuditLog.js         # audit_logs collection (append-only pre-hooks blocking edits/deletes)
│   ├── RevokedToken.js     # revoked_tokens collection (jti + TTL index expireAfterSeconds: 0)
│   └── WorkflowConfig.js   # workflow_config singleton (maxDraftsPerAuthor, minRejectionReasonLength)
├── services/
│   ├── authService.js      # registerUser, loginUser, logoutUser, timing-safe invite check
│   ├── contentService.js   # Author & Editor workflow rules, immutability guards, counts, audit/config
│   └── auditService.js     # recordAudit helper
├── controllers/            # Thin HTTP request/response wrappers
├── routes/                 # /api/auth, /api/content, /api/editor
└── utils/                  # AppError class & frozen role/status constants
```

---

## 3. Authentication, Authorization & Security Model

### Authentication Flow (`JWT` + `bcryptjs` + `revoked_tokens`)

```mermaid
sequenceDiagram
    participant C as React Client
    participant API as Express API
    participant DB as MongoDB

    C->>API: POST /api/auth/register (or /login)
    API->>DB: Verify email / bcrypt hash / EDITOR_INVITE_CODE
    DB-->>API: User document
    API-->>C: 201/200 { token (with jti UUID), user }

    C->>API: GET /api/content/my (Authorization: Bearer <token>)
    API->>API: jwt.verify(token, JWT_SECRET)
    API->>DB: RevokedToken.exists({ jti }) & User.findById(id)
    DB-->>API: Not revoked, active user
    API-->>C: 200 { items, counts }

    C->>API: POST /api/auth/logout
    API->>DB: Insert { jti, userId, expiresAt } into revoked_tokens
    API-->>C: 200 Logged out
    Note over C,API: Any reuse of that token now returns 401
```

### Security Controls Enforced Server-Side
1. **Password Hashing:** `bcryptjs` with `genSalt(10)` in `User.pre('save')`; `password` has `select: false` so hashes are never returned in API responses.
2. **Secure Editor Registration:** `authService.registerUser` accepts only `AUTHOR` or `EDITOR` (any other role such as `ADMIN` returns `403`). Registering as `EDITOR` validates `editorInviteCode` against `process.env.EDITOR_INVITE_CODE` using `crypto.timingSafeEqual`.
3. **Immutable Role & Ownership:** Both `User.role` and `Content.author` are declared `immutable: true` in Mongoose. Every Author endpoint verifies `content.author.toString() === req.user._id.toString()` (`403` on mismatch).
4. **Draft Privacy:** Editors cannot view `DRAFT` articles (`GET /api/content/:id` or `GET /api/editor/content?status=DRAFT` returns `403`).
5. **CORS Origin Protection:** `app.js` strips trailing slashes from `FRONTEND_URL` origins and rejects disallowed browser origins with `403`.

### Role-Based Access Control (RBAC) Matrix

| Action / Resource | Unauthenticated | `AUTHOR` (Owner) | `AUTHOR` (Other) | `EDITOR` |
| --- | --- | --- | --- | --- |
| `POST /api/auth/register`, `login` | Allowed | Allowed | Allowed | Allowed (`EDITOR` needs invite code) |
| `GET /api/auth/me`, `POST /api/auth/logout` | `401` | Allowed | Allowed | Allowed |
| `POST /api/content`, `GET /api/content/my` | `401` | Allowed | Allowed (own items) | `403` |
| `GET /api/content/:id` | `401` | Allowed | `403` | Allowed (non-`DRAFT` only; `403` on `DRAFT`) |
| `PUT /api/content/:id` (`DRAFT` / `REJECTED`) | `401` | Allowed | `403` | `403` |
| `DELETE /api/content/:id` (`DRAFT` / `REJECTED`) | `401` | Allowed | `403` | `403` |
| `PATCH /api/content/:id/submit` (`DRAFT` / `REJECTED`) | `401` | Allowed | `403` | `403` |
| `GET /api/editor/submissions`, `content`, `audit-logs`, `config` | `401` | `403` | `403` | Allowed |
| `PATCH /api/editor/content/:id/publish` (`SUBMITTED`) | `401` | `403` | `403` | Allowed |
| `PATCH /api/editor/content/:id/reject` (`SUBMITTED`) | `401` | `403` | `403` | Allowed (reason required) |
| Any modification/deletion of `PUBLISHED` content | `401` | **`403`** | **`403`** | **`403`** |

---

## 4. Content Publishing State Machine

```mermaid
stateDiagram-v2
    [*] --> DRAFT: Author creates content (POST /api/content)
    DRAFT --> DRAFT: Author edits (PUT /api/content/:id)
    DRAFT --> [*]: Author deletes (DELETE /api/content/:id)
    DRAFT --> SUBMITTED: Author submits (PATCH /api/content/:id/submit)

    SUBMITTED --> PUBLISHED: Editor publishes (PATCH /api/editor/content/:id/publish)
    SUBMITTED --> REJECTED: Editor rejects with reason (PATCH /api/editor/content/:id/reject)

    REJECTED --> REJECTED: Author revises (PUT /api/content/:id)
    REJECTED --> [*]: Author deletes (DELETE /api/content/:id)
    REJECTED --> SUBMITTED: Author resubmits (PATCH /api/content/:id/submit)

    PUBLISHED --> PUBLISHED: Permanently Locked (All mutations return 403)
```

### Blocked Invalid Transitions
- **Author editing/deleting `SUBMITTED` content:** Rejected with `400 Bad Request` while under editorial review.
- **Author submitting already `SUBMITTED` content:** Rejected with `400 Bad Request`.
- **Editor publishing/rejecting `DRAFT` or `REJECTED` content:** Rejected with `400 Bad Request`.
- **Editor rejecting without a valid `rejectionReason`:** Rejected with `400 Bad Request` (length enforced by `workflow_config.minRejectionReasonLength`, default `3`).
- **Any edit, delete, resubmit, republish, or reject on `PUBLISHED` content:** Rejected with `403 Forbidden`.

---

## 5. Critical Business Rule: Post-Publication Immutability

Post-publication immutability is enforced with **defense in depth** across both the application and database layers:

1. **Service Layer Guards ([contentService.js](backend/services/contentService.js)):**
   - Before any update, delete, submit, publish, or reject operation proceeds, `content.status === 'PUBLISHED'` is checked first.
   - Any attempt logs an `IMMUTABILITY_BLOCKED` entry in `audit_logs` and throws `AppError(..., 403)`.
   - Editors are also blocked from injecting `title` or `body` in publish/reject payloads (`403`).
2. **Mongoose Schema & Query Middleware Guards ([Content.js](backend/models/Content.js)):**
   - `post('init')` and `post('save')` track `doc._wasPublished = true` for published documents.
   - `pre('save')` rejects saving modifications to any previously published document with `403`.
   - `pre(['findOneAndUpdate', 'updateOne', 'updateMany'])` inspects matching documents and throws `403` if any matched document is `PUBLISHED`.
   - `pre(['findOneAndDelete', 'deleteOne', 'deleteMany'])` (both query and document hooks) throws `403` if any matched document is `PUBLISHED`.
3. **Frontend Read-Only Enforcement:**
   - [ContentDetailsPage.jsx](frontend/src/pages/ContentDetailsPage.jsx) and [EditContentPage.jsx](frontend/src/pages/EditContentPage.jsx) display [ImmutabilityBanner.jsx](frontend/src/components/ImmutabilityBanner.jsx) and hide all edit/delete/submit/publish/reject controls when `status === 'PUBLISHED'`.

---

## 6. Database Design (6 MongoDB Collections)

Full ER diagram, relation table, and `mongosh` verification queries are maintained in [collections-diagram.md](collections-diagram.md) and [collections-diagram.svg](collections-diagram.svg).

| Collection | Key Fields & Indexes | Purpose |
| --- | --- | --- |
| `users` | `_id`, `name`, `email` (unique), `password` (`select: false`), `role` (immutable), `active`, `lastLoginAt`, `version` | User identity, auth, and RBAC |
| `contents` | `_id`, `contentNo` (unique `PUB-YYYY-NNNNNN`), `title`, `body`, `author` (immutable), embedded `authorRef`, `status`, `rejectionReason`, embedded `decision`, embedded `history[]`, `submittedAt`, `publishedAt`, `publishedBy`, `rejectedAt`, `rejectedBy`, `version`; compound indexes `{ author: 1, status: 1, updatedAt: -1 }` and `{ status: 1, submittedAt: -1 }` | Core publishing workflow & timeline |
| `counters` | `_id` (`contentNo-YYYY`), `seq` | Atomic `$inc` ID generator |
| `audit_logs` | `_id`, `action`, `actor { userId, email, role }`, `entityType`, `entityId`, `details`, `at`; index `{ entityType: 1, entityId: 1, at: -1 }` | Append-only security & audit log (`403` on update/delete) |
| `revoked_tokens` | `_id`, `jti` (unique), `userId`, `revokedAt`, `expiresAt` (TTL index `expireAfterSeconds: 0`) | Server-side JWT logout revocation |
| `workflow_config` | `_id` (`PUBLISHING_WORKFLOW`), `maxDraftsPerAuthor` (`50`), `minRejectionReasonLength` (`3`), `updatedBy`, `updatedAt` | Live editorial policy configuration |

---

## 7. REST API Reference

**Base URL:** `/api`  
**Auth Header:** `Authorization: Bearer <token>`  
**Standard Error Format:** `{ "success": false, "message": "...", "details": [...] }`

### Health Check
- `GET /api/health` → `200` `{ success: true, status: "ok", service: "fsd28-content-publishing-backend", database: "connected", timestamp }`

### Authentication (`/api/auth`)
- `POST /api/auth/register`
  - Body: `{ name, email, password, role?: "AUTHOR" | "EDITOR", editorInviteCode? }`
  - Returns: `201` `{ success: true, token, user }` (`403` on invalid role or wrong/missing `editorInviteCode`; `409` on duplicate email)
- `POST /api/auth/login`
  - Body: `{ email, password }`
  - Returns: `200` `{ success: true, token, user }` (`401` on invalid credentials)
- `POST /api/auth/logout` *(Protected)*
  - Returns: `200` `{ success: true, message: "Logged out and session token revoked." }`
- `GET /api/auth/me` *(Protected)*
  - Returns: `200` `{ success: true, user }`

### Author Content (`/api/content`)
- `POST /api/content` *(`AUTHOR`)* — Body `{ title, body }` → `201` `{ success: true, content }` (assigns `contentNo`, status `DRAFT`)
- `GET /api/content/my?status=` *(`AUTHOR`)* → `200` `{ success: true, items, counts }`
- `GET /api/content/:id` *(Owner `AUTHOR` or `EDITOR` on non-draft)* → `200` `{ success: true, content }`
- `PUT /api/content/:id` *(Owner `AUTHOR`, `DRAFT` or `REJECTED`)* — Body `{ title, body }` → `200` (`403` if `PUBLISHED`)
- `DELETE /api/content/:id` *(Owner `AUTHOR`, `DRAFT` or `REJECTED`)* → `200` `{ success: true, deletedId }` (`403` if `PUBLISHED`)
- `PATCH /api/content/:id/submit` *(Owner `AUTHOR`, `DRAFT` or `REJECTED`)* → `200` (`403` if `PUBLISHED`)

### Editor Workflow & Administration (`/api/editor`)
- `GET /api/editor/submissions` *(`EDITOR`)* → `200` `{ success: true, items, counts }`
- `GET /api/editor/content?status=SUBMITTED|PUBLISHED|REJECTED` *(`EDITOR`)* → `200` `{ success: true, items, counts }` (`403` if `status=DRAFT`)
- `PATCH /api/editor/content/:id/publish` *(`EDITOR`)* → `200` `{ success: true, content }` (`403` if already `PUBLISHED`; `400` if not `SUBMITTED`)
- `PATCH /api/editor/content/:id/reject` *(`EDITOR`)* — Body `{ rejectionReason }` → `200` `{ success: true, content }` (`403` if `PUBLISHED`; `400` if not `SUBMITTED` or reason too short)
- `GET /api/editor/audit-logs?entityType=&action=&limit=` *(`EDITOR`)* → `200` `{ success: true, items }`
- `GET /api/editor/config` *(`EDITOR`)* → `200` `{ success: true, config }`
- `PUT /api/editor/config` *(`EDITOR`)* — Body `{ maxDraftsPerAuthor?, minRejectionReasonLength? }` → `200` `{ success: true, config }`

---

## 8. Frontend Architecture & Page Guide

- **API Client ([api.js](frontend/src/services/api.js)):** Axios instance configured with `VITE_API_URL`, `60000ms` timeout (handles Render free-tier cold starts), automatic JWT Bearer injection, and automatic session cleanup on `401`.
- **Session & Route Protection:** [AuthContext.jsx](frontend/src/context/AuthContext.jsx) hydrates the current user from `/api/auth/me` on boot (never trusting `localStorage` roles) and revokes the token server-side on `logout()`. [ProtectedRoute.jsx](frontend/src/routes/ProtectedRoute.jsx) and [RoleRedirect.jsx](frontend/src/routes/RoleRedirect.jsx) enforce role routing.

### Implemented Pages
| Route | Page Component | Role | Purpose |
| --- | --- | --- | --- |
| `/login` | `LoginPage` | Public | Sign in and redirect by role |
| `/register` | `RegisterPage` | Public | Register as `AUTHOR` or `EDITOR` (with invite code) |
| `/author/dashboard` | `AuthorDashboardPage` | `AUTHOR` | Dynamic status counters + recent items |
| `/author/create` | `CreateContentPage` | `AUTHOR` | Draft / preview editor with Save Draft & Submit |
| `/author/edit/:id` | `EditContentPage` | `AUTHOR` | Edit `DRAFT`/`REJECTED` (shows rejection feedback; read-only lock if `PUBLISHED`) |
| `/author/content` | `MyContentPage` | `AUTHOR` | Filter tabs (`ALL`, `DRAFT`, `SUBMITTED`, `PUBLISHED`, `REJECTED`), search, actions |
| `/editor/dashboard` | `EditorDashboardPage` | `EDITOR` | Editorial metrics + recent submissions + quick Publish/Reject |
| `/editor/submissions`, `/editor/review/:id` | `SubmissionReviewPage` | `EDITOR` | Pending review queue & single-article inspection |
| `/editor/published` | `PublishedContentPage` | `EDITOR` | Immutable published archive |
| `/editor/rejected` | `RejectedContentPage` | `EDITOR` | Rejected submissions with feedback |
| `/editor/audit-logs` | `AuditLogsPage` | `EDITOR` | Append-only audit trail + `workflow_config` editor |
| `/content/:id` | `ContentDetailsPage` | `AUTHOR`, `EDITOR` | Full read/action view with [ContentTimeline.jsx](frontend/src/components/ContentTimeline.jsx) & [ImmutabilityBanner.jsx](frontend/src/components/ImmutabilityBanner.jsx) |

---

## 9. Testing & Quality Assurance

### Automated Test Suites
1. **Backend Integration Tests (`cd backend && npm test`):**
   - Uses Jest + Supertest + `mongodb-memory-server` (**2 suites, 15/15 tests passing**).
   - [auth.test.js](backend/tests/auth.test.js) (8 tests): registration, password hashing, `EDITOR` invite-code check, role manipulation rejection (`403`), duplicate email (`409`), login/wrong password (`401`), missing/invalid JWT (`401`), logout revocation (`401` on reuse).
   - [workflow.test.js](backend/tests/workflow.test.js) (7 tests): RBAC isolation, cross-author isolation, full workflow + `contentNo` + `history[]`, validation & draft deletion & `SUBMITTED` lock, append-only `audit_logs` & `workflow_config`, **critical `403` immutability** across API & Mongoose layers, and WiredTiger disk-backed restart persistence.
2. **Frontend Component & Workflow Tests (`cd frontend && npm test`):**
   - Uses Vitest + React Testing Library + `jsdom` (**2 files, 8/8 tests passing**).
   - [auth.test.jsx](frontend/src/tests/auth.test.jsx) (3 tests): login validation, role redirects, error banner, `EDITOR` invite code reveal & validation.
   - [rbac-and-immutability.test.jsx](frontend/src/tests/rbac-and-immutability.test.jsx) (5 tests): `ProtectedRoute` redirects, dynamic `AuthorDashboardPage` stats, read-only `PUBLISHED` enforcement in `ContentDetailsPage` & `EditContentPage`, `REJECTED` feedback & resubmission, `EditorDashboardPage` rejection modal validation.

### Postman API Collection
- Located in [postman/PublishFlow.postman_collection.json](postman/PublishFlow.postman_collection.json) with local ([PublishFlow-Local.postman_environment.json](postman/PublishFlow-Local.postman_environment.json)) and production ([PublishFlow-Production.postman_environment.json](postman/PublishFlow-Production.postman_environment.json)) environments.
- Runs sequentially (folders `01` through `08`), automatically capturing `authorToken`, `editorToken`, `contentId`, and `deletableContentId`.

---

## 10. Deployment & Operations Guide

### Environment Variables Checklist

| Service | Variable | Example / Requirement |
| --- | --- | --- |
| **Render (`backend`)** | `NODE_ENV` | `production` |
| **Render (`backend`)** | `PORT` | `5000` |
| **Render (`backend`)** | `MONGO_URI` | `mongodb+srv://<user>:<url-encoded-pass>@<cluster>.mongodb.net/fsd28_content_workflow?retryWrites=true&w=majority` |
| **Render (`backend`)** | `JWT_SECRET` | Strong 32+ character random string |
| **Render (`backend`)** | `JWT_EXPIRES_IN` | `7d` |
| **Render (`backend`)** | `EDITOR_INVITE_CODE` | Secret code required for `EDITOR` registration |
| **Render (`backend`)** | `FRONTEND_URL` | `https://content-publishing-workflow-system.vercel.app` |
| **Vercel (`frontend`)** | `VITE_API_URL` | `https://content-publishing-workflow-system.onrender.com/api` |

### Troubleshooting Notes
- **Render Atlas Connection Error:** Ensure MongoDB Atlas **Network Access** includes `0.0.0.0/0` and URL-encode special characters like `@` (`%40`) in the database password.
- **Render Free-Tier Cold Starts:** First request after ~15 minutes of inactivity may take 30–50 seconds; Axios timeout is set to `60000ms` to accommodate warm-up.
- **Visiting Backend Root `/`:** `GET /` returns `404 Route not found: GET /` by design; use `/api/health` to verify backend + database health.
- **Vercel Direct Route Refresh `404`:** Handled by [frontend/vercel.json](frontend/vercel.json) rewrites (`/(.*) -> /index.html`).
