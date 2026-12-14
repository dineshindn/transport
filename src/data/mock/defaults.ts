import type { ActionKey, ModuleKey, PermissionMatrix, Settings } from '@/types';
import { ACTIONS, MODULES } from '@/types';

const ALL: ActionKey[] = [...ACTIONS];

function build(map: Partial<Record<ModuleKey, ActionKey[]>>): Record<ModuleKey, ActionKey[]> {
  const out = {} as Record<ModuleKey, ActionKey[]>;
  for (const m of MODULES) out[m] = map[m] ?? [];
  return out;
}

/** Default demo permission matrix – editable on the Roles & Permissions page. */
export function defaultPermissions(): PermissionMatrix {
  const superadmin = build(Object.fromEntries(MODULES.map((m) => [m, ALL])) as Record<ModuleKey, ActionKey[]>);
  const vendor = build({
    dashboard: ['view'],
    vendors: ['view', 'edit'],
    vehicles: ['view', 'create', 'edit', 'export'],
    drivers: ['view', 'create', 'edit', 'export'],
    documents: ['view', 'create', 'edit', 'download'],
    trips: ['view', 'edit', 'approve', 'reject', 'export'],
    maintenance: ['view', 'create', 'export'],
    expenses: ['view', 'create', 'export'],
    attendance: ['view', 'export'],
    payroll: ['view'],
    settlements: ['view', 'export', 'download'],
    fuel: ['view'],
    incidents: ['view'],
    reports: ['view', 'export', 'download'],
    notifications: ['view'],
  });
  const driver = build({
    dashboard: ['view'],
    drivers: ['view'],
    vehicles: ['view'],
    documents: ['view'],
    trips: ['view'],
    attendance: ['view'],
    leave: ['view', 'create'],
    payroll: ['view', 'download'],
    advances: ['view', 'create'],
    incentives: ['view'],
    maintenance: ['view', 'create'],
    expenses: ['view', 'create'],
    incidents: ['view'],
    notifications: ['view'],
  });
  return { superadmin, vendor, driver };
}

export function defaultSettings(): Settings {
  return {
    company: {
      name: 'Karunadu Services',
      legalName: 'Karunadu Services Private Limited',
      gst: '33AABCM1234F1Z5',
      pan: 'AABCM1234F',
      cin: 'U60231TN2015PTC100123',
      email: 'operations@karunadu.example',
      phone: '+91 44 4012 3456',
      address: 'No. 42, GST Road, Guindy',
      city: 'Chennai',
      state: 'Tamil Nadu',
      website: 'www.karunadu.example',
    },
    statutory: {
      effectiveFrom: '2026-04-01',
      pfEnabled: true,
      pfEmployeeRate: 12,
      pfEmployerRate: 12,
      pfWageCeiling: 15000,
      pfBasis: 'Basic',
      esiEnabled: true,
      esiEmployeeRate: 0.75,
      esiEmployerRate: 3.25,
      esiGrossThreshold: 21000,
      ptEnabled: true,
      ptSlabs: [
        { upTo: 15000, amount: 0 },
        { upTo: null, amount: 200 },
      ],
      otherEnabled: false,
      otherLabel: 'Labour Welfare Fund',
      otherEmployeeRate: 0,
    },
    attendance: { workingHoursPerDay: 9, halfDayHours: 4.5, graceMinutes: 15, weeklyOff: 'Sunday', overtimeAfterHours: 9, requireApproval: true },
    numbering: {},
    approvalThresholds: { advanceAutoLimit: 0, expenseAutoLimit: 0, maintenanceAutoLimit: 0, paymentDualApprovalAbove: 200000 },
    notificationPrefs: {
      'New vendor registration': true,
      'Vehicle document expiry': true,
      'Driving licence expiry': true,
      'Insurance expiry': true,
      'Service due': true,
      'Low inventory': true,
      'Pending trip validation': true,
      'Pending attendance approval': true,
      'Payroll ready': true,
      'Advance request': true,
      'Vendor settlement pending': true,
      'Payment completed': true,
    },
    paymentModes: ['NEFT', 'RTGS', 'IMPS', 'UPI', 'Cheque', 'Cash', 'Fuel Card'],
    expiryAlertDays: 30,
    financialYear: 'FY 2026-27',
    readNotifications: [],
    permissions: defaultPermissions(),
  };
}
