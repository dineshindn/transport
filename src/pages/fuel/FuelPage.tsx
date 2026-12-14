import { Fuel } from 'lucide-react';
import { useData } from '@/contexts/DataContext';
import { useScope } from '@/hooks/useScope';
import { useLookups } from '@/hooks/useLookups';
import { EntityPage } from '@/components/common/EntityPage';
import { fieldFilter } from '@/components/tables/DataTable';
import { BarChartBox, ChartCard } from '@/components/charts/Charts';
import { fuelEfficiency } from '@/utils/calculations';
import { fmtDate, fmtMonth, inr, num } from '@/utils/formatting';
import { currentMonth, lastMonths, todayISO } from '@/utils/dates';
import { round2, sumBy } from '@/utils/id';
import type { FuelLog } from '@/types';

export default function FuelPage() {
  const { db } = useData();
  const { role, scope, driverId, me } = useScope();
  const L = useLookups();
  const isAdmin = role === 'superadmin';
  const rows = isAdmin ? db.fuelLogs : scope('fuelLogs', db.fuelLogs);
  const vehicles = isAdmin ? db.vehicles : scope('vehicles', db.vehicles);
  const trend = lastMonths(6, currentMonth()).map((m) => ({ month: fmtMonth(m), Amount: sumBy(rows.filter((f) => f.date.startsWith(m)), (f) => f.amount) }));
  const eff = vehicles.map((v) => ({ vehicle: v.regNumber, kmpl: fuelEfficiency(rows.filter((f) => f.vehicleId === v.id)) ?? 0 })).filter((x) => x.kmpl > 0).sort((a, b) => b.kmpl - a.kmpl).slice(0, 12);

  return (
    <EntityPage
      collection="fuelLogs"
      module="fuel"
      title={role === 'driver' ? 'My Fuel Entries' : 'Fuel Management'}
      singular="Fuel entry"
      icon={<Fuel />}
      description="Fuel entries with quantity, rate, odometer and receipt. Efficiency is calculated from odometer progression between fills."
      rows={rows}
      defaults={{ date: todayISO(), ...(role === 'driver' ? { driverId, vehicleId: me?.vehicleId ?? '' } : {}) }}
      beforeTable={<div className="mb-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <ChartCard title="Fuel spend (6 months)" height={200}><BarChartBox data={trend} x="month" currency series={[{ key: 'Amount', label: 'Fuel spend' }]} /></ChartCard>
        <ChartCard title="Fuel efficiency by vehicle (km per unit)" height={200}><BarChartBox data={eff} x="vehicle" series={[{ key: 'kmpl', label: 'km / unit' }]} /></ChartCard>
      </div>}
      fields={() => [
        { name: 'vehicleId', label: 'Vehicle', type: 'select', required: true, options: vehicles.map((v) => ({ value: v.id, label: `${v.regNumber} · ${v.fuelType}` })) },
        ...(role === 'driver' ? [] : [{ name: 'driverId', label: 'Driver', type: 'select' as const, options: [{ value: '', label: '—' }, ...(isAdmin ? db.drivers : scope('drivers', db.drivers)).map((d) => ({ value: d.id, label: d.name }))] }]),
        { name: 'date', label: 'Date', type: 'date', required: true },
        { name: 'quantity', label: 'Quantity (litres / kg)', type: 'number', required: true, min: 0.1, step: 0.01 },
        { name: 'rate', label: 'Rate per unit (₹)', type: 'number', required: true, min: 1, step: 0.01 },
        { name: 'odometer', label: 'Odometer (km)', type: 'number', required: true, min: 0 },
        { name: 'station', label: 'Fuel station', required: true },
        { name: 'paymentMode', label: 'Payment mode', type: 'select', required: true, options: ['Fuel Card', 'Cash', 'UPI', 'Company Account'] },
        { name: 'receipt', label: 'Fuel receipt', type: 'file', span: 2 },
      ]}
      toForm={(f) => ({ ...f, driverId: f.driverId ?? '' })}
      fromForm={(v) => {
        const veh = L.vehicles[String(v.vehicleId)];
        const quantity = Number(v.quantity), rate = Number(v.rate);
        return { vehicleId: String(v.vehicleId), driverId: role === 'driver' ? driverId : v.driverId ? String(v.driverId) : null, fuelType: veh?.fuelType ?? 'Diesel', date: String(v.date), quantity, rate, amount: round2(quantity * rate), odometer: Number(v.odometer), station: String(v.station), paymentMode: String(v.paymentMode), receipt: (v.receipt as FuelLog['receipt']) ?? undefined };
      }}
      afterSave={(tx, rec) => { const veh = tx.get('vehicles', rec.vehicleId); if (veh && rec.odometer > veh.odometer) tx.update('vehicles', veh.id, { odometer: rec.odometer }, false); }}
      initialSort={{ key: 'date', desc: true }}
      dateFilter={{ value: (f) => f.date }}
      columns={[
        { key: 'date', header: 'Date', cell: (f) => fmtDate(f.date) },
        { key: 'vehicle', header: 'Vehicle', value: (f) => L.vehicleReg(f.vehicleId) },
        { key: 'driver', header: 'Driver', value: (f) => L.driverName(f.driverId) },
        { key: 'fuelType', header: 'Fuel' },
        { key: 'quantity', header: 'Qty', align: 'right' },
        { key: 'rate', header: 'Rate', align: 'right', cell: (f) => inr(f.rate, true) },
        { key: 'amount', header: 'Amount', align: 'right', cell: (f) => <b>{inr(f.amount)}</b> },
        { key: 'odometer', header: 'Odometer', align: 'right', cell: (f) => num(f.odometer) },
        { key: 'station', header: 'Station' },
        { key: 'paymentMode', header: 'Payment' },
        { key: 'receipt', header: 'Receipt', value: (f) => f.receipt?.name ?? '—' },
      ]}
      filters={[fieldFilter('vehicleId', 'Vehicle', vehicles.map((v) => ({ value: v.id, label: v.regNumber }))), fieldFilter('fuelType', 'Fuel type', db.fuelTypes.map((f) => f.name)), fieldFilter('paymentMode', 'Payment', ['Fuel Card', 'Cash', 'UPI', 'Company Account'])]}
      stats={(r) => {
        const e = fuelEfficiency(r);
        return [
          { label: 'Entries', value: r.length, icon: <Fuel /> },
          { label: 'Total quantity', value: num(round2(sumBy(r, (f) => f.quantity))), tone: 'sky' },
          { label: 'Total spend', value: inr(sumBy(r, (f) => f.amount)), tone: 'amber' },
          { label: 'Avg rate', value: r.length ? inr(round2(sumBy(r, (f) => f.amount) / sumBy(r, (f) => f.quantity)), true) : '—', tone: 'violet' },
          { label: 'Fleet efficiency (single vehicle filter)', value: e && new Set(r.map((f) => f.vehicleId)).size === 1 ? `${e} km/unit` : 'Filter 1 vehicle' },
        ];
      }}
    />
  );
}
