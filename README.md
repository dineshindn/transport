# Karunadu Ops – Fleet & Operations Management

Branded for **Karunadu Services Private Limited** (logo: `public/karunadu-logo.png`, brand colours in `tailwind.config.js` → `brand` / `ink`).

A **frontend-only** prototype of an enterprise fleet, transport-operations, payroll and finance system. It is built from `MASTER DEVELOPMENT PROMPT.txt`. All data is mock data held in the browser, so the app has no backend, no API and no real integrations.

## Setup

Requires Node 18+ (developed on Node 22 / npm 10).

```bash
npm install
npm run dev        # http://localhost:5173
npm run typecheck  # tsc, zero errors expected
npm run build      # typecheck + production bundle in dist/
npm run preview    # serve the production build
```

## Deploying to Netlify

Netlify config is already in the repo: `netlify.toml` (build `npm run build`, publish `dist`, Node 22, SPA fallback, cache/security headers) plus `public/_redirects` and `public/_headers`, which are copied into `dist/` so the same routing works for drag-and-drop deploys.

**Option A – Netlify Drop (no tools needed)**
1. `npm run build`
2. Sign in at <https://app.netlify.com/drop> and drag the `dist` folder (or `karunadu-ops-netlify.zip`) onto the page.
3. Rename the site under *Site configuration → Change site name* (e.g. `karunadu-ops`).
To update later: open the site → *Deploys* → drag the new `dist` folder onto the deploy area.

**Option B – Netlify CLI**
```bash
npm install -g netlify-cli
netlify login                       # opens the browser to authorise your account
netlify deploy --build --prod       # first run asks to create/link a site
```

**Option C – Git-connected (auto-deploy on push)**: push this folder to GitHub, then *Add new site → Import an existing project* on Netlify. Build settings are read from `netlify.toml`.

> Data is mock data in each visitor's browser (localStorage) – every visitor gets their own copy, and the demo credentials are shown on the login page. Don't put real data into a public deployment.

## Tech stack

- Vite 5, React 18 and TypeScript (strict).
- Tailwind CSS 3, with UI primitives written in the shadcn style on top of Radix.
- React Router 6 with lazy-loaded routes.
- React Hook Form + Zod, TanStack Table 8, Recharts, date-fns, sonner (toasts), lucide-react (icons).

## Using the demo

> 📘 Step-by-step Superadmin workflow: [docs/SUPERADMIN_GUIDE.md](docs/SUPERADMIN_GUIDE.md)

- **Sign in** at `/login` (username, email, mobile or user ID). Demo-only, credentials are checked in the browser:
  - **Superadmin:** username `dinesh`, password `Test@123`
  - **Vendor** (*ABC Travels*, `ven-1`): `abctravels@vendor.example` / `demo@123`
  - **Driver** (*Ramesh Kumar*, `drv-1`): `ramesh1@drivers.example` / `demo@123`
  - All other seeded vendor and driver accounts also use `demo@123`. Five wrong passwords lock an account; log out from the user menu (top right).
  - The sidebar, routes, buttons and data are filtered by the role's permission matrix (**Roles & Permissions**) and by ownership scope:
    - A vendor sees only its own vehicles, drivers, trips, contracts and settlements.
    - A driver sees only their own records.
- **Persistence.** Every change is saved to `localStorage` (key `mjt-db-v<seed version>`). Use **Settings → Reset demo data** to restore the seed.
- **"Today".** The seed data is anchored to the current date. *M1* is the last completed month (for example Nov 2026), and it holds the worked examples from the spec.

### Worked examples (verified in the browser)

| Scenario | Where | Expected result |
|---|---|---|
| Driver A (Ramesh Kumar) payroll for M1 | Payroll → Run → Nov | 26 days × ₹800 + OT ₹1,500 + bonus ₹1,000 + allowance ₹500 = **₹23,800 gross**, **₹19,300 net** after ₹2,000 advance recovery and other deductions |
| ABC Travels settlement for M1 | Vendor Settlements → Generate | 120 assigned, 5 rejected, 115 × ₹1,000 = ₹1,15,000 − ₹5,000 damage = **₹1,10,000** |
| Payroll lock | Finalize a run | Payslips are snapshotted, the period is locked, and later changes go through adjustment entries. Advance recoveries, incidents, incentives and performance items are posted exactly once |
| Vendor scope | Switch to Vendor | Only ABC's 3 vehicles are visible |
| Maintenance | Start a job | The vehicle becomes *Under Maintenance*. On completion it returns to *Available*, and issued parts reduce stock |

## Assumptions

1. **Frontend only.** "API calls" are synchronous mutations on an in-memory store.
   - Changes are made through a copy-on-write transaction (`services/mock/Tx.ts`), so a multi-record workflow either commits fully or not at all.
   - Every mutation writes an **audit-log** entry.
2. **Statutory payroll (PF / ESI / PT / TDS)** uses *illustrative, configurable* rates in Payroll → Statutory settings. A visible notice says they must be verified by a qualified professional before real use.
3. **Vendor-owned drivers are paid by their vendor.** Company payroll runs only salary structures with `payrollBy = Company`. The vendor's own drivers appear under the vendor's *Driver Payroll* view.
4. **Overtime** is taken only from approved attendance entries. **Advance recovery** is posted at most once per payroll period.
5. **Rate cards are effective-dated.** A revision closes the previous card on the day before the new effective date. Invoices and trip rates pick the card that is valid on each trip date, so a mid-month change splits correctly.
6. **Vendor settlement** is independent of customer invoicing and of driver payroll.
   - Only accepted trips are paid, at the active vendor-contract model.
   - Only *approved* incidents or adjustments are deducted.
   - Payments are recorded separately from the statement.
