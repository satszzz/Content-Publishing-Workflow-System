# Content Publishing Workflow System (PublishFlow)


> **Assignment ID:** FSD-28 | **Organization:** T.I.M.E. Placement Training Programme  
> **Live Site:** https://content-publishing-workflow-system.vercel.app  
> **Full Technical Documentation:** [DOCUMENTATION.md](DOCUMENTATION.md) | **Database ERD:** [collections-diagram.md](collections-diagram.md)

## 1. Project Overview

**PublishFlow** is a production-ready full-stack Content Publishing Workflow System built with the MERN stack (MongoDB, Express.js, React.js, Node.js). It enables **Authors** to draft, edit, and submit articles for editorial review, while **Editors** review submissions, publish approved articles, or reject them with actionable feedback.

The system strictly enforces **JWT authentication**, **server-side role-based access control (RBAC)**, **MongoDB database persistence**, and **post-publication immutability** so that published content can never be edited, deleted, or resubmitted through the UI or direct API requests.

---

## 2. Live Deployment Links

- **Live Frontend URL (Vercel):** https://content-publishing-workflow-system.vercel.app
- **Live Backend URL (Render):** https://content-publishing-workflow-system.onrender.com
- **Backend Health Check:** https://content-publishing-workflow-system.onrender.com/api/health

---

## 3. Key Features

- **Secure Authentication:** Registration and login with `bcryptjs` password hashing and signed JWT tokens.
- **Protected Editor Registration:** Assigning the `EDITOR` role requires a server-validated `EDITOR_INVITE_CODE`; arbitrary role manipulation is rejected with `403 Forbidden`.
- **Author Studio:** Dashboard with dynamic status counts (`Total`, `Draft`, `Submitted`, `Published`, `Rejected`), rich draft/preview editor, submission workflow, and revision flow for rejected content.
- **Editorial Workspace:** Dashboard with pending queue metrics, individual submission review view, one-click Publish (with lock confirmation), and Reject modal requiring feedback.
- **Critical Business Rule — Post-Publication Immutability:** Published articles are permanently read-only and enforced at both the service/controller layer (`403 Forbidden`) and Mongoose schema middleware layer.
- **Responsive SaaS UI:** Built with React, Vite, Tailwind CSS, Lucide icons, toast notifications, loading states, empty states, and confirmation dialogs.

---

## 4. Technologies Used

| Layer | Technologies |
| --- | --- |
| **Frontend** | React 18, Vite, JavaScript, Tailwind CSS, React Router DOM, Axios, Lucide React |
| **Backend** | Node.js, Express.js, Mongoose, JSON Web Token (`jsonwebtoken`), `bcryptjs`, `dotenv`, `cors` |
| **Database** | MongoDB / MongoDB Atlas |
| **Testing** | Jest, Supertest, `mongodb-memory-server` (Backend) · Vitest, React Testing Library, `jsdom` (Frontend) · Postman |
| **Deployment** | Vercel (Frontend), Render (Backend), MongoDB Atlas (Database) |

---

## 5. User Roles and Permissions

| Capability | `AUTHOR` | `EDITOR` |
| --- | --- | --- |
| Register & Log In | Yes | Yes (requires `EDITOR_INVITE_CODE`) |
| Create Draft Content | Yes | No (`403`) |
| View Own Content & Status | Yes | N/A |
| View Another Author's Content | No (`403`) | Yes (non-`DRAFT` only) |
| Edit `DRAFT` or `REJECTED` Content | Yes (owner only) | No (`403`) |
| Delete `DRAFT` or `REJECTED` Content | Yes (owner only) | No (`403`) |
| Submit / Resubmit Content | Yes (owner only) | No (`403`) |
| View All Submitted / Published / Rejected | No (`403`) | Yes |
| Publish or Reject `SUBMITTED` Content | No (`403`) | Yes |
| Edit / Delete / Resubmit `PUBLISHED` Content | **Blocked (`403`)** | **Blocked (`403`)** |

---

## 6. Content Workflow

```text
AUTHOR creates content
        │
        ▼
      DRAFT
        │
        ▼  (Author submits)
    SUBMITTED
        │
        ▼  (Editor reviews)
   ┌────┴────────────┐
   ▼                 ▼
PUBLISHED         REJECTED (with rejectionReason)
   │                 │
   ▼                 ▼
READ ONLY        AUTHOR EDITS
(IMMUTABLE)          │
                     ▼
                 RESUBMIT ──▶ SUBMITTED
```

