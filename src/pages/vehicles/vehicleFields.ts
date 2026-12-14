import type { FieldDef, FormValues } from '@/components/forms/EntityForm';
import { OWNERSHIP_TYPES, SEAT_CATEGORIES, VEHICLE_STATUSES, type DB, type Role, type Vehicle } from '@/types';

const SEATS: Record<string, number> = { '4S': 4, '6S': 6, '8S': 8, '12S': 12, '18S': 18 };

export function vehicleFields(db: DB, role: Role, vendorId: string): FieldDef[] {
  const isVendor = role === 'vendor';
  const vendors = db.vendors.filter((v) => !isVendor || v.id === vendorId).map((v) => ({ value: v.id, label: v.name }));
  const drivers = db.drivers.filter((d) => !isVendor || d.vendorId === vendorId).map((d) => ({ value: d.id, label: `${d.name} (${d.driverCode})` }));
  return [
    { name: 's1', label: 'Basic details', type: 'section' },
    { name: 'name', label: 'Vehicle name', required: true, placeholder: 'Toyota Innova Crysta' },
    { name: 'regNumber', label: 'Registration number', required: true, placeholder: 'TN 09 AB 1234', pattern: { regex: /^[A-Z]{2}\s?\d{1,2}\s?[A-Z]{0,3}\s?\d{1,4}$/i, message: 'Use format like TN 09 AB 1234' } },
    { name: 'brand', label: 'Brand', required: true },
    { name: 'model', label: 'Model', required: true },
    { name: 'year', label: 'Manufacturing year', type: 'number', required: true, min: 2000, max: new Date().getFullYear() },
    { name: 'vehicleType', label: 'Vehicle type', type: 'select', required: true, options: db.vehicleTypes.map((t) => t.name) },
    { name: 'category', label: 'Seating category', type: 'select', required: true, options: SEAT_CATEGORIES },
    { name: 'seats', label: 'Seating capacity', type: 'number', min: 1, max: 60, help: 'Defaults from category' },
    { name: 'fuelType', label: 'Fuel type', type: 'select', required: true, options: db.fuelTypes.map((f) => f.name) },
    { name: 'transmission', label: 'Transmission', type: 'select', required: true, options: ['Manual', 'Automatic'] },
    { name: 'premium', label: 'Premium vehicle', type: 'checkbox' },
    { name: 'luxury', label: 'Luxury vehicle', type: 'checkbox' },
    { name: 'colour', label: 'Colour' },
    { name: 'odometer', label: 'Current odometer (km)', type: 'number', min: 0 },
    { name: 's2', label: 'Registration & ownership', type: 'section' },
    { name: 'rtoOffice', label: 'RTA / RTO office', required: true },
    { name: 'registrationDate', label: 'Registration date', type: 'date', required: true },
    { name: 'ownershipType', label: 'Ownership type', type: 'select', required: true, options: isVendor ? ['Vendor Owned', 'Individual Owner', 'Leased', 'Third Party Financed'] : OWNERSHIP_TYPES },
    { name: 'ownerName', label: 'Vehicle owner', required: true },
    { name: 'vendorId', label: 'Assigned vendor', type: 'select', options: vendors, placeholder: isVendor ? undefined : 'Company fleet (no vendor)', disabled: isVendor },
    { name: 'driverId', label: 'Assigned driver', type: 'select', options: drivers, placeholder: 'Not assigned' },
    { name: 'departmentId', label: 'Department', type: 'select', options: db.departments.map((d) => ({ value: d.id, label: d.name })), placeholder: '—' },
    { name: 'alertContact', label: 'Alert contact number', type: 'tel' },
    { name: 'engineNumber', label: 'Engine number', required: true },
    { name: 'chassisNumber', label: 'Chassis number', required: true },
    { name: 'status', label: 'Status', type: 'select', required: true, options: VEHICLE_STATUSES, hidden: () => isVendor },
    { name: 'photo', label: 'Vehicle photograph', type: 'file' },
  ];
}

export function vehicleFromForm(v: FormValues, prev?: Vehicle): Partial<Vehicle> {
  const category = String(v.category) as Vehicle['category'];
  const photo = v.photo as Vehicle['photos'][number] | null | undefined;
  return {
    name: String(v.name), regNumber: String(v.regNumber).toUpperCase(), brand: String(v.brand), model: String(v.model), year: Number(v.year),
    vehicleType: String(v.vehicleType), category, seats: Number(v.seats) || SEATS[category], premium: !!v.premium, luxury: !!v.luxury,
    fuelType: String(v.fuelType), transmission: v.transmission as Vehicle['transmission'], colour: String(v.colour ?? ''), odometer: Number(v.odometer) || 0,
    rtoOffice: String(v.rtoOffice), registrationDate: String(v.registrationDate), ownershipType: v.ownershipType as Vehicle['ownershipType'], ownerName: String(v.ownerName),
    vendorId: v.vendorId ? String(v.vendorId) : null, driverId: v.driverId ? String(v.driverId) : null, departmentId: v.departmentId ? String(v.departmentId) : undefined,
    alertContact: String(v.alertContact ?? ''), engineNumber: String(v.engineNumber), chassisNumber: String(v.chassisNumber),
    status: (v.status as Vehicle['status']) ?? prev?.status ?? 'Available',
    photos: photo ? [photo, ...(prev?.photos ?? []).filter((p) => p.name !== photo.name)] : prev?.photos ?? [],
  };
}

export function vehicleToForm(v: Vehicle): FormValues {
  return { ...v, vendorId: v.vendorId ?? '', driverId: v.driverId ?? '', departmentId: v.departmentId ?? '', photo: v.photos[0] ?? null };
}