7. **Uploads** (documents, photos, trip CSV) are read locally with `FileReader` and stored as data URLs. Nothing leaves the browser, so keep files small because localStorage holds about 5 MB.
8. **Integrations** (GPS, Vahan, MoveInSync, SMS/WhatsApp, bank, payment gateway) are clearly marked **placeholders**. Their buttons simulate a response and make no network calls.
9. **Notifications** are derived from rules: document expiry, low stock, pending approvals, overdue invoices, and so on.
10. Money is shown as INR in the Indian numbering format (₹1,10,000), and dates as `dd MMM yyyy`.

## Project structure

```
src/
  components/   ui primitives, common widgets, DataTable, forms, layout
  contexts/     AuthContext (demo role), DataContext (store + persistence)
  data/mock/    deterministic seed + defaults + seed validation
  hooks/        useScope, useLookups, usePermissions, useDialogs
  routes/       single route config driving router + sidebar
  services/mock Tx (transactions), payroll, workflows, approvals
  utils/        calculations (salary, commission, billing…), formatting, csv
  pages/        one folder per module
```

## Module checklist

✅ = implemented and working with mock data; ⚠️ = placeholder by design.

| # | Module | Status | Notes |
|---|---|---|---|
| 1 | Auth / role switcher / permission matrix | ✅ | Superadmin, Vendor, Driver; editable matrix (View/Create/Edit/Delete/Approve/Reject/Export/Download); route + button guards |
| 2 | Dashboards (Superadmin, Operations, Finance, Vendor, Driver) | ✅ | KPIs, charts, widgets |
| 3 | Masters & company profile | ✅ | branches, departments, positions, vehicle types/categories, fuel/ownership, cities/states, categories, salary components, commission types, leave types, attendance settings, financial years |
| 4 | Employees | ✅ | list, form, profile, documents, department chart |
| 5 | Drivers + performance (penalty/bonus approvals) | ✅ | profile tabs, vehicle assignment |
| 6 | Vendors + onboarding workflow | ✅ | stages, approve, reject, request correction, resubmit |
| 7 | Vendor contracts | ✅ | 8 commission models incl. slabs, effective dates |
| 8 | Vehicles (9-tab detail) | ✅ | overview, documents, assignment, trips, maintenance, fuel/expenses, insurance, P&L, activity |
| 9 | Documents / insurance register | ✅ | expiry filters, renewal, upload with preview |
| 10 | Routes + pickup points | ✅ | schematic SVG map |
| 11 | Requisitions | ✅ | approve → allocate vehicle → allocate driver → schedule (creates trip) → complete |
| 12 | Trips | ✅ | status flow, vendor accept/reject, auto-rated |
| 13 | Trip CSV upload wizard | ✅ | 6 steps, sample file with errors, mapping, validation, error CSV, history |
| 14 | Customers, customer contracts, rate cards | ✅ | effective-dated revision |
| 15 | Invoices + credit notes | ✅ | generate from trips, draft edit, approve, partial payments, ageing, print |
| 16 | Attendance | ✅ | daily grid, calendar, bulk entry, corrections with approval |
| 17 | Leave | ✅ | apply, approve, balances |
| 18 | Payroll | ✅ | structures, 9-step run, validation, finalize/lock, payment, payslips, adjustments, statutory disclaimer |
| 19 | Advances | ✅ | request → approve → disburse → schedule → payroll recovery; early repay; statement |
| 20 | Driver incentives | ✅ | approval, paid via payroll |
| 21 | Vendor settlements | ✅ | 8 statuses, adjustments, payments, printable statement |
| 22 | Maintenance + workshops + service schedule | ✅ | vehicle status sync, parts issue from inventory |
| 23 | Inventory & procurement | ✅ | stock moves, PR → PO → GRN, suppliers, valuation, low stock |
| 24 | Fuel | ✅ | efficiency calculation |
| 25 | Expenses | ✅ | approval |
| 26 | Incidents / challans | ✅ | approval before deduction or recovery |
| 27 | Finance | ✅ | bank accounts, vouchers with approval, ledgers with running balance, reconciliation |
| 28 | Reports centre | ✅ | 53 reports in 8 categories; filters, search, sort, pagination, totals, CSV, print; role-scoped |
| 29 | Approvals inbox | ✅ | unified across approval types |
| 30 | Notifications | ✅ | rule-generated, read/unread |
| 31 | Users | ✅ | linked to employee/driver/vendor |
| 32 | Settings & audit log | ✅ | numbering, thresholds, payment modes, reset demo data |
| 33 | Integrations | ⚠️ | placeholders only (no real APIs, by spec) |
| 34 | Responsive layout & print styles | ✅ | collapsible sidebar, print-only headers |

## Verification performed

- `npm run typecheck` and `npm run build` pass with **0 TypeScript errors**.
- A browser crawl rendered all 43 routes and all 53 reports with no console errors.
- The worked examples in the table above were reproduced through the UI, including a full payroll run from Generate to Paid, and the vendor and driver role scoping.

## Known limitations

- There is no real authentication, multi-user concurrency or server validation.
- The main bundle is about 600 kB (Recharts is split into its own chunk). Further code-splitting would be needed for production.
- localStorage size limits how many uploaded files can be kept.