Valid statuses stored in MongoDB: `DRAFT`, `SUBMITTED`, `PUBLISHED`, `REJECTED`.

---

## 7. Critical Business Rule — Post-Publication Immutability

Once an editor marks content as `PUBLISHED`:

1. The author **cannot** edit its `title` or `body` (`PUT /api/content/:id` → `403 Forbidden`).
2. The author **cannot** delete it (`DELETE /api/content/:id` → `403 Forbidden`).
3. The author **cannot** submit it again (`PATCH /api/content/:id/submit` → `403 Forbidden`).
4. The editor **cannot** modify, republish, or reject it (`PATCH /api/editor/content/:id/publish` or `/reject` → `403 Forbidden`).
5. **Defense in Depth:** In addition to controller/service checks, Mongoose `pre('save')`, `pre(['findOneAndUpdate', 'updateOne', 'updateMany'])`, and `pre(['findOneAndDelete', 'deleteOne', 'deleteMany'])` hooks reject any direct database mutation or deletion of `PUBLISHED` documents with HTTP `403`.

---

## 8. Database Schema (MongoDB / Mongoose — 6 Collections)

> See [collections-diagram.md](collections-diagram.md) and [collections-diagram.svg](collections-diagram.svg) for the full visual ER diagram, embedded subdocument definitions, and `mongosh` verification queries.

![FSD-28 MongoDB Collections ERD](collections-diagram.svg)

### 1. `users` Collection (`User`)
- `name`: `String` (required, 2–100 chars)
- `email`: `String` (required, unique, lowercase, trimmed)
- `password`: `String` (required, min 6 chars, bcrypt-hashed, `select: false`)
- `role`: `String` (`'AUTHOR' | 'EDITOR'`, default `'AUTHOR'`, `immutable: true`)
- `active`: `Boolean` (default `true`)
- `lastLoginAt`: `Date` (nullable)
- `createdAt`, `updatedAt`: `Date` (Mongoose timestamps), `version`: `Number`

### 2. `contents` Collection (`Content`)
- `contentNo`: `String` (unique sequential ID e.g. `PUB-2026-000001`, `immutable: true`)
- `title`: `String` (required, 3–200 chars)
- `body`: `String` (required, 10–50,000 chars)
- `author`: `ObjectId` ref `User` (required, indexed, `immutable: true`)
- `authorRef`: Embedded extended reference `{ userId, name }`
- `status`: `String` (`'DRAFT' | 'SUBMITTED' | 'PUBLISHED' | 'REJECTED'`, default `'DRAFT'`, indexed)
- `rejectionReason`: `String` (default `''`, max 1000 chars)
- `decision`: Embedded `{ outcome, by: { userId, name, role }, reason, at }` (nullable)
- `history`: Embedded array of `{ action, fromStatus, toStatus, performedBy: { userId, name, role }, remarks, at }`
- `submittedAt`, `publishedAt`, `publishedBy`, `rejectedAt`, `rejectedBy`
- `createdAt`, `updatedAt`: `Date` (Mongoose timestamps), `version`: `Number`

### 3. `counters` Collection (`Counter`)
- `_id`: `String` (e.g. `contentNo-2026`), `seq`: `Number` — atomic `$inc` sequence generator.

### 4. `audit_logs` Collection (`AuditLog`)
- Append-only security & workflow log (`action`, `actor { userId, email, role }`, `entityType`, `entityId`, `details`, `at`). Mutations and deletions are blocked via Mongoose pre-hooks (`403`).

### 5. `revoked_tokens` Collection (`RevokedToken`)
- `jti` (unique JWT ID), `userId`, `revokedAt`, `expiresAt` with a MongoDB **TTL index** (`expireAfterSeconds: 0`) so logged-out JWTs are rejected immediately and auto-purged on expiry.

### 6. `workflow_config` Collection (`WorkflowConfig`)
- Singleton (`_id: 'PUBLISHING_WORKFLOW'`) holding `maxDraftsPerAuthor`, `minRejectionReasonLength`, `updatedBy { userId, name }`, `updatedAt`.

