import type { PayLine, SalaryStructure, StatutoryConfig } from '@/types';

/**
 * Illustrative statutory calculation driven entirely by configuration.
 * NOT legally verified – rates, ceilings and eligibility must be validated before real payroll use.
 */
export function computeStatutory(cfg: StatutoryConfig, s: SalaryStructure, basicEarned: number, gross: number) {
  const employee: PayLine[] = [];
  const employer: PayLine[] = [];
  if (gross <= 0) return { employee, employer };

  if (cfg.pfEnabled && s.pfApplicable) {
    const base = Math.min(cfg.pfBasis === 'Basic' ? basicEarned : gross, cfg.pfWageCeiling);
    employee.push({ label: 'Employee PF', amount: Math.round((base * cfg.pfEmployeeRate) / 100), note: `${cfg.pfEmployeeRate}% of ₹${base.toLocaleString('en-IN')} (${cfg.pfBasis.toLowerCase()}, ceiling ₹${cfg.pfWageCeiling.toLocaleString('en-IN')})` });
    employer.push({ label: 'Employer PF', amount: Math.round((base * cfg.pfEmployerRate) / 100), note: `${cfg.pfEmployerRate}% of ₹${base.toLocaleString('en-IN')}` });
  }
  if (cfg.esiEnabled && s.esiApplicable) {
    if (gross <= cfg.esiGrossThreshold) {
      employee.push({ label: 'Employee ESI', amount: Math.ceil((gross * cfg.esiEmployeeRate) / 100), note: `${cfg.esiEmployeeRate}% of gross` });
      employer.push({ label: 'Employer ESI', amount: Math.ceil((gross * cfg.esiEmployerRate) / 100), note: `${cfg.esiEmployerRate}% of gross` });
    }
  }
  if (cfg.ptEnabled && s.ptApplicable) {
    const slabs = [...cfg.ptSlabs].sort((a, b) => (a.upTo ?? Infinity) - (b.upTo ?? Infinity));
    const slab = slabs.find((x) => x.upTo === null || gross <= x.upTo);
    if (slab && slab.amount > 0) employee.push({ label: 'Professional Tax', amount: slab.amount, note: 'Demo slab' });
  }
  if (cfg.otherEnabled && cfg.otherEmployeeRate > 0) {
    employee.push({ label: cfg.otherLabel || 'Other statutory', amount: Math.round((gross * cfg.otherEmployeeRate) / 100), note: `${cfg.otherEmployeeRate}% of gross` });
  }
  return { employee, employer };
}
