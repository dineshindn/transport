import { Badge, type Tone } from '@/components/ui/badge';

const MAP: Record<string, Tone> = {
  Active: 'green', Approved: 'green', Completed: 'green', Paid: 'green', Valid: 'green', Verified: 'green', Available: 'green', Present: 'green',
  Accepted: 'green', Reimbursed: 'green', 'Not applicable': 'gray', Unassigned: 'red', 'Fully Repaid': 'green', Received: 'green', Recovered: 'green', Finalized: 'green', Invoiced: 'violet', Applied: 'green',
  Inactive: 'gray', Draft: 'gray', 'Settlement Draft': 'gray', Cancelled: 'gray', 'Weekly Off': 'gray', Holiday: 'sky', 'No Expiry': 'gray', 'Not Applicable': 'gray', Waived: 'gray', Expired: 'red',
  Rejected: 'red', 'Validation Failed': 'red', Failed: 'red', Absent: 'red', Suspended: 'red', 'Documents Expired': 'red', 'Out of Service': 'red', Critical: 'red', Locked: 'red', Invalid: 'red',
  Pending: 'amber', Requested: 'amber', Submitted: 'amber', 'Under Review': 'amber', 'Pending Validation': 'amber', 'Pending Approval': 'amber', 'Expiring Soon': 'amber',
  'Documents Required': 'orange', 'Waiting for Parts': 'orange', 'On Hold': 'orange', Held: 'orange', 'Half Day': 'amber', 'Unpaid Leave': 'orange', High: 'orange', Requisition: 'amber',
  'On Trip': 'blue', 'In Progress': 'blue', Assigned: 'blue', Scheduled: 'blue', Reserved: 'violet', Uploaded: 'sky', 'Under Maintenance': 'orange', 'On Duty': 'blue', Ordered: 'blue',
  Disbursed: 'blue', Repaying: 'blue', 'Ready for Payment': 'sky', 'Partially Paid': 'sky', 'Awaiting Customer Payment': 'violet', 'Paid Leave': 'sky', 'Vehicle Allocated': 'blue', 'Driver Allocated': 'blue',
  Medium: 'amber', Low: 'gray', 'Not Due': 'gray', Settled: 'green', Processed: 'blue', 'On Leave': 'amber', Resigned: 'gray', Credit: 'green', Debit: 'red',
};

export function StatusBadge({ status, className }: { status: string | null | undefined; className?: string }) {
  if (!status) return <span className="text-gray-400">—</span>;
  const tone = MAP[status] ?? (/\d+-\d+ days|90\+/.test(status) ? 'red' : 'gray');
  return <Badge tone={tone} className={className}>{status}</Badge>;
}
