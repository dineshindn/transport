/**
 * Deterministic, interconnected mock dataset for Karunadu.
 * All records are generated relative to the current date so expiry alerts and month views stay meaningful.
 * The previous complete month ("M1") contains the two worked examples from the specification:
 *  - Driver A (Ramesh Kumar): 26 present days × ₹800, OT ₹1,500, bonus ₹1,000, allowance ₹500 → gross ₹23,800
 *  - ABC Travels: 120 assigned trips, 115 accepted × ₹1,000, ₹5,000 approved deduction → net ₹1,10,000
 */
import { addDays, getDay, parseISO } from 'date-fns';
import type {
  Advance, AppUser, Attendance, AttendanceStatus, AuditLog, BankAccount, BankTxn, BillingCategory, ComplianceDocument,
  Customer, CustomerContract, DB, Driver, DriverPerformance, Employee, Expense, FuelLog, Incentive, Incident,
  InventoryItem, Invoice, Leave, MaintenanceJob, MasterRecord, PayrollAdjustment, PayrollRun, Payslip, PickupPoint,
  PurchaseOrder, RateCard, Requisition, RouteMaster, SalaryStructure, Settlement, SettlementStatus, StockTxn,
  StoredNotification, Supplier, Trip, Vehicle, Vendor, VendorContract, Workshop, SeatCategory, SalaryType,
} from '@/types';
import { defaultSettings } from './defaults';
import { buildInvoiceLines, buildSettlement, calculatePayroll, findRateCard, invoiceTotals, tripCharge } from '@/utils/calculations';
import { datesOfMonth, daysBetween, hoursBetween, iso, monthKey, monthRange, shiftMonth } from '@/utils/dates';
import { sumBy } from '@/utils/id';

export const SEED_VERSION = 9;
/** Demo-only password for every seeded user account (test credential for this prototype). */
export const DEMO_PASSWORD = 'demo@123';

