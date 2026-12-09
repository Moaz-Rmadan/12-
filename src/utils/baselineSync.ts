import { Customer, JobOrderPopulated } from '../types';

const isImageAttachmentUrl = (url: string): boolean => /\.(jpe?g|png|webp)$/i.test(url || '');

const isBrokenAttachmentUrl = (url: string): boolean => {
  const trimmed = (url || '').trim();
  if (!trimmed) return true;
  if (trimmed.startsWith('/public/')) return true;
  if (trimmed.includes('...')) return true;
  if (!trimmed.startsWith('/assets/') && !trimmed.startsWith('http') && !trimmed.startsWith('data:')) {
    return true;
  }
  return false;
};

/**
 * Canonical JSON serialization invariant to object key insertion order
 * (Firestore returns map keys sorted alphabetically rather than insertion order)
 * and stripping undefined properties to match persisted Firestore JSON.
 */
export function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableStringify(item)).join(',')}]`;
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(obj[k])}`).join(',')}}`;
}

/**
 * Baseline orders whose initial seeded dates were corrected from original work-order sheets.
 * Only repairs when an existing persisted record still holds the exact stale seeded date,
 * ensuring any custom user date modification is never overwritten.
 */
const KNOWN_STALE_BASELINE_DATES: Record<
  string,
  { contract_date?: string; delivery_date?: string }
> = {
  'ord-mostafa-kamal-new-1': { delivery_date: '2026-12-15' },
  'ord-nourhan-gamal-new-1': { contract_date: '2026-11-21', delivery_date: '2026-12-18' },
  'ord-ahmed-imam-3': { delivery_date: '2027-12-20' },
  'ord-mina-tharwat-1': { contract_date: '2026-11-20', delivery_date: '2026-12-15' },
  'ord-mina-tharwat-2': { contract_date: '2026-11-20', delivery_date: '2026-12-15' },
  'ord-yasser-fathy-1': { contract_date: '2026-11-15', delivery_date: '2026-12-20' },
  'ord-yasser-fathy-2': { contract_date: '2026-11-15', delivery_date: '2026-12-20' },
  'ord-yasser-fathy-3': { contract_date: '2026-11-15', delivery_date: '2026-12-20' },
  'ord-yasser-fathy-4': { contract_date: '2026-11-15', delivery_date: '2026-12-20' },
  'ord-yasser-fathy-5': { contract_date: '2026-11-15', delivery_date: '2026-12-20' },
  'ord-youssef-refaat-1': { contract_date: '2026-11-18', delivery_date: '2026-12-10' },
};

/**
 * Pure helper to determine whether an existing Firestore baseline document needs
 * non-destructive repair of attachments, job_details, dates, or baseline specs without
 * overwriting live operational status, stage, archive flag, or financials.
 */
export function buildRepairedBaselineOrderUpdate(
  existingDoc: Partial<JobOrderPopulated> | undefined,
  baselineOrder: JobOrderPopulated,
  nowIso: string = new Date().toISOString()
): Partial<JobOrderPopulated> | null {
  if (!existingDoc) return null;

  const updates: Partial<JobOrderPopulated> = {};
  const existingAtts = Array.isArray(existingDoc.attachments) ? existingDoc.attachments : [];
  const baselineAtts = Array.isArray(baselineOrder.attachments) ? baselineOrder.attachments : [];

  const hasCustomUserAttachments = existingAtts.some((a) => /^att-\d{13}/.test(a.id || ''));
  const hasAnyBrokenUrl = existingAtts.some((a) => isBrokenAttachmentUrl(a.file_url));

  const existingImageCount = existingAtts.filter((a) => isImageAttachmentUrl(a.file_url)).length;
  const baselineImageCount = baselineAtts.filter((a) => isImageAttachmentUrl(a.file_url)).length;

  const existingUrlSignature = existingAtts.map((a) => a.file_url).join('|');
  const baselineUrlSignature = baselineAtts.map((a) => a.file_url).join('|');

  const needsAttachmentRepair =
    baselineAtts.length > 0 &&
    (hasAnyBrokenUrl ||
      existingAtts.length === 0 ||
      (!hasCustomUserAttachments &&
        (existingImageCount < baselineImageCount || existingUrlSignature !== baselineUrlSignature)));

  if (needsAttachmentRepair) {
    updates.attachments = JSON.parse(JSON.stringify(baselineAtts));
  }

  const isCustomUserEditedDetails =
    Boolean(existingDoc.job_details?.id) &&
    /^det-\d{13}/.test(existingDoc.job_details?.id || '');

  const needsDetailsRepair =
    Boolean(baselineOrder.job_details) &&
    !isCustomUserEditedDetails &&
    (!existingDoc.job_details ||
      stableStringify(existingDoc.job_details) !== stableStringify(baselineOrder.job_details));

  if (needsDetailsRepair && baselineOrder.job_details) {
    updates.job_details = JSON.parse(JSON.stringify(baselineOrder.job_details));
  }

  if (
    !isCustomUserEditedDetails &&
    existingDoc.general_specs !== baselineOrder.general_specs &&
    (!existingDoc.general_specs || existingDoc.id === 'ord-salma-2')
  ) {
    updates.general_specs = baselineOrder.general_specs;
  }

  const staleDates = KNOWN_STALE_BASELINE_DATES[baselineOrder.id];
  if (staleDates && !isCustomUserEditedDetails) {
    if (
      staleDates.contract_date &&
      existingDoc.contract_date === staleDates.contract_date &&
      baselineOrder.contract_date &&
      baselineOrder.contract_date !== staleDates.contract_date
    ) {
      updates.contract_date = baselineOrder.contract_date;
    }
    if (
      staleDates.delivery_date &&
      existingDoc.delivery_date === staleDates.delivery_date &&
      baselineOrder.delivery_date &&
      baselineOrder.delivery_date !== staleDates.delivery_date
    ) {
      updates.delivery_date = baselineOrder.delivery_date;
    }
  }

  if (
    baselineOrder.customer &&
    (!existingDoc.customer ||
      existingDoc.customer.phone === '' ||
      (existingDoc.customer.phone === '01011223344' &&
        baselineOrder.customer.phone !== '01011223344'))
  ) {
    updates.customer = JSON.parse(JSON.stringify(baselineOrder.customer));
  }

  if (Object.keys(updates).length === 0) {
    return null;
  }

  updates.updated_at = nowIso;
  return updates;
}

const SHARED_LEGACY_PLACEHOLDER_PHONES = new Set(['', '01011223344']);

/**
 * Pure helper to repair empty or shared placeholder customer phones in Firestore
 * without overwriting real customer updates.
 */
export function buildRepairedBaselineCustomerUpdate(
  existingCustomer: Partial<Customer> | undefined,
  baselineCustomer: Customer,
  nowIso: string = new Date().toISOString()
): Partial<Customer> | null {
  if (!existingCustomer) return null;

  const existingPhone = (existingCustomer.phone || '').trim();
  if (
    SHARED_LEGACY_PLACEHOLDER_PHONES.has(existingPhone) &&
    baselineCustomer.phone !== existingPhone
  ) {
    return {
      phone: baselineCustomer.phone,
      updated_at: nowIso,
    };
  }

  return null;
}
