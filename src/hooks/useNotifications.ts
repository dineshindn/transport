import { useCallback, useMemo } from 'react';
import { useData } from '@/contexts/DataContext';
import { useAuth } from '@/contexts/AuthContext';
import { expiryState } from '@/utils/calculations/expiry';
import { isLowStock } from '@/utils/calculations/inventory';
import { daysUntil, fmtDate, fmtMonth } from '@/utils/formatting';
import { currentMonth, shiftMonth } from '@/utils/dates';

export interface AppNotice {
  id: string;
  category: string;
  title: string;
  message: string;
  type: 'info' | 'success' | 'warning' | 'danger';
  link: string;
  at: string;
  read: boolean;
}

/** Notifications are derived live from data rules (expiry, stock, pending work) plus stored events. */
export function useNotifications() {
  const { db, updateSettings } = useData();
  const { role, vendorId, driverId } = useAuth();

  const list = useMemo(() => {
    const out: Omit<AppNotice, 'read'>[] = [];
    const now = new Date().toISOString();
    const alertDays = db.settings.expiryAlertDays;
    const me = db.drivers.find((d) => d.id === driverId);
    const docVisible = (d: (typeof db.documents)[number]) =>
      role === 'superadmin' || (role === 'vendor' ? d.vendorId === vendorId : (d.entityType === 'driver' && d.entityId === driverId) || (d.entityType === 'vehicle' && d.entityId === me?.vehicleId));
    const label = (d: (typeof db.documents)[number]) => d.entityType === 'vehicle' ? db.vehicles.find((v) => v.id === d.entityId)?.regNumber : d.entityType === 'driver' ? db.drivers.find((x) => x.id === d.entityId)?.name : db.vendors.find((x) => x.id === d.entityId)?.name;

    for (const d of db.documents) {
      if (!d.expiryDate || !docVisible(d)) continue;
      const st = expiryState(d.expiryDate, alertDays);
      if (st === 'Valid' || st === 'No Expiry') continue;
      const cat = d.docType === 'Insurance' ? 'Insurance expiry' : d.docType === 'Driving Licence' ? 'Driving licence expiry' : 'Vehicle document expiry';
      const days = daysUntil(d.expiryDate);
      out.push({ id: `doc-${d.id}-${d.expiryDate}`, category: cat, title: `${d.docType} ${st === 'Expired' ? 'expired' : 'expiring soon'}`, message: `${label(d) ?? ''} – ${st === 'Expired' ? `expired ${Math.abs(days)} day(s) ago` : `expires on ${fmtDate(d.expiryDate)} (${days} days)`}`, type: st === 'Expired' ? 'danger' : 'warning', link: '/documents', at: d.expiryDate });
    }
    if (role === 'superadmin') {
      for (const i of db.inventoryItems.filter(isLowStock)) out.push({ id: `stock-${i.id}-${i.availableStock}`, category: 'Low inventory', title: 'Low stock', message: `${i.name}: ${i.availableStock} ${i.unit} left (reorder at ${i.reorderLevel})`, type: 'warning', link: '/inventory', at: now });
      for (const v of db.vendors.filter((x) => ['Submitted', 'Under Review', 'Documents Required'].includes(x.status))) out.push({ id: `vend-${v.id}-${v.status}`, category: 'New vendor registration', title: 'Vendor onboarding pending', message: `${v.name} – ${v.status}`, type: 'info', link: `/vendors/${v.id}`, at: v.onboardingDate });
      const tv = db.trips.filter((t) => t.status === 'Pending Validation' || t.status === 'Uploaded' || t.status === 'Validation Failed').length;
      if (tv) out.push({ id: `tripval-${tv}`, category: 'Pending trip validation', title: 'Trips awaiting validation', message: `${tv} trip(s) need validation`, type: 'info', link: '/trips', at: now });
      const pa = db.attendance.filter((a) => a.approvalStatus === 'Pending').length;
      if (pa) out.push({ id: `att-${pa}`, category: 'Pending attendance approval', title: 'Attendance approval pending', message: `${pa} attendance record(s) pending approval`, type: 'info', link: '/attendance', at: now });
      const prev = shiftMonth(currentMonth(), -1);
      if (!db.payrollRuns.some((r) => r.month === prev)) out.push({ id: `payroll-${prev}`, category: 'Payroll ready', title: 'Payroll ready to process', message: `Attendance for ${fmtMonth(prev)} is closed – run payroll`, type: 'info', link: '/payroll', at: now });
      for (const a of db.advances.filter((x) => x.status === 'Requested')) out.push({ id: `adv-${a.id}`, category: 'Advance request', title: 'Advance request', message: `${db.drivers.find((d) => d.id === a.driverId)?.name} requested ₹${a.requestedAmount.toLocaleString('en-IN')}`, type: 'info', link: '/advances', at: a.requestDate });
      for (const s of db.settlements.filter((x) => x.status === 'Under Review' || x.status === 'Settlement Draft')) out.push({ id: `set-${s.id}-${s.status}`, category: 'Vendor settlement pending', title: 'Vendor settlement pending', message: `${s.settlementCode} – ${db.vendors.find((v) => v.id === s.vendorId)?.name}`, type: 'info', link: `/settlements/${s.id}`, at: s.createdAt });
      for (const m of db.maintenance.filter((x) => x.status === 'Completed' && x.nextServiceDate && daysUntil(x.nextServiceDate) <= 15 && daysUntil(x.nextServiceDate) >= -5)) {
        if (db.maintenance.some((o) => o.vehicleId === m.vehicleId && o.requestDate > m.completionDate)) continue;
        out.push({ id: `svc-${m.id}`, category: 'Service due', title: 'Service due', message: `${db.vehicles.find((v) => v.id === m.vehicleId)?.regNumber} next service on ${fmtDate(m.nextServiceDate)}`, type: 'warning', link: '/maintenance', at: m.nextServiceDate });
      }
    }
    for (const n of db.notifications) {
      if (!n.audience.includes(role)) continue;
      if (role === 'vendor' && n.vendorId && n.vendorId !== vendorId) continue;
      if (role === 'driver' && n.driverId && n.driverId !== driverId) continue;
      if (role !== 'superadmin' && !n.vendorId && !n.driverId) continue;
      out.push({ id: n.id, category: n.title, title: n.title, message: n.message, type: n.type, link: n.link, at: n.at });
    }
    const prefs = db.settings.notificationPrefs;
    const read = new Set(db.settings.readNotifications);
    return out.filter((n) => prefs[n.category] !== false).map((n) => ({ ...n, read: read.has(n.id) })).sort((a, b) => Number(a.read) - Number(b.read) || b.at.localeCompare(a.at));
  }, [db, role, vendorId, driverId]);

  const markRead = useCallback((ids: string[]) => {
    const set = new Set([...db.settings.readNotifications, ...ids]);
    updateSettings({ readNotifications: [...set].slice(-2000) }, 'Marked notifications read');
  }, [db.settings.readNotifications, updateSettings]);
  const markUnread = useCallback((id: string) => {
    updateSettings({ readNotifications: db.settings.readNotifications.filter((x) => x !== id) }, 'Marked notification unread');
  }, [db.settings.readNotifications, updateSettings]);

  return { list, unread: list.filter((n) => !n.read).length, markRead, markUnread };
}
