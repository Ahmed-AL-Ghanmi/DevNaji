# DEVNAJI Backend — API Documentation & Hostinger Deployment Guide

## 1. REST API Documentation (`/api/v1`)

### Authentication
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/auth/csrf` | Public | Issues CSRF cookie & returns `csrfToken` |
| `POST` | `/api/v1/auth/login` | Public (Rate-limited, CSRF) | Verifies bcrypt password, creates DB session, sets `HttpOnly` cookie |
| `POST` | `/api/v1/auth/logout` | Authenticated (CSRF) | Deletes DB session & clears cookies |
| `GET` | `/api/v1/auth/me` | Authenticated | Returns current user & CSRF token |
| `POST` | `/api/v1/auth/reset-password` | Authenticated (CSRF) | Updates password & clears `must_reset_password` flag |

### Projects
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/projects` | Public | Lists published projects ordered by `sort_order, created_at` |
| `GET` | `/api/v1/projects/:id` | Public | Gets a published project by ID |
| `POST` | `/api/v1/projects` | `admin`, `editor` (CSRF) | Creates a new project |
| `PUT` | `/api/v1/projects/:id` | `admin`, `editor` (CSRF) | Updates an existing project |
| `DELETE` | `/api/v1/projects/:id` | `admin` (CSRF) | Deletes a project |

### Reviews
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/reviews` | Public | Lists `approved` reviews only |
| `POST` | `/api/v1/reviews` | Public | Submits a review (always forced to `pending`) |
| `GET` | `/api/v1/admin/reviews` | `admin`, `editor`, `viewer` | Lists all reviews (`pending`, `approved`, `hidden`) |
| `PUT` | `/api/v1/reviews/:id` | `admin`, `editor` (CSRF) | Updates review status or AR/EN/TR translations |
| `DELETE` | `/api/v1/reviews/:id` | `admin` (CSRF) | Deletes a review |

### Inquiries, Clients, Tasks & Audit Logs
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/inquiries` | Public | Saves inquiry from contact form / chat widget |
| `GET` | `/api/v1/admin/inquiries` | `admin`, `editor`, `viewer` | Lists all inquiries |
| `PUT` | `/api/v1/admin/inquiries/:id` | `admin`, `editor` (CSRF) | Updates inquiry status / links to client |
| `GET/POST/PUT/DELETE` | `/api/v1/admin/clients` | `admin`/`editor` (`DELETE`: `admin`) | Full Client CRM CRUD |
| `GET/POST/PUT/DELETE` | `/api/v1/admin/tasks` | `admin`/`editor` (`DELETE`: `admin`) | Project task tracking CRUD |
| `GET` | `/api/v1/admin/audit-logs` | `admin` | Views security & administrative audit trail |

---

## 2. Hostinger Deployment Guide (Step-by-Step)

### Step 1: Create MySQL Database in Hostinger hPanel
1. Open **hPanel → Databases → Management**.
2. Create a new MySQL database (e.g. `u123456_devnaji`) and a dedicated user (`u123456_admin`) with a strong password.
3. Grant **All Privileges** on that database to the user.

### Step 2: Configure Node.js Application in Hostinger
1. Open **hPanel → Advanced → Node.js** (or **Websites → Manage → Node.js**).
2. Set **Node.js Version** to `18.x` or `20.x`+.
3. Set **Application Root** to `backend` (or upload `backend/` and the static frontend files).
4. Set **Application Startup File** to `src/server.js`.
5. Add Environment Variables (from `backend/.env.example`):
   - `NODE_ENV=production`
   - `PORT=3000` *(or the port assigned by Hostinger)*
   - `CORS_ORIGIN=https://devnaji.com,https://www.devnaji.com`
   - `DB_HOST=127.0.0.1` *(or Hostinger MySQL host)*
   - `DB_NAME=u123456_devnaji`
   - `DB_USER=u123456_admin`
   - `DB_PASSWORD=<your-db-password>`
   - `SESSION_SECRET=<64-byte-random-hex>`
   - `COOKIE_SECURE=true`

### Step 3: Run Migrations, Seed Admin & Migrate Firebase Data
Via Hostinger SSH / Terminal inside `backend/`:
```bash
npm install --production
npm run migrate
npm run seed:admin -- --name "Ahmed Al-Ghanmi" --email "your-admin@devnaji.com" --password "TempStrongPassword123!"
npm run migrate:firebase
```
*(Log in to `https://devnaji.com/login.html` immediately after seeding; you will be prompted to set a permanent password because `must_reset_password=1`.)*

### Step 4: Reverse Proxy & HTTPS (`.htaccess`)
In Hostinger, ensure **SSL (Force HTTPS)** is enabled in hPanel, and route `/api/` requests to your Node.js app port if serving static files from `public_html`:
```apache
RewriteEngine On
RewriteRule ^api/(.*)$ http://127.0.0.1:3000/api/$1 [P,L]
```

---

## 3. Backup & Rollback Guide

### MySQL Backup
```bash
mysqldump -u u123456_admin -p u123456_devnaji > backup_$(date +%F).sql
```
### Rollback to Firebase
1. Keep Firebase project `devnaji-6cbc3` untouched until MySQL is verified in production.
2. To roll back, restore the pre-migration `js/firebase-wrapper.js`, `index.html`, `login.html`, `admin.html` from `backup_pre_stage1.zip` (or `git checkout`).
