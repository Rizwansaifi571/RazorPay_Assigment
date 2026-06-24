# Razorpay Reimbursement System

A complete backend implementation of an enterprise-grade reimbursements management system built specifically for the Razorpay assignment, supporting robust Multi-Level Approval workflows and stringent role-based access controls.

## Setup

- **Prerequisites**: Node >= 20.10.2, PostgreSQL
- Install dependencies:
  ```bash
  npm install
  ```
- Configure environment:
  Copy `.env.example` to `.env` and fill in the missing `DATABASE_URL` and `JWT_SECRET`.
  ```bash
  cp .env.example .env
  ```
- Execute database migrations:
  ```bash
  npm run db:migrate
  ```
- Seed initial data (CFO root account):
  ```bash
  npm run db:seed-data
  ```
- Start the server:
  ```bash
  npm run dev
  ```

## Architecture

This system utilizes a clean, decoupled layer architecture to guarantee separation of concerns and robust testability:

- **Controllers** (`src/controllers/`): Strictly handle parsing HTTP requests, orchestrating service layers, and returning identical `sendSuccess`/`sendError` JSON response shapes to the client.
- **Services** (`src/services/`): The core brain of the system. Contains strict business logic, complex validation guards, state machine enforcement, and throws exact HTTP status errors before any database interaction.
- **Repositories** (`src/repositories/`): The pure data-access layer. Directly interfaces with PostgreSQL using parameterized statements via `pg`, handling the raw SQL logic and relational constraints.
- **Middleware** (`src/middleware/`): Evaluates stateless JWT authenticity via cookie extraction (`auth.js`), while dynamically enforcing exact role allowances (`rbac.js`) as early as possible in the request lifecycle.

## API Endpoints

### Authentication & Onboarding
- `POST /rest/onboardings/register` - **[Public]** Register a new user (defaults to `EMP` role). Requires a valid `@org.com` email.
- `POST /rest/onboardings/login` - **[Public]** Login and receive a signed `auth_token` JWT cookie.
- `POST /rest/onboardings/logout` - **[Public]** Clears the active `auth_token` cookie.

### Employee Management & RBAC
- `POST /rest/roles/assign` - **[CFO]** Assigns a specific system role (`EMP`, `RM`, `APE`, `CFO`) to an existing user.
- `GET /rest/employees` - **[RM, APE, CFO]** Retrieves a list of subordinate or visible employees based on caller's role logic.
- `POST /rest/employees/assign` - **[CFO]** Binds an `EMP` directly to a specific `RM`.
- `DELETE /rest/employees/assign` - **[CFO]** Removes an existing `EMP` -> `RM` reporting relationship.

### Reimbursements
- `POST /rest/reimbursements` - **[EMP]** Submit a new reimbursement request. Automatically placed in a `PENDING` state.
- `GET /rest/reimbursements` - **[Authenticated Roles]** Returns a strictly filtered list of reimbursements specifically tailored to the active user's queue requirements (e.g. pending RM reviews, pending APE reviews, or an EMP's personal ledger).
- `GET /rest/reimbursements/:userId` - **[Authenticated Roles]** Returns a specific user's reimbursements. Blocked unless the target is an `EMP` and the caller is their direct superior.
- `PATCH /rest/reimbursements` - **[RM, APE, CFO]** Multi-level approval state machine. Evaluates strict sequential conditions to progress or entirely halt (`REJECTED`) a specific reimbursement lifecycle.

## Design Decisions

- **Why a normalized schema?**
  Breaking `employee_manager` into its own table (instead of adding `manager_id` directly to `users`) prevents circular dependencies and permits rapid adaptation if many-to-many organizational structures or multi-manager matrixes are introduced in the future.
  
- **Why is the approval trail in a separate table (`reimbursement_approvals`)?**
  Instead of hardcoding `rm_approved`, `ape_approved`, `cfo_approved` boolean columns into the `reimbursements` table, an append-only `reimbursement_approvals` ledger tracks an immutable audit trail. This ensures historical immutability (knowing precisely who approved what, and when) which is critical in an enterprise financial application.
  
- **Why a derived status (not stored status field)?**
  Rather than maintaining a flat `status` column that can drift out of sync, the system aggregates the ground truth directly from the `reimbursement_approvals` table. A status of `APPROVED` or `REJECTED` is mathematically proven by the existence of exact hierarchical entries, eliminating entire classes of race conditions and dirty database states.