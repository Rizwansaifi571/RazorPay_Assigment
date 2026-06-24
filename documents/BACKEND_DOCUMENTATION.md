# BACKEND DOCUMENTATION
## Razorpay Reimbursement Management System

---

## Table of Contents

1. [Project Overview](#1-project-overview)
2. [Tech Stack](#2-tech-stack)
3. [Folder Structure](#3-folder-structure)
4. [Architecture Explanation](#4-architecture-explanation)
5. [Database Design](#5-database-design)
6. [Authentication System](#6-authentication-system)
7. [Authorization (RBAC)](#7-authorization-rbac)
8. [API Documentation](#8-api-documentation)
9. [Postman Testing Guide](#9-postman-testing-guide)
10. [Complete End-to-End Workflow](#10-complete-end-to-end-workflow)
11. [Business Rules](#11-business-rules)
12. [Edge Cases & Error Handling](#12-edge-cases--error-handling)
13. [Derived Status Logic](#13-derived-status-logic)
14. [Security Measures](#14-security-measures)
15. [Design Decisions](#15-design-decisions)
16. [Interview Questions & Answers](#16-interview-questions--answers)
17. [API Testing Checklist](#17-api-testing-checklist)
18. [Submission Summary](#18-submission-summary)

---

## 1. Project Overview

### Purpose

This application is an enterprise-grade **Reimbursement Management System** built as part of a Razorpay backend engineering assignment. It enables employees of an organization to submit expense reimbursement requests, which are then reviewed and approved through a strict, ordered multi-level approval hierarchy.

### Business Problem Solved

In organizations, expense reimbursement workflows are prone to:
- **Approval bypassing** — employees getting reimbursed without proper managerial sign-off
- **Audit trail gaps** — no record of who approved what, and when
- **Role confusion** — anyone being able to view or approve any request

This system solves all three by enforcing:
1. A strict sequential approval pipeline
2. An immutable append-only approval audit trail
3. Role-Based Access Control (RBAC) on every endpoint

### Roles Involved

| Role | Code | Description |
|------|------|-------------|
| Employee | `EMP` | Submits reimbursement requests |
| Reporting Manager | `RM` | First-level approver; approves/rejects their direct subordinates' requests |
| Accounts Payable Executive | `APE` | Second-level approver; processes RM-approved requests |
| Chief Financial Officer | `CFO` | Final approver; also manages user roles and assignments |

### Reimbursement Approval Workflow

```
EMP submits request
       |
       v
  [RM reviews]
  APPROVED --> [APE reviews]
  REJECTED --> Workflow ends
                   |
              APPROVED --> [CFO reviews]
              REJECTED --> Workflow ends
                                |
                           APPROVED --> FULLY APPROVED
                           REJECTED --> Workflow ends
```

> **Important:** From the EMP's perspective, a reimbursement is considered `APPROVED` as soon as both RM and APE have approved it. CFO approval is an optional final stage visible in the CFO queue.

---

## 2. Tech Stack

| Layer | Technology | Details |
|---|---|---|
| Runtime | Node.js | v22.x (requires >= 20.10.2) |
| Framework | Express.js | v4.19.2 — minimal, unopinionated HTTP framework |
| Database | PostgreSQL | Hosted on Supabase; accessed via connection pool |
| ORM / Query Builder | Raw SQL | Parameterized queries via `node-postgres` (`pg`) |
| Authentication | JWT + HTTP-only Cookies | `jsonwebtoken` v9; cookies managed by `cookie-parser` |
| Password Security | bcrypt | saltRounds=10; `bcrypt` v6 |
| Authorization | Custom RBAC Middleware | Role-based guards using `requireRole(...roles)` |
| Migration Tool | Custom Node.js Script | `scripts/migrate.js` reads and executes raw `.sql` files |
| Environment Management | dotenv | `.env` file loaded via `dotenv` v16 |
| Development Server | `node --watch` | Native Node.js file watcher (no nodemon required) |

---

## 3. Folder Structure

```
razorpay-assignment/
├── src/
│   ├── app.js                    # Express app setup, middleware mounting, route wiring, global error handler
│   ├── server.js                 # HTTP server entry point — binds app to port
│   ├── config/
│   │   └── env.js                # Loads .env; throws on missing DATABASE_URL or JWT_SECRET
│   ├── controllers/
│   │   ├── onboarding.controller.js
│   │   ├── role.controller.js
│   │   ├── employee.controller.js
│   │   └── reimbursement.controller.js
│   ├── services/
│   │   ├── auth.service.js
│   │   ├── role.service.js
│   │   ├── employee.service.js
│   │   └── reimbursement.service.js
│   ├── repositories/
│   │   ├── user.repository.js
│   │   ├── employee.repository.js
│   │   └── reimbursement.repository.js
│   ├── middleware/
│   │   ├── auth.js               # verifyAuth — JWT cookie extraction and verification
│   │   └── rbac.js               # requireRole — role-based access guard
│   ├── routes/
│   │   ├── onboarding.routes.js
│   │   ├── role.routes.js
│   │   ├── employee.routes.js
│   │   └── reimbursement.routes.js
│   ├── db/
│   │   └── pool.js               # PostgreSQL connection pool (singleton)
│   └── utils/
│       └── response.js           # sendSuccess() and sendError() helpers
├── migrations/
│   └── 001_create_tables.sql     # Single migration file — all 4 tables
├── scripts/
│   ├── migrate.js                # Reads and executes SQL migration files in order
│   └── seed.js                   # Seeds CFO root account with bcrypt-hashed password
├── seeds/                        # Reserved for additional seed files
├── .env                          # Secret environment variables (gitignored)
├── .env.example                  # Template for .env
├── .gitignore
├── package.json
├── README.md
└── test_e2e.ps1                  # PowerShell E2E test suite (28 tests, all passing)
```

### Folder Responsibilities

| Folder | Responsibility |
|--------|---------------|
| `controllers/` | Parse HTTP requests; call service layer; return exact JSON responses. Contains **no** business logic. |
| `services/` | All business rules, validations, and orchestration logic. Throws typed errors with HTTP status codes. |
| `repositories/` | Raw SQL queries via parameterized statements. Single source of truth for database I/O. |
| `middleware/` | Stateless HTTP-level concerns — JWT verification and RBAC role enforcement. |
| `routes/` | Declare route paths; attach middleware chains and controllers. |
| `config/` | Load and validate environment variables at startup. |
| `utils/` | Shared helpers — standardized JSON response wrappers. |
| `db/` | PostgreSQL connection pool singleton shared across all repositories. |
| `migrations/` | Raw SQL DDL files executed in alphabetical order by the migrate script. |
| `scripts/` | One-time operational scripts: migration runner and data seeder. |

---

## 4. Architecture Explanation

### Request Flow

```
HTTP Request
     |
     v
  Router (route match + method)
     |
     v
  verifyAuth Middleware (JWT cookie check)
     |
     v
  requireRole Middleware (RBAC check)
     |
     v
  Controller (parse req.body / req.params)
     |
     v
  Service (business logic + validation)
     |
     v
  Repository (parameterized SQL query)
     |
     v
  PostgreSQL Database
     |
     v
  Repository (return rows)
     |
     v
  Service (transform / throw errors)
     |
     v
  Controller (sendSuccess / sendError)
     |
     v
HTTP Response
```

### Why Controllers Are Thin

Controllers only have three jobs:
1. Extract data from `req.body`, `req.params`, or `req.user`
2. Call the service layer
3. Return a JSON response via `sendSuccess()` or `sendError()`

This makes controllers trivially testable and prevents business logic from leaking into the HTTP layer.

### Why Services Contain Business Logic

Services are where all decisions happen:
- Input validation (is title present? is amount positive?)
- State machine enforcement (is RM first? is APE next?)
- Authorization checks that depend on data (is this EMP assigned to this RM?)
- Error throwing with specific HTTP status codes

This layer is completely decoupled from HTTP — it does not know about `req` or `res`.

### Why Repositories Handle SQL

Repositories are the only place that talks to the database. This means:
- SQL is isolated and easy to audit
- All queries use parameterized statements (preventing SQL injection)
- If the database changes, only repositories need to change

### Why Middleware Handles Auth and RBAC

Middleware intercepts requests before they reach controllers. This means:
- Authentication (`verifyAuth`) is enforced at the network boundary
- Role checks (`requireRole`) happen before any business logic runs
- A misconfigured route cannot accidentally expose protected functionality

---

## 5. Database Design

### Table: `users`

| Column | Data Type | Constraints |
|--------|-----------|-------------|
| `id` | UUID | PRIMARY KEY, DEFAULT `gen_random_uuid()` |
| `name` | VARCHAR(255) | NOT NULL |
| `email` | VARCHAR(255) | UNIQUE, NOT NULL |
| `password_hash` | TEXT | NOT NULL |
| `role` | VARCHAR(10) | NOT NULL, DEFAULT `'EMP'`, CHECK IN (`EMP`, `RM`, `APE`, `CFO`) |
| `created_at` | TIMESTAMPTZ | DEFAULT `NOW()` |

**Purpose:** Central identity store for all system users. Roles are stored directly on the user record for fast lookups in RBAC checks.

---

### Table: `employee_manager`

| Column | Data Type | Constraints |
|--------|-----------|-------------|
| `id` | UUID | PRIMARY KEY, DEFAULT `gen_random_uuid()` |
| `employee_id` | UUID | NOT NULL, FK → `users(id)` ON DELETE CASCADE |
| `manager_id` | UUID | NOT NULL, FK → `users(id)` ON DELETE CASCADE |

**Unique Constraint:** `UNIQUE(employee_id)` — one employee can have at most one RM.

**Purpose:** Maps which `EMP` reports to which `RM`. This normalized junction table allows the system to:
- Quickly look up all EMPs under a given RM
- Enforce the one-RM-per-EMP constraint at the database level
- Cascade deletes if a user is removed

---

### Table: `reimbursements`

| Column | Data Type | Constraints |
|--------|-----------|-------------|
| `id` | UUID | PRIMARY KEY, DEFAULT `gen_random_uuid()` |
| `employee_id` | UUID | NOT NULL, FK → `users(id)` ON DELETE CASCADE |
| `title` | VARCHAR(255) | NOT NULL |
| `description` | TEXT | nullable |
| `amount` | NUMERIC(12,2) | NOT NULL |
| `status` | VARCHAR(10) | NOT NULL, DEFAULT `'PENDING'`, CHECK IN (`PENDING`, `APPROVED`, `REJECTED`) |
| `created_at` | TIMESTAMPTZ | DEFAULT `NOW()` |

**Purpose:** Stores the reimbursement request submitted by an EMP. The `status` column stores the raw database status (always `PENDING` since derived status is computed from the approvals table at query time for EMP view).

---

### Table: `reimbursement_approvals`

| Column | Data Type | Constraints |
|--------|-----------|-------------|
| `id` | UUID | PRIMARY KEY, DEFAULT `gen_random_uuid()` |
| `reimbursement_id` | UUID | NOT NULL, FK → `reimbursements(id)` ON DELETE CASCADE |
| `approver_id` | UUID | NOT NULL, FK → `users(id)` |
| `approver_role` | VARCHAR(10) | NOT NULL, CHECK IN (`RM`, `APE`, `CFO`) |
| `decision` | VARCHAR(10) | NOT NULL, CHECK IN (`APPROVED`, `REJECTED`) |
| `created_at` | TIMESTAMPTZ | DEFAULT `NOW()` |

**Purpose:** Append-only audit log of every approval action taken on a reimbursement. This design choice ensures:

- **Immutability:** Past decisions cannot be silently overwritten
- **Auditability:** Every actor, every decision, and every timestamp is permanently recorded
- **State machine enforcement:** The service layer reads this table to determine what the next allowed action is
- **Derived status:** The EMP's visible status is computed from this table using SQL `CASE WHEN` logic, not stored anywhere

---

## 6. Authentication System

### Registration Flow

```
POST /rest/onboardings/register
        |
        v
1. Validate fields present (name, email, password)
        |
        v
2. Validate email ends with @org.com
        |
        v
3. Check for duplicate email in users table
        |
        v
4. Hash password with bcrypt (saltRounds=10)
        |
        v
5. INSERT into users with role='EMP'
        |
        v
6. Return 201 { userId, name, email, role }
```

### Login Flow

```
POST /rest/onboardings/login
        |
        v
1. Validate fields present (email, password)
        |
        v
2. Validate email ends with @org.com
        |
        v
3. Fetch user by email
        |
        v
4. bcrypt.compare(plainPassword, storedHash)
        |
        v
5. Generate JWT: sign({ userId, email, role }, JWT_SECRET, { expiresIn: '24h' })
        |
        v
6. Set HTTP-only cookie: 'auth_token' = <JWT>
        |
        v
7. Return 200 { userId, name, email, role }
```

### JWT Payload Structure

```json
{
  "userId": "uuid-of-user",
  "email": "user@org.com",
  "role": "EMP",
  "iat": 1234567890,
  "exp": 1234654290
}
```

### Cookie Configuration

```js
res.cookie('auth_token', token, {
  httpOnly: true,      // Inaccessible to client-side JS — XSS protection
  maxAge: 86400000     // 24 hours in milliseconds
});
```

### Auth Middleware (`verifyAuth`)

```
Incoming Request
       |
       v
Read req.cookies.auth_token
       |
  Missing? --> 401 Unauthorized
       |
  Present
       v
jwt.verify(token, JWT_SECRET)
       |
  Invalid/Expired? --> 401 Unauthorized
       |
  Valid
       v
req.user = decoded payload
       |
       v
next() -- passes to next middleware or controller
```

---

## 7. Authorization (RBAC)

### `requireRole(...roles)` Middleware

```js
const requireRole = (...roles) => {
  return (req, res, next) => {
    if (!req.user || !req.user.role)   → 401 Unauthorized
    if (!roles.includes(req.user.role)) → 403 Forbidden
    next();
  };
};
```

### Role Access Matrix

| Endpoint | EMP | RM | APE | CFO |
|----------|-----|----|-----|-----|
| `POST /rest/onboardings/register` | ✅ Public | ✅ Public | ✅ Public | ✅ Public |
| `POST /rest/onboardings/login` | ✅ Public | ✅ Public | ✅ Public | ✅ Public |
| `POST /rest/onboardings/logout` | ✅ Public | ✅ Public | ✅ Public | ✅ Public |
| `POST /rest/roles/assign` | ❌ 403 | ❌ 403 | ❌ 403 | ✅ |
| `GET /rest/employees` | ❌ 403 | ✅ (subordinates only) | ✅ (EMP+RM) | ✅ (all) |
| `POST /rest/employees/assign` | ❌ 403 | ❌ 403 | ❌ 403 | ✅ |
| `DELETE /rest/employees/assign` | ❌ 403 | ❌ 403 | ❌ 403 | ✅ |
| `POST /rest/reimbursements` | ✅ | ❌ 403 | ❌ 403 | ❌ 403 |
| `GET /rest/reimbursements` | ✅ (own) | ✅ (pending queue) | ✅ (RM-approved queue) | ✅ (APE-approved queue) |
| `PATCH /rest/reimbursements` | ❌ 403 | ✅ (first reviewer) | ✅ (after RM) | ✅ (after APE) |
| `GET /rest/reimbursements/:userId` | ❌ 403 | ✅ (own subordinates) | ✅ (any EMP) | ✅ (any EMP) |

---

## 8. API Documentation

### POST /rest/onboardings/register

**Purpose:** Register a new user. All new users are assigned the `EMP` role by default.

**Allowed Roles:** Public (no authentication required)

**Request:**
```http
POST /rest/onboardings/register
Content-Type: application/json

{
  "name": "Alice Smith",
  "email": "alice@org.com",
  "password": "Pass123"
}
```

**Success Response (201):**
```json
{
  "status": "success",
  "data": {
    "userId": "fa48df1c-771e-40bd-a650-f0eb4f882291",
    "name": "Alice Smith",
    "email": "alice@org.com",
    "role": "EMP"
  }
}
```

**Error Responses:**

| Condition | Status | Message |
|-----------|--------|---------|
| Missing name/email/password | 400 | `Name, email and password are required` |
| Non @org.com email | 400 | `Invalid email domain` |
| Email already exists | 409 | `Email already registered` |

---

### POST /rest/onboardings/login

**Purpose:** Authenticate a user and receive a session cookie.

**Allowed Roles:** Public

**Request:**
```http
POST /rest/onboardings/login
Content-Type: application/json

{
  "email": "cfo@org.com",
  "password": "CFO#ORG@April2026"
}
```

**Success Response (200):**
```json
{
  "status": "success",
  "data": {
    "userId": "cd1a71f1-aa2d-4e7a-90f2-1d69b5eb43d4",
    "name": "CFO",
    "email": "cfo@org.com",
    "role": "CFO"
  }
}
```
> Sets HTTP-only cookie: `auth_token=<JWT>`

**Error Responses:**

| Condition | Status | Message |
|-----------|--------|---------|
| Missing email/password | 400 | `Email and password are required` |
| Non @org.com email | 400 | `Invalid email domain` |
| User not found | 401 | `Invalid credentials` |
| Wrong password | 401 | `Invalid credentials` |

---

### POST /rest/onboardings/logout

**Purpose:** Clear the session cookie.

**Allowed Roles:** Public

**Request:**
```http
POST /rest/onboardings/logout
```

**Success Response (200):**
```json
{
  "status": "success",
  "data": {
    "message": "Logged out"
  }
}
```

---

### POST /rest/roles/assign

**Purpose:** CFO assigns a role to any user.

**Allowed Roles:** CFO only

**Request:**
```http
POST /rest/roles/assign
Content-Type: application/json

{
  "userId": "a29434ef-58c8-415a-9865-f29fa38ffc8f",
  "role": "RM"
}
```

**Success Response (200):**
```json
{
  "status": "success",
  "data": {
    "userId": "a29434ef-58c8-415a-9865-f29fa38ffc8f",
    "role": "RM"
  }
}
```

**Error Responses:**

| Condition | Status | Message |
|-----------|--------|---------|
| Not CFO | 403 | `Forbidden` |
| Invalid role value | 400 | `Invalid role` |
| User not found | 404 | `User not found` |

---

### GET /rest/employees

**Purpose:** List employees. The result is filtered based on the caller's role.

**Allowed Roles:** RM, APE, CFO

**Visibility Logic:**
- **RM** → Only EMPs assigned to them via `employee_manager` (with `role='EMP'` filter)
- **APE** → All users with `role IN ('EMP', 'RM')`
- **CFO** → All users in the system

**Success Response (200):**
```json
{
  "status": "success",
  "data": {
    "users": [
      {
        "userId": "fa48df1c-771e-40bd-a650-f0eb4f882291",
        "name": "Alice Smith",
        "email": "alice@org.com",
        "role": "EMP"
      }
    ]
  }
}
```

**Error Responses:**

| Condition | Status | Message |
|-----------|--------|---------|
| EMP calls this | 403 | `Forbidden` |
| No auth cookie | 401 | `Unauthorized` |

---

### POST /rest/employees/assign

**Purpose:** CFO assigns an EMP to a specific RM.

**Allowed Roles:** CFO only

**Request:**
```http
POST /rest/employees/assign
Content-Type: application/json

{
  "empUserId": "fa48df1c-771e-40bd-a650-f0eb4f882291",
  "rmUserId": "a29434ef-58c8-415a-9865-f29fa38ffc8f"
}
```

**Success Response (201):**
```json
{
  "status": "success",
  "data": {
    "empUserId": "fa48df1c-771e-40bd-a650-f0eb4f882291",
    "rmUserId": "a29434ef-58c8-415a-9865-f29fa38ffc8f"
  }
}
```

**Error Responses:**

| Condition | Status | Message |
|-----------|--------|---------|
| empUserId == rmUserId | 400 | `EMP and RM cannot be the same user` |
| empUserId user not found | 404 | `User not found` |
| empUserId not an EMP | 400 | `Target user is not an EMP` |
| rmUserId user not found | 404 | `User not found` |
| rmUserId not an RM | 400 | `Target user is not an RM` |
| EMP already assigned | 409 | `EMP already has an RM assigned` |

---

### DELETE /rest/employees/assign

**Purpose:** CFO removes an EMP → RM assignment.

**Allowed Roles:** CFO only

**Request:**
```http
DELETE /rest/employees/assign
Content-Type: application/json

{
  "empUserId": "fa48df1c-771e-40bd-a650-f0eb4f882291",
  "rmUserId": "a29434ef-58c8-415a-9865-f29fa38ffc8f"
}
```

**Success Response (200):**
```json
{
  "status": "success",
  "data": {
    "message": "Assignment removed"
  }
}
```

**Error Responses:**

| Condition | Status | Message |
|-----------|--------|---------|
| Assignment not found | 404 | `Assignment not found` |

---

### POST /rest/reimbursements

**Purpose:** EMP submits a new reimbursement request. Auto-sets status to `PENDING`.

**Allowed Roles:** EMP only

**Request:**
```http
POST /rest/reimbursements
Content-Type: application/json

{
  "title": "Team Dinner",
  "description": "Q2 team event expenses",
  "amount": 2500
}
```

**Success Response (201):**
```json
{
  "status": "success",
  "data": {
    "reimbursementId": "a48df4c0-7d66-4d41-a23c-f70542cfa9b2",
    "title": "Team Dinner",
    "description": "Q2 team event expenses",
    "amount": 2500,
    "status": "PENDING"
  }
}
```

**Error Responses:**

| Condition | Status | Message |
|-----------|--------|---------|
| Missing title | 400 | `Title is required` |
| Amount = 0 or negative | 400 | `Amount must be positive` |
| Non-EMP caller | 403 | `Forbidden` |

---

### GET /rest/reimbursements

**Purpose:** Fetch reimbursements. Each role sees a different filtered queue.

**Allowed Roles:** All authenticated roles

**Visibility Logic:**

| Role | Returns |
|------|---------|
| EMP | All their own reimbursements with derived status |
| RM | Subordinate EMPs' reimbursements with NO RM approval yet (clean queue) |
| APE | Reimbursements with RM `APPROVED` and no APE action yet |
| CFO | Reimbursements with APE `APPROVED` and no rejection anywhere |

**Success Response (200):**
```json
{
  "status": "success",
  "data": {
    "reimbursements": [
      {
        "title": "Team Dinner",
        "description": "Q2 team event expenses",
        "amount": 2500,
        "status": "APPROVED"
      }
    ]
  }
}
```

---

### PATCH /rest/reimbursements

**Purpose:** RM/APE/CFO approves or rejects a reimbursement. Enforces strict sequential ordering.

**Allowed Roles:** RM, APE, CFO

**Request:**
```http
PATCH /rest/reimbursements
Content-Type: application/json

{
  "reimbursementId": "a48df4c0-7d66-4d41-a23c-f70542cfa9b2",
  "status": "APPROVED"
}
```

**Success Response (200):**
```json
{
  "status": "success",
  "data": {
    "reimbursementId": "a48df4c0-7d66-4d41-a23c-f70542cfa9b2",
    "decision": "APPROVED",
    "approverRole": "RM"
  }
}
```

**State Machine Rules:**

| Condition | Status | Message |
|-----------|--------|---------|
| Missing reimbursementId or status | 400 | `reimbursementId and status are required` |
| Invalid status value | 400 | `Invalid status value` |
| Reimbursement not found | 404 | `Reimbursement not found` |
| Any rejection already exists | 422 | `Reimbursement already rejected` |
| RM: any approval row already exists | 409 | `Already reviewed` |
| RM: EMP not their subordinate | 403 | `Forbidden` |
| APE: already reviewed | 409 | `Already reviewed` |
| APE: RM hasn't approved yet | 422 | `RM approval required first` |
| CFO: already reviewed | 409 | `Already reviewed` |
| CFO: APE hasn't approved yet | 422 | `APE approval required first` |

---

### GET /rest/reimbursements/:userId

**Purpose:** View all reimbursements of a specific EMP, visible only to their superiors.

**Allowed Roles:** All authenticated (but EMP is blocked from viewing others)

**Path Parameter:** `:userId` — the UUID of the target EMP

**Access Rules:**
- **EMP** → Always 403
- **RM** → Only if target EMP is assigned to them
- **APE** → Any EMP
- **CFO** → Any EMP

**Success Response (200):**
```json
{
  "status": "success",
  "data": {
    "reimbursements": [
      {
        "title": "Team Dinner",
        "description": "Q2 event",
        "amount": 2500,
        "status": "APPROVED"
      }
    ]
  }
}
```

**Error Responses:**

| Condition | Status | Message |
|-----------|--------|---------|
| EMP caller | 403 | `Access denied` |
| Target user not found | 404 | `User not found` |
| Target is not an EMP | 400 | `Target user is not an EMP` |
| RM not the target's manager | 403 | `Access denied` |

---

## 9. Postman Testing Guide

### Prerequisites
1. Set base URL: `http://localhost:7002`
2. Enable **"Send cookies automatically"** in Postman settings
3. Use a single Postman collection so cookies persist across requests

---

### Step 1: Login as CFO

**Method:** `POST`
**URL:** `{{base_url}}/rest/onboardings/login`
**Body (JSON):**
```json
{
  "email": "cfo@org.com",
  "password": "CFO#ORG@April2026"
}
```
**Expected Response:** `200` with `auth_token` cookie set

> Save `data.userId` as `CFO_ID`

---

### Step 2: Register Alice (EMP)

**Method:** `POST`
**URL:** `{{base_url}}/rest/onboardings/register`
**Body (JSON):**
```json
{
  "name": "Alice",
  "email": "alice@org.com",
  "password": "Pass123"
}
```
**Expected Response:** `201`

> Save `data.userId` as `ALICE_ID`

---

### Step 3: Register Bob (future RM)

```json
{
  "name": "Bob",
  "email": "bob@org.com",
  "password": "Pass123"
}
```
> Save `data.userId` as `BOB_ID`

---

### Step 4: Register Carol (future APE)

```json
{
  "name": "Carol",
  "email": "carol@org.com",
  "password": "Pass123"
}
```
> Save `data.userId` as `CAROL_ID`

---

### Step 5: Assign Bob as RM (CFO cookie required)

**Method:** `POST`
**URL:** `{{base_url}}/rest/roles/assign`
```json
{
  "userId": "{{BOB_ID}}",
  "role": "RM"
}
```

---

### Step 6: Assign Carol as APE

```json
{
  "userId": "{{CAROL_ID}}",
  "role": "APE"
}
```

---

### Step 7: Assign Alice to Bob

**Method:** `POST`
**URL:** `{{base_url}}/rest/employees/assign`
```json
{
  "empUserId": "{{ALICE_ID}}",
  "rmUserId": "{{BOB_ID}}"
}
```

---

### Step 8: Login as Alice

```json
{
  "email": "alice@org.com",
  "password": "Pass123"
}
```

---

### Step 9: Alice Creates Reimbursement

**Method:** `POST`
**URL:** `{{base_url}}/rest/reimbursements`
```json
{
  "title": "Team Dinner",
  "description": "Q2 event",
  "amount": 2500
}
```
> Save `data.reimbursementId` as `R_ID`

---

### Step 10: Login as Bob → GET Queue → RM Approves

Login, then GET `{{base_url}}/rest/reimbursements` — verify Team Dinner is visible.

**PATCH** to approve:
```json
{
  "reimbursementId": "{{R_ID}}",
  "status": "APPROVED"
}
```

---

### Step 11: Login as Carol → GET Queue → APE Approves

Same pattern — verify it appears in APE queue after RM approval.

```json
{
  "reimbursementId": "{{R_ID}}",
  "status": "APPROVED"
}
```

---

### Step 12: Login as CFO → GET Queue → CFO Approves

Same pattern — verify it appears in CFO queue after APE approval.

---

### Step 13: Login as Alice → Verify Final Status

`GET {{base_url}}/rest/reimbursements`

**Expected:**
```json
{
  "status": "success",
  "data": {
    "reimbursements": [
      { "title": "Team Dinner", "status": "APPROVED" }
    ]
  }
}
```

---

## 10. Complete End-to-End Workflow

### Step 1: CFO Login
- **Action:** `POST /rest/onboardings/login`
- **DB Change:** Session cookie issued; no DB write

### Step 2: Create Users
- **Action:** `POST /rest/onboardings/register` × 3
- **DB Change:** 3 rows inserted into `users` with `role='EMP'`

### Step 3: Assign Roles
- **Action:** `POST /rest/roles/assign` × 2
- **DB Change:** `users.role` updated to `'RM'` for Bob, `'APE'` for Carol

### Step 4: Assign EMP to RM
- **Action:** `POST /rest/employees/assign`
- **DB Change:** 1 row inserted into `employee_manager (employee_id=ALICE, manager_id=BOB)`

### Step 5: Create Reimbursement
- **Action:** `POST /rest/reimbursements`
- **DB Change:** 1 row inserted into `reimbursements (status='PENDING')`

### Step 6: RM Approval
- **Action:** `PATCH /rest/reimbursements` with status=`APPROVED`
- **DB Change:** 1 row inserted into `reimbursement_approvals (approver_role='RM', decision='APPROVED')`

### Step 7: APE Approval
- **Action:** `PATCH /rest/reimbursements` with status=`APPROVED`
- **DB Change:** 1 row inserted into `reimbursement_approvals (approver_role='APE', decision='APPROVED')`

> At this point, Alice sees `status: "APPROVED"` (derived from RM + APE approval rows)

### Step 8: CFO Approval
- **Action:** `PATCH /rest/reimbursements` with status=`APPROVED`
- **DB Change:** 1 row inserted into `reimbursement_approvals (approver_role='CFO', decision='APPROVED')`

### Step 9: Final Employee View
- **Action:** `GET /rest/reimbursements` as Alice
- **Result:** `status: "APPROVED"` derived from RM + APE approvals via SQL CASE WHEN

---

## 11. Business Rules

### User & Authentication Rules

| Rule | Enforcement Point |
|------|-------------------|
| Email must end with `@org.com` | `auth.service.js` → `register()` and `login()` |
| All fields required for register | `onboarding.controller.js` |
| All fields required for login | `onboarding.controller.js` |
| Duplicate emails rejected | `user.repository.js` + DB UNIQUE constraint |
| New users always start as EMP | `auth.service.js` → hardcoded `role: 'EMP'` |
| Passwords hashed with bcrypt (saltRounds=10) | `auth.service.js` |

### Role & Assignment Rules

| Rule | Enforcement Point |
|------|-------------------|
| Only CFO can assign roles | `requireRole('CFO')` on route |
| Role must be one of: EMP, RM, APE, CFO | `role.service.js` |
| Only CFO can assign EMP to RM | `requireRole('CFO')` on route |
| EMP and RM cannot be the same user | `employee.controller.js` |
| `empUserId` must be an EMP | `employee.service.js` → `assignRM()` |
| `rmUserId` must be an RM | `employee.service.js` → `assignRM()` |
| One EMP can have at most one RM | DB UNIQUE constraint + `employee.service.js` |
| Only CFO can remove assignments | `requireRole('CFO')` on route |

### Reimbursement Rules

| Rule | Enforcement Point |
|------|-------------------|
| Only EMP can create reimbursements | `requireRole('EMP')` on route |
| Title is required | `reimbursement.service.js` → `createReimbursement()` |
| Amount must be > 0 | `reimbursement.service.js` → `createReimbursement()` |
| New reimbursements start as PENDING | `reimbursement.repository.js` hardcoded |

### Approval Workflow Rules

| Rule | Enforcement Point |
|------|-------------------|
| RM must be the first and only first reviewer (no prior approval rows at all) | `reimbursement.service.js` → `approvals.length > 0` check |
| RM must be the direct manager of the EMP | `employee.repository.js` → `getAssignment()` |
| APE can only act after RM APPROVED | `reimbursement.service.js` → `roleApprovals['RM'].decision !== 'APPROVED'` |
| CFO can only act after APE APPROVED | `reimbursement.service.js` → `roleApprovals['APE'].decision !== 'APPROVED'` |
| Each role can only act once | `roleApprovals[role]` existence check → 409 |
| Once rejected, no further action allowed | `approvals.some(a => a.decision === 'REJECTED')` → 422 |
| EMP cannot approve anything | `requireRole('RM','APE','CFO')` on PATCH route |

### Visibility Rules

| Rule | Enforcement Point |
|------|-------------------|
| EMP cannot view employee list | `requireRole('RM','APE','CFO')` on GET /employees |
| RM sees only their subordinates in employee list | `getEmployeesForRM()` with JOIN + `role='EMP'` filter |
| RM queue shows only unreviewed subordinate requests | SQL `NOT EXISTS` for RM/APE/REJECTED |
| APE queue shows only RM-approved requests without APE action | SQL `NOT EXISTS` for APE + REJECTED |
| CFO queue shows only APE-approved requests without REJECTED | SQL `NOT EXISTS` for REJECTED |
| EMP cannot view other EMPs' reimbursements | `reimbursement.service.js` → EMP role check → 403 |
| RM can only view their own subordinates' reimbursements | `employee.repository.js` → `getAssignment()` check |

---

## 12. Edge Cases & Error Handling

| Scenario | Status Code | Exact Message |
|----------|-------------|---------------|
| Missing name/email/password in register | 400 | `Name, email and password are required` |
| Missing email/password in login | 400 | `Email and password are required` |
| Non @org.com email domain | 400 | `Invalid email domain` |
| Email already registered | 409 | `Email already registered` |
| Wrong password | 401 | `Invalid credentials` |
| User not found on login | 401 | `Invalid credentials` |
| No auth cookie present | 401 | `Unauthorized` |
| Invalid or expired JWT | 401 | `Unauthorized` |
| Role not allowed for endpoint | 403 | `Forbidden` |
| Missing title in reimbursement | 400 | `Title is required` |
| Amount = 0 or negative | 400 | `Amount must be positive` |
| Missing reimbursementId in PATCH | 400 | `reimbursementId and status are required` |
| Missing status in PATCH | 400 | `reimbursementId and status are required` |
| Invalid status value (not APPROVED/REJECTED) | 400 | `Invalid status value` |
| Reimbursement not found by ID | 404 | `Reimbursement not found` |
| Role not in valid list for role assign | 400 | `Invalid role` |
| User not found by ID | 404 | `User not found` |
| EMP → RM same user | 400 | `EMP and RM cannot be the same user` |
| empUserId not an EMP | 400 | `Target user is not an EMP` |
| rmUserId not an RM | 400 | `Target user is not an RM` |
| EMP already has RM assigned | 409 | `EMP already has an RM assigned` |
| Assignment not found on delete | 404 | `Assignment not found` |
| RM: any approval already exists | 409 | `Already reviewed` |
| RM: not the EMP's manager | 403 | `Forbidden` |
| APE: already reviewed | 409 | `Already reviewed` |
| APE: RM not approved first | 422 | `RM approval required first` |
| CFO: already reviewed | 409 | `Already reviewed` |
| CFO: APE not approved first | 422 | `APE approval required first` |
| Reimbursement already rejected | 422 | `Reimbursement already rejected` |
| Target of /:userId not an EMP | 400 | `Target user is not an EMP` |
| Target /:userId not found | 404 | `User not found` |
| EMP accessing /:userId | 403 | `Access denied` |
| RM accessing non-subordinate /:userId | 403 | `Access denied` |
| Unhandled server error | 500 | `Internal server error` |

---

## 13. Derived Status Logic

### Why Status Is Not Stored

Storing status as a mutable field creates risk: it can drift out of sync with the actual approval records, especially under concurrent updates. It also doesn't tell you *who* approved it or *when*.

### How Status Is Derived

For the EMP's `GET /rest/reimbursements` view, status is computed in SQL using a `CASE WHEN` expression against the `reimbursement_approvals` table:

```sql
CASE
  WHEN EXISTS (
    SELECT 1 FROM reimbursement_approvals a
    WHERE a.reimbursement_id = r.id
      AND a.decision = 'REJECTED'
  ) THEN 'REJECTED'

  WHEN EXISTS (
    SELECT 1 FROM reimbursement_approvals a
    WHERE a.reimbursement_id = r.id
      AND a.approver_role = 'RM' AND a.decision = 'APPROVED'
  ) AND EXISTS (
    SELECT 1 FROM reimbursement_approvals a
    WHERE a.reimbursement_id = r.id
      AND a.approver_role = 'APE' AND a.decision = 'APPROVED'
  ) THEN 'APPROVED'

  ELSE 'PENDING'
END AS status
```

### Status Definitions

| Derived Status | Condition |
|----------------|-----------|
| `REJECTED` | **Any** approval row contains `decision = 'REJECTED'` |
| `APPROVED` | RM has approved **AND** APE has approved (CFO not required) |
| `PENDING` | All other cases — no final decision reached yet |

### Examples

| Approval Rows Present | Derived Status |
|-----------------------|----------------|
| None | PENDING |
| RM=APPROVED | PENDING |
| RM=APPROVED, APE=APPROVED | **APPROVED** |
| RM=APPROVED, APE=APPROVED, CFO=APPROVED | **APPROVED** |
| RM=REJECTED | REJECTED |
| RM=APPROVED, APE=REJECTED | REJECTED |
| RM=APPROVED, APE=APPROVED, CFO=REJECTED | REJECTED |

---

## 14. Security Measures

### 1. Password Hashing (bcrypt)
Passwords are never stored in plaintext. `bcrypt.hash(password, 10)` generates a salted hash. Even if the database is compromised, raw passwords cannot be recovered.

### 2. JWT Authentication
All protected routes require a valid JWT. The token is signed with `JWT_SECRET` and expires in 24 hours. Tampering with the token invalidates the signature.

### 3. HTTP-Only Cookies
The `auth_token` cookie is set with `httpOnly: true`, which means it cannot be read by browser JavaScript. This prevents XSS attacks from stealing session tokens.

### 4. Role-Based Access Control (RBAC)
Every endpoint explicitly declares which roles may access it. The `requireRole()` middleware enforces this at the HTTP boundary before any business logic runs.

### 5. Input Validation
All user inputs are validated at the service layer before touching the database:
- Required fields checked
- Email domain enforced
- Amount positivity enforced
- Status enum validated

### 6. SQL Injection Prevention
Every database query uses **parameterized statements** via `node-postgres`:
```js
pool.query('SELECT * FROM users WHERE email = $1', [email])
```
No user input is ever string-interpolated into SQL.

### 7. Centralized Error Handling
A global Express error handler in `app.js` catches any unhandled errors and returns:
```json
{ "status": "error", "message": "Internal server error" }
```
Stack traces are never leaked to clients.

### 8. Environment Variable Validation
`src/config/env.js` throws immediately if `DATABASE_URL` or `JWT_SECRET` are missing — the server refuses to start in a misconfigured state.

---

## 15. Design Decisions

### 1. Normalized Schema — `employee_manager` as a separate table
Instead of adding `manager_id` directly to the `users` table, we use a junction table. This allows:
- Clean separation between identity and organizational structure
- The `UNIQUE(employee_id)` constraint to enforce one-RM-per-EMP at the DB level
- Easy future extension to many-to-many if org structure changes

### 2. Approval Trail Table — `reimbursement_approvals`
Rather than boolean columns like `rm_approved`, `ape_approved`, `cfo_approved`, we store each decision as an independent row. This provides:
- Full audit trail with timestamps
- Immutable history (no update operations, only inserts)
- Ability to derive status mathematically without trusting a stored field
- Easy future addition of new approval stages

### 3. Repository Pattern
All SQL is isolated in repository files. Controllers and services never write raw SQL. This means:
- SQL is auditable in one place
- The database layer can be swapped without touching business logic
- Parameterized queries are consistently enforced

### 4. Service Layer for Business Logic
Services contain all rules and throw typed errors with HTTP status codes. Controllers only call services and translate results to HTTP responses. This separation:
- Makes business logic independently testable
- Prevents HTTP concerns from infecting business rules
- Makes the codebase readable to developers unfamiliar with Express

### 5. Derived Status for EMP View
The EMP's visible status is computed from approval rows at query time. This ensures the displayed status is always mathematically consistent with the audit trail — it can never be stale.

### 6. JWT in HTTP-Only Cookies
Instead of Bearer tokens in Authorization headers (which require client-side storage and are vulnerable to XSS), we use cookies:
- The browser sends them automatically on every request
- `httpOnly` prevents JavaScript access
- `maxAge` provides automatic expiry

---

## 16. Interview Questions & Answers

**Q1: Why did you choose the Repository Pattern?**

The Repository Pattern isolates all SQL in one place. If we switch from PostgreSQL to another database, only repository files change. Controllers and services remain untouched. It also makes business logic testable without a real database by allowing repository mocking.

---

**Q2: Why store approval history in a separate table instead of booleans in `reimbursements`?**

Booleans lose history. If I store `rm_approved=true`, I don't know when it was approved or who did it. The separate table gives us an immutable, append-only audit trail with full actor identity and timestamps — critical for financial systems.

---

**Q3: How does RBAC work in this system?**

The `requireRole(...roles)` function returns an Express middleware. It reads `req.user.role` (set by `verifyAuth` after JWT verification) and checks if the role is in the allowed list. If not, it returns 403. This middleware is chained on routes before controllers.

---

**Q4: Why derive reimbursement status instead of storing it?**

A stored status can drift out of sync. By deriving it from approval rows using SQL `CASE WHEN`, the displayed status is always mathematically guaranteed to reflect the actual state of the approval trail. There's no synchronization needed.

---

**Q5: How do you prevent SQL injection?**

All queries use parameterized statements: `pool.query('SELECT * FROM users WHERE id = $1', [id])`. User input is never interpolated into SQL strings.

---

**Q6: Why HTTP-only cookies instead of Bearer tokens?**

HTTP-only cookies cannot be read by JavaScript, preventing XSS-based token theft. Browsers send them automatically, so no client-side storage is needed. Bearer tokens in localStorage are vulnerable to script injection attacks.

---

**Q7: Why must RM be the first reviewer (no prior approvals allowed)?**

The business requirement states RM can only act if no approval row exists yet. This enforces that RM is strictly the entry point of the approval chain. Without this, an APE could theoretically insert an approval first, disrupting the ordered workflow.

---

**Q8: How does the RM authorization check work for approvals?**

Before inserting an RM approval, the service queries `employee_manager WHERE employee_id = $empId AND manager_id = $rmId`. If no row exists, the RM is not the EMP's manager and the request is rejected with 403.

---

**Q9: What happens if the same person tries to approve twice?**

The service checks `roleApprovals[user.role]` — if an approval row with that role already exists for this reimbursement, it throws a 409 "Already reviewed" error.

---

**Q10: How do you handle the case where a reimbursement is already rejected?**

At the start of every approval flow, the service checks `approvals.some(a => a.decision === 'REJECTED')`. If true, it throws 422 "Reimbursement already rejected" immediately, regardless of who is trying to approve.

---

**Q11: Why does EMP status show APPROVED after RM + APE, not requiring CFO?**

Per the assignment specification: `APPROVED = RM approved AND APE approved`. CFO approval is a final stage but not required for the EMP to see their request as APPROVED. This matches the stated business rule.

---

**Q12: How would you scale this system?**

- Add a connection pool limit to `pg` for high concurrency
- Extract the approval engine into a message queue (e.g., Bull + Redis) for async processing
- Add database indexes on `employee_manager.employee_id`, `reimbursement_approvals.reimbursement_id`
- Add caching for role lookups (Redis)
- Containerize with Docker for horizontal scaling

---

**Q13: Why does the env.js throw an error instead of logging and continuing?**

A missing `DATABASE_URL` or `JWT_SECRET` means the application cannot function securely. Failing fast with a thrown error prevents the server from starting in a broken state, which would result in misleading runtime errors later.

---

**Q14: What does the `UNIQUE(employee_id)` constraint in `employee_manager` enforce?**

It ensures one EMP can only be assigned to exactly one RM at a time. Without this, a CFO could accidentally assign the same EMP to multiple RMs, creating ambiguous approval routing.

---

**Q15: How does the APE queue filtering work?**

The SQL for APE uses `EXISTS (RM APPROVED row)` AND `NOT EXISTS (APE row)` AND `NOT EXISTS (REJECTED row)`. This means APE only sees requests that are ready for their review and haven't been rejected or already handled.

---

**Q16: Why is `bcrypt` saltRounds set to 10?**

Salt rounds of 10 is the current industry standard balance between security and performance. Higher values (12+) are more secure but add perceptible latency on login. For an assignment context, 10 is appropriate and matches common production defaults.

---

**Q17: What is the global error handler and why is it important?**

The global error handler in `app.js` is a 4-argument Express middleware `(err, req, res, next)`. It catches any unhandled errors that reach Express and returns a safe 500 response. Without it, Express would send a plain-text stack trace to the client.

---

**Q18: How would you add rate limiting to this API?**

Use `express-rate-limit` middleware on the auth routes:
```js
const rateLimit = require('express-rate-limit');
app.use('/rest/onboardings', rateLimit({ windowMs: 15*60*1000, max: 100 }));
```
This prevents brute-force attacks on login.

---

**Q19: Why do the RM queue queries also filter out APE approvals?**

Defense in depth. If an APE somehow inserted a row first (which the state machine should prevent), we don't want that broken state to hide the reimbursement from the RM's queue. The extra filter ensures RM never sees already-progressed requests.

---

**Q20: How does logout work? Is the JWT invalidated?**

Logout clears the `auth_token` cookie from the browser. The JWT itself is not invalidated server-side (no token blacklist). In production, a Redis-based token blacklist would be added. For this scope, cookie clearing is sufficient.

---

**Q21: What is the responsibility of `src/db/pool.js`?**

It creates a single PostgreSQL connection pool using `pg.Pool` with the `DATABASE_URL` from env. Exporting a singleton ensures all repositories share the same pool rather than creating new connections on every request.

---

**Q22: How do you handle the case where Dave (an EMP) is not assigned to any RM?**

Dave can still create reimbursements. However, no RM will see them in their queue (since the RM queue joins `employee_manager`). Dave's requests effectively wait indefinitely. A future improvement would be to warn the EMP if they have no assigned RM.

---

**Q23: Why is `String(empUserId) === String(rmUserId)` used for self-assignment check?**

JSON can send numbers or strings for IDs depending on the client. Using `String()` on both values ensures `5` and `"5"` are treated as equal. This prevents type coercion from bypassing the self-assignment validation.

---

**Q24: Why is the `/:userId` route defined before `GET /` in the router?**

Express matches routes in order. If `GET /` were defined first, it would match before `GET /:userId` since both start with `/`. Defining the specific route first ensures correct matching.

---

**Q25: How would you add unit tests to this project?**

- Use **Jest** as the test runner
- Mock repositories with `jest.mock()` to test services without a real database
- Test each service function independently with input permutations
- Add integration tests using `supertest` to test full HTTP flows
- The existing `test_e2e.ps1` covers end-to-end regression testing

---

## 17. API Testing Checklist

### Setup
- [ ] `npm install` completed
- [ ] `.env` configured with `DATABASE_URL`, `JWT_SECRET`, `PORT=7002`
- [ ] `npm run db:migrate` completed successfully
- [ ] `npm run db:seed-data` completed — CFO seeded
- [ ] `npm run dev` — server running on port 7002

### Registration & Authentication
- [ ] Register Alice with `alice@org.com` → 201
- [ ] Register Bob with `bob@org.com` → 201
- [ ] Register Carol with `carol@org.com` → 201
- [ ] Register with `user@gmail.com` → 400 Invalid email domain
- [ ] Register with missing fields → 400
- [ ] Register duplicate email → 409
- [ ] Login as CFO → 200 + cookie set
- [ ] Login with wrong password → 401
- [ ] Login with missing fields → 400
- [ ] Logout → 200 + cookie cleared

### Role Assignment
- [ ] CFO assigns Bob as RM → 200
- [ ] CFO assigns Carol as APE → 200
- [ ] EMP tries to assign role → 403
- [ ] CFO assigns invalid role → 400
- [ ] CFO assigns role to non-existent user → 404

### Employee Assignment
- [ ] CFO assigns Alice to Bob → 201
- [ ] CFO re-assigns Alice to Bob → 409 (already assigned)
- [ ] CFO self-assigns same user as EMP and RM → 400
- [ ] CFO assigns non-EMP as EMP → 400
- [ ] CFO assigns non-RM as RM → 400
- [ ] CFO removes Alice from Bob → 200
- [ ] CFO removes non-existent assignment → 404

### Reimbursement Creation
- [ ] Alice creates reimbursement → 201
- [ ] Alice creates reimbursement without title → 400
- [ ] Alice creates reimbursement with amount=0 → 400
- [ ] Alice creates reimbursement with negative amount → 400
- [ ] Bob (RM) tries to create reimbursement → 403

### RM Approval
- [ ] Bob sees Alice's reimbursement in queue → 200
- [ ] Bob approves → 200
- [ ] Bob tries to approve again → 409 Already reviewed
- [ ] Bob tries to approve non-subordinate request → 403

### APE Approval
- [ ] Carol sees RM-approved request in queue → 200
- [ ] Carol tries to approve before RM → 422 RM approval required first
- [ ] Carol approves → 200
- [ ] Carol tries to approve again → 409

### CFO Approval
- [ ] CFO sees APE-approved request in queue → 200
- [ ] CFO tries to approve before APE → 422 APE approval required first
- [ ] CFO approves → 200
- [ ] CFO tries to approve again → 409

### Final Employee View
- [ ] Alice sees `status: "APPROVED"` after RM + APE approval → 200
- [ ] Alice sees `status: "REJECTED"` after any rejection → 200

### Unauthorized Access
- [ ] Call any protected route with no cookie → 401
- [ ] Call any protected route with invalid JWT → 401
- [ ] EMP calls `GET /rest/employees` → 403
- [ ] EMP calls `PATCH /rest/reimbursements` → 403
- [ ] EMP calls `GET /rest/reimbursements/:userId` → 403

### Edge Cases
- [ ] APE tries to approve already-rejected reimbursement → 422
- [ ] Non-existent reimbursementId in PATCH → 404
- [ ] Missing reimbursementId in PATCH → 400
- [ ] Missing status in PATCH → 400
- [ ] Invalid status in PATCH → 400
- [ ] `GET /rest/reimbursements/<RM_ID>` → 400 Target user is not an EMP
- [ ] `GET /rest/reimbursements/00000000-0000-0000-0000-000000000000` → 404 User not found

---

## 18. Submission Summary

### Project: Reimbursement Management System

A fully functional enterprise backend API built in **Node.js + Express.js** with **PostgreSQL** as the data store. The system implements a strict **multi-level reimbursement approval workflow** (EMP → RM → APE → CFO) with complete **Role-Based Access Control (RBAC)**, **JWT cookie authentication**, and a comprehensive **audit trail**.

### Key Highlights

- **4-table normalized schema** with foreign key constraints, UUID primary keys, and CHECK constraints
- **Append-only approval audit table** enabling immutable financial audit trail
- **Derived reimbursement status** — computed from approval rows via SQL CASE WHEN, never stored
- **Layered architecture**: Controllers → Services → Repositories → PostgreSQL
- **State machine enforcement** — strict RM → APE → CFO ordering with 409/422 guards
- **28 automated E2E tests** covering all happy paths and denial scenarios (all passing)

### Endpoints

| Method | Route | Auth |
|--------|-------|------|
| POST | `/rest/onboardings/register` | Public |
| POST | `/rest/onboardings/login` | Public |
| POST | `/rest/onboardings/logout` | Public |
| POST | `/rest/roles/assign` | CFO |
| GET | `/rest/employees` | RM/APE/CFO |
| POST | `/rest/employees/assign` | CFO |
| DELETE | `/rest/employees/assign` | CFO |
| POST | `/rest/reimbursements` | EMP |
| GET | `/rest/reimbursements` | All |
| PATCH | `/rest/reimbursements` | RM/APE/CFO |
| GET | `/rest/reimbursements/:userId` | RM/APE/CFO |

### Running the Project

```bash
npm install
cp .env.example .env   # Fill in DATABASE_URL and JWT_SECRET
npm run db:migrate
npm run db:seed-data   # Seeds CFO: cfo@org.com / CFO#ORG@April2026
npm run dev            # Starts on port 7002
```

---

*Documentation generated by analyzing source code. All status codes, error messages, and business rules inferred directly from implementation.*
