import { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Download, FileUp, Upload, Wand2 } from 'lucide-react';
import { toast } from 'sonner';
import { useData } from '@/contexts/DataContext';
import { useLookups } from '@/hooks/useLookups';
import { PageHeader } from '@/components/common/PageHeader';
import { WorkflowSteps } from '@/components/common/WorkflowSteps';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Select, Label } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Notice } from '@/components/common/Notice';
import { StatCard, StatGrid } from '@/components/common/StatCard';
import { DataTable } from '@/components/tables/DataTable';
import { BILLING_CATEGORIES, type Trip } from '@/types';
import { exportCSV, parseCSV, readFileAsText, toCSV } from '@/utils/csv';
import { findRateCard, tripCharge } from '@/utils/calculations';
import { fmtDate, fmtDateTime, inr } from '@/utils/formatting';
import { iso, shiftMonth, currentMonth } from '@/utils/dates';
import { vendorRateFor } from '@/pages/requisitions/RequisitionsPage';

const STEPS = ['Select customer', 'Upload file', 'Preview', 'Map columns', 'Validate', 'Import'] as const;
const FIELDS = [
  { key: 'date', label: 'Trip date', required: true },
  { key: 'vehicle', label: 'Vehicle registration', required: true },
  { key: 'driver', label: 'Driver name / code', required: true },
  { key: 'pickup', label: 'Pickup', required: true },
  { key: 'drop', label: 'Drop', required: true },
  { key: 'start', label: 'Start time', required: true },
  { key: 'end', label: 'End time', required: false },
  { key: 'km', label: 'Distance (km)', required: true },
  { key: 'pax', label: 'Passengers', required: false },
  { key: 'category', label: 'Seat / billing category', required: true },
  { key: 'type', label: 'Trip type', required: false },
] as const;
type FieldKey = (typeof FIELDS)[number]['key'];