// ---------- deterministic helpers ----------
function mulberry32(a: number) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateSeed(): DB {
  const R = mulberry32(20261208);
  const between = (a: number, b: number) => Math.floor(R() * (b - a + 1)) + a;
  const chance = (p: number) => R() < p;
  const pick = <T,>(arr: T[]): T => arr[Math.floor(R() * arr.length)];
  const pad = (n: number, w = 4) => String(n).padStart(w, '0');
  const phone = () => `9${between(1000, 9999)}${between(10000, 99999)}`.replace(/^(\d{5})(\d{5})$/, '$1 $2');
  const ts = new Date().toISOString();
  const b = (id: string) => ({ id, createdAt: ts, updatedAt: ts });

  const TODAY = new Date();
  const T = iso(TODAY);
  const dayOff = (n: number) => iso(addDays(TODAY, n));
  const M0 = monthKey(TODAY);
  const M1 = shiftMonth(M0, -1);
  const M2 = shiftMonth(M0, -2);
  const M3 = shiftMonth(M0, -3);
  const START = `${M3}-01`;
  const isSunday = (d: string) => getDay(parseISO(d)) === 0;
  const addD = (d: string, n: number) => iso(addDays(parseISO(d), n));
  const nowHour = TODAY.getHours();

  // ---------- masters ----------
  const master = (prefix: string, items: (string | [string, string, number?])[]): MasterRecord[] =>
    items.map((it, i) => {
      const [name, description, value] = typeof it === 'string' ? [it, '', undefined] : it;
      return { ...b(`${prefix}-${i + 1}`), name, code: `${prefix.toUpperCase()}${pad(i + 1, 2)}`, description, value, status: 'Active' as const };
    });

  const branches = master('br', [['Chennai Head Office', 'Guindy, Chennai'], ['Tambaram Depot', 'Vehicle parking & workshop'], ['Sriperumbudur Hub', 'Industrial corridor operations']]);
  const departments = master('dep', [['Operations', 'Trip planning and dispatch'], ['Fleet Maintenance', 'Workshop and servicing'], ['Finance & Accounts', 'Billing, payables and payroll'], ['Human Resources', 'People and attendance'], ['Administration', 'Office administration']]);
  const positions = master('pos', [['Operations Manager', 'Leads transport operations'], ['Fleet Supervisor', 'Supervises fleet & drivers'], ['Transport Coordinator', 'Customer roster coordination'], ['Accountant', 'Accounts and billing'], ['HR Executive', 'HR operations'], ['Mechanic', 'Vehicle repair & service'], ['Admin Executive', 'Office administration'], ['Dispatcher', 'Vehicle dispatch & tracking']]);
  const vehicleTypes = master('vt', ['Sedan', 'SUV', 'MUV', 'Tempo Traveller', 'Mini Bus', 'Luxury Sedan']);
  const vehicleCategories = master('vc', [['4S', '4 seater'], ['6S', '6 seater'], ['8S', '8 seater'], ['12S', '12 seater'], ['18S', '18 seater'], ['Premium', 'Premium vehicles'], ['Luxury', 'Luxury vehicles']]);
  const fuelTypes = master('ft', ['Diesel', 'Petrol', 'CNG', 'Electric']);
  const ownershipTypes = master('ot', ['Company Owned', 'Vendor Owned', 'Individual Owner', 'Leased', 'Rented', 'Third Party Financed']);
  const cities = master('ct', ['Chennai', 'Tambaram', 'Sriperumbudur', 'Chengalpattu', 'Kanchipuram', 'Tiruvallur', 'Bengaluru', 'Coimbatore']);
  const states = master('st', ['Tamil Nadu', 'Karnataka', 'Kerala', 'Andhra Pradesh', 'Telangana', 'Puducherry']);
  const vendorCategories = master('vcat', [['Fleet Operator', 'Multi-vehicle subcontractor'], ['Individual Owner', 'Owner-driver'], ['Rental Partner', 'Short term rentals']]);
  const expenseCategories = master('ec', ['Fuel', 'Toll', 'Parking', 'Maintenance', 'Insurance', 'Taxes', 'Permits', 'Other']);
  const maintenanceCategories = master('mc', ['Preventive Maintenance', 'Scheduled Service', 'Engine Repair', 'Tyre Replacement', 'Battery Replacement', 'Brake Service', 'Oil Change', 'Accident Repair', 'General Repair', 'Breakdown Maintenance']);
  const inventoryCategories = master('ic', ['Spare Parts', 'Vehicle Accessories', 'Tyres', 'Batteries', 'Engine Oil', 'Lubricants', 'Filters', 'Tools', 'Consumables']);
  const salaryComponents = master('sc', [['Basic', 'Earning'], ['Daily Wage', 'Earning'], ['Allowances', 'Earning'], ['Overtime', 'Earning'], ['Performance Bonus', 'Earning'], ['Incentives', 'Earning'], ['Advance Recovery', 'Deduction'], ['Penalty', 'Deduction'], ['Employee PF', 'Statutory deduction'], ['Employee ESI', 'Statutory deduction'], ['Professional Tax', 'Statutory deduction']]);
  const commissionTypes = master('cmt', ['Fixed Per Trip', 'Percentage', 'Monthly Rental', 'Per Kilometre', 'Per Day', 'Revenue Sharing', 'Slab Based', 'Customized']);
  const leaveTypes = master('lt', [['Casual Leave', 'Annual quota', 12], ['Sick Leave', 'Annual quota', 12], ['Earned Leave', 'Annual quota', 15], ['Paid Leave', 'Annual quota', 6], ['Unpaid Leave', 'No quota', 0], ['Emergency Leave', 'Annual quota', 3]]);
  const financialYears = master('fy', [['FY 2025-26', '01 Apr 2025 – 31 Mar 2026'], ['FY 2026-27', '01 Apr 2026 – 31 Mar 2027']]);
  const shifts = master('sh', [['General', '09:00 – 18:00'], ['Morning', '06:00 – 14:00'], ['Night', '22:00 – 06:00']]);

  // ---------- vendors ----------
  const vendorSeed: [string, string, Vendor['vendorType'], string, string, Vendor['status'], number][] = [
    ['ABC Travels', 'ABC Travels & Tours', 'Transport Company', 'Arun Balasubramanian', 'Fixed Per Trip', 'Active', 5],
    ['Sri Balaji Tours', 'Sri Balaji Tours and Travels', 'Sub-Vendor Fleet', 'Venkatesh Prabhu', 'Percentage', 'Active', 5],
    ['Murugan Cabs', 'Murugan Cab Services', 'Sub-Vendor Fleet', 'Murugan Pillai', 'Slab Based', 'Active', 5],
    ['Velan Travels', 'Velan Travels', 'Transport Company', 'Velan Sekar', 'Monthly Rental', 'Active', 5],
    ['Lakshmi Fleet Services', 'Lakshmi Fleet Services LLP', 'Sub-Vendor Fleet', 'Lakshmi Devi', 'Per Kilometre', 'Active', 5],
    ['Royal Car Rentals', 'Royal Car Rentals', 'Transport Company', 'Imran Basha', 'Customized', 'Active', 5],
    ['Kumar S', 'Kumar Owner Driver', 'Individual Owner', 'Kumar Subramani', 'Revenue Sharing', 'Active', 5],
    ['Annai Transports', 'Annai Transports', 'Sub-Vendor Fleet', 'Annamalai R', 'Fixed Per Trip', 'Under Review', 1],
  ];
  const vendors: Vendor[] = vendorSeed.map(([name, businessName, vendorType, ownerName, commissionType, status, stage], i) => {
    const onboard = i === 7 ? dayOff(-6) : iso(addDays(parseISO(START), -between(120, 700)));
    const history = Array.from({ length: stage + (stage === 5 ? 1 : 0) }, (_, s) => ({
      stage: s, date: addD(onboard, s * 3), by: s === 0 ? ownerName : 'Mohan Jayaraman', result: (s === 0 ? 'Submitted' : 'Completed') as 'Submitted' | 'Completed', note: s === 0 ? 'Online application' : undefined,
    }));
    return {
      ...b(`ven-${i + 1}`), vendorCode: `VEN-${pad(i + 1, 3)}`, name, businessName, vendorType,
      categoryId: vendorType === 'Individual Owner' ? 'vcat-2' : 'vcat-1', ownerName, mobile: phone(),
      email: `${name.toLowerCase().replace(/[^a-z]/g, '')}@vendor.example`, address: `${between(2, 180)}, ${pick(['Anna Salai', 'Mount Road', 'GST Road', 'Poonamallee High Road', 'Arcot Road', 'OMR'])}`,
      city: pick(['Chennai', 'Tambaram', 'Chengalpattu', 'Kanchipuram']), state: 'Tamil Nadu',
      pan: `AA${String.fromCharCode(65 + i)}PB${between(1000, 9999)}K`, gst: `33AA${String.fromCharCode(65 + i)}PB${between(1000, 9999)}K1Z${i}`,
      regNumber: `TN-REG-${between(10000, 99999)}`, bankName: pick(['HDFC Bank', 'ICICI Bank', 'State Bank of India', 'Indian Bank', 'Canara Bank']),
      accountHolder: businessName, accountNumber: `${between(10000000, 99999999)}${between(1000, 9999)}`, ifsc: `${pick(['HDFC', 'ICIC', 'SBIN', 'IDIB', 'CNRB'])}000${between(1000, 9999)}`,
      onboardingDate: onboard, agreementStart: stage === 5 ? addD(onboard, 15) : '', agreementEnd: stage === 5 ? addD(onboard, 15 + 730 + between(0, 300)) : '',
      commissionType, paymentCycle: i === 3 || i === 5 ? 'Monthly' : pick(['Monthly', 'Fortnightly', 'Monthly'] as const), status, onboardingStage: stage, stageHistory: history,
      remarks: i === 7 ? 'Awaiting verification of GST certificate and vehicle RCs' : '',
    };
  });

  // ---------- vehicles ----------
  type VS = [string, string, string, string, SeatCategory, boolean, boolean, string, string | null, Vehicle['ownershipType']];
  const vSeed: VS[] = [
    ['Maruti Suzuki Dzire', 'Maruti Suzuki', 'Dzire VXi', 'Sedan', '4S', false, false, 'CNG', null, 'Company Owned'],
    ['Toyota Etios', 'Toyota', 'Etios GD', 'Sedan', '4S', false, false, 'Diesel', null, 'Company Owned'],
    ['Toyota Innova Crysta', 'Toyota', 'Innova Crysta 2.4 GX', 'MUV', '6S', true, false, 'Diesel', null, 'Company Owned'],
    ['Mahindra Marazzo', 'Mahindra', 'Marazzo M4 8-Str', 'MUV', '8S', false, false, 'Diesel', null, 'Company Owned'],
    ['Force Traveller 12', 'Force Motors', 'Traveller 3350', 'Tempo Traveller', '12S', false, false, 'Diesel', null, 'Third Party Financed'],
    ['Tata Winger', 'Tata Motors', 'Winger 12 Seater', 'Tempo Traveller', '12S', false, false, 'Diesel', null, 'Company Owned'],
    ['Force Traveller 18', 'Force Motors', 'Traveller 4020', 'Mini Bus', '18S', false, false, 'Diesel', null, 'Company Owned'],
    ['Toyota Camry Hybrid', 'Toyota', 'Camry Hybrid', 'Luxury Sedan', '4S', false, true, 'Petrol', null, 'Leased'],
    ['Maruti Suzuki Dzire', 'Maruti Suzuki', 'Dzire ZXi', 'Sedan', '4S', false, false, 'CNG', 'ven-1', 'Vendor Owned'],
    ['Maruti Suzuki Ertiga', 'Maruti Suzuki', 'Ertiga VXi', 'MUV', '6S', false, false, 'CNG', 'ven-1', 'Vendor Owned'],
    ['Toyota Innova', 'Toyota', 'Innova 2.5 G', 'MUV', '6S', false, false, 'Diesel', 'ven-1', 'Vendor Owned'],
    ['Toyota Etios', 'Toyota', 'Etios VD', 'Sedan', '4S', false, false, 'Diesel', 'ven-2', 'Vendor Owned'],
    ['Force Traveller 12', 'Force Motors', 'Traveller 3050', 'Tempo Traveller', '12S', false, false, 'Diesel', 'ven-2', 'Vendor Owned'],
    ['Hyundai Aura', 'Hyundai', 'Aura S CNG', 'Sedan', '4S', false, false, 'CNG', 'ven-3', 'Vendor Owned'],
    ['Toyota Innova Crysta', 'Toyota', 'Innova Crysta 2.4 G', 'MUV', '6S', false, false, 'Diesel', 'ven-3', 'Vendor Owned'],
    ['Eicher Skyline', 'Eicher', 'Skyline Pro 18', 'Mini Bus', '18S', false, false, 'Diesel', 'ven-4', 'Vendor Owned'],
    ['Maruti Suzuki Ertiga', 'Maruti Suzuki', 'Ertiga ZXi', 'MUV', '6S', false, false, 'Petrol', 'ven-5', 'Vendor Owned'],
    ['Kia Carens', 'Kia', 'Carens Prestige', 'MUV', '6S', false, false, 'Diesel', 'ven-5', 'Vendor Owned'],
    ['Mercedes-Benz E-Class', 'Mercedes-Benz', 'E 220d', 'Luxury Sedan', '4S', false, true, 'Diesel', 'ven-6', 'Rented'],
    ['Maruti Suzuki Dzire', 'Maruti Suzuki', 'Dzire VXi', 'Sedan', '4S', false, false, 'CNG', 'ven-7', 'Individual Owner'],
  ];
  const seatsOf: Record<SeatCategory, number> = { '4S': 4, '6S': 6, '8S': 8, '12S': 12, '18S': 18 };
  const rtos = ['TN 09', 'TN 10', 'TN 11', 'TN 12', 'TN 14', 'TN 19', 'TN 22'];
  const vehicles: Vehicle[] = vSeed.map(([name, brand, model, vehicleType, category, premium, luxury, fuel, vendorId, ownershipType], i) => {
    const rto = rtos[i % rtos.length];
    const year = between(2019, 2025);
    const vendor = vendors.find((v) => v.id === vendorId);
    return {
      ...b(`veh-${i + 1}`), vehicleCode: `VEH-${pad(i + 1, 3)}`, name, regNumber: `${rto} ${String.fromCharCode(65 + (i % 26))}${String.fromCharCode(66 + ((i * 3) % 24))} ${between(1000, 9999)}`,
      brand, model, year, vehicleType, category, seats: seatsOf[category], premium, luxury, fuelType: fuel,
      transmission: luxury ? 'Automatic' : 'Manual', departmentId: 'dep-1', rtoOffice: `RTO ${rto.replace(' ', '-')} Chennai`,
      registrationDate: `${year}-${pad(between(1, 12), 2)}-${pad(between(1, 28), 2)}`, ownershipType,
      ownerName: vendor ? (vendor.vendorType === 'Individual Owner' ? vendor.ownerName : vendor.businessName) : ownershipType === 'Leased' ? 'Orix Leasing (Lessor)' : ownershipType === 'Third Party Financed' ? 'Karunadu (financed – Cholamandalam)' : 'Karunadu Services Pvt Ltd',
      vendorId, driverId: null, alertContact: phone(), engineNumber: `ENG${between(100000, 999999)}${String.fromCharCode(65 + i)}`,
      chassisNumber: `MA${between(1, 9)}${String.fromCharCode(70 + (i % 10))}${between(10000000, 99999999)}`,
      colour: pick(['White', 'Silver', 'Pearl White', 'Grey', 'Black']), odometer: between(25000, 140000),
      status: 'Available', verificationStatus: 'Verified', photos: [],
    };
  });

  // ---------- drivers ----------
  type DS = [string, string | null, string | null, SalaryType, number, number, number];
  const dSeed: DS[] = [
    ['Ramesh Kumar', null, 'veh-1', 'Daily Wage', 800, 0, 0],
    ['Suresh Babu', null, 'veh-2', 'Daily Wage', 750, 0, 0],
    ['Prakash Raj', null, 'veh-3', 'Monthly Fixed', 0, 24000, 0],
    ['Senthil Murugan', null, 'veh-4', 'Monthly Fixed', 0, 22000, 0],
    ['Karthik Raja', null, 'veh-5', 'Per Trip', 0, 0, 650],
    ['Manikandan P', null, 'veh-6', 'Hybrid', 0, 12000, 250],
    ['Vijay Anand', null, 'veh-7', 'Per Kilometre', 0, 0, 0],
    ['Arjun Pandian', null, 'veh-8', 'Monthly Fixed', 0, 28000, 0],
    ['Selvam K', 'ven-1', 'veh-9', 'Daily Wage', 700, 0, 0],
    ['Murali Dharan', 'ven-1', 'veh-10', 'Monthly Fixed', 0, 18000, 0],
    ['Ganesh Moorthy', 'ven-1', 'veh-11', 'Per Trip', 0, 0, 450],
    ['Rajesh Kannan', 'ven-2', 'veh-12', 'Daily Wage', 700, 0, 0],
    ['Dinesh Kumar', 'ven-3', 'veh-14', 'Monthly Fixed', 0, 17500, 0],
    ['Balaji Natarajan', 'ven-5', 'veh-17', 'Incentive Based', 0, 15000, 0],
    ['Kumar Subramani', 'ven-7', 'veh-20', 'Monthly Fixed', 0, 16000, 0],
  ];
  const bloods = ['O+', 'B+', 'A+', 'AB+', 'O-', 'B-'];
  const drivers: Driver[] = dSeed.map(([name, vendorId, vehicleId, salaryType, daily, monthly, perTrip], i) => {
    const joining = iso(addDays(parseISO(START), -between(200, 1500)));
    const issue = iso(addDays(TODAY, -between(900, 4000)));
    let expiry = iso(addDays(TODAY, between(400, 4000)));
    if (i === 6) expiry = dayOff(25);
    if (i === 12) expiry = dayOff(-15);
    return {
      ...b(`drv-${i + 1}`), driverCode: `DRV-${pad(i + 1, 3)}`, name, mobile: phone(), email: `${name.split(' ')[0].toLowerCase()}${i + 1}@drivers.example`,
      idDocNumber: `XXXX XXXX ${between(1000, 9999)}`, licenceNumber: `TN${pad(between(1, 99), 2)} ${between(2005, 2020)}${between(1000000, 9999999)}`,
      licenceType: seatsOf[vehicles.find((v) => v.id === vehicleId)?.category ?? '4S'] >= 12 ? 'Transport (HMV)' : 'LMV – Transport',
      licenceIssueDate: issue, licenceExpiryDate: expiry, dob: `${between(1975, 1998)}-${pad(between(1, 12), 2)}-${pad(between(1, 28), 2)}`,
      joiningDate: joining, slotFrom: '08:00', slotTo: '20:00', presentAddress: `${between(1, 99)}, ${pick(['Kamaraj Street', 'Gandhi Nagar', 'Nehru Street', 'Bharathi Salai', 'Periyar Nagar'])}, ${pick(['Tambaram', 'Pallavaram', 'Chromepet', 'Velachery', 'Porur', 'Avadi'])}`,
      permanentAddress: `${pick(['Villupuram', 'Tiruvannamalai', 'Salem', 'Madurai', 'Trichy', 'Vellore'])} District, Tamil Nadu`,
      emergencyContactName: pick(['Lakshmi', 'Selvi', 'Kannan', 'Revathi', 'Murugan']), emergencyContactPhone: phone(),
      bloodGroup: pick(bloods), vendorId, vehicleId, salaryType, dailyWage: daily, monthlySalary: monthly, perTripRate: perTrip,
      bankName: pick(['State Bank of India', 'Indian Bank', 'Canara Bank', 'HDFC Bank']), bankAccount: `${between(10000000, 99999999)}${between(100, 999)}`,
      ifsc: `${pick(['SBIN', 'IDIB', 'CNRB', 'HDFC'])}000${between(1000, 9999)}`, status: 'Active', leaveStatus: 'Available',
      rating: Math.round((3.5 + R() * 1.5) * 10) / 10,
      assignmentHistory: vehicleId ? [{ vehicleId, from: joining, by: 'Mohan Jayaraman' }] : [],
    };
  });
  for (const d of drivers) {
    const v = vehicles.find((x) => x.id === d.vehicleId);
    if (v) v.driverId = d.id;
  }
  // Show reassignment history for Driver A
  drivers[0].assignmentHistory = [
    { vehicleId: 'veh-2', from: drivers[0].joiningDate, to: addD(START, -60), by: 'Mohan Jayaraman' },
    { vehicleId: 'veh-1', from: addD(START, -59), by: 'Priya Raghavan' },
  ];

  // ---------- employees ----------
  type ES = [string, string, string, number];
  const eSeed: ES[] = [
    ['Priya Raghavan', 'dep-1', 'pos-1', 65000], ['Karthikeyan S', 'dep-2', 'pos-2', 42000], ['Meena Sundaram', 'dep-3', 'pos-4', 38000],
    ['Lakshmi Narayanan', 'dep-4', 'pos-5', 32000], ['Rajkumar V', 'dep-2', 'pos-6', 24000], ['Divya Krishnan', 'dep-1', 'pos-3', 28000],
    ['Anand Kumar', 'dep-1', 'pos-8', 22000], ['Sathish Kumar', 'dep-5', 'pos-7', 21000], ['Revathi Mohan', 'dep-3', 'pos-4', 30000], ['Vignesh R', 'dep-2', 'pos-6', 20000],
  ];
  const employees: Employee[] = eSeed.map(([name, departmentId, positionId], i) => {
    const doj = iso(addDays(parseISO(START), -between(150, 2500)));
    const city = pick(['Chennai', 'Tambaram', 'Chengalpattu']);
    return {
      ...b(`emp-${i + 1}`), employeeCode: `EMP-${pad(i + 1, 3)}`, name, payrollType: 'Monthly', departmentId, positionId, branchId: i % 4 === 3 ? 'br-2' : 'br-1',
      mobile: phone(), altMobile: '', email: `${name.split(' ')[0].toLowerCase()}@karunadu.example`, altEmail: '', bloodGroup: pick(bloods),
      dob: `${between(1978, 2000)}-${pad(between(1, 12), 2)}-${pad(between(1, 28), 2)}`, doj, slotFrom: '09:00', slotTo: '18:00',
      fatherName: `${pick(['Raghavan', 'Sundaram', 'Krishnan', 'Natarajan', 'Mohan'])} ${pick(['S', 'K', 'R', 'V'])}`, motherName: `${pick(['Kamala', 'Saroja', 'Vasantha', 'Meenakshi', 'Janaki'])}`,
      presentContact: phone(), permanentContact: phone(), presentAddress: `${between(1, 120)}, ${pick(['2nd Main Road', 'Lake View Road', 'Temple Street', 'Station Road'])}, ${city}`,
      permanentAddress: `${pick(['Madurai', 'Thanjavur', 'Tirunelveli', 'Erode'])}, Tamil Nadu`, presentCity: city, permanentCity: pick(['Madurai', 'Thanjavur', 'Erode']),
      refName: pick(['Ravi Shankar', 'Gopal K', 'Shanthi R']), refMobile: phone(), refAddress: 'Chennai', refEmail: 'reference@example.com',
      status: 'Active', history: [{ date: doj, action: 'Joined', by: 'HR', details: 'Employee onboarded' }],
    };
  });

  // ---------- salary structures ----------
  const salaryStructures: SalaryStructure[] = [
    ...drivers.map((d, i): SalaryStructure => ({
      ...b(`ss-d${i + 1}`), personType: 'driver', personId: d.id, salaryType: d.salaryType, dailyRate: d.dailyWage, monthlySalary: d.monthlySalary,
      perTripRate: d.perTripRate, perKmRate: d.salaryType === 'Per Kilometre' ? 9 : 0, basic: d.monthlySalary || d.dailyWage * 26,
      allowances: i === 0 ? 500 : d.vendorId ? 0 : 750, overtimeRate: i === 0 ? 150 : 120, performanceIncentive: 0,
      pfApplicable: !d.vendorId, esiApplicable: !d.vendorId, ptApplicable: !d.vendorId,
      annualCtc: Math.round(((d.monthlySalary || d.dailyWage * 26 || d.perTripRate * 30 || 20000) + 750) * 12),
      effectiveFrom: d.joiningDate, payrollBy: d.vendorId ? 'Vendor' : 'Company', status: 'Active',
    })),
    ...employees.map((e, i): SalaryStructure => ({
      ...b(`ss-e${i + 1}`), personType: 'employee', personId: e.id, salaryType: 'Monthly Fixed', dailyRate: 0, monthlySalary: eSeed[i][3],
      perTripRate: 0, perKmRate: 0, basic: Math.round(eSeed[i][3] * 0.5), allowances: Math.round(eSeed[i][3] * 0.05), overtimeRate: 0, performanceIncentive: 0,
      pfApplicable: true, esiApplicable: true, ptApplicable: true, annualCtc: Math.round(eSeed[i][3] * 1.05 * 12 + eSeed[i][3] * 0.06 * 12),
      effectiveFrom: e.doj, payrollBy: 'Company', status: 'Active',
    })),
  ];

  // ---------- attendance ----------
  const persons = [...drivers.map((d) => ({ type: 'driver' as const, id: d.id })), ...employees.map((e) => ({ type: 'employee' as const, id: e.id }))];
  const allDates = daysBetween(START, T);
  const m2Dates = datesOfMonth(M2);
  const holiday = m2Dates.find((d, idx) => idx > 10 && getDay(parseISO(d)) === 1) ?? m2Dates[15];
  const attendance: Attendance[] = [];
  const attIndex = new Map<string, Attendance>();
  let attN = 0;
  const abcDrivers = new Set(['drv-9', 'drv-10', 'drv-11']);
  for (const p of persons) {
    for (const d of allDates) {
      let status: AttendanceStatus;
      if (isSunday(d)) status = 'Weekly Off';
      else if (d === holiday) status = 'Holiday';
      else if (p.type === 'driver' && abcDrivers.has(p.id) && d.startsWith(M1)) status = 'Present';
      else {
        const x = R();
        status = x < 0.87 ? 'Present' : x < 0.91 ? 'Absent' : x < 0.94 ? 'Half Day' : x < 0.97 ? 'Paid Leave' : x < 0.985 ? 'Unpaid Leave' : 'On Duty';
      }
      let clockIn = '';
      let clockOut = '';
      let ot = 0;
      if (status === 'Present' || status === 'On Duty') {
        clockIn = chance(0.1) ? `09:${pad(between(16, 45), 2)}` : `08:${pad(between(35, 59), 2)}`;
        clockOut = `${pad(between(17, 19), 2)}:${pad(between(0, 59), 2)}`;
      } else if (status === 'Half Day') { clockIn = '09:00'; clockOut = '13:30'; }
      const isToday = d === T;
      if (isToday && clockOut && nowHour < 18) clockOut = '';
      const hours = hoursBetween(clockIn, clockOut);
      if (hours > 9.5) ot = Math.floor((hours - 9) * 2) / 2;
      const pending = d.startsWith(M0) && d > dayOff(-3);
      const rec: Attendance = {
        ...b(`att-${++attN}`), personType: p.type, personId: p.id, date: d, shift: 'General', clockIn, clockOut, hours,
        status, overtimeHours: ot, leaveType: status === 'Paid Leave' ? pick(['Casual Leave', 'Sick Leave']) : status === 'Unpaid Leave' ? 'Unpaid Leave' : undefined,
        remarks: status === 'Holiday' ? 'Festival holiday' : '', approvalStatus: pending ? 'Pending' : 'Approved',
      };
      attendance.push(rec);
      attIndex.set(`${p.id}|${d}`, rec);
    }
  }
  // Driver A (drv-1) in M1: exactly 26 present days, 10 OT hours (5 × 2h)
  {
    const recs = attendance.filter((a) => a.personId === 'drv-1' && a.date.startsWith(M1));
    for (const a of recs) {
      if (a.status === 'Weekly Off') continue;
      Object.assign(a, { status: 'Present', clockIn: '08:50', clockOut: '18:00', hours: 9.17, overtimeHours: 0, leaveType: undefined, remarks: '' });
    }
    let present = recs.filter((a) => a.status === 'Present').length;
    for (const a of [...recs].reverse()) {
      if (present <= 26) break;
      if (a.status === 'Present') { Object.assign(a, { status: 'Weekly Off', clockIn: '', clockOut: '', hours: 0, remarks: 'Compensatory off' }); present--; }
    }
    for (const a of recs) {
      if (present >= 26) break;
      if (a.status === 'Weekly Off') { Object.assign(a, { status: 'Present', clockIn: '08:50', clockOut: '18:00', hours: 9.17, remarks: 'Sunday duty' }); present++; }
    }
    recs.filter((a) => a.status === 'Present').slice(2, 7).forEach((a) => Object.assign(a, { clockOut: '20:00', hours: 11.17, overtimeHours: 2 }));
  }
  // An attendance correction request awaiting approval
  {
    const a = attendance.find((x) => x.personId === 'drv-2' && x.date.startsWith(M0) && x.status === 'Absent' && x.approvalStatus === 'Approved')
      ?? attendance.find((x) => x.personId === 'drv-2' && x.date.startsWith(M0) && x.status === 'Present');
    if (a) Object.assign(a, { correction: { prevStatus: a.status, reason: 'Was on duty – biometric failure', requestedBy: 'Suresh Babu' }, status: 'On Duty', approvalStatus: 'Pending' });
  }
  const workedOn = (personId: string | null, d: string) => {
    if (!personId) return false;
    const a = attIndex.get(`${personId}|${d}`);
    return !!a && (a.status === 'Present' || a.status === 'On Duty');
  };

  // ---------- leaves (derived from attendance + pending requests) ----------
  const leaves: Leave[] = [];
  let lvN = 0;
  for (const a of attendance) {
    if (a.status === 'Paid Leave' || a.status === 'Unpaid Leave') {
      leaves.push({ ...b(`lv-${++lvN}`), personType: a.personType, personId: a.personId, leaveType: a.leaveType ?? 'Casual Leave', from: a.date, to: a.date, days: 1, reason: pick(['Personal work', 'Fever', 'Family function', 'Medical appointment']), status: a.approvalStatus === 'Approved' ? 'Approved' : 'Pending', appliedOn: addD(a.date, -2), paid: a.status === 'Paid Leave' });
    }
  }
  leaves.push({ ...b(`lv-${++lvN}`), personType: 'driver', personId: 'drv-1', leaveType: 'Casual Leave', from: dayOff(6), to: dayOff(7), days: 2, reason: 'Family function in native place', status: 'Pending', appliedOn: T, paid: true });
  leaves.push({ ...b(`lv-${++lvN}`), personType: 'employee', personId: 'emp-6', leaveType: 'Earned Leave', from: dayOff(10), to: dayOff(14), days: 5, reason: 'Vacation', status: 'Pending', appliedOn: dayOff(-1), paid: true });
  leaves.push({ ...b(`lv-${++lvN}`), personType: 'driver', personId: 'drv-4', leaveType: 'Sick Leave', from: dayOff(1), to: dayOff(1), days: 1, reason: 'Doctor appointment', status: 'Pending', appliedOn: T, paid: true });

  // ---------- customers, contracts, rate cards ----------
  const cSeed: [string, string, string, number][] = [
    ['Infovista Technologies Pvt Ltd', 'Sholinganallur, OMR, Chennai', 'Karthik Iyer', 30],
    ['Greenfield Software Park LLP', 'Guindy Industrial Estate, Chennai', 'Nisha Menon', 30],
    ['Nexora Global Services Pvt Ltd', 'DLF IT Park, Manapakkam, Chennai', 'Rahul Verma', 45],
    ['Sunrise Pharma Ltd', 'Ambattur Industrial Estate, Chennai', 'Deepa Srinivasan', 30],
    ['Kaveri Auto Components Ltd', 'Oragadam Industrial Corridor', 'Sanjay Reddy', 45],
    ['BlueOcean BPO Solutions', 'Perungudi, Chennai', 'Fathima Begum', 15],
  ];
  const customers: Customer[] = cSeed.map(([companyName, address, contactPerson, terms], i) => ({
    ...b(`cus-${i + 1}`), customerCode: `CUS-${pad(i + 1, 3)}`, companyName, contactPerson, email: `transport@${companyName.split(' ')[0].toLowerCase()}.example`,
    phone: phone(), address, gst: `33AAC${String.fromCharCode(70 + i)}${between(1000, 9999)}Q1Z${i + 1}`, billingAddress: `Accounts Payable, ${address}`,
    paymentTermsDays: terms, contractStart: addD(START, -between(200, 500)), contractEnd: dayOff(between(120, 500)), status: 'Active',
  }));
  const customerContracts: CustomerContract[] = customers.map((c, i) => ({
    ...b(`cc-${i + 1}`), contractNumber: `MJT/CC/${pad(i + 1, 3)}`, customerId: c.id, startDate: c.contractStart, endDate: c.contractEnd,
    serviceType: i === 4 ? 'Shift Transport + Outstation' : 'Employee Shift Transport', vehicleCategories: i >= 4 ? '4S, 6S, 8S, 12S, 18S' : '4S, 6S, 8S, 12S, 18S, Premium, Luxury',
    nightCharge: 250, waitingChargePerHour: 150, additionalCharges: 'Toll & parking at actuals', paymentTermsDays: c.paymentTermsDays, gstRate: 5, status: 'Active',
  }));
  const baseRates: Record<BillingCategory, [number, number]> = { '4S': [1800, 14], '6S': [2400, 18], '8S': [2800, 20], '12S': [3800, 26], '18S': [5000, 32], Premium: [3200, 22], Luxury: [6500, 40] };
  const rateCards: RateCard[] = [];
  let rcN = 0;
  customers.forEach((c, ci) => {
    const cats: BillingCategory[] = ci >= 4 ? ['4S', '6S', '8S', '12S', '18S'] : ['4S', '6S', '8S', '12S', '18S', 'Premium', 'Luxury'];
    for (const cat of cats) {
      const [rate, km] = baseRates[cat];
      const adj = 1 + (ci - 2) * 0.03;
      const card: RateCard = {
        ...b(`rc-${++rcN}`), customerId: c.id, contractId: `cc-${ci + 1}`, category: cat, baseRate: Math.round((rate * adj) / 10) * 10, includedKm: 40,
        extraKmRate: km, extraHourRate: Math.round(km * 12), nightCharge: 250, effectiveFrom: c.contractStart, effectiveTo: null, status: 'Active',
      };
      if (ci === 0 && cat === '4S') {
        // Mid-month rate revision in M1 (16th onwards)
        card.effectiveTo = `${M1}-15`;
        rateCards.push(card);
        rateCards.push({ ...card, ...b(`rc-${++rcN}`), baseRate: card.baseRate + 100, effectiveFrom: `${M1}-16`, effectiveTo: null, customPricing: 'Revised rate – fuel escalation clause' });
      } else rateCards.push(card);
    }
  });

  // ---------- routes & pickup points ----------
  const rSeed: [string, string, number, number, string[]][] = [
    ['Tambaram', 'Sholinganallur (OMR)', 22, 55, ['Tambaram East', 'Selaiyur', 'Medavakkam', 'Perumbakkam']],
    ['Velachery', 'Guindy Industrial Estate', 9, 30, ['Velachery Bus Stand', 'Vijayanagar', 'Kathipara']],
    ['Porur', 'DLF IT Park Manapakkam', 12, 35, ['Porur Junction', 'Ramapuram', 'Mugalivakkam']],
    ['Anna Nagar', 'Ambattur Industrial Estate', 10, 35, ['Anna Nagar Tower', 'Thirumangalam', 'Padi']],
    ['T. Nagar', 'Tidel Park Taramani', 11, 40, ['Pondy Bazaar', 'Saidapet', 'Adyar Depot']],
    ['Chengalpattu', 'Mahindra World City', 18, 40, ['Chengalpattu Bus Stand', 'Paranur', 'MWC Gate 1']],
    ['Avadi', 'Sriperumbudur SIPCOT', 28, 60, ['Avadi Check Post', 'Thirumazhisai', 'Chembarambakkam', 'SIPCOT Gate']],
    ['Adyar', 'Siruseri SIPCOT', 26, 55, ['Adyar Signal', 'Thiruvanmiyur', 'Sholinganallur', 'Navalur']],
    ['Chennai Airport', 'Perungudi', 16, 40, ['Airport Arrivals', 'Pallavaram', 'Thoraipakkam']],
    ['Koyambedu', 'Oragadam Industrial Corridor', 40, 80, ['CMBT', 'Porur', 'Kundrathur', 'Oragadam']],
  ];
  const routes: RouteMaster[] = rSeed.map(([start, destination, distanceKm, durationMin, stops], i) => ({
    ...b(`rte-${i + 1}`), routeCode: `RTE-${pad(i + 1, 3)}`, name: `${start} – ${destination}`, start, destination,
    description: `Shift route from ${start} to ${destination}`, distanceKm, durationMin,
    stops: stops.map((s, si) => ({ name: s, type: si < stops.length - 1 ? 'Pickup' : 'Drop' })), status: 'Active',
  }));
  const pickupPoints: PickupPoint[] = routes.flatMap((r, i) => r.stops.slice(0, i % 2 === 0 ? 2 : 1).map((s, si) => ({
    ...b(`pp-${i + 1}-${si + 1}`), routeId: r.id, startPoint: s.name, endPoint: r.destination, requisitionFor: customers[i % 6].companyName,
    requestType: (['Pickup', 'Drop', 'Both'] as const)[(i + si) % 3], type: (['Regular', 'Shift Based', 'Ad-hoc'] as const)[(i + si) % 3],
    effectiveDate: addD(START, -30 + i), status: 'Active' as const,
  })));

  // ---------- vendor contracts ----------
  const vcSeed: [string, VendorContract['model'], number, number, VendorContract['status'], boolean, string | null][] = [
    ['ven-1', 'Fixed Per Trip', 1000, 0, 'Active', false, null],
    ['ven-2', 'Percentage', 0, 80, 'Active', false, null],
    ['ven-3', 'Slab Based', 0, 0, 'Active', false, null],
    ['ven-4', 'Monthly Rental', 45000, 0, 'Active', false, 'veh-16'],
    ['ven-5', 'Per Kilometre', 14, 0, 'Active', true, null],
    ['ven-6', 'Customized', 60000, 0, 'Active', false, 'veh-19'],
    ['ven-7', 'Revenue Sharing', 0, 75, 'Active', false, null],
    ['ven-8', 'Fixed Per Trip', 950, 0, 'Pending Approval', false, null],
  ];
  const vendorContracts: VendorContract[] = vcSeed.map(([vendorId, model, rate, percentage, status, dep, vehicleId], i) => {
    const v = vendors.find((x) => x.id === vendorId)!;
    return {
      ...b(`vcon-${i + 1}`), contractCode: `VC-${pad(i + 1, 3)}`, vendorId, model, rate, percentage,
      slabs: model === 'Slab Based' ? [{ from: 1, to: 30, rate: 900 }, { from: 31, to: 60, rate: 950 }, { from: 61, to: null, rate: 1000 }] : [],
      effectiveFrom: v.agreementStart || T, effectiveTo: v.agreementEnd || dayOff(730), vehicleId, vehicleCategory: null, customerId: null,
      minTrips: model === 'Fixed Per Trip' ? 60 : 0, paymentFrequency: v.paymentCycle, additionalCharges: 0, approvedDeductions: 0,
      settlementDependsOnCollection: dep, status,
    };
  });
  vendorContracts.push({ ...vendorContracts[0], ...b('vcon-9'), contractCode: 'VC-009', rate: 950, effectiveFrom: addD(vendorContracts[0].effectiveFrom, -400), effectiveTo: addD(vendorContracts[0].effectiveFrom, -1), status: 'Expired', minTrips: 0 });

  // ---------- trips ----------
  const vehicleCustomer: Record<string, string> = { 'veh-1': 'cus-1', 'veh-2': 'cus-2', 'veh-3': 'cus-1', 'veh-4': 'cus-3', 'veh-5': 'cus-2', 'veh-6': 'cus-4', 'veh-7': 'cus-3', 'veh-8': 'cus-1', 'veh-9': 'cus-1', 'veh-10': 'cus-2', 'veh-11': 'cus-3', 'veh-12': 'cus-4', 'veh-14': 'cus-5', 'veh-17': 'cus-6', 'veh-20': 'cus-5' };
  const vehicleRoute: Record<string, string> = { 'veh-1': 'rte-1', 'veh-2': 'rte-2', 'veh-3': 'rte-8', 'veh-4': 'rte-3', 'veh-5': 'rte-2', 'veh-6': 'rte-4', 'veh-7': 'rte-3', 'veh-8': 'rte-9', 'veh-9': 'rte-1', 'veh-10': 'rte-5', 'veh-11': 'rte-3', 'veh-12': 'rte-4', 'veh-14': 'rte-10', 'veh-17': 'rte-9', 'veh-20': 'rte-7' };
  const tripVehicles = vehicles.filter((v) => vehicleCustomer[v.id]);
  const times = ['06:00', '07:30', '09:00', '14:00', '18:30', '22:30'];
  const rawTrips: Omit<Trip, 'tripCode'>[] = [];
  let tN = 0;
  const contractFor = (vendorId: string | null) => vendorContracts.find((c) => c.vendorId === vendorId && c.status === 'Active');
  const makeTrip = (v: Vehicle, d: string, time: string, status: Trip['status'], acceptance: Trip['acceptance'] = 'Accepted'): Omit<Trip, 'tripCode'> => {
    const customerId = vehicleCustomer[v.id];
    const route = routes.find((r) => r.id === vehicleRoute[v.id])!;
    const category: BillingCategory = v.luxury ? 'Luxury' : v.premium ? 'Premium' : v.category;
    const distanceKm = route.distanceKm + between(0, 12) + (chance(0.08) ? between(25, 60) : 0);
    const card = findRateCard(rateCards, customerId, category, d);
    const customerRate = card ? tripCharge({ distanceKm, startTime: time }, card).total : 0;
    const vc = contractFor(v.vendorId);
    const h = Number(time.split(':')[0]);
    const endH = (h + Math.ceil(route.durationMin / 60) + 1) % 24;
    return {
      ...b(`trp-${++tN}`), date: d, customerId, contractId: `cc-${customerId.split('-')[1]}`, routeId: route.id, vehicleId: v.id, driverId: v.driverId, vendorId: v.vendorId,
      pickup: h < 12 ? route.stops[0].name : route.destination, drop: h < 12 ? route.destination : route.stops[0].name, startTime: time, endTime: `${pad(endH, 2)}:${time.split(':')[1]}`, passengers: Math.max(1, v.seats - between(0, 2)),
      distanceKm, tripType: h < 12 ? 'Pickup' : 'Drop', billingCategory: category, customerRate, vendorRate: vc?.model === 'Fixed Per Trip' ? vc.rate : 0,
      driverIncentive: h >= 22 || h < 6 ? 100 : 0, status, validationStatus: 'Valid', acceptance, invoiceId: null, settlementId: null, source: 'Manual',
    };
  };
  const futureStatuses: Trip['status'][] = ['Approved', 'Assigned', 'Pending Validation', 'Uploaded', 'Assigned'];
  for (const d of daysBetween(START, dayOff(3))) {
    if (isSunday(d)) continue;
    for (const v of tripVehicles) {
      if (v.vendorId === 'ven-1' && d.startsWith(M1)) continue;
      if (d <= T) {
        if (!workedOn(v.driverId, d) || !chance(0.75)) continue;
        const time = pick(times);
        let status: Trip['status'] = chance(0.04) ? 'Cancelled' : 'Completed';
        if (d === T) {
          const h = Number(time.split(':')[0]);
          status = h + 2 <= nowHour ? 'Completed' : h <= nowHour ? 'In Progress' : 'Assigned';
        }
        rawTrips.push(makeTrip(v, d, time, status));
      } else if (chance(0.5)) {
        rawTrips.push(makeTrip(v, d, pick(times), pick(futureStatuses), 'Pending'));
      }
    }
  }
  // ABC Travels – M1: exactly 120 assigned trips, 5 rejected by vendor
  {
    const abc = vehicles.filter((v) => v.vendorId === 'ven-1');
    const days = datesOfMonth(M1).filter((d) => !isSunday(d));
    const rejected = new Set([7, 30, 55, 80, 101]);
    for (let i = 0; i < 120; i++) {
      const d = days[i % days.length];
      const slot = Math.floor(i / days.length);
      const v = abc[i % 3];
      const t = makeTrip(v, d, ['07:30', '18:30', '14:00', '22:30', '09:00'][slot % 5], rejected.has(i) ? 'Cancelled' : 'Completed', rejected.has(i) ? 'Rejected' : 'Accepted');
      rawTrips.push(t);
    }
  }
  // Validation failures in current month (uploaded data)
  rawTrips.filter((t) => t.status === 'Pending Validation').slice(0, 2).forEach((t, i) => {
    t.status = 'Validation Failed';
    t.validationStatus = 'Invalid';
    t.validationErrors = i === 0 ? ['Passenger count exceeds seating capacity'] : ['Duplicate trip for vehicle & time'];
  });
  rawTrips.sort((a, b2) => (a.date + a.startTime).localeCompare(b2.date + b2.startTime));
  const trips: Trip[] = rawTrips.map((t, i) => ({ ...t, tripCode: `TRP-${pad(i + 1, 5)}`, source: t.date > T && t.status === 'Uploaded' ? 'Upload' : t.source }));
  for (const v of vehicles) if (trips.some((t) => t.vehicleId === v.id && t.status === 'In Progress')) v.status = 'On Trip';

  // Upcoming trips awaiting driver/vehicle scheduling (deterministic – no RNG so the rest of the seed is unchanged)
  {
    let k = 0;
    for (const t of trips) {
      if (t.date <= T || ['Validation Failed', 'Pending Validation'].includes(t.status)) continue;
      k += 1;
      if (t.vendorId ? k % 2 === 0 : k % 3 === 0) Object.assign(t, { driverId: null, vehicleId: null, status: 'Approved', acceptance: t.vendorId ? 'Pending' : 'Accepted' });
    }
    const abcVehicles = vehicles.filter((v) => v.vendorId === 'ven-1');
    const slots = ['07:30', '18:30', '09:00', '22:30'];
    let x = 0;
    for (let off = 4; off <= 10; off++) {
      const d = dayOff(off);
      if (isSunday(d)) continue;
      for (let s2 = 0; s2 < 3; s2++) {
        const v = abcVehicles[(off + s2) % abcVehicles.length];
        const customerId = vehicleCustomer[v.id];
        const route = routes.find((r) => r.id === vehicleRoute[v.id])!;
        const time = slots[(off + s2) % slots.length];
        const h = Number(time.split(':')[0]);
        const card = findRateCard(rateCards, customerId, v.category, d);
        const vc = contractFor('ven-1');
        trips.push({
          ...b(`trp-x${++x}`), tripCode: `TRP-${pad(trips.length + 1, 5)}`, date: d, customerId, contractId: `cc-${customerId.split('-')[1]}`, routeId: route.id,
          vehicleId: null, driverId: null, vendorId: 'ven-1', pickup: h < 12 ? route.stops[0].name : route.destination, drop: h < 12 ? route.destination : route.stops[0].name,
          startTime: time, endTime: `${pad((h + Math.ceil(route.durationMin / 60) + 1) % 24, 2)}:${time.split(':')[1]}`, passengers: Math.max(1, v.seats - 1 - (s2 % 2)),
          distanceKm: route.distanceKm, tripType: h < 12 ? 'Pickup' : 'Drop', billingCategory: v.category, customerRate: card ? tripCharge({ distanceKm: route.distanceKm, startTime: time }, card).total : 0,
          vendorRate: vc?.model === 'Fixed Per Trip' ? vc.rate : 0, driverIncentive: h >= 22 || h < 6 ? 100 : 0, status: 'Approved', validationStatus: 'Valid', acceptance: 'Pending',
          invoiceId: null, settlementId: null, source: 'Upload',
        });
      }
    }
  }

  // Demo driver (drv-1): always have a startable trip later today and trips tomorrow (deterministic, no RNG)
  {
    const v = vehicles.find((x) => x.driverId === 'drv-1' && vehicleCustomer[x.id]);
    if (v) {
      const customerId = vehicleCustomer[v.id];
      const route = routes.find((r) => r.id === vehicleRoute[v.id])!;
      const tomorrow = isSunday(dayOff(1)) ? dayOff(2) : dayOff(1);
      const slots: [string, string][] = [];
      if (nowHour < 22) slots.push([T, `${pad(Math.min(nowHour + 1, 22), 2)}:30`]);
      slots.push([tomorrow, '07:30'], [tomorrow, '18:30']);
      let y = 0;
      for (const [d, time] of slots) {
        const h = Number(time.split(':')[0]);
        const card = findRateCard(rateCards, customerId, v.category, d);
        trips.push({
          ...b(`trp-d${++y}`), tripCode: `TRP-${pad(trips.length + 1, 5)}`, date: d, customerId, contractId: `cc-${customerId.split('-')[1]}`, routeId: route.id,
          vehicleId: v.id, driverId: 'drv-1', vendorId: v.vendorId, pickup: h < 12 ? route.stops[0].name : route.destination, drop: h < 12 ? route.destination : route.stops[0].name,
          startTime: time, endTime: `${pad((h + Math.ceil(route.durationMin / 60) + 1) % 24, 2)}:${time.split(':')[1]}`, passengers: Math.max(1, v.seats - 1),
          distanceKm: route.distanceKm, tripType: h < 12 ? 'Pickup' : 'Drop', billingCategory: v.category, customerRate: card ? tripCharge({ distanceKm: route.distanceKm, startTime: time }, card).total : 0,
          vendorRate: 0, driverIncentive: h >= 22 || h < 6 ? 100 : 0, status: 'Assigned', validationStatus: 'Valid', acceptance: 'Accepted',
          invoiceId: null, settlementId: null, source: 'Manual',
        });
      }
    }
  }

  // IFSC prefix must match the bank (post-processed so the RNG sequence is unchanged)
  {
    const IFSC: Record<string, string> = { 'HDFC Bank': 'HDFC', 'ICICI Bank': 'ICIC', 'State Bank of India': 'SBIN', 'Indian Bank': 'IDIB', 'Canara Bank': 'CNRB' };
    for (const x of [...vendors, ...drivers] as { bankName?: string; ifsc?: string }[]) {
      if (x.bankName && x.ifsc && IFSC[x.bankName]) x.ifsc = IFSC[x.bankName] + x.ifsc.slice(4);
    }
  }

  const tripUploads = [
    { ...b('upl-1'), fileName: `infovista_roster_${M1}.csv`, customerId: 'cus-1', uploadedAt: `${M1}-02T10:15:00.000Z`, uploadedBy: 'Divya Krishnan', total: 48, valid: 45, invalid: 3, duplicates: 1, missing: 2, imported: 45 },
    { ...b('upl-2'), fileName: `greenfield_trips_${M0}.csv`, customerId: 'cus-2', uploadedAt: `${dayOff(-2)}T09:40:00.000Z`, uploadedBy: 'Anand Kumar', total: 30, valid: 28, invalid: 2, duplicates: 0, missing: 2, imported: 28 },
  ];

  // ---------- requisitions ----------
  const reqStatuses: Requisition['status'][] = ['Pending', 'Pending', 'Pending', 'Approved', 'Approved', 'Vehicle Allocated', 'Driver Allocated', 'Scheduled', 'Rejected', 'Completed', 'Completed', 'Completed'];
  const doneTrips = trips.filter((t) => t.date.startsWith(M1) && t.status === 'Completed' && !t.vendorId);
  const schedTrip = trips.find((t) => t.date > T && t.status === 'Assigned');
  const requisitions: Requisition[] = reqStatuses.map((status, i) => {
    const r = routes[i % routes.length];
    const linked = status === 'Completed' ? doneTrips[i * 7 % Math.max(1, doneTrips.length)] : status === 'Scheduled' ? schedTrip : undefined;
    if (linked) linked.source = 'Requisition';
    const veh = linked ? vehicles.find((v) => v.id === linked.vehicleId) : status === 'Vehicle Allocated' || status === 'Driver Allocated' ? vehicles[i % 8] : undefined;
    const date = linked ? linked.date : status === 'Rejected' ? dayOff(-4) : dayOff(between(1, 6));
    return {
      ...b(`req-${i + 1}`), reqCode: `REQ-${pad(i + 1, 4)}`, requisitionFor: customers[i % 6].companyName, customerId: customers[i % 6].id, routeId: r.id,
      vehicleType: linked?.billingCategory ?? (['4S', '6S', '12S', '8S'] as BillingCategory[])[i % 4], from: r.start, to: r.destination, pickupPoint: r.stops[0].name, date,
      timeFrom: linked?.startTime ?? pick(times), timeTo: linked?.endTime ?? '20:00', toleranceMin: 15, passengers: between(2, 10),
      drivenBy: 'Company Driver', purpose: pick(['Client visit', 'Shift transport', 'Airport transfer', 'Team offsite', 'Plant visit']),
      details: 'Requested via customer transport desk', requestedBy: pick(['Karthik Iyer', 'Nisha Menon', 'Divya Krishnan', 'Rahul Verma']), status,
      vehicleId: veh?.id ?? null, driverId: status === 'Vehicle Allocated' ? null : veh?.driverId ?? null, tripId: linked?.id ?? null,
      history: [{ date: addD(date, -3), action: 'Requested', by: 'Customer desk' }, ...(status !== 'Pending' ? [{ date: addD(date, -2), action: status === 'Rejected' ? 'Rejected' : 'Approved', by: 'Mohan Jayaraman' }] : [])],
    };
  });

  // ---------- documents ----------
  const documents: ComplianceDocument[] = [];
  let docN = 0;
  const insurers = ['New India Assurance', 'ICICI Lombard', 'Bajaj Allianz', 'United India Insurance', 'Tata AIG'];
  const docOverrides: Record<string, string> = { 'veh-5|Insurance': dayOff(-10), 'veh-12|Insurance': dayOff(12), 'veh-9|Insurance': dayOff(25), 'veh-3|Fitness Certificate': dayOff(20), 'veh-14|Pollution Certificate (PUC)': dayOff(-5), 'veh-10|Pollution Certificate (PUC)': dayOff(9) };
  for (const v of vehicles) {
    const docs: [string, number, number, string][] = [
      ['RC Book', 365 * 15, 0, `RTO ${v.rtoOffice}`], ['Insurance', 365, between(18000, 62000), ''], ['Fitness Certificate', 365, 1200, v.rtoOffice],
      ['Pollution Certificate (PUC)', 180, 200, 'Authorised PUC Centre'], ['National / State Permit', 365 * 5, 7500, 'State Transport Authority'], ['Road Tax', 365, between(4000, 15000), 'Commercial Taxes Dept'],
    ];
    for (const [docType, validity, amount, authority] of docs) {
      let expiry = docType === 'RC Book' ? addD(v.registrationDate, validity) : dayOff(between(35, Math.min(validity, 340)));
      expiry = docOverrides[`${v.id}|${docType}`] ?? expiry;
      const issue = docType === 'RC Book' ? v.registrationDate : addD(expiry, -validity);
      documents.push({
        ...b(`doc-${++docN}`), docType, docNumber: `${docType.slice(0, 3).toUpperCase()}${between(100000, 999999)}`, entityType: 'vehicle', entityId: v.id, vendorId: v.vendorId,
        issuingAuthority: docType === 'Insurance' ? pick(insurers) : authority, issueDate: issue, expiryDate: expiry, amount, chargePaid: amount ? amount + Math.round(amount * 0.18 * (docType === 'Insurance' ? 1 : 0)) : 0,
        insurer: docType === 'Insurance' ? pick(insurers) : undefined, coverageType: docType === 'Insurance' ? pick(['Comprehensive', 'Comprehensive + Zero Dep', 'Third Party']) : undefined,
        renewalHistory: docType === 'Insurance' ? [{ docNumber: `INS${between(100000, 999999)}`, issueDate: addD(issue, -365), expiryDate: addD(issue, -1), amount: Math.round(amount * 0.93), renewedOn: addD(issue, -3) }] : [],
        verification: v.verificationStatus === 'Pending' ? 'Pending' : 'Verified',
      });
    }
  }
  for (const d of drivers) {
    const docs: [string, string, string][] = [
      ['Driving Licence', d.licenceExpiryDate, 'RTO Chennai'], ['Identity Proof', '', 'UIDAI'], ['Address Proof', '', 'Govt of Tamil Nadu'],
      ['Medical Fitness Certificate', d.id === 'drv-1' ? dayOff(18) : dayOff(between(40, 330)), 'Govt Hospital'],
    ];
    for (const [docType, expiry, authority] of docs) {
      documents.push({
        ...b(`doc-${++docN}`), docType, docNumber: docType === 'Driving Licence' ? d.licenceNumber : `${docType.slice(0, 2).toUpperCase()}-${between(100000, 999999)}`,
        entityType: 'driver', entityId: d.id, vendorId: d.vendorId, issuingAuthority: authority, issueDate: docType === 'Driving Licence' ? d.licenceIssueDate : addD(START, -between(30, 900)),
        expiryDate: expiry, amount: docType === 'Medical Fitness Certificate' ? 500 : 0, chargePaid: docType === 'Medical Fitness Certificate' ? 500 : 0, renewalHistory: [], verification: 'Verified',
      });
    }
  }
  for (const v of vendors) {
    for (const docType of ['PAN Card', 'GST Certificate', 'Agreement Copy']) {
      if (docType === 'Agreement Copy' && !v.agreementEnd) continue;
      documents.push({
        ...b(`doc-${++docN}`), docType, docNumber: docType === 'PAN Card' ? v.pan : docType === 'GST Certificate' ? v.gst : `AGR-${v.vendorCode}`, entityType: 'vendor', entityId: v.id, vendorId: v.id,
        issuingAuthority: docType === 'PAN Card' ? 'Income Tax Dept' : docType === 'GST Certificate' ? 'GSTN' : 'Karunadu', issueDate: v.onboardingDate,
        expiryDate: docType === 'Agreement Copy' ? v.agreementEnd : '', amount: 0, chargePaid: 0, renewalHistory: [], verification: v.status === 'Under Review' ? 'Pending' : 'Verified',
      });
    }
  }
  vehicles.find((v) => v.id === 'veh-14')!.status = 'Documents Expired';
  vehicles.find((v) => v.id === 'veh-16')!.status = 'Reserved';

  // ---------- inventory ----------
  const suppliers: Supplier[] = [
    ['Chennai Auto Spares', 'Ravi Chandran'], ['Sri Murugan Tyres', 'Muthu Kumar'], ['Amaron Battery Point', 'Shiva Prasad'], ['Lubrimax Distributors', 'Joseph A'], ['Bosch Service Partner – Guindy', 'Hari Haran'],
  ].map(([name, contactPerson], i) => ({ ...b(`sup-${i + 1}`), name, contactPerson, phone: phone(), email: `sales${i + 1}@supplier.example`, gst: `33AAD${between(1000, 9999)}F1Z${i}`, city: 'Chennai', status: 'Active' as const }));
  type IS = [string, string, string, number, number, number, string];
  const iSeed: IS[] = [
    ['Engine Oil 5W-30', 'Engine Oil', 'Litre', 120, 40, 520, 'sup-4'], ['Engine Oil 15W-40 (Diesel)', 'Engine Oil', 'Litre', 160, 50, 410, 'sup-4'],
    ['Oil Filter – Sedan', 'Filters', 'Nos', 30, 8, 280, 'sup-1'], ['Oil Filter – MUV', 'Filters', 'Nos', 25, 8, 340, 'sup-1'], ['Air Filter', 'Filters', 'Nos', 20, 6, 450, 'sup-1'],
    ['Fuel Filter', 'Filters', 'Nos', 15, 5, 620, 'sup-5'], ['Brake Pad Set – Front', 'Spare Parts', 'Set', 12, 4, 1850, 'sup-5'], ['Brake Fluid DOT4', 'Lubricants', 'Bottle', 18, 6, 320, 'sup-4'],
    ['Tyre 185/65 R15', 'Tyres', 'Nos', 10, 4, 5200, 'sup-2'], ['Tyre 205/65 R16', 'Tyres', 'Nos', 8, 4, 6900, 'sup-2'], ['Tyre 215/75 R15 LT', 'Tyres', 'Nos', 6, 4, 7400, 'sup-2'],
    ['Battery 65Ah', 'Batteries', 'Nos', 4, 2, 6200, 'sup-3'], ['Battery 100Ah', 'Batteries', 'Nos', 3, 2, 9800, 'sup-3'], ['Coolant 1L', 'Lubricants', 'Litre', 40, 10, 260, 'sup-4'],
    ['Wiper Blade Set', 'Vehicle Accessories', 'Set', 20, 6, 650, 'sup-1'], ['Headlamp Bulb H4', 'Spare Parts', 'Nos', 30, 10, 220, 'sup-1'], ['Clutch Plate – Sedan', 'Spare Parts', 'Nos', 4, 2, 3600, 'sup-5'],
    ['Fan Belt', 'Spare Parts', 'Nos', 10, 4, 750, 'sup-5'], ['Grease Gun Cartridge', 'Lubricants', 'Nos', 25, 8, 180, 'sup-4'], ['First Aid Kit', 'Vehicle Accessories', 'Nos', 15, 6, 450, 'sup-1'],
    ['Fire Extinguisher 1kg', 'Vehicle Accessories', 'Nos', 12, 6, 1100, 'sup-1'], ['Torque Wrench', 'Tools', 'Nos', 3, 1, 4200, 'sup-5'], ['Hydraulic Jack 3T', 'Tools', 'Nos', 4, 2, 2800, 'sup-5'], ['Cleaning Cloth & Polish Kit', 'Consumables', 'Kit', 30, 10, 240, 'sup-1'],
  ];
  const inventoryItems: InventoryItem[] = iSeed.map(([name, category, unit, opening, reorder, cost, supplierId], i) => ({
    ...b(`itm-${i + 1}`), sku: `SKU-${pad(i + 1, 4)}`, name, category, description: `${name} for fleet use`, unit, openingStock: opening, availableStock: opening,
    minStock: Math.max(1, Math.floor(reorder / 2)), reorderLevel: reorder, unitCost: cost, supplierId, warehouse: i % 5 === 4 ? 'Tambaram Depot Store' : 'Main Store – Guindy', status: 'Active',
  }));
  const stockTxns: StockTxn[] = [];
  let stN = 0;
  const addStock = (itemId: string, date: string, type: StockTxn['type'], qty: number, reference: string, extra: Partial<StockTxn> = {}) => {
    const item = inventoryItems.find((x) => x.id === itemId)!;
    item.availableStock += qty;
    stockTxns.push({ ...b(`stx-${++stN}`), txnCode: `STX-${pad(stN, 5)}`, date, itemId, type, qty, unitCost: item.unitCost, reference, by: 'Karthikeyan S', ...extra });
  };
  for (const it of inventoryItems) {
    it.availableStock = 0;
    addStock(it.id, START, 'In', it.openingStock, 'Opening stock');
  }

  // ---------- maintenance ----------
  const workshops: Workshop[] = [
    ['Karunadu In-house Workshop', 'Karthikeyan S', 'Tambaram', 'General service & repairs'], ['Toyota Authorised Service – Guindy', 'Service Advisor', 'Chennai', 'Toyota vehicles'],
    ['Maruti Arena Service – Porur', 'Service Manager', 'Chennai', 'Maruti vehicles'], ['Force Motors Service – Ambattur', 'Works Manager', 'Chennai', 'Tempo travellers'], ['Sri Murugan Tyres', 'Muthu Kumar', 'Chennai', 'Tyres & alignment'],
  ].map(([name, contactPerson, city, specialization], i) => ({ ...b(`ws-${i + 1}`), name, contactPerson, phone: phone(), city, specialization, status: 'Active' as const }));
  const partsFor: Record<string, [string, number][]> = {
    'Oil Change': [['itm-1', 4], ['itm-3', 1]], 'Scheduled Service': [['itm-2', 6], ['itm-4', 1], ['itm-5', 1]], 'Preventive Maintenance': [['itm-1', 4], ['itm-3', 1], ['itm-14', 1]],
    'Tyre Replacement': [['itm-9', 2]], 'Battery Replacement': [['itm-12', 1]], 'Brake Service': [['itm-7', 1], ['itm-8', 1]], 'General Repair': [['itm-15', 1], ['itm-16', 2]],
    'Engine Repair': [['itm-18', 1], ['itm-6', 1]], 'Accident Repair': [['itm-16', 2]], 'Breakdown Maintenance': [['itm-18', 1]],
  };
  const maintenance: MaintenanceJob[] = [];
  let mN = 0;
  const completedTypes = ['Oil Change', 'Scheduled Service', 'Preventive Maintenance', 'Tyre Replacement', 'Battery Replacement', 'Brake Service', 'General Repair', 'Oil Change', 'Scheduled Service', 'Tyre Replacement', 'Battery Replacement', 'Brake Service', 'Accident Repair', 'Preventive Maintenance', 'General Repair', 'Oil Change'];
  completedTypes.forEach((type, i) => {
    const v = vehicles[i % 15];
    const req = addD(START, 4 + i * 5);
    const done = addD(req, between(1, 3));
    const job: MaintenanceJob = {
      ...b(`mnt-${++mN}`), requestCode: `MNT-${pad(mN, 4)}`, vehicleId: v.id, driverId: v.driverId, vendorId: v.vendorId, requestDate: req, type,
      description: `${type} as per service schedule`, priority: pick(['Low', 'Medium', 'High'] as const), odometer: v.odometer - between(3000, 9000),
      workshopId: type === 'Tyre Replacement' ? 'ws-5' : v.brand === 'Toyota' ? 'ws-2' : v.brand.startsWith('Maruti') ? 'ws-3' : 'ws-1',
      estimatedCost: 0, actualCost: between(4, 25) * 100, startDate: req, completionDate: done, nextServiceDate: i % 4 === 0 ? dayOff(between(3, 14)) : addD(done, 90),
      nextServiceOdometer: v.odometer + 5000, status: 'Completed', requestedBy: 'Karthikeyan S', parts: [],
    };
    for (const [itemId, qty] of partsFor[type] ?? []) {
      const item = inventoryItems.find((x) => x.id === itemId)!;
      if (item.availableStock >= qty) {
        job.parts.push({ itemId, qty, unitCost: item.unitCost, issuedOn: req });
        addStock(itemId, req, 'Out', -qty, job.requestCode, { maintenanceId: job.id, remarks: `Issued to ${v.regNumber}` });
      }
    }
    job.estimatedCost = job.actualCost + sumBy(job.parts, (p) => p.qty * p.unitCost);
    maintenance.push(job);
  });
  const openJobs: [string, string, MaintenanceJob['status'], string, MaintenanceJob['priority'], string][] = [
    ['veh-4', 'Engine Repair', 'In Progress', 'Engine overheating & coolant leak', 'High', 'ws-1'],
    ['veh-13', 'Brake Service', 'Waiting for Parts', 'Brake pads worn, noise while braking', 'High', 'ws-4'],
    ['veh-10', 'Tyre Replacement', 'Requested', 'Rear tyres worn below limit (raised by vendor)', 'Medium', ''],
    ['veh-2', 'Scheduled Service', 'Scheduled', '40,000 km periodic service', 'Low', 'ws-2'],
    ['veh-7', 'Oil Change', 'Requested', 'Oil change due – reported by driver', 'Low', ''],
    ['veh-12', 'General Repair', 'Rejected', 'AC cooling issue – covered by vendor', 'Low', ''],
    ['veh-6', 'Battery Replacement', 'Approved', 'Battery weak, slow crank in mornings', 'Medium', 'ws-1'],
  ];
  openJobs.forEach(([vehicleId, type, status, description, priority, ws], i) => {
    const v = vehicles.find((x) => x.id === vehicleId)!;
    const req = dayOff(-between(1, 6) - i);
    const job: MaintenanceJob = {
      ...b(`mnt-${++mN}`), requestCode: `MNT-${pad(mN, 4)}`, vehicleId, driverId: v.driverId, vendorId: v.vendorId, requestDate: req, type, description, priority,
      odometer: v.odometer, workshopId: ws || null, estimatedCost: between(15, 120) * 100, actualCost: 0, startDate: status === 'In Progress' || status === 'Waiting for Parts' ? req : '',
      completionDate: '', nextServiceDate: '', nextServiceOdometer: 0, status, requestedBy: vehicleId === 'veh-10' ? 'Arun Balasubramanian (ABC Travels)' : vehicleId === 'veh-7' ? 'Vijay Anand' : 'Karthikeyan S', parts: [],
    };
    if (status === 'In Progress') {
      job.parts.push({ itemId: 'itm-14', qty: 2, unitCost: 260, issuedOn: req });
      addStock('itm-14', req, 'Out', -2, job.requestCode, { maintenanceId: job.id, remarks: `Issued to ${v.regNumber}` });
      v.status = 'Under Maintenance';
    }
    if (status === 'Waiting for Parts') v.status = 'Under Maintenance';
    maintenance.push(job);
  });

  // purchase orders
  const purchaseOrders: PurchaseOrder[] = [
    { ...b('po-1'), poNumber: 'PO-0001', supplierId: 'sup-4', date: `${M2}-05`, lines: [{ itemId: 'itm-1', qty: 40, unitCost: 510 }, { itemId: 'itm-2', qty: 40, unitCost: 400 }], status: 'Received', remarks: 'Quarterly oil stock' },
    { ...b('po-2'), poNumber: 'PO-0002', supplierId: 'sup-2', date: dayOff(-5), lines: [{ itemId: 'itm-9', qty: 6, unitCost: 5100 }], status: 'Ordered' },
    { ...b('po-3'), poNumber: 'PO-0003', supplierId: 'sup-3', date: dayOff(-3), lines: [{ itemId: 'itm-12', qty: 4, unitCost: 6100 }], status: 'Approved' },
    { ...b('po-4'), poNumber: 'PO-0004', supplierId: 'sup-5', date: dayOff(-1), lines: [{ itemId: 'itm-7', qty: 6, unitCost: 1800 }, { itemId: 'itm-17', qty: 2, unitCost: 3500 }], status: 'Requisition', remarks: 'For pending brake jobs' },
    { ...b('po-5'), poNumber: 'PO-0005', supplierId: 'sup-1', date: `${M1}-10`, lines: [{ itemId: 'itm-22', qty: 2, unitCost: 4300 }], status: 'Rejected', remarks: 'Not required this quarter' },
  ];
  for (const l of purchaseOrders[0].lines) addStock(l.itemId, `${M2}-08`, 'In', l.qty, 'GRN against PO-0001', { poId: 'po-1' });
  addStock('itm-20', `${M1}-12`, 'Transfer', 0, 'Transfer to Tambaram depot', { fromWarehouse: 'Main Store – Guindy', toWarehouse: 'Tambaram Depot Store', remarks: '5 kits moved' });
  addStock('itm-16', `${M1}-20`, 'Adjustment', -2, 'Stock audit – damaged bulbs', { remarks: 'Physical verification' });
  addStock('itm-15', `${M1}-22`, 'Return', 1, 'Unused wiper returned from MNT', { remarks: 'Returned to stock' });

  // ---------- fuel ----------
  const fuelLogs: FuelLog[] = [];
  let fN = 0;
  const fuelRate: Record<string, number> = { Diesel: 92.4, Petrol: 101.1, CNG: 86.5, Electric: 0 };
  for (const v of tripVehicles) {
    let odo = v.odometer - 6500;
    for (let d = START; d <= T; d = addD(d, 7 + between(0, 2))) {
      const qty = v.fuelType === 'CNG' ? between(8, 12) : between(28, 46);
      odo += between(320, 520);
      fuelLogs.push({
        ...b(`ful-${++fN}`), vehicleId: v.id, driverId: v.driverId, fuelType: v.fuelType, date: d, quantity: qty, rate: fuelRate[v.fuelType], amount: Math.round(qty * fuelRate[v.fuelType]),
        odometer: odo, station: pick(['IOCL – Guindy', 'BPCL – Tambaram', 'HPCL – Porur', 'IOCL – Velachery', 'Shell – OMR']), paymentMode: 'Fuel Card',
      });
    }
    v.odometer = odo + between(40, 200);
  }

  // ---------- expenses ----------
  const expenses: Expense[] = [];
  let exN = 0;
  for (const m of [M3, M2, M1, M0]) {
    for (let k = 0; k < 11; k++) {
      const v = pick(vehicles);
      const category = pick(['Toll', 'Toll', 'Parking', 'Permits', 'Taxes', 'Other']);
      const date = `${m}-${pad(between(1, m === M0 ? Math.max(1, TODAY.getDate()) : 28), 2)}`;
      expenses.push({
        ...b(`exp-${++exN}`), expenseCode: `EXP-${pad(exN, 4)}`, date, vehicleId: v.id, vendorId: v.vendorId, category,
        amount: category === 'Toll' ? between(3, 15) * 55 : category === 'Parking' ? between(2, 8) * 50 : category === 'Permits' ? between(10, 30) * 100 : category === 'Taxes' ? between(20, 60) * 100 : between(5, 25) * 100,
        paymentMode: pick(['Cash', 'UPI', 'Fuel Card']), reference: `RCPT-${between(1000, 9999)}`, description: `${category} – ${v.regNumber}`,
        status: m === M0 && k < 3 ? 'Pending' : 'Approved',
      });
    }
  }

  // Driver / vendor expense claims (deterministic)
  {
    const t1 = trips.filter((t) => t.driverId === 'drv-1' && t.status === 'Completed').slice(-3);
    const claims: [string, string | null, string, number, string, Expense['status'], Expense['reimbursementStatus'], string][] = [
      [t1[0]?.date ?? dayOff(-9), t1[0]?.id ?? null, 'Toll', 220, 'Perungalathur toll – return trip', 'Approved', 'Paid', 'Paid by me (cash / UPI)'],
      [t1[1]?.date ?? dayOff(-5), t1[1]?.id ?? null, 'Parking', 80, 'Tidel Park visitor parking while waiting for drop', 'Approved', 'Pending', 'Paid by me (cash / UPI)'],
      [t1[2]?.date ?? dayOff(-2), t1[2]?.id ?? null, 'Fuel top-up', 1500, 'Diesel top-up – fuel card declined at station', 'Pending', 'Pending', 'Paid by me (cash / UPI)'],
      [dayOff(-12), null, 'Food allowance', 350, 'Outstation night halt – dinner', 'Rejected', 'Not applicable', 'Paid by me (cash / UPI)'],
    ];
    claims.forEach(([date, tripId, category, amount, description, status, reimb, mode], i) => {
      expenses.push({
        ...b(`exp-${++exN}`), expenseCode: `EXP-${pad(exN, 4)}`, date, vehicleId: 'veh-1', vendorId: null, category, amount, paymentMode: mode, reference: `DRV-RC-${101 + i}`, description,
        status, driverId: 'drv-1', tripId, submittedBy: 'Driver', reimbursable: true, reimbursementStatus: reimb,
        ...(reimb === 'Paid' ? { reimbursedOn: addD(date, 2) < T ? addD(date, 2) : T } : {}), ...(status === 'Rejected' ? { rejectionReason: 'Food allowance is paid via the night-halt incentive, not as a claim' } : {}),
      });
    });
    expenses.push({
      ...b(`exp-${++exN}`), expenseCode: `EXP-${pad(exN, 4)}`, date: dayOff(-3), vehicleId: 'veh-10', vendorId: 'ven-1', category: 'Permit / entry fee', amount: 600,
      paymentMode: 'Vendor account', reference: 'ABC-PRM-22', description: 'SIPCOT gate entry permit – monthly', status: 'Pending', submittedBy: 'Vendor', reimbursable: false, reimbursementStatus: 'Not applicable',
    });
  }

  // ---------- incidents ----------
  const incidents: Incident[] = [
    { ...b('inc-1'), incidentCode: 'INC-0001', vehicleId: 'veh-1', driverId: 'drv-1', vendorId: null, date: `${M1}-14`, type: 'Traffic Challan', description: 'Signal jump – e-challan Guindy junction', amount: 500, responsibility: 'Driver', documents: [], approvalStatus: 'Approved', recoveryStatus: 'Pending' },
    { ...b('inc-2'), incidentCode: 'INC-0002', vehicleId: 'veh-9', driverId: 'drv-9', vendorId: 'ven-1', date: `${M1}-18`, type: 'Vehicle Damage', description: 'Customer premises gate damaged while reversing', amount: 5000, responsibility: 'Vendor', documents: [], approvalStatus: 'Approved', recoveryStatus: 'Pending' },
    { ...b('inc-3'), incidentCode: 'INC-0003', vehicleId: 'veh-3', driverId: 'drv-3', vendorId: null, date: dayOff(-6), type: 'Accident', description: 'Minor rear-end collision on OMR – bumper damage', amount: 25000, responsibility: 'Insurance', documents: [], approvalStatus: 'Pending', recoveryStatus: 'Not Applicable' },
    { ...b('inc-4'), incidentCode: 'INC-0004', vehicleId: 'veh-2', driverId: 'drv-2', vendorId: null, date: `${M2}-09`, type: 'Traffic Challan', description: 'Over-speeding – ECR camera', amount: 1000, responsibility: 'Driver', documents: [], approvalStatus: 'Approved', recoveryStatus: 'Pending' },
    { ...b('inc-5'), incidentCode: 'INC-0005', vehicleId: 'veh-11', driverId: 'drv-11', vendorId: 'ven-1', date: dayOff(-2), type: 'Accident', description: 'Side mirror broken – vendor vehicle', amount: 8000, responsibility: 'Vendor', documents: [], approvalStatus: 'Pending', recoveryStatus: 'Pending' },
    { ...b('inc-6'), incidentCode: 'INC-0006', vehicleId: 'veh-5', driverId: 'drv-5', vendorId: null, date: `${M1}-25`, type: 'Insurance Claim', description: 'Windshield replacement claim lodged', amount: 14000, responsibility: 'Insurance', documents: [], approvalStatus: 'Approved', recoveryStatus: 'Not Applicable' },
    { ...b('inc-7'), incidentCode: 'INC-0007', vehicleId: 'veh-6', driverId: 'drv-6', vendorId: null, date: dayOff(-3), type: 'Driver Penalty', description: 'No-show for 06:00 pickup', amount: 300, responsibility: 'Driver', documents: [], approvalStatus: 'Pending', recoveryStatus: 'Pending' },
  ];

  // ---------- advances, incentives, performance, adjustments ----------
  const advances: Advance[] = [
    { ...b('adv-1'), advanceCode: 'ADV-0001', driverId: 'drv-1', requestDate: `${M2}-05`, requestedAmount: 10000, approvedAmount: 10000, reason: 'Child school fees', status: 'Disbursed', disbursementDate: `${M2}-06`, recoveryStartMonth: M1, recoveryPerMonth: 2000, recoveries: [] },
    { ...b('adv-2'), advanceCode: 'ADV-0002', driverId: 'drv-2', requestDate: `${M3}-20`, requestedAmount: 6000, approvedAmount: 6000, reason: 'Two-wheeler repair', status: 'Disbursed', disbursementDate: `${M3}-22`, recoveryStartMonth: M2, recoveryPerMonth: 1500, recoveries: [] },
    { ...b('adv-3'), advanceCode: 'ADV-0003', driverId: 'drv-3', requestDate: addD(START, -10), requestedAmount: 18000, approvedAmount: 15000, reason: 'Medical expenses', status: 'Disbursed', disbursementDate: addD(START, -8), recoveryStartMonth: M3, recoveryPerMonth: 3000, recoveries: [] },
    { ...b('adv-4'), advanceCode: 'ADV-0004', driverId: 'drv-5', requestDate: dayOff(-2), requestedAmount: 5000, approvedAmount: 0, reason: 'House rent deposit', status: 'Requested', disbursementDate: '', recoveryStartMonth: '', recoveryPerMonth: 0, recoveries: [] },
    { ...b('adv-5'), advanceCode: 'ADV-0005', driverId: 'drv-4', requestDate: addD(START, -15), requestedAmount: 4000, approvedAmount: 4000, reason: 'Festival advance', status: 'Disbursed', disbursementDate: addD(START, -14), recoveryStartMonth: M3, recoveryPerMonth: 4000, recoveries: [] },
    { ...b('adv-6'), advanceCode: 'ADV-0006', driverId: 'drv-1', requestDate: dayOff(-1), requestedAmount: 3000, approvedAmount: 0, reason: 'Medical emergency at home', status: 'Requested', disbursementDate: '', recoveryStartMonth: '', recoveryPerMonth: 0, recoveries: [] },
    { ...b('adv-7'), advanceCode: 'ADV-0007', driverId: 'drv-6', requestDate: dayOff(-9), requestedAmount: 8000, approvedAmount: 0, reason: 'Wedding expenses', status: 'Rejected', disbursementDate: '', recoveryStartMonth: '', recoveryPerMonth: 0, recoveries: [] },
  ];
  const incentives: Incentive[] = [
    { ...b('inc-i1'), name: 'Night duty allowance', driverId: 'drv-1', period: M2, type: 'Night Duty', basis: 'Per Unit', rate: 150, units: 4, amount: 600, effectiveDate: `${M2}-01`, status: 'Approved' },
    { ...b('inc-i2'), name: 'Per-trip incentive', driverId: 'drv-7', period: M2, type: 'Per Trip', basis: 'Per Unit', rate: 50, units: 18, amount: 900, effectiveDate: `${M2}-01`, status: 'Approved' },
    { ...b('inc-i3'), name: 'Night duty allowance', driverId: 'drv-2', period: M1, type: 'Night Duty', basis: 'Per Unit', rate: 150, units: 4, amount: 600, effectiveDate: `${M1}-01`, status: 'Approved' },
    { ...b('inc-i4'), name: 'Long distance – Oragadam', driverId: 'drv-5', period: M1, type: 'Long Distance', basis: 'Fixed', rate: 1000, units: 1, amount: 1000, effectiveDate: `${M1}-01`, status: 'Pending' },
    { ...b('inc-i5'), name: 'Full attendance incentive', driverId: 'drv-3', period: M1, type: 'Attendance', basis: 'Fixed', rate: 500, units: 1, amount: 500, effectiveDate: `${M1}-01`, status: 'Approved' },
    { ...b('inc-i6'), name: 'VIP client assignment', driverId: 'drv-8', period: M1, type: 'Special Assignment', basis: 'Fixed', rate: 750, units: 1, amount: 750, effectiveDate: `${M1}-01`, status: 'Pending' },
    { ...b('inc-i7'), name: 'Night duty allowance', driverId: 'drv-1', period: M0, type: 'Night Duty', basis: 'Per Unit', rate: 150, units: 2, amount: 300, effectiveDate: `${M0}-01`, status: 'Pending' },
    { ...b('inc-i8'), name: 'Monthly performance', driverId: 'drv-14', period: M1, type: 'Monthly Performance', basis: 'Fixed', rate: 2500, units: 1, amount: 2500, effectiveDate: `${M1}-01`, status: 'Approved' },
  ];
  const driverPerformance: DriverPerformance[] = [
    { ...b('prf-1'), driverId: 'drv-1', month: M1, overtimeStatus: 'Regular', salaryStatus: 'Pending', overtimePayment: 1500, performanceBonus: 1000, penaltyAmount: 0, penaltyReason: '', penaltyDate: '', rating: 4.5, remarks: 'Excellent punctuality and customer feedback', status: 'Approved' },
    { ...b('prf-2'), driverId: 'drv-2', month: M1, overtimeStatus: 'None', salaryStatus: 'Pending', overtimePayment: 0, performanceBonus: 0, penaltyAmount: 300, penaltyReason: 'Late reporting ×3', penaltyDate: `${M1}-21`, rating: 3.6, remarks: 'Needs improvement on reporting time', status: 'Pending' },
    { ...b('prf-3'), driverId: 'drv-3', month: M1, overtimeStatus: 'None', salaryStatus: 'Pending', overtimePayment: 0, performanceBonus: 800, penaltyAmount: 0, penaltyReason: '', penaltyDate: '', rating: 4.3, remarks: 'Premium client appreciation', status: 'Pending' },
    { ...b('prf-4'), driverId: 'drv-4', month: M1, overtimeStatus: 'None', salaryStatus: 'Pending', overtimePayment: 0, performanceBonus: 0, penaltyAmount: 0, penaltyReason: '', penaltyDate: '', rating: 4.0, remarks: 'Consistent', status: 'Approved' },
    { ...b('prf-5'), driverId: 'drv-5', month: M2, overtimeStatus: 'Regular', salaryStatus: 'Paid', overtimePayment: 0, performanceBonus: 500, penaltyAmount: 0, penaltyReason: '', penaltyDate: '', rating: 4.2, remarks: 'Good fuel efficiency', status: 'Approved' },
    { ...b('prf-6'), driverId: 'drv-6', month: M2, overtimeStatus: 'None', salaryStatus: 'Paid', overtimePayment: 0, performanceBonus: 0, penaltyAmount: 200, penaltyReason: 'Uniform non-compliance', penaltyDate: `${M2}-12`, rating: 3.8, remarks: '', status: 'Approved' },
  ];
  const payrollAdjustments: PayrollAdjustment[] = [
    { ...b('padj-1'), personType: 'driver', personId: 'drv-3', sourceMonth: M2, applyInMonth: M1, kind: 'Earning', amount: 750, reason: 'Arrears – missed night allowance in finalized payroll', status: 'Approved' },
    { ...b('padj-2'), personType: 'driver', personId: 'drv-4', sourceMonth: M2, applyInMonth: M1, kind: 'Deduction', amount: 400, reason: 'Excess allowance paid in finalized payroll', status: 'Pending' },
  ];

  // ---------- bank accounts & transactions ----------
  const bankAccounts: BankAccount[] = [
    { ...b('acc-1'), bankName: 'HDFC Bank', accountName: 'Karunadu Services Pvt Ltd – Operations', accountNumber: '50200012345678', ifsc: 'HDFC0001234', accountType: 'Current', openingBalance: 2500000, status: 'Active' },
    { ...b('acc-2'), bankName: 'ICICI Bank', accountName: 'Karunadu Services Pvt Ltd – Payables', accountNumber: '001205012345', ifsc: 'ICIC0000012', accountType: 'Current', openingBalance: 1200000, status: 'Active' },
    { ...b('acc-3'), bankName: 'Petty Cash', accountName: 'Head Office Cash', accountNumber: 'CASH-001', ifsc: '—', accountType: 'Cash', openingBalance: 75000, status: 'Active' },
  ];
  const bankTxns: BankTxn[] = [];
  let txN = 0;
  const txn = (t: Omit<BankTxn, 'id' | 'createdAt' | 'updatedAt' | 'txnCode' | 'approvalStatus' | 'reconciled' | 'voucherType'> & Partial<Pick<BankTxn, 'approvalStatus' | 'reconciled' | 'voucherType'>>) => {
    const rec: BankTxn = { ...b(`txn-${++txN}`), txnCode: `TXN-${pad(txN, 5)}`, approvalStatus: 'Approved', reconciled: t.date < `${M0}-01`, voucherType: t.direction === 'Credit' ? 'Receipt' : 'Payment', ...t };
    bankTxns.push(rec);
    return rec;
  };
  for (const a of advances.filter((x) => x.disbursementDate)) {
    txn({ date: a.disbursementDate, accountId: a.approvedAmount > 5000 ? 'acc-1' : 'acc-3', direction: 'Debit', type: 'Advance Disbursement', category: 'Salary Advance', reference: a.advanceCode, amount: a.approvedAmount, paymentMode: a.approvedAmount > 5000 ? 'IMPS' : 'Cash', partyType: 'Driver', partyId: a.driverId, description: `Advance ${a.advanceCode} disbursed` });
  }

  // ---------- payroll seeding (M3, M2 paid) ----------
  const payrollRuns: PayrollRun[] = [];
  const payslips: Payslip[] = [];
  const settings = defaultSettings();
  for (const month of [M3, M2]) {
    const runId = `run-${month}`;
    const slips: Payslip[] = [];
    for (const s of salaryStructures.filter((x) => x.payrollBy === 'Company')) {
      const res = calculatePayroll({
        structure: s, month,
        attendance: attendance.filter((a) => a.personId === s.personId && a.date.startsWith(month)),
        trips: trips.filter((t) => t.driverId === s.personId),
        incentives: incentives.filter((i) => i.driverId === s.personId), performance: driverPerformance.filter((p) => p.driverId === s.personId),
        advances: advances.filter((a) => a.driverId === s.personId), adjustments: payrollAdjustments.filter((a) => a.personId === s.personId),
        incidents: incidents.filter((i) => i.driverId === s.personId), statutory: settings.statutory,
      });
      const payDate = `${shiftMonth(month, 1)}-01`;
      for (const r of res.refs.advanceRecoveries) {
        const a = advances.find((x) => x.id === r.advanceId)!;
        a.recoveries.push({ month, amount: r.amount, type: 'Payroll', date: payDate, reference: runId });
        a.status = a.recoveries.reduce((t, x) => t + x.amount, 0) >= a.approvedAmount ? 'Fully Repaid' : 'Repaying';
      }
      for (const id of res.refs.incidentIds) Object.assign(incidents.find((x) => x.id === id)!, { recoveryStatus: 'Recovered', recoveredIn: month });
      for (const id of res.refs.incentiveIds) incentives.find((x) => x.id === id)!.status = 'Paid';
      const slip: Payslip = {
        ...b(`ps-${month}-${s.personId}`), runId, month, personType: s.personType, personId: s.personId, salaryType: s.salaryType,
        earnings: res.earnings, deductions: res.deductions, employer: res.employer, gross: res.gross, totalDeductions: res.totalDeductions,
        net: res.net, employerCost: res.employerCost, presentDays: res.presentDays, payableDays: res.payableDays,
        paymentStatus: 'Paid', paidOn: payDate, reference: `SAL-${month}-${s.personId}`,
      };
      slips.push(slip);
      txn({ date: payDate, accountId: 'acc-1', direction: 'Debit', type: 'Driver Salary Payment', category: s.personType === 'driver' ? 'Driver Salary' : 'Staff Salary', reference: slip.reference!, amount: slip.net, paymentMode: 'NEFT', partyType: s.personType === 'driver' ? 'Driver' : 'Employee', partyId: s.personId, description: `Salary ${month}` });
    }
    // one held payment in M2 to show failed/held records
    if (month === M2) {
      const held = slips.find((x) => x.personId === 'emp-10');
      if (held) {
        held.paymentStatus = 'Held';
        held.paidOn = undefined;
        const t = bankTxns.find((x) => x.reference === held.reference);
        if (t) bankTxns.splice(bankTxns.indexOf(t), 1);
      }
    }
    payslips.push(...slips);
    payrollRuns.push({
      ...b(runId), month, status: 'Paid', generatedAt: `${shiftMonth(month, 1)}-01T10:00:00.000Z`, approvedBy: 'Mohan Jayaraman', finalizedAt: `${shiftMonth(month, 1)}-01T16:00:00.000Z`, paidAt: `${shiftMonth(month, 1)}-02T11:00:00.000Z`,
      totals: { gross: sumBy(slips, (x) => x.gross), deductions: sumBy(slips, (x) => x.totalDeductions), net: sumBy(slips, (x) => x.net), employer: sumBy(slips, (x) => x.employerCost), count: slips.length },
    });
  }

  // ---------- vendor settlements (M3, M2) ----------
  const settlements: Settlement[] = [];
  let sN = 0;
  const m2Status: Record<string, SettlementStatus> = { 'ven-1': 'Paid', 'ven-2': 'Partially Paid', 'ven-3': 'Ready for Payment', 'ven-4': 'Approved', 'ven-5': 'Awaiting Customer Payment', 'ven-6': 'Under Review', 'ven-7': 'Paid' };
  for (const month of [M3, M2]) {
    const { from, to } = monthRange(month);
    for (const c of vendorContracts.filter((x) => x.status === 'Active')) {
      const vTrips = trips.filter((t) => t.vendorId === c.vendorId && t.date >= from && t.date <= to);
      const draft = buildSettlement(c, vTrips, incidents.filter((i) => i.vendorId === c.vendorId && i.date <= to));
      const status: SettlementStatus = month === M3 ? 'Paid' : m2Status[c.vendorId];
      const payDate = `${shiftMonth(month, 1)}-10`;
      const payments = status === 'Paid' ? [draft.net] : status === 'Partially Paid' ? [Math.round(draft.net / 2)] : [];
      const id = `set-${++sN}`;
      const s: Settlement = {
        ...b(id), settlementCode: `SET-${pad(sN, 4)}`, vendorId: c.vendorId, contractId: c.id, month, periodFrom: from, periodTo: to,
        assignedTrips: draft.assignedTrips, acceptedTrips: draft.acceptedTrips, rejectedTrips: draft.rejectedTrips, tripIds: draft.tripIds,
        gross: draft.gross, calcNote: draft.calcNote, adjustments: draft.adjustments, net: draft.net, status, financeVerified: status !== 'Under Review',
        payments: payments.map((amount) => {
          const t = txn({ date: payDate, accountId: 'acc-2', direction: 'Debit', type: 'Vendor Payment', category: 'Vendor Settlement', reference: `SET-${pad(sN, 4)}`, amount, paymentMode: 'NEFT', partyType: 'Vendor', partyId: c.vendorId, description: `Settlement ${month}` });
          return { date: payDate, amount, mode: 'NEFT', reference: t.txnCode, bankTxnId: t.id };
        }),
        history: [{ date: `${shiftMonth(month, 1)}-03`, action: 'Settlement generated', by: 'Meena Sundaram' }, ...(status !== 'Under Review' ? [{ date: `${shiftMonth(month, 1)}-05`, action: 'Approved', by: 'Mohan Jayaraman' }] : [])],
      };
      for (const tid of draft.tripIds) trips.find((t) => t.id === tid)!.settlementId = id;
      settlements.push(s);
    }
  }

  // ---------- customer invoices (M3, M2) ----------
  const invoices: Invoice[] = [];
  let invN = 0;
  const m2InvStatus = ['Partially Paid', 'Approved', 'Paid', 'Approved', 'Paid', 'Partially Paid'];
  for (const month of [M3, M2]) {
    const { from, to } = monthRange(month);
    customers.forEach((c, ci) => {
      const cTrips = trips.filter((t) => t.customerId === c.id && t.date >= from && t.date <= to && t.status === 'Completed');
      if (!cTrips.length) return;
      const build = buildInvoiceLines(cTrips, rateCards);
      const contract = customerContracts.find((x) => x.customerId === c.id)!;
      const tot = invoiceTotals(build.lines, contract.gstRate);
      const invoiceDate = `${shiftMonth(month, 1)}-02`;
      const id = `inv-${++invN}`;
      const status = (month === M3 ? 'Paid' : m2InvStatus[ci]) as Invoice['status'];
      const number = `INV/26-27/${pad(invN, 4)}`;
      const credits = month === M2 && ci === 5 ? [{ date: `${shiftMonth(month, 1)}-12`, amount: 2000, reason: 'Service shortfall – 2 delayed pickups', number: 'CN/26-27/0001' }] : [];
      const payAmt = status === 'Paid' ? tot.total - sumBy(credits, (x) => x.amount) : status === 'Partially Paid' ? Math.round(tot.total * 0.6) : 0;
      const payDate = addD(invoiceDate, Math.min(c.paymentTermsDays - 3, 25));
      const payments = payAmt > 0 && payDate <= T ? [(() => {
        const t = txn({ date: payDate, accountId: 'acc-1', direction: 'Credit', type: 'Customer Collection', category: 'Trip Revenue', reference: number, amount: payAmt, paymentMode: 'NEFT', partyType: 'Customer', partyId: c.id, description: `Collection against ${number}` });
        return { date: payDate, amount: payAmt, mode: 'NEFT', reference: t.txnCode, bankTxnId: t.id };
      })()] : [];
      const finalStatus: Invoice['status'] = payments.length ? status : 'Approved';
      invoices.push({
        ...b(id), invoiceNumber: number, customerId: c.id, contractId: contract.id, periodFrom: from, periodTo: to, invoiceDate, dueDate: addD(invoiceDate, c.paymentTermsDays),
        lines: build.lines, subtotal: tot.subtotal, taxRate: contract.gstRate, tax: tot.tax, total: tot.total, status: finalStatus, payments, credits,
      });
      for (const tid of build.tripIds) Object.assign(trips.find((t) => t.id === tid)!, { status: 'Invoiced', invoiceId: id });
    });
  }

  // ---------- other bank transactions ----------
  for (const month of [M3, M2, M1]) {
    const fuel = sumBy(fuelLogs.filter((f) => f.date.startsWith(month)), (f) => f.amount);
    txn({ date: monthRange(month).to, accountId: 'acc-2', direction: 'Debit', type: 'Expense', category: 'Fuel', reference: `FUELCARD-${month}`, amount: fuel, paymentMode: 'Fuel Card', partyType: 'Other', partyId: null, description: `Fuel card settlement ${month}` });
    txn({ date: `${month}-05`, accountId: 'acc-1', direction: 'Debit', type: 'Internal Transfer', category: 'Fund Transfer', reference: `TRF-${month}`, amount: 500000, paymentMode: 'RTGS', partyType: null, partyId: null, description: 'Transfer to payables account', voucherType: 'Contra' });
    txn({ date: `${month}-05`, accountId: 'acc-2', direction: 'Credit', type: 'Internal Transfer', category: 'Fund Transfer', reference: `TRF-${month}`, amount: 500000, paymentMode: 'RTGS', partyType: null, partyId: null, description: 'Transfer from operations account', voucherType: 'Contra' });
    txn({ date: `${month}-07`, accountId: 'acc-3', direction: 'Credit', type: 'Cash Transaction', category: 'Cash Withdrawal', reference: `CW-${month}`, amount: 30000, paymentMode: 'Cash', partyType: null, partyId: null, description: 'Petty cash replenishment', voucherType: 'Contra' });
    txn({ date: `${month}-07`, accountId: 'acc-1', direction: 'Debit', type: 'Cash Transaction', category: 'Cash Withdrawal', reference: `CW-${month}`, amount: 30000, paymentMode: 'Cheque', partyType: null, partyId: null, description: 'Petty cash replenishment', voucherType: 'Contra' });
  }
  for (const m of maintenance.filter((x) => x.status === 'Completed')) {
    txn({ date: m.completionDate, accountId: 'acc-2', direction: 'Debit', type: 'Expense', category: 'Maintenance', reference: m.requestCode, amount: m.actualCost, paymentMode: 'NEFT', partyType: 'Other', partyId: m.workshopId, description: `Workshop labour – ${m.type}` });
  }
  for (const e of expenses.filter((x) => x.status === 'Approved')) {
    txn({ date: e.date, accountId: e.paymentMode === 'Cash' ? 'acc-3' : 'acc-2', direction: 'Debit', type: 'Expense', category: e.category, reference: e.expenseCode, amount: e.amount, paymentMode: e.paymentMode, partyType: null, partyId: null, description: e.description });
  }
  const po1 = purchaseOrders[0];
  txn({ date: `${M2}-12`, accountId: 'acc-2', direction: 'Debit', type: 'Expense', category: 'Inventory Purchase', reference: po1.poNumber, amount: sumBy(po1.lines, (l) => l.qty * l.unitCost), paymentMode: 'NEFT', partyType: 'Other', partyId: po1.supplierId, description: 'Payment for PO-0001' });
  txn({ date: `${M1}-18`, accountId: 'acc-1', direction: 'Credit', type: 'Income', category: 'Scrap Sale', reference: 'SCRAP-01', amount: 15000, paymentMode: 'Cheque', partyType: 'Other', partyId: null, description: 'Sale of old tyres and batteries' });
  txn({ date: dayOff(-1), accountId: 'acc-2', direction: 'Debit', type: 'Expense', category: 'Insurance', reference: 'INS-RENEW-VEH5', amount: 38500, paymentMode: 'NEFT', partyType: 'Other', partyId: null, description: 'Insurance renewal – pending approval', approvalStatus: 'Pending' });

  // ---------- users ----------
  const users: AppUser[] = [
    // Primary superadmin – sign in with username "dinesh" and password "Test@123"
    { ...b('usr-0'), userCode: 'USR-000', username: 'dinesh', name: 'Dinesh', email: 'dinesh@karunadu.example', mobile: '9840012345', role: 'superadmin', linkedType: null, linkedId: null, status: 'Active', lastLogin: `${T}T08:30:00.000Z`, password: 'Test@123' },
    { ...b('usr-1'), userCode: 'USR-001', name: 'Mohan Jayaraman', email: 'md@karunadu.example', mobile: phone(), role: 'superadmin', linkedType: null, linkedId: null, status: 'Active', lastLogin: `${T}T08:55:00.000Z` },
    { ...b('usr-2'), userCode: 'USR-002', name: 'Priya Raghavan', email: 'priya@karunadu.example', mobile: employees[0].mobile, role: 'superadmin', linkedType: 'employee', linkedId: 'emp-1', status: 'Active', lastLogin: `${dayOff(-1)}T18:10:00.000Z` },
    { ...b('usr-3'), userCode: 'USR-003', name: 'Meena Sundaram', email: 'meena@karunadu.example', mobile: employees[2].mobile, role: 'superadmin', linkedType: 'employee', linkedId: 'emp-3', status: 'Active', lastLogin: `${dayOff(-2)}T11:20:00.000Z` },
    ...vendors.map((v, i): AppUser => ({ ...b(`usr-v${i + 1}`), userCode: `USR-V${pad(i + 1, 2)}`, name: v.ownerName, email: v.email, mobile: v.mobile, role: 'vendor', linkedType: 'vendor', linkedId: v.id, status: v.status === 'Active' ? 'Active' : 'Inactive', lastLogin: `${dayOff(-between(0, 9))}T10:00:00.000Z` })),
    ...drivers.map((d, i): AppUser => ({ ...b(`usr-d${i + 1}`), userCode: `USR-D${pad(i + 1, 2)}`, name: d.name, email: d.email, mobile: d.mobile, role: 'driver', linkedType: 'driver', linkedId: d.id, status: 'Active', lastLogin: `${dayOff(-between(0, 5))}T07:30:00.000Z` })),
  ];

  const auditLogs: AuditLog[] = [
    ['Mohan Jayaraman', 'Approved', 'Vendors', 'ven-1', 'ABC Travels – agreement approval'], ['Meena Sundaram', 'Finalized', 'Payroll', `run-${M2}`, `Payroll ${M2}`], ['Meena Sundaram', 'Recorded payment', 'Billing', 'inv-1', 'INV/26-27/0001'],
    ['Karthikeyan S', 'Created', 'Maintenance', 'mnt-17', 'Engine repair – veh-4'], ['Arun Balasubramanian', 'Created', 'Maintenance', 'mnt-19', 'Tyre replacement request'], ['Divya Krishnan', 'Uploaded', 'Trips', 'upl-2', 'Greenfield trips CSV'],
    ['Mohan Jayaraman', 'Approved', 'Advances', 'adv-1', 'ADV-0001'], ['Lakshmi Narayanan', 'Approved', 'Leave', 'lv-1', 'Leave request'], ['Annamalai R', 'Submitted', 'Vendors', 'ven-8', 'Annai Transports onboarding'],
  ].map(([user, action, module, recordId, recordLabel], i) => ({ ...b(`aud-s${i + 1}`), at: `${dayOff(-(9 - i))}T${pad(9 + i, 2)}:15:00.000Z`, user, role: user === 'Arun Balasubramanian' || user === 'Annamalai R' ? 'vendor' as const : 'superadmin' as const, action, module, recordId, recordLabel }));

  const notifications: StoredNotification[] = [
    { ...b('ntf-1'), at: `${M1}-10T12:00:00.000Z`, title: 'Payment completed', message: `Settlement for ${M2} paid to ABC Travels`, type: 'success', link: '/settlements', audience: ['superadmin', 'vendor'], vendorId: 'ven-1' },
    { ...b('ntf-2'), at: `${M1}-02T11:00:00.000Z`, title: 'Payment completed', message: `Salary for ${M2} credited`, type: 'success', link: '/payroll', audience: ['superadmin', 'driver'], driverId: 'drv-1' },
    { ...b('ntf-3'), at: `${dayOff(-6)}T09:00:00.000Z`, title: 'New vendor registration', message: 'Annai Transports submitted an onboarding application', type: 'info', link: '/vendors/ven-8', audience: ['superadmin'] },
  ];

  // ---------- numbering ----------
  settings.numbering = {
    vendor: { prefix: 'VEN-', next: vendors.length + 1 }, vehicle: { prefix: 'VEH-', next: vehicles.length + 1 }, driver: { prefix: 'DRV-', next: drivers.length + 1 },
    employee: { prefix: 'EMP-', next: employees.length + 1 }, customer: { prefix: 'CUS-', next: customers.length + 1 }, route: { prefix: 'RTE-', next: routes.length + 1 },
    trip: { prefix: 'TRP-', next: trips.length + 1 }, requisition: { prefix: 'REQ-', next: requisitions.length + 1 }, maintenance: { prefix: 'MNT-', next: mN + 1 },
    advance: { prefix: 'ADV-', next: advances.length + 1 }, invoice: { prefix: 'INV/26-27/', next: invN + 1 }, creditNote: { prefix: 'CN/26-27/', next: 2 },
    settlement: { prefix: 'SET-', next: sN + 1 }, expense: { prefix: 'EXP-', next: exN + 1 }, incident: { prefix: 'INC-', next: incidents.length + 1 },
    po: { prefix: 'PO-', next: purchaseOrders.length + 1 }, stock: { prefix: 'STX-', next: stN + 1 }, txn: { prefix: 'TXN-', next: txN + 1 },
    vendorContract: { prefix: 'VC-', next: vendorContracts.length + 1 }, customerContract: { prefix: 'MJT/CC/', next: customerContracts.length + 1 }, user: { prefix: 'USR-', next: 4 },
  };

  return {
    branches, departments, positions, vehicleTypes, vehicleCategories, fuelTypes, ownershipTypes, cities, states, vendorCategories,
    expenseCategories, maintenanceCategories, inventoryCategories, salaryComponents, commissionTypes, leaveTypes, financialYears, shifts,
    employees, drivers, vendors, vehicles, documents, routes, pickupPoints, customers, customerContracts, rateCards, requisitions, trips, tripUploads,
    attendance, leaves, salaryStructures, payrollRuns, payslips, payrollAdjustments, advances, incentives, driverPerformance, vendorContracts,
    settlements, invoices, maintenance, workshops, inventoryItems, stockTxns, suppliers, purchaseOrders, fuelLogs, expenses, incidents,
    bankAccounts, bankTxns, users, notifications, auditLogs, settings,
  };
}