Indexes: `{ author: 1, status: 1, updatedAt: -1 }`, `{ status: 1, submittedAt: -1 }`, `{ entityType: 1, entityId: 1, at: -1 }`, and TTL `{ expiresAt: 1 }`.

---

## 9. API Endpoint Documentation

Base URL: `/api`

### Health Check
- `GET /api/health` — Returns service and MongoDB connection status (`200 OK`).

### Authentication
| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `POST` | `/api/auth/register` | Public | Register `AUTHOR` (default) or `EDITOR` (requires `editorInviteCode`) |
| `POST` | `/api/auth/login` | Public | Authenticate user and return JWT + user profile |
| `POST` | `/api/auth/logout` | Authenticated | Revoke current JWT `jti` in `revoked_tokens` |
| `GET` | `/api/auth/me` | Authenticated | Return current user profile from MongoDB |

### Author Content APIs
| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `POST` | `/api/content` | `AUTHOR` | Create new content as `DRAFT` |
| `GET` | `/api/content/my` | `AUTHOR` | List own content (`?status=`) + dynamic status counts |
| `GET` | `/api/content/:id` | Owner `AUTHOR` / `EDITOR` (non-draft) | Retrieve single content document |
| `PUT` | `/api/content/:id` | Owner `AUTHOR` | Edit `DRAFT` or `REJECTED` content (`403` if `PUBLISHED`) |
| `DELETE` | `/api/content/:id` | Owner `AUTHOR` | Delete `DRAFT` or `REJECTED` content (`403` if `PUBLISHED`) |
| `PATCH` | `/api/content/:id/submit` | Owner `AUTHOR` | Submit `DRAFT` or `REJECTED` content (`403` if `PUBLISHED`) |

### Editor APIs
| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `GET` | `/api/editor/submissions` | `EDITOR` | List all `SUBMITTED` items + summary counts |
| `GET` | `/api/editor/content` | `EDITOR` | List all `SUBMITTED`, `PUBLISHED`, `REJECTED` items (`?status=`) |
| `PATCH` | `/api/editor/content/:id/publish` | `EDITOR` | Publish `SUBMITTED` content & lock permanently (`403` if already `PUBLISHED`) |
| `PATCH` | `/api/editor/content/:id/reject` | `EDITOR` | Reject `SUBMITTED` content with `rejectionReason` (`403` if `PUBLISHED`) |
| `GET` | `/api/editor/audit-logs` | `EDITOR` | Retrieve append-only audit trail (`?entityType=`) |
| `GET` | `/api/editor/config` | `EDITOR` | Retrieve `workflow_config` rules |
| `PUT` | `/api/editor/config` | `EDITOR` | Update `workflow_config` rules (`maxDraftsPerAuthor`, `minRejectionReasonLength`) |

---

## 10. Project Folder Structure

```text
Satszzz/
├── backend/
│   ├── config/
│   │   ├── db.js
│   │   └── env.js
│   ├── controllers/
│   │   ├── authController.js
│   │   ├── contentController.js
│   │   └── editorController.js
│   ├── middleware/
│   │   ├── authMiddleware.js
│   │   └── errorMiddleware.js
│   ├── models/
│   │   ├── AuditLog.js
│   │   ├── Content.js
│   │   ├── Counter.js
│   │   ├── RevokedToken.js
│   │   ├── User.js
│   │   └── WorkflowConfig.js
│   ├── routes/
│   │   ├── authRoutes.js
│   │   ├── contentRoutes.js
│   │   └── editorRoutes.js
│   ├── services/
│   │   ├── auditService.js
│   │   ├── authService.js
│   │   └── contentService.js
│   ├── tests/
│   │   ├── auth.test.js
│   │   ├── setup.js
│   │   └── workflow.test.js
│   ├── utils/
│   │   ├── AppError.js
│   │   └── constants.js
│   ├── .env.example
│   ├── app.js
│   ├── jest.config.js
│   ├── package.json
│   └── server.js
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   ├── context/
│   │   ├── hooks/
│   │   ├── layouts/
│   │   ├── pages/
│   │   ├── routes/
│   │   ├── services/
│   │   ├── tests/
│   │   ├── utils/
│   │   ├── App.jsx
│   │   ├── index.css
│   │   └── main.jsx
│   ├── .env.example
│   ├── README.md
│   ├── index.html
│   ├── package.json
│   ├── postcss.config.js
│   ├── tailwind.config.js
│   ├── vercel.json
│   └── vite.config.js
├── postman/
│   ├── PublishFlow-Local.postman_environment.json
│   ├── PublishFlow-Production.postman_environment.json
│   └── PublishFlow.postman_collection.json
├── .gitignore
├── DOCUMENTATION.md
├── README.md
├── collections-diagram.md
├── collections-diagram.svg
└── render.yaml
```