interface ValidatedRow {
  id: string;
  line: number;
  values: Record<FieldKey, string>;
  errors: string[];
  duplicate: boolean;
  trip?: Omit<Trip, 'id' | 'createdAt' | 'updatedAt' | 'tripCode'>;
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
const GUESS: Record<FieldKey, string[]> = {
  date: ['date', 'tripdate'], vehicle: ['vehicle', 'vehicleno', 'vehiclereg', 'regnumber', 'cabno'], driver: ['driver', 'drivername', 'drivercode'],
  pickup: ['pickup', 'from', 'source'], drop: ['drop', 'to', 'destination'], start: ['starttime', 'start', 'reporting'], end: ['endtime', 'end'],
  km: ['km', 'distance', 'distancekm', 'kms'], pax: ['pax', 'passengers', 'employees'], category: ['category', 'seatcategory', 'cabtype', 'vehicletype'], type: ['triptype', 'type', 'shift'],
};

function parseDate(s: string): string | null {
  const t = s.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
  const m = t.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  return null;
}

export default function TripUploadPage() {
  const { db, run, actor } = useData();
  const L = useLookups();
  const [step, setStep] = useState(0);
  const [customerId, setCustomerId] = useState('');
  const [fileName, setFileName] = useState('');
  const [grid, setGrid] = useState<string[][]>([]);
  const [mapping, setMapping] = useState<Record<FieldKey, string>>({} as Record<FieldKey, string>);
  const [rows, setRows] = useState<ValidatedRow[]>([]);
  const [imported, setImported] = useState<number | null>(null);
  const headers = grid[0] ?? [];
  const body = grid.slice(1).filter((r) => r.some((c) => c.trim()));

  const loadText = (text: string, name: string) => {
    const g = parseCSV(text);
    if (g.length < 2) { toast.error('File has no data rows.'); return; }
    setGrid(g); setFileName(name);
    const m = {} as Record<FieldKey, string>;
    for (const f of FIELDS) { const h = g[0].find((x) => GUESS[f.key].includes(norm(x))); if (h) m[f.key] = h; }
    setMapping(m); setStep(2);
  };

  const sample = () => {
    const month = shiftMonth(currentMonth(), -1);
    const vs = db.vehicles.filter((v) => v.status !== 'Out of Service').slice(0, 6);
    const lines: (string | number)[][] = [];
    for (let i = 0; i < 12; i++) {
      const v = vs[i % vs.length];
      const d = `${month}-${String(10 + (i % 8)).padStart(2, '0')}`;
      lines.push([d.split('-').reverse().join('/'), v.regNumber, L.driverName(v.driverId), 'Tidel Park', ['Velachery', 'Guindy', 'Adyar', 'OMR'][i % 4], i % 5 === 0 ? '22:30' : '08:00', i % 5 === 0 ? '23:45' : '09:15', 18 + i * 3, 3, v.category, i % 2 ? 'Drop' : 'Pickup']);
    }
    lines.push(lines[1]); // duplicate
    lines.push([`${month}-14`, 'TN 99 ZZ 9999', 'Unknown Driver', 'Tidel Park', 'Guindy', '08:00', '09:00', 22, 4, '6S', 'Pickup']); // missing vehicle & driver
    lines.push([`${month}-15`, vs[0].regNumber, L.driverName(vs[0].driverId), 'Tidel Park', 'Adyar', '08:00', '09:00', 20, 4, '18S', 'Pickup']); // seat category mismatch / no rate card
    lines.push(['31/02/2026', vs[1].regNumber, '', 'Tidel Park', '', '08:00', '', 'abc', 2, '4S', 'Pickup']); // bad data
    loadText(toCSV(['Trip Date', 'Vehicle No', 'Driver Name', 'Pickup', 'Drop', 'Start Time', 'End Time', 'Distance KM', 'Passengers', 'Cab Type', 'Trip Type'], lines), `sample-${L.customerName(customerId).split(' ')[0].toLowerCase()}-${month}.csv`);
  };

  const validate = () => {
    const idx = Object.fromEntries(FIELDS.map((f) => [f.key, headers.indexOf(mapping[f.key] ?? '')])) as Record<FieldKey, number>;
    const seen = new Set<string>();
    const byReg = new Map(db.vehicles.map((v) => [norm(v.regNumber), v]));
    const out: ValidatedRow[] = body.map((r, i) => {
      const values = Object.fromEntries(FIELDS.map((f) => [f.key, idx[f.key] >= 0 ? (r[idx[f.key]] ?? '').trim() : ''])) as Record<FieldKey, string>;
      const errors: string[] = [];
      for (const f of FIELDS) if (f.required && !values[f.key]) errors.push(`${f.label} missing`);
      const date = values.date ? parseDate(values.date) : null;
      if (values.date && (!date || Number.isNaN(new Date(date).getTime()) || iso(new Date(date)) !== date)) errors.push('Invalid date');
      const km = Number(values.km);
      if (values.km && (Number.isNaN(km) || km < 0)) errors.push('Invalid distance');
      const vehicle = values.vehicle ? byReg.get(norm(values.vehicle)) : undefined;
      if (values.vehicle && !vehicle) errors.push('Vehicle not found');
      const driver = values.driver ? db.drivers.find((d) => norm(d.name) === norm(values.driver) || norm(d.driverCode) === norm(values.driver)) : undefined;
      if (values.driver && !driver) errors.push('Driver not found');
      const cat = BILLING_CATEGORIES.find((c) => norm(c) === norm(values.category));
      if (values.category && !cat) errors.push(`Unknown seat category "${values.category}"`);
      if (vehicle && cat && !(cat === vehicle.category || (cat === 'Premium' && vehicle.premium) || (cat === 'Luxury' && vehicle.luxury))) errors.push(`Seat category mismatch: vehicle is ${vehicle.category}`);
      const card = date && cat ? findRateCard(db.rateCards, customerId, cat, date) : undefined;
      if (date && cat && !card) errors.push('No valid rate card for customer/category/date');
      const key = `${norm(values.vehicle)}|${date}|${values.start}`;
      const duplicate = seen.has(key) || (!!vehicle && !!date && db.trips.some((t) => t.vehicleId === vehicle.id && t.date === date && t.startTime === values.start && t.status !== 'Cancelled'));
      seen.add(key);
      if (duplicate) errors.push('Duplicate trip (same vehicle, date & start time)');
      const trip = errors.length === 0 && vehicle && driver && date && cat && card ? {
        date, customerId, contractId: card.contractId, routeId: null, vehicleId: vehicle.id, driverId: driver.id, vendorId: vehicle.vendorId, pickup: values.pickup, drop: values.drop,
        startTime: values.start, endTime: values.end || values.start, passengers: Number(values.pax) || 1, distanceKm: km,
        tripType: (['Pickup', 'Drop', 'Ad-hoc', 'Outstation'].find((t) => norm(t) === norm(values.type)) ?? 'Pickup') as Trip['tripType'], billingCategory: cat,
        customerRate: tripCharge({ distanceKm: km, startTime: values.start }, card).total, vendorRate: vendorRateFor(db, vehicle.vendorId, date), driverIncentive: 0,
        status: 'Completed' as const, validationStatus: 'Valid' as const, acceptance: vehicle.vendorId ? ('Pending' as const) : ('Accepted' as const), invoiceId: null, settlementId: null, source: 'Upload' as const,
      } : undefined;
      return { id: String(i), line: i + 2, values, errors, duplicate, trip };
    });
    setRows(out); setStep(4);
  };

  const valid = rows.filter((r) => r.trip);
  const invalid = rows.filter((r) => !r.trip);

  const doImport = () => {
    run((tx) => {
      const up = tx.create('tripUploads', {
        fileName, customerId, uploadedAt: new Date().toISOString(), uploadedBy: actor.name, total: rows.length, valid: valid.length, invalid: invalid.length,
        duplicates: rows.filter((r) => r.duplicate).length, missing: rows.filter((r) => r.errors.some((e) => /not found|missing/.test(e))).length, imported: valid.length,
      }, `Trip sheet uploaded: ${fileName}`);
      for (const r of valid) tx.create('trips', { ...r.trip!, tripCode: tx.nextCode('trip', 5), uploadId: up.id }, false);
    });
    setImported(valid.length); setStep(5);
    toast.success(`${valid.length} trips imported`);
  };

  const errorCsv = () => exportCSV(`errors-${fileName}`, ['Line', ...FIELDS.map((f) => f.label), 'Errors'], invalid.map((r) => [r.line, ...FIELDS.map((f) => r.values[f.key]), r.errors.join('; ')]));
  const reset = () => { setStep(customerId ? 1 : 0); setGrid([]); setRows([]); setImported(null); setFileName(''); };

  const mapOk = FIELDS.every((f) => !f.required || mapping[f.key]);
  const history = useMemo(() => [...db.tripUploads].sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt)), [db.tripUploads]);

  return (
    <div>
      <PageHeader title="Trip Sheet Upload" description="Import customer trip sheets (e.g. MoveInSync exports) as CSV – preview, map columns, validate and import." icon={<Upload />} />
      <Card className="mb-5"><CardBody><WorkflowSteps steps={STEPS} current={step} /></CardBody></Card>

      {step === 0 && (
        <Card><CardHeader title="1. Select customer" description="Rates are validated against this customer's rate cards." /><CardBody className="max-w-md space-y-3">
          <Label>Customer</Label>
          <Select value={customerId} onChange={(e) => setCustomerId(e.target.value)} options={L.options.customers} placeholder="Choose customer" />
          <Button disabled={!customerId} onClick={() => setStep(1)}>Continue</Button>
        </CardBody></Card>
      )}

      {step === 1 && (
        <Card><CardHeader title="2. Upload trip sheet" description={`Customer: ${L.customerName(customerId)} · CSV only (Excel: save as CSV)`} /><CardBody className="space-y-4">
          <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-gray-300 p-10 text-gray-500 hover:border-brand-400 hover:bg-brand-50/40">
            <FileUp className="h-8 w-8" />
            <span className="text-sm font-medium">Click to choose a .csv file</span>
            <input type="file" accept=".csv,text/csv" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; if (f) loadText(await readFileAsText(f), f.name); }} />
          </label>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={sample}><Wand2 /> Use generated sample (includes errors)</Button>
            <Button variant="ghost" onClick={() => exportCSV('trip-sheet-template.csv', ['Trip Date', 'Vehicle No', 'Driver Name', 'Pickup', 'Drop', 'Start Time', 'End Time', 'Distance KM', 'Passengers', 'Cab Type', 'Trip Type'], [])}><Download /> Download template</Button>
            <Button variant="ghost" onClick={() => setStep(0)}>Back</Button>
          </div>
        </CardBody></Card>
      )}

      {step === 2 && (
        <Card><CardHeader title={`3. Preview – ${fileName}`} description={`${body.length} data rows · ${headers.length} columns`} actions={<><Button variant="ghost" onClick={reset}>Back</Button><Button onClick={() => setStep(3)}>Continue to mapping</Button></>} />
          <div className="overflow-x-auto"><table className="min-w-full text-xs"><thead className="bg-gray-50"><tr>{headers.map((h) => <th key={h} className="px-3 py-2 text-left font-semibold">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-gray-100">{body.slice(0, 10).map((r, i) => <tr key={i}>{headers.map((_, j) => <td key={j} className="whitespace-nowrap px-3 py-1.5">{r[j]}</td>)}</tr>)}</tbody></table></div>
          {body.length > 10 && <p className="px-4 py-2 text-xs text-gray-500">Showing first 10 rows.</p>}
        </Card>
      )}

      {step === 3 && (
        <Card><CardHeader title="4. Map columns" description="Match file columns to Karunadu trip fields (auto-detected where possible)." actions={<><Button variant="ghost" onClick={() => setStep(2)}>Back</Button><Button disabled={!mapOk} onClick={validate}>Validate</Button></>} />
          <CardBody className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {FIELDS.map((f) => (
              <div key={f.key}>
                <Label>{f.label}{f.required && <span className="text-red-500"> *</span>}</Label>
                <Select value={mapping[f.key] ?? ''} onChange={(e) => setMapping({ ...mapping, [f.key]: e.target.value })} options={headers} placeholder="— not mapped —" />
              </div>
            ))}
          </CardBody>
        </Card>
      )}

      {step === 4 && (
        <div className="space-y-4">
          <StatGrid cols={5}>
            <StatCard label="Rows" value={rows.length} />
            <StatCard label="Valid" value={valid.length} icon={<CheckCircle2 />} />
            <StatCard label="Invalid" value={invalid.length} tone="red" icon={<AlertTriangle />} />
            <StatCard label="Duplicates" value={rows.filter((r) => r.duplicate).length} tone="amber" />
            <StatCard label="Billing value (valid)" value={inr(valid.reduce((s, r) => s + (r.trip?.customerRate ?? 0), 0))} tone="violet" />
          </StatGrid>
          {invalid.length > 0 && <Notice tone="warning">{invalid.length} row(s) failed validation and will not be imported. Download the error report, correct and re-upload.</Notice>}
          <DataTable data={rows} pageSize={10} columns={[
            { key: 'line', header: 'Line', align: 'right' },
            { key: 'date', header: 'Date', value: (r) => r.values.date }, { key: 'vehicle', header: 'Vehicle', value: (r) => r.values.vehicle }, { key: 'driver', header: 'Driver', value: (r) => r.values.driver },
            { key: 'route', header: 'Pickup → Drop', value: (r) => `${r.values.pickup} → ${r.values.drop}` }, { key: 'cat', header: 'Cat.', value: (r) => r.values.category },
            { key: 'rate', header: 'Rate', align: 'right', value: (r) => r.trip?.customerRate ?? 0, cell: (r) => (r.trip ? inr(r.trip.customerRate) : '—') },
            { key: 'result', header: 'Result', value: (r) => (r.trip ? 'Valid' : 'Invalid'), cell: (r) => (r.trip ? <Badge tone="green">Valid</Badge> : <div className="space-y-0.5">{r.errors.map((e) => <p key={e} className="text-xs text-red-600">• {e}</p>)}</div>) },
          ]} rowClassName={(r) => (r.trip ? '' : 'bg-red-50/50')} />
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="ghost" onClick={() => setStep(3)}>Back to mapping</Button>
            {invalid.length > 0 && <Button variant="outline" onClick={errorCsv}><Download /> Download error report</Button>}
            <Button disabled={!valid.length} onClick={doImport}><Upload /> Import {valid.length} valid trip(s)</Button>
          </div>
        </div>
      )}

      {step === 5 && (
        <Card><CardBody className="flex flex-col items-center gap-3 py-10 text-center">
          <CheckCircle2 className="h-12 w-12 text-brand-600" />
          <p className="text-lg font-semibold">{imported} trips imported for {L.customerName(customerId)}</p>
          <p className="text-sm text-gray-500">Imported trips are marked Completed (pending vendor acceptance where applicable) and are ready for invoicing.</p>
          <div className="flex gap-2">{invalid.length > 0 && <Button variant="outline" onClick={errorCsv}><Download /> Error report</Button>}<Button onClick={reset}>Upload another file</Button></div>
        </CardBody></Card>
      )}

      <div className="mt-6">
        <h3 className="mb-2 text-sm font-semibold text-gray-700">Upload history</h3>
        <DataTable data={history} exportName="trip-upload-history" columns={[
          { key: 'uploadedAt', header: 'Uploaded', cell: (u) => fmtDateTime(u.uploadedAt) }, { key: 'fileName', header: 'File' }, { key: 'customer', header: 'Customer', value: (u) => L.customerName(u.customerId) },
          { key: 'total', header: 'Rows', align: 'right' }, { key: 'valid', header: 'Valid', align: 'right' }, { key: 'invalid', header: 'Invalid', align: 'right' }, { key: 'duplicates', header: 'Duplicates', align: 'right' },
          { key: 'imported', header: 'Imported', align: 'right' }, { key: 'uploadedBy', header: 'By' }, { key: 'date', header: 'Day', value: (u) => fmtDate(u.uploadedAt.slice(0, 10)) },
        ]} />
      </div>
    </div>
  );
}
