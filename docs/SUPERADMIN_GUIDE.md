# MJ Transport – Superadmin Workflow Guide

This guide is a step-by-step walkthrough of everything a **Superadmin** does in MJ Transport, in the order the work normally happens:

1. One-time setup.
2. Onboarding customers, vendors and the fleet.
3. Daily operations.
4. Month-end payroll, settlement and billing.
5. Finance and reporting.

> **Demo note.** This is a frontend prototype. Data is saved in your browser, and **Company & Settings → Reset demo data** restores the original sample data at any time. The seed data already contains a full company, so you can follow any section below without doing the earlier ones first.

---

## Contents

0. [Getting around the app](#0-getting-around-the-app)
1. [One-time setup](#1-one-time-setup)
2. [Customers, contracts and rate cards](#2-customers-contracts-and-rate-cards)
3. [Vendor onboarding and vendor contracts](#3-vendor-onboarding-and-vendor-contracts)
4. [Fleet, drivers and employees](#4-fleet-drivers-and-employees)
5. [Daily operations – requisitions and trips](#5-daily-operations--requisitions-and-trips)
6. [Daily operations – attendance, leave and compliance](#6-daily-operations--attendance-leave-and-compliance)
7. [Fleet operations – maintenance, inventory, fuel, expenses, incidents](#7-fleet-operations)
8. [Month-end – advances, incentives and performance](#8-month-end--advances-incentives-and-performance)
9. [Month-end – payroll run](#9-month-end--payroll-run)
10. [Month-end – vendor settlement](#10-month-end--vendor-settlement)
11. [Month-end – customer invoicing](#11-month-end--customer-invoicing)
12. [Finance – bank, vouchers and reconciliation](#12-finance--bank-vouchers-and-reconciliation)
13. [Approvals, notifications, reports and audit](#13-approvals-notifications-reports-and-audit)
14. [Month-end checklist](#14-month-end-checklist)

---

## 0. Getting around the app

| Element | Where | What it does |
|---|---|---|
| **Role switcher** | Top bar (green "Demo role" dropdown) | Choose **Superadmin**. Switching to Vendor or Driver lets you see what they see. |
| **Sidebar** | Left | Modules grouped as Overview, Operations, Fleet, People, Payroll, Partners, Customers & Billing, Finance, Analytics, Administration |
| **Bell icon** | Top bar | Latest notifications. Clicking one opens the related record. |
| **Add / New button** | Top-right of each list page | Opens a side panel form, for example **Add Vehicle** or **Onboard vendor**. |
| **Row actions** | `⋯` menu at the end of each table row | View, Edit, Delete and workflow actions (Approve, Reject, Start, Complete…). Only actions valid for the record's current status are shown. |
| **Table toolbar** | Above every table | Search, status filters, date range, **CSV** export, print |

Every create, edit, approve or delete is recorded in **Administration → Audit Log**.

---

## 1. One-time setup

Do this once before day-to-day use.

### 1.1 Company profile and rules

1. Go to **Administration → Company & Settings**.
2. **Company:** fill in legal name, display name, GSTIN, PAN, CIN, address and logo.
3. **Rules & thresholds:**
   - Set working hours/day, half-day hours, late grace (minutes), overtime after (hours) and weekly off.
   - Set the auto-approve limits for advances, expenses and maintenance. Requests below these amounts skip approval.
   - Set **Dual approval for payments above (₹)**.
   - Set **Expiry alert window (days)**, which controls when document expiry warnings start.
   - Turn **Attendance corrections need approval** on or off.
4. **Numbering:** set prefixes for vehicles, trips, invoices, settlements and so on (for example `TRP-`, `INV-`).
5. **Notifications:** choose which alerts are generated.
6. Click **Save**.

### 1.2 Master data

1. Go to **Administration → Master Data**.
2. Open each master and use **Add …** to create the values the rest of the app picks from:
   - Branches, departments, positions
   - Vehicle types, vehicle categories (4S, 6S, 12S…), fuel types, ownership types
   - Cities, states, vendor categories
   - Expense, maintenance and inventory categories
   - Salary components, commission types, leave types
   - Attendance settings, financial years
3. Use **Edit**, or deactivate, instead of deleting values that are already in use.

### 1.3 Roles and permissions

1. Go to **Administration → Roles & Permissions**.
2. For each role (Vendor, Driver, plus any custom role), tick the actions allowed per module: **View, Create, Edit, Delete, Approve, Reject, Export, Download**.
3. **Superadmin** is locked and always has full access.
4. **Restore default permissions** resets the matrix.

### 1.4 Users

1. Go to **Administration → Users → Add User**.
2. Enter full name, email (login), mobile and **Role**.
3. **Linked record:** link a Vendor user to its vendor, and a Driver user to the driver record. This link is what limits what they can see.
4. Row actions: **Lock account**, **Unlock / activate**, **Send password reset (demo)**.

---

## 2. Customers, contracts and rate cards

Customers are the companies you bill. Trips are priced from their **rate cards**.

### 2.1 Add a customer
1. Go to **Customers & Billing → Customers → Add Customer**.
2. Fill in the company details, GSTIN, billing address, contact person and payment terms.

### 2.2 Create a customer contract
1. Go to **Customers & Billing → Contracts & Rate Cards**, **Contracts** tab, and click **Add Contract**.
2. Select the customer, then enter start date, end date, service type, vehicle categories covered, payment terms (days), GST rate (%) and the contract document.

### 2.3 Create rate cards
1. Open the **Rate cards** tab and click **Add Rate card**.
2. Choose the customer and **Vehicle / billing category** (4S, 6S, 12S, 18S, Premium, Luxury…).
3. Enter base rate per trip, included km per trip, extra km rate, extra hour rate, night charge, waiting charge/hour, and **Effective from / Effective to** (leave *Effective to* blank for an open-ended card).

### 2.4 Change a price (rate revision)
Do **not** edit an old rate card. Use a revision instead, so past trips keep their old price:
1. In **Rate cards**, use the row's `⋯` → **Revise rate (effective date)**.
2. Enter the **New rate effective from** date and the new rates, then click **Create revision**.
3. The old card is closed automatically on the day before. Trips before that date use the old rate and trips from that date use the new one, even within the same month.

---

## 3. Vendor onboarding and vendor contracts

Vendors are partner companies that supply vehicles and drivers.

### 3.1 Start onboarding
1. Go to **Partners → Vendors → Onboard vendor**.
2. Fill in:
   - **Business details:** registered business name, display name, vendor type and category, registration no.
   - **Statutory:** PAN, GSTIN.
   - **Contact:** owner/contact person, mobile, email, address, city, state.
   - **Bank details:** account holder, account number, bank, IFSC.
   - **Agreement:** start and end dates, payment cycle, commission type.
3. Save. The vendor starts at stage **Application Submitted**.

### 3.2 Move the vendor through the onboarding stages
Open the vendor (row `⋯` → **Open details**). The **Vendor onboarding** stepper shows six stages:

`Application Submitted → Document Verification → Vehicle Verification → Commercial Negotiation → Agreement Approval → Active Vendor`

At each stage choose one action:
- **Approve stage:** completes the current stage and moves to the next. Approving *Agreement Approval* makes the vendor **Active**, ready for operations.
- **Request correction:** describe what is missing. The vendor can then **Resubmit for review**.
- **Reject:** enter a reason. The application is closed.

Each decision is recorded in **Onboarding History**.

### 3.3 Create the vendor contract (how the vendor is paid)
1. Go to **Partners → Vendor Contracts → Add Vendor contract**, or use **Manage contracts** on the vendor page.
2. Select the vendor and a **Commission model**:
   - per trip
   - per km
   - percentage (%) of billing
   - fixed monthly
   - slabs
   - and the other available models
3. Enter **Rate / amount (₹)**, or **Percentage (%)**, or **Slabs**.
4. Optionally limit the contract to a customer, a vehicle category or a specific vehicle.
5. Enter **Effective from / to**, minimum trips commitment, payment frequency and the agreement copy.
6. Save. The contract is now **Pending approval**.
7. Row `⋯` → **Approve**. The contract becomes **Active**. Use **Reject** with a reason if it is wrong.

> Only an **Active** contract that covers the settlement month is used to calculate the vendor's settlement.

### 3.4 Suspend or reactivate
In the Vendors list, row `⋯` → **Suspend**, or **Reactivate**.

---

## 4. Fleet, drivers and employees

### 4.1 Vehicles
1. Go to **Fleet → Vehicles → Add Vehicle**.
2. Enter:
   - registration, brand/model, type, category, seating capacity
   - fuel/transmission, manufacturing year, chassis and engine numbers
   - **Ownership** (Company or Vendor; for vendor vehicles, select the **Vendor**)
   - odometer and insurance details
3. Open the vehicle to see its **9 tabs**: Overview, Documents, Driver Assignment, Trips, Maintenance, Fuel & Expenses, Insurance, Financial History (profit and loss), Activity Log.
4. From the vehicle page you can:
   - **Assign / reassign driver**
   - **Change status** (Available, On Trip, Under Maintenance, Inactive…)
   - **Open maintenance**

### 4.2 Drivers
1. Go to **People → Drivers → Add Driver**.
2. Enter personal details, licence, contact, bank details, and whether the driver is a **Company** driver or belongs to a **Vendor**.
3. Saving creates a default **salary structure** for company drivers. Review it in **Payroll → Salary structures** (see 4.4).
4. The driver profile shows documents, assignment history, attendance, salary, advances and performance.

### 4.3 Employees
1. Go to **People → Employees → Add Employee**.
2. Enter department, position, joining date, contact and bank details.

### 4.4 Salary structures
1. Go to **Payroll → Payroll**, **Salary structures** tab, then **Add Salary structure** or edit an existing one.
2. Choose the **Employee / driver** and **Salary type**:
   - Daily rate
   - Monthly salary
   - Per trip
   - Per km
   - Target incentive
   - Hybrid
3. Enter fixed allowances, overtime rate (₹/hour), basic (for PF) and **Effective from**.
4. Tick **PF applicable**, **ESI applicable** and **Professional tax applicable** as needed.
5. **Payroll processed by:** use **Company** for staff you pay. Vendor drivers are normally paid by their vendor and are left out of company payroll.

> Statutory rates (PF/ESI/PT) are configured under **Payroll → Statutory settings**. The rates there are illustrative and must be verified before real use.

### 4.5 Routes and pickup points
1. Go to **Operations → Routes → Add Route**. Enter the route code, name, start and end, distance and timing.
2. Add **Pickup / drop points** to the route. A schematic route map is drawn automatically.

---

## 5. Daily operations – requisitions and trips

There are two ways trips enter the system:
- **(A)** from a **requisition** (a request for a vehicle)
- **(B)** directly, through **Trips → Add Trip** or **Trip Upload** for bulk customer data

### 5.1 Requisition → trip (A)
1. Go to **Operations → Requisitions → Add Requisition**.
2. Enter:
   - **Requisition for:** Customer (billing) or Internal
   - customer, date, time from and to, route (or ad-hoc), pickup point, passengers, vehicle type and purpose
3. Process it through the row `⋯` menu, in this order:

| Step | Action | Result |
|---|---|---|
| 1 | **Approve**, or **Reject** with a reason | Status *Approved*, then *Awaiting allocation* |
| 2 | **Allocate vehicle** | Pick an available vehicle |
| 3 | **Allocate driver** | Pick the driver |
| 4 | **Schedule trip** | A **trip is created** automatically and linked to the requisition |
| 5 | **Mark completed** | After the trip is done |

### 5.2 Manage trips
1. Go to **Operations → Trips**. Filter by status, date, vehicle, driver or customer.
2. Use the row `⋯` menu:
   - **Mark assigned** → **Start trip** → **Complete trip** (enter end time and total km)
   - **Cancel trip** with a reason
   - **Approve**, or **Mark validation failed**, for trips that need checking
   - Vendor trips also show **Accept trip** / **Reject trip** (normally done by the vendor; only accepted trips are paid in the settlement)
3. The **customer rate** is calculated from the rate card valid on the trip date. The **vendor rate** comes from the active vendor contract.

### 5.3 Bulk trip upload (B)
1. Go to **Operations → Trip Upload**. Follow the 6 steps:
   1. **Select customer**
   2. **Upload file:** choose a CSV, or use the built-in **sample file** (it contains deliberate errors so you can see validation)
   3. **Preview:** check the first rows
   4. **Map columns:** match file columns to trip date, start/end time, vehicle registration, driver name/code, pickup, drop, distance (km), passengers, seat/billing category, trip type
   5. **Validate:** flags duplicates, unknown vehicles or drivers, seat-category mismatches, missing rate cards, and invalid dates or km
   6. **Import:** valid rows become trips
2. Download the **error CSV** to fix rejected rows, then **Upload another file**.
3. Earlier uploads are listed in **Upload history**.

---

## 6. Daily operations – attendance, leave and compliance

### 6.1 Attendance
1. Go to **People → Attendance**, **Daily Attendance** tab.
2. Pick the date and the staff group (All staff / Drivers / Employees).
3. Set each person's status: Present, Absent, Half Day, Paid Leave, Unpaid Leave, Weekly Off, Holiday, On Duty. Enter clock in/out and OT hours.
4. Shortcuts:
   - **Mark all present** fills the day.
   - **Approve all** approves the marked attendance.
5. **Corrections:** edit an entry, then enter a **Correction reason** and click **Submit correction**. If corrections need approval, the change waits in **Approvals**.
6. **Monthly Calendar** shows the month per person. **Late Arrivals & OT** shows the late and overtime report.

> Payroll uses **approved** attendance only, and overtime comes only from attendance. Make sure the month is fully approved before running payroll.

### 6.2 Leave
1. Go to **People → Leave → Applications**.
2. Approve or reject pending applications. Approved leave updates attendance and the **Leave Balance**.
3. **Monthly Report** summarises leave taken.

### 6.3 Insurance and documents (compliance)
1. Go to **Fleet → Insurance & Documents**. Tabs: All documents, Vehicle documents, Insurance policies, Driver documents, Vendor documents.
2. Use the **Expiry status** filter to find **Expiring Soon** or **Expired** documents.
3. To renew a document, use the row `⋯` → **Renew / upload revised**. Enter the new document number and **New expiry date**, and attach the revised document. The renewal history is kept.
4. Newly uploaded documents show as *Pending verification*. Use **Verify document** after checking them.
5. Expiry warnings also appear on the Dashboard and in Notifications.

---

## 7. Fleet operations

### 7.1 Maintenance
1. Go to **Fleet → Maintenance → Add Maintenance request**. Enter vehicle, maintenance type, priority, problem description, odometer and estimated cost.
2. Move the job through the row `⋯` menu:

| Status | Action | Effect |
|---|---|---|
| Requested | **Approve** / **Reject** | Requests under the auto-approve limit skip this step |
| Approved | **Schedule** (workshop + date) | |
| Scheduled | **Start work** | The vehicle is set to **Under Maintenance** and cannot be allocated to trips |
| In Progress | **Issue parts** | Parts are taken out of inventory stock |
| In Progress | Waiting for parts | Optional pause |
| In Progress | **Complete** | Enter labour/workshop cost, workshop invoice, next service date/odometer and **Pay workshop from** (bank account). The vehicle goes back to **Available**. |

3. The **Service schedule** tab lists upcoming services. The **Workshops** tab is where you add workshops.

### 7.2 Inventory and procurement
1. Go to **Fleet → Inventory & Parts**.
2. **Items:** add parts with SKU, unit, reorder level, minimum stock, opening stock and unit cost.
3. **Stock movements** tab: **Stock in**, **Issue / stock out**, transfers, returns and adjustments.
4. **Purchasing** tab, procurement flow:
   1. **Purchase requisition**
   2. **Approve requisition**
   3. **Raise purchase order** (supplier, lines of SKU × qty @ cost)
   4. **Goods receipt (GRN)**: stock increases
5. **Suppliers** tab: manage suppliers.
6. **Valuation** tab: stock value. Items below the reorder level raise low-stock alerts.

### 7.3 Fuel
Go to **Fleet → Fuel → Add Fuel entry**. Enter vehicle, date, litres, amount and odometer. Fuel efficiency (km/l) is calculated automatically.

### 7.4 Vehicle expenses
Go to **Fleet → Vehicle Expenses → Add Expense**. Approve it from the row menu if it is over the auto-approve limit. Expenses feed the vehicle's profit and loss.

### 7.5 Challans and incidents
1. Go to **Fleet → Challans & Incidents → Add Incident**. Enter type (challan, damage, accident…), vehicle, driver, vendor, amount, **Responsibility** (company / driver / vendor) and a supporting document.
2. Row `⋯` → **Approve** or **Reject**.
3. An approved incident is **recovered** automatically:
   - from the **driver's payroll** if the driver is responsible
   - from the **vendor's settlement** if the vendor is responsible
4. Use **Waive recovery** to cancel the recovery.

---

## 8. Month-end – advances, incentives and performance

Finish these **before** running payroll so they are included.

### 8.1 Advances (salary advances / loans)
1. Go to **Payroll → Advances**. Advance requests come from drivers or employees, or you can use **New advance**.
2. Process each one through the row `⋯` menu:
   1. **Approve:** set the approved amount, **Recovery per month (₹)** and **Recovery starts** month.
   2. **Disburse:** choose **From account**, mode and date. A bank debit is posted.
3. Payroll then deducts the monthly recovery automatically, at most once per month. The status moves through *Repaying* to *Fully Repaid*.
4. Early or partial repayment: **Record repayment**, with the account the money was received into.

### 8.2 Driver incentives
1. Go to **Payroll → Driver Incentives → Add Incentive**. Enter driver, incentive name, basis, rate, units and **Payroll month**.
2. **Approve** it. Approved incentives are paid in that month's payroll, after which their status becomes *Paid*.

### 8.3 Driver performance (bonus / penalty)
1. Go to **People → Driver Performance → Add Performance entry**. Enter driver, month, rating (1–5), performance bonus (₹) or penalty (₹) with reason and date.
2. **Approve** or **Reject**. Approved amounts are added to, or deducted from, that month's payroll.

### 8.4 Payroll adjustments (for already-locked months)
If a mistake is found in a month that is already locked:
1. Go to **Payroll → Payroll**, **Adjustments** tab, and click **Add Adjustment**.
2. Enter employee/driver, kind (earning or deduction), amount, **Relates to month** and **Apply in payroll month**.
3. Approve it. It is applied in the next open payroll month.

---

## 9. Month-end – payroll run

**Before you start:**
- attendance for the month is approved
- advances, incentives, performance entries and incidents for the month are approved

1. Go to **Payroll → Payroll**, click **Run payroll**, choose the **Payroll month** and click **Open**.
2. The run page shows a 9-step stepper: `Select Month → Attendance Review → Generate Payroll → Validate → Deductions → Approval → Finalize & Lock → Payment → Payslips`.

| Step | What you do |
|---|---|
| **Attendance Review** | Check present/payable days and OT hours per person. Fix any problems in Attendance before generating. |
| **Generate Payroll** | Click **Generate payroll**. A draft is created for every structure with *Payroll processed by = Company*. While the run is a draft, **Regenerate** picks up any attendance or entry changes. |
| **Validate** | Review the warnings (missing bank details, zero days, negative net…). Click a row to see the full earnings and deductions breakdown. |
| **Deductions** | Check PF/ESI/PT, advance recovery, incident recovery and penalties. |
| **Approval** | Click **Submit for approval**, then **Approve**, or **Send back** to return it to draft. |
| **Finalize & Lock** | Click **Finalize & lock**. Payslips are frozen and the month is **locked**. This also posts the advance recoveries, marks incidents *Recovered*, incentives *Paid* and adjustments *Applied*. Any later change must go through an adjustment (8.4). |
| **Payment** | Click **Process payment**. Choose **Pay from account**, mode (NEFT…) and payment date, then click **Pay salaries**. One bank debit is posted per payslip; payslips on hold are skipped. |
| **Payslips** | Open any payslip to **Print / PDF**. Single payslips can also be paid or put on hold from the payslip page. |

**Worked example (seed data, Nov 2026, Ramesh Kumar):**
- Gross: 26 days × ₹800 + OT ₹1,500 + bonus ₹1,000 + allowance ₹500 = **₹23,800**
- Net, after the ₹2,000 advance recovery and other deductions: **₹19,300**

---

## 10. Month-end – vendor settlement

This calculates what you owe each vendor. It is separate from customer invoicing and from driver payroll.

**Before you start:**
- vendor trips for the month are completed and accepted or rejected
- vendor-responsible incidents are approved
- the vendor has an **Active** contract

1. Go to **Partners → Vendor Settlements** and click **Generate settlement**. Choose the **Vendor** and **Settlement month**, then click **Generate**.
2. The statement opens. Check:
   - **Trips assigned / Accepted (payable) / Rejected**
   - Gross commission, calculated from the contract model
   - Approved deductions (incidents, damage) and additional charges
   - **Net payable**
   - The list of accepted trips (exportable to CSV)
3. Move it through the statuses (buttons on the statement, or the row `⋯` menu in the list):

`Settlement Draft → Under Review → Approved → (Awaiting Customer Payment) → Ready for Payment → Partially Paid / Paid`

   - **Submit for review**
   - **Approve**
   - **Mark awaiting customer payment** (optional, if you pay the vendor only after the customer pays you)
   - **Finance verify → Ready for payment**
   - **Record payment**: amount, paid from account, mode, payment date. Partial payments are allowed, and the statement shows *Paid to date* and *Outstanding*.
   - **Put on hold** / **Release hold** at any point
   - **Discard draft** removes a draft so you can generate it again
4. Use **Print statement** to send the vendor a copy.

**Worked example (ABC Travels, Nov 2026):** 120 assigned, 5 rejected, 115 × ₹1,000 = ₹1,15,000, minus ₹5,000 vehicle damage = **₹1,10,000 net payable**.

---

## 11. Month-end – customer invoicing

1. Go to **Customers & Billing → Invoices** and click **Generate invoice**. Choose the **Customer** and **Period from / to**, then click **Generate draft**.
   - Completed, uninvoiced trips in the period are priced from the rate card valid on each trip's date. A mid-month rate change is split automatically.
2. Open the draft and review the lines. **Edit lines** / **Add line** / **Save draft** let you make manual corrections, which is only possible while the invoice is a draft.
3. Click **Approve**. The invoice gets its final number and can no longer be edited.
4. **Print / PDF** to send to the customer. The amount in words and GST are included.
5. When money arrives, click **Record receipt**: amount received, date, mode, reference/UTR and **Deposited to** account. The status moves through *Partially Paid* to *Paid*.
6. For a refund or price correction, click **Credit note**, enter the amount and reason, then **Issue credit note**.
7. **Cancel invoice** releases the trips so they can be invoiced again.
8. The **Overdue** and ageing chart on the Invoices page shows what is outstanding by age.

---

## 12. Finance – bank, vouchers and reconciliation

1. Go to **Finance → Bank & Finance**.
2. **Accounts:** add bank and cash accounts with an opening balance. Balances are always calculated from transactions.
3. **Transactions** tab: use **Add Voucher** for other payments and receipts. Enter voucher type, account, direction (debit = money out / credit = money in), category, amount, mode, reference and narration. Vouchers above the approval limit need **Approve**.
4. Postings from other modules appear here automatically: salary payments, advance disbursements, settlement payments, invoice receipts and workshop payments.
5. **Bank / cash ledger:** pick an account to see every transaction with a running balance.
6. **Reconciliation:** tick transactions as **Reconciled** once they match the bank statement. Filter by Unreconciled to find gaps.
7. **Overview:** revenue, expenses and profit.

---

## 13. Approvals, notifications, reports and audit

### 13.1 Approvals inbox
**Overview → Approvals** collects every pending item in one place: vendor onboarding, vendor contracts, vehicle registrations, vehicle requisitions, advances, attendance corrections, leave, maintenance, expenses, incidents, incentives, performance entries, purchase requisitions, vouchers, payroll and settlements. Approve or reject directly, or open the record.

### 13.2 Notifications
**Overview → Notifications** (or the bell) lists alerts for expiring documents, low stock, pending approvals, overdue invoices and workflow updates. Mark them read or unread, or click one to open the record.

### 13.3 Reports
1. Go to **Analytics → Reports**. There are 53 reports in 8 categories (operations, fleet, drivers & HR, payroll, vendors, billing, finance, compliance). Use **Find a report…** to search.
2. Open a report and use the filters (date range, month, vendor, vehicle, driver, customer, department). Click **Reset** to clear them.
3. Totals are shown at the bottom. Use **CSV** to export or print.

### 13.4 Audit log
**Administration → Audit Log** shows who did what, when, in which module and on which record. You can filter it by module, user, role and date.

### 13.5 Integrations
**Administration → Integrations** shows the GPS, Vahan, MoveInSync, SMS/WhatsApp, bank and payment-gateway connectors. These are **placeholders** in this prototype: the buttons simulate a response and make no real connection.

---

## 14. Month-end checklist

Work through this list in order at the start of each month for the month just ended:

- [ ] All trips for the month are **Completed** or **Cancelled**, with none left *In Progress*. The trip upload has no unresolved errors.
- [ ] Vendor trips are **accepted or rejected**.
- [ ] **Attendance** is fully marked and **approved**. Corrections are approved.
- [ ] **Leave** applications are approved or rejected.
- [ ] **Advances** due for recovery are disbursed. New requests are processed.
- [ ] **Incentives** and **Driver Performance** entries for the month are approved.
- [ ] **Incidents / challans** are approved, with responsibility set correctly.
- [ ] **Payroll run:** Generate → Validate → Submit → Approve → **Finalize & lock** → **Process payment** → print payslips.
- [ ] **Vendor settlements:** generate for each active vendor → review → approve → ready for payment → record payment.
- [ ] **Customer invoices:** generate for each customer → review draft → approve → send.
- [ ] **Receipts** recorded against invoices. Check the **Overdue** list.
- [ ] **Bank reconciliation** done for every account.
- [ ] **Documents** expiring next month reviewed and renewals started.
- [ ] Monthly **reports** exported, for example trip summary, payroll register, vendor settlement and receivables ageing.
