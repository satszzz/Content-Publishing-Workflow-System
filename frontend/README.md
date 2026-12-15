# PublishFlow — Content Publishing Workflow System (Frontend)

> **Assignment ID:** FSD-28 | **Organization:** T.I.M.E. Placement Training Programme  
> **Full-Stack Repository:** https://github.com/satszzz/Content-Publishing-Workflow-System

## Live Deployment

- **Live Frontend (Vercel):** https://content-publishing-workflow-system.vercel.app
- **Live Backend API (Render):** https://content-publishing-workflow-system.onrender.com
- **Backend Health Check:** https://content-publishing-workflow-system.onrender.com/api/health

---

## Overview

React + Vite + Tailwind CSS frontend for **PublishFlow (FSD-28)**, providing role-based dashboards and workflows for **Authors** and **Editors**:

- **Author Studio:** Create drafts, preview content, submit for editorial review, revise and resubmit rejected articles, and view published articles in read-only mode.
- **Editorial Workspace:** Review pending submissions, publish approved articles (permanently locking them as immutable), reject submissions with mandatory feedback, inspect the append-only audit trail, and configure workflow rules.

## Tech Stack

- **Framework:** React 18 + Vite
- **Styling:** Tailwind CSS
- **Routing:** React Router DOM v7
- **HTTP Client:** Axios (JWT Bearer interceptor + automatic 401 session handling)
- **Icons:** Lucide React

## Pages

- `/login` & `/register` — Authentication with role-based redirection (`AUTHOR` vs `EDITOR` with invite code)
- `/author/dashboard`, `/author/create`, `/author/edit/:id`, `/author/content`
- `/editor/dashboard`, `/editor/submissions`, `/editor/review/:id`, `/editor/published`, `/editor/rejected`, `/editor/audit-logs`
- `/content/:id` — Shared read/action view with workflow history timeline and published immutability banner

## Environment Variables

Create a `.env` file from `.env.example`:

```env
VITE_API_URL=http://localhost:5000/api
```

For production on Vercel, set `VITE_API_URL` to your Render API base URL (`https://content-publishing-workflow-system.onrender.com/api`).

## Local Setup

```bash
npm install
cp .env.example .env
npm run dev
```

Build for production:

```bash
npm run build
```