---

## 11. Environment Variables

### Backend (`backend/.env`)
```env
PORT=5000
NODE_ENV=development
MONGO_URI=mongodb://127.0.0.1:27017/fsd28_content_workflow
JWT_SECRET=replace_with_a_strong_random_secret_at_least_32_chars
JWT_EXPIRES_IN=7d
EDITOR_INVITE_CODE=replace_with_secure_editor_invite_code
FRONTEND_URL=http://localhost:5173
```

### Frontend (`frontend/.env`)
```env
VITE_API_URL=http://localhost:5000/api
```

---

## 12. Installation Instructions

```bash
# 1. Install backend dependencies
cd backend
npm install
cp .env.example .env

# 2. Install frontend dependencies
cd ../frontend
npm install
cp .env.example .env
```

Update `backend/.env` with your MongoDB connection string (`MONGO_URI`), a strong `JWT_SECRET`, and your chosen `EDITOR_INVITE_CODE`.

---

## 13. Local Development Instructions

Run MongoDB locally (or configure a MongoDB Atlas URI in `backend/.env`), then start both servers:

```bash
# Terminal 1 — Backend (http://localhost:5000)
cd backend
npm run dev

# Terminal 2 — Frontend (http://localhost:5173)
cd frontend
npm run dev
```

To create a production build of the frontend:
```bash
cd frontend
npm run build
```

---

## 14. Testing Instructions

The project includes both **backend** (Jest + Supertest + `mongodb-memory-server`) and **frontend** (Vitest + React Testing Library) automated test suites, plus a sequential Postman collection in [postman/](postman/):

```bash
# Backend integration tests (15 tests)
cd backend
npm test

# Frontend component & workflow tests (8 tests)
cd ../frontend
npm test
```

Tests verify:
- Registration, login, duplicate email rejection, password hashing, missing/invalid JWT rejection.
- Secure `EDITOR` invite-code verification and rejection of arbitrary role manipulation.
- Author/Editor RBAC boundaries and cross-author ownership isolation.
- Complete workflow transitions (`DRAFT` → `SUBMITTED` → `REJECTED` → `SUBMITTED` → `PUBLISHED`).
- **Critical Immutability:** `403 Forbidden` on all API and direct Mongoose attempts to edit, delete, resubmit, republish, or reject `PUBLISHED` content.
- Persistence across database shutdown and restart.

---

## 15. Deployment Instructions

### Step 1: MongoDB Atlas
1. Create a free cluster in MongoDB Atlas.
2. Create a database user and allow network access (`0.0.0.0/0` for Render, or Render's outbound IPs).
3. Copy the connection string (`mongodb+srv://...`) for `MONGO_URI`.

### Step 2: Backend on Render
1. Push this repository to GitHub.
2. Create a new **Web Service** on Render (or import `render.yaml`).
3. Set **Root Directory** to `backend`, **Build Command** to `npm install`, **Start Command** to `npm start`, and **Health Check Path** to `/api/health`.
4. Add environment variables: `NODE_ENV=production`, `MONGO_URI`, `JWT_SECRET`, `JWT_EXPIRES_IN=7d`, `EDITOR_INVITE_CODE`, and `FRONTEND_URL` (your Vercel URL).

### Step 3: Frontend on Vercel
1. Import the same GitHub repository in Vercel.
2. Set **Root Directory** to `frontend` and framework preset to **Vite** (`npm run build`, output `dist`).
3. Add environment variable `VITE_API_URL=https://your-backend-service.onrender.com/api`.
4. Deploy (`frontend/vercel.json` handles React Router SPA rewrites automatically).
5. Copy the deployed Vercel URL back into Render's `FRONTEND_URL` environment variable and redeploy/save if needed.
