import {
  DeliveryReceiptRecord,
  JobOrderPopulated,
  TruckManifest,
  TruckManifestItem,
} from '../types';
import { normalizeIsoDate, normalizeSearchText } from './smartSearchEngine';

export type ManifestItemType = 'delivery' | 'showroom' | 'accessories' | 'return';

export type LogisticsHistoryScope = 'all' | 'manifests' | 'receipts';
export type ManifestDisplayMode = 'trips' | 'items';
export type LogisticsSortBy = 'date_desc' | 'date_asc' | 'items_desc' | 'remaining_desc';
export type ReceiptFinanceFilter = 'all' | 'settled' | 'unpaid';

export interface LogisticsHistoryFilters {
  query: string;
  selectedYear: string; // 'all' | '2026' | '2027' ...
  selectedMonth: string; // 'all' | 'YYYY-MM'
  dateFrom: string;
  dateTo: string;
  driver: string; // 'all' | driver name
  truckNumber: string; // 'all' | truck number
  manifestItemType: 'all' | ManifestItemType;
  branch: string; // 'all' | branch name
  receiptFinanceFilter: ReceiptFinanceFilter;
  sortBy: LogisticsSortBy;
}

export const DEFAULT_LOGISTICS_FILTERS: LogisticsHistoryFilters = {
  query: '',
  selectedYear: 'all',
  selectedMonth: 'all',
  dateFrom: '',
  dateTo: '',
  driver: 'all',
  truckNumber: 'all',
  manifestItemType: 'all',
  branch: 'all',
  receiptFinanceFilter: 'all',
  sortBy: 'date_desc',
};

export interface EnrichedManifestItem {
  item: TruckManifestItem;
  resolvedType: ManifestItemType;
  linkedOrder?: JobOrderPopulated;
  matchesQuery: boolean;
}

export interface EnrichedManifestRecord {
  manifest: TruckManifest;
  normalizedDate: string;
  yearMonth: string;
  totalLineItems: number;
  totalPieces: number;
  deliveryCount: number;
  showroomCount: number;
  accessoriesCount: number;
  returnCount: number;
  allItems: EnrichedManifestItem[];
  matchedItems: EnrichedManifestItem[];
  tripMatchesQuery: boolean;
}

export interface FlatManifestCargoRow {
  manifest: TruckManifest;
  normalizedDate: string;
  item: TruckManifestItem;
  resolvedType: ManifestItemType;
  linkedOrder?: JobOrderPopulated;
}

export interface ManifestHistorySummary {
  totalTrips: number;
  totalLineItems: number;
  totalPieces: number;
  deliveryCount: number;
  showroomCount: number;
  accessoriesCount: number;
  returnCount: number;
  uniqueDriversCount: number;
  uniqueTrucksCount: number;
}

export interface EnrichedReceiptRecord {
  receipt: DeliveryReceiptRecord;
  normalizedDate: string;
  yearMonth: string;
  linkedOrders: JobOrderPopulated[];
  itemsCount: number;
  isSettled: boolean;
  liveContractValue: number;
  liveDepositPaid: number;
  liveRemainingBalance: number;
}

export interface ReceiptHistorySummary {
  totalReceipts: number;
  totalLinkedOrders: number;
  totalContractValue: number;
  totalDepositPaid: number;
  totalRemainingBalance: number;
  settledCount: number;
  unpaidCount: number;
}

export const MANIFEST_ITEM_TYPE_LABELS: Record<ManifestItemType, string> = {
  delivery: 'تسليم عميل',
  showroom: 'للمعرض',
  accessories: 'نواقص وتكميلي',
  return: 'مرتجع / صيانة',
};

export function resolveManifestItemType(item: TruckManifestItem): ManifestItemType {
  if (
    item.itemType === 'delivery' ||
    item.itemType === 'showroom' ||
    item.itemType === 'accessories' ||
    item.itemType === 'return'
  ) {
    return item.itemType;
  }

  const normalizedCust = normalizeSearchText(item.customerName);
  const normalizedNotes = normalizeSearchText(item.notes);
  if (normalizedCust === normalizeSearchText('المعرض') || normalizedNotes.includes('تغذيه المعرض')) {
    return 'showroom';
  }
  if (item.returnReason?.trim() || normalizedNotes.includes('مرتجع')) {
    return 'return';
  }
  return 'delivery';
}

export function sortTruckManifestsChronologically(
  manifests: TruckManifest[],
  direction: 'asc' | 'desc' = 'desc'
): TruckManifest[] {
  const dir = direction === 'asc' ? 1 : -1;
  return [...manifests].sort((a, b) => {
    const dateA = normalizeIsoDate(a.tripDate) || normalizeIsoDate(a.createdAt) || '';
    const dateB = normalizeIsoDate(b.tripDate) || normalizeIsoDate(b.createdAt) || '';
    if (dateA !== dateB) {
      return dateA.localeCompare(dateB) * dir;
    }
    const createdA = a.updatedAt || a.createdAt || a.id;
    const createdB = b.updatedAt || b.createdAt || b.id;
    return createdA.localeCompare(createdB) * dir;
  });
}

export function sortDeliveryReceiptsChronologically(
  receipts: DeliveryReceiptRecord[],
  direction: 'asc' | 'desc' = 'desc'
): DeliveryReceiptRecord[] {
  const dir = direction === 'asc' ? 1 : -1;
  return [...receipts].sort((a, b) => {
    const dateA = normalizeIsoDate(a.receipt_date) || normalizeIsoDate(a.created_at) || '';
    const dateB = normalizeIsoDate(b.receipt_date) || normalizeIsoDate(b.created_at) || '';
    if (dateA !== dateB) {
      return dateA.localeCompare(dateB) * dir;
    }
    const createdA = a.created_at || a.receipt_number;
    const createdB = b.created_at || b.receipt_number;
    return createdA.localeCompare(createdB) * dir;
  });
}

function matchesDateFilters(
  normalizedDate: string,
  filters: Pick<LogisticsHistoryFilters, 'selectedYear' | 'selectedMonth' | 'dateFrom' | 'dateTo'>
): boolean {
  if (filters.selectedYear !== 'all') {
    if (!normalizedDate.startsWith(filters.selectedYear)) return false;
  }
  if (filters.selectedMonth !== 'all') {
    if (!normalizedDate.startsWith(filters.selectedMonth)) return false;
  }
  const from = normalizeIsoDate(filters.dateFrom);
  if (from && (!normalizedDate || normalizedDate < from)) {
    return false;
  }
  const to = normalizeIsoDate(filters.dateTo);
  if (to && (!normalizedDate || normalizedDate > to)) {
    return false;
  }
  return true;
}

function tokenizeQuery(query: string): string[] {
  return normalizeSearchText(query)
    .split(/\s+/)
    .map((t) => t.trim())
    .filter(Boolean);
}

function matchesAllTokens(haystack: string, tokens: string[]): boolean {
  if (tokens.length === 0) return true;
  const normalized = normalizeSearchText(haystack);
  return tokens.every((token) => normalized.includes(token));
}

export function extractManifestFilterOptions(manifests: TruckManifest[]) {
  const drivers = new Set<string>();
  const trucks = new Set<string>();
  const years = new Set<string>();
  const months = new Set<string>();

  manifests.forEach((m) => {
    if (m.driverName?.trim()) drivers.add(m.driverName.trim());
    if (m.truckNumber?.trim()) trucks.add(m.truckNumber.trim());
    const d = normalizeIsoDate(m.tripDate) || normalizeIsoDate(m.createdAt);
    if (d.length >= 4) years.add(d.slice(0, 4));
    if (d.length >= 7) months.add(d.slice(0, 7));
  });

  return {
    drivers: Array.from(drivers).sort((a, b) => a.localeCompare(b, 'ar')),
    trucks: Array.from(trucks).sort((a, b) => a.localeCompare(b, 'ar')),
    years: Array.from(years).sort().reverse(),
    months: Array.from(months).sort().reverse(),
  };
}

export function extractReceiptFilterOptions(receipts: DeliveryReceiptRecord[]) {
  const branches = new Set<string>();
  const years = new Set<string>();
  const months = new Set<string>();

  receipts.forEach((r) => {
    if (r.delivery_branch?.trim()) branches.add(r.delivery_branch.trim());
    const d = normalizeIsoDate(r.receipt_date) || normalizeIsoDate(r.created_at);
    if (d.length >= 4) years.add(d.slice(0, 4));
    if (d.length >= 7) months.add(d.slice(0, 7));
  });

  return {
    branches: Array.from(branches).sort((a, b) => a.localeCompare(b, 'ar')),
    years: Array.from(years).sort().reverse(),
    months: Array.from(months).sort().reverse(),
  };
}

export function searchTruckManifests(
  manifests: TruckManifest[],
  orders: JobOrderPopulated[],
  filters: LogisticsHistoryFilters
): {
  records: EnrichedManifestRecord[];
  flatItems: FlatManifestCargoRow[];
  summary: ManifestHistorySummary;
} {
  const ordersById = new Map<string, JobOrderPopulated>();
  orders.forEach((o) => ordersById.set(o.id, o));

  const tokens = tokenizeQuery(filters.query);
  const records: EnrichedManifestRecord[] = [];
  const flatItems: FlatManifestCargoRow[] = [];

  for (const manifest of manifests) {
    const normalizedDate = normalizeIsoDate(manifest.tripDate) || normalizeIsoDate(manifest.createdAt);
    if (!matchesDateFilters(normalizedDate, filters)) continue;

    if (filters.driver !== 'all' && (manifest.driverName || '').trim() !== filters.driver) {
      continue;
    }
    if (filters.truckNumber !== 'all' && (manifest.truckNumber || '').trim() !== filters.truckNumber) {
      continue;
    }

    const tripMetaText = [
      manifest.id,
      manifest.tripDate,
      normalizedDate,
      manifest.tripDay,
      manifest.truckNumber,
      manifest.driverName,
    ].join(' ');
    const tripMatchesQuery = matchesAllTokens(tripMetaText, tokens);

    const rawItems = Array.isArray(manifest.items) ? manifest.items : [];
    let deliveryCount = 0;
    let showroomCount = 0;
    let accessoriesCount = 0;
    let returnCount = 0;
    let totalPieces = 0;

    const allItems: EnrichedManifestItem[] = rawItems.map((item) => {
      const resolvedType = resolveManifestItemType(item);
      if (resolvedType === 'delivery') deliveryCount += 1;
      else if (resolvedType === 'showroom') showroomCount += 1;
      else if (resolvedType === 'accessories') accessoriesCount += 1;
      else if (resolvedType === 'return') returnCount += 1;

      totalPieces += Math.max(0, Number(item.qty) || 0);

      const linkedOrder = item.orderId ? ordersById.get(item.orderId) : undefined;
      const itemCombinedText = [
        tripMetaText,
        item.customerName,
        item.itemName,
        item.specsDetails,
        item.notes,
        item.salesperson,
        item.returnReason,
        MANIFEST_ITEM_TYPE_LABELS[resolvedType],
        linkedOrder?.order_number,
        linkedOrder?.room_model_code,
        linkedOrder?.customer?.phone,
      ].join(' ');

      return {
        item,
        resolvedType,
        linkedOrder,
        matchesQuery: matchesAllTokens(itemCombinedText, tokens),
      };
    });

    const matchedItems = allItems.filter((entry) => {
      if (filters.manifestItemType !== 'all' && entry.resolvedType !== filters.manifestItemType) {
        return false;
      }
      if (tokens.length === 0) return true;
      return tripMatchesQuery || entry.matchesQuery;
    });

    // Exclude manifests that don't match either trip metadata or any line item
    if (tokens.length > 0 && !tripMatchesQuery && matchedItems.length === 0) {
      continue;
    }
    // If filtering by a specific item type, exclude trips that have 0 items of that type
    if (filters.manifestItemType !== 'all' && matchedItems.length === 0) {
      continue;
    }

    matchedItems.forEach((entry) => {
      flatItems.push({
        manifest,
        normalizedDate,
        item: entry.item,
        resolvedType: entry.resolvedType,
        linkedOrder: entry.linkedOrder,
      });
    });

    records.push({
      manifest,
      normalizedDate,
      yearMonth: normalizedDate.length >= 7 ? normalizedDate.slice(0, 7) : '',
      totalLineItems: rawItems.length,
      totalPieces,
      deliveryCount,
      showroomCount,
      accessoriesCount,
      returnCount,
      allItems,
      matchedItems,
      tripMatchesQuery,
    });
  }

  // Sort records
  records.sort((a, b) => {
    if (filters.sortBy === 'date_asc') {
      return a.normalizedDate.localeCompare(b.normalizedDate);
    }
    if (filters.sortBy === 'items_desc') {
      if (b.matchedItems.length !== a.matchedItems.length) {
        return b.matchedItems.length - a.matchedItems.length;
      }
      return b.normalizedDate.localeCompare(a.normalizedDate);
    }
    // Default newest-first
    if (b.normalizedDate !== a.normalizedDate) {
      return b.normalizedDate.localeCompare(a.normalizedDate);
    }
    return (b.manifest.createdAt || b.manifest.id).localeCompare(
      a.manifest.createdAt || a.manifest.id
    );
  });

  // Sort flat items to match trip sorting
  flatItems.sort((a, b) => {
    if (filters.sortBy === 'date_asc') {
      return a.normalizedDate.localeCompare(b.normalizedDate);
    }
    return b.normalizedDate.localeCompare(a.normalizedDate);
  });

  const uniqueDrivers = new Set<string>();
  const uniqueTrucks = new Set<string>();
  let summaryPieces = 0;
  let summaryDelivery = 0;
  let summaryShowroom = 0;
  let summaryAccessories = 0;
  let summaryReturn = 0;

  records.forEach((rec) => {
    if (rec.manifest.driverName?.trim()) uniqueDrivers.add(rec.manifest.driverName.trim());
    if (rec.manifest.truckNumber?.trim()) uniqueTrucks.add(rec.manifest.truckNumber.trim());
    rec.matchedItems.forEach((entry) => {
      summaryPieces += Math.max(0, Number(entry.item.qty) || 0);
      if (entry.resolvedType === 'delivery') summaryDelivery += 1;
      else if (entry.resolvedType === 'showroom') summaryShowroom += 1;
      else if (entry.resolvedType === 'accessories') summaryAccessories += 1;
      else if (entry.resolvedType === 'return') summaryReturn += 1;
    });
  });

  return {
    records,
    flatItems,
    summary: {
      totalTrips: records.length,
      totalLineItems: flatItems.length,
      totalPieces: summaryPieces,
      deliveryCount: summaryDelivery,
      showroomCount: summaryShowroom,
      accessoriesCount: summaryAccessories,
      returnCount: summaryReturn,
      uniqueDriversCount: uniqueDrivers.size,
      uniqueTrucksCount: uniqueTrucks.size,
    },
  };
}

export function searchDeliveryReceipts(
  receipts: DeliveryReceiptRecord[],
  orders: JobOrderPopulated[],
  filters: LogisticsHistoryFilters
): {
  records: EnrichedReceiptRecord[];
  summary: ReceiptHistorySummary;
} {
  const ordersById = new Map<string, JobOrderPopulated>();
  orders.forEach((o) => ordersById.set(o.id, o));

  const tokens = tokenizeQuery(filters.query);
  const records: EnrichedReceiptRecord[] = [];

  for (const receipt of receipts) {
    const normalizedDate = normalizeIsoDate(receipt.receipt_date) || normalizeIsoDate(receipt.created_at);
    if (!matchesDateFilters(normalizedDate, filters)) continue;

    if (filters.branch !== 'all' && (receipt.delivery_branch || '').trim() !== filters.branch) {
      continue;
    }

    const linkedOrders = (receipt.order_ids || [])
      .map((id) => ordersById.get(id))
      .filter((o): o is JobOrderPopulated => Boolean(o));

    const liveContractValue =
      linkedOrders.length > 0
        ? linkedOrders.reduce((sum, o) => sum + (Number(o.total_price) || 0), 0)
        : Number(receipt.total_contract_value) || 0;
    const liveDepositPaid =
      linkedOrders.length > 0
        ? linkedOrders.reduce((sum, o) => sum + (Number(o.deposit_paid) || 0), 0)
        : Number(receipt.total_deposit_paid) || 0;
    const liveRemainingBalance = Math.max(0, liveContractValue - liveDepositPaid);
    const isSettled = liveRemainingBalance <= 0;

    if (filters.receiptFinanceFilter === 'settled' && !isSettled) continue;
    if (filters.receiptFinanceFilter === 'unpaid' && isSettled) continue;

    if (tokens.length > 0) {
      const itemTexts = (receipt.items || []).map((it) =>
        [
          it.order_number,
          it.room_model_code,
          it.general_specs,
          it.paint_details,
          it.fabric_source,
          it.dimensions_cm,
        ].join(' ')
      );
      const haystack = [
        receipt.receipt_number,
        receipt.receipt_date,
        normalizedDate,
        receipt.customer_name,
        receipt.customer_phone,
        receipt.delivery_branch,
        receipt.issued_by_name,
        receipt.notes,
        ...(receipt.order_numbers || []),
        ...itemTexts,
        ...linkedOrders.map((o) => `${o.order_number} ${o.room_model_code} ${o.general_specs}`),
      ].join(' ');

      if (!matchesAllTokens(haystack, tokens)) continue;
    }

    records.push({
      receipt,
      normalizedDate,
      yearMonth: normalizedDate.length >= 7 ? normalizedDate.slice(0, 7) : '',
      linkedOrders,
      itemsCount: receipt.items?.length || receipt.order_ids?.length || 0,
      isSettled,
      liveContractValue,
      liveDepositPaid,
      liveRemainingBalance,
    });
  }

  records.sort((a, b) => {
    if (filters.sortBy === 'date_asc') {
      return a.normalizedDate.localeCompare(b.normalizedDate);
    }
    if (filters.sortBy === 'items_desc') {
      if (b.itemsCount !== a.itemsCount) return b.itemsCount - a.itemsCount;
      return b.normalizedDate.localeCompare(a.normalizedDate);
    }
    if (filters.sortBy === 'remaining_desc') {
      if (b.liveRemainingBalance !== a.liveRemainingBalance) {
        return b.liveRemainingBalance - a.liveRemainingBalance;
      }
      return b.normalizedDate.localeCompare(a.normalizedDate);
    }
    if (b.normalizedDate !== a.normalizedDate) {
      return b.normalizedDate.localeCompare(a.normalizedDate);
    }
    return (b.receipt.created_at || b.receipt.receipt_number).localeCompare(
      a.receipt.created_at || a.receipt.receipt_number
    );
  });

  const summary = records.reduce<ReceiptHistorySummary>(
    (acc, rec) => {
      acc.totalReceipts += 1;
      acc.totalLinkedOrders += rec.receipt.order_ids?.length || rec.itemsCount;
      acc.totalContractValue += rec.liveContractValue;
      acc.totalDepositPaid += rec.liveDepositPaid;
      acc.totalRemainingBalance += rec.liveRemainingBalance;
      if (rec.isSettled) acc.settledCount += 1;
      else acc.unpaidCount += 1;
      return acc;
    },
    {
      totalReceipts: 0,
      totalLinkedOrders: 0,
      totalContractValue: 0,
      totalDepositPaid: 0,
      totalRemainingBalance: 0,
      settledCount: 0,
      unpaidCount: 0,
    }
  );

  return { records, summary };
}

export function findDeliveredOrdersWithoutReceipt(
  orders: JobOrderPopulated[],
  receipts: DeliveryReceiptRecord[],
  filters: Pick<
    LogisticsHistoryFilters,
    'query' | 'selectedYear' | 'selectedMonth' | 'dateFrom' | 'dateTo'
  >
): JobOrderPopulated[] {
  const receiptIds = new Set(receipts.map((r) => r.id));
  const coveredOrderIds = new Set<string>();
  receipts.forEach((r) => {
    (r.order_ids || []).forEach((id) => coveredOrderIds.add(id));
  });

  const tokens = tokenizeQuery(filters.query);

  return orders
    .filter((o) => o.status === 'تسليم')
    .filter((o) => {
      if (coveredOrderIds.has(o.id)) return false;
      if (o.delivery_receipt_id && receiptIds.has(o.delivery_receipt_id)) return false;
      return true;
    })
    .filter((o) => {
      const effectiveDate =
        normalizeIsoDate(o.delivered_at) ||
        normalizeIsoDate(o.delivery_date) ||
        normalizeIsoDate(o.contract_date);
      if (!matchesDateFilters(effectiveDate, filters)) return false;

      if (tokens.length > 0) {
        const haystack = [
          o.order_number,
          o.room_model_code,
          o.general_specs,
          o.customer?.name,
          o.customer?.phone,
          o.delivery_receipt_number,
          effectiveDate,
        ].join(' ');
        if (!matchesAllTokens(haystack, tokens)) return false;
      }
      return true;
    })
    .sort((a, b) => {
      const dA = normalizeIsoDate(a.delivered_at || a.delivery_date || '');
      const dB = normalizeIsoDate(b.delivered_at || b.delivery_date || '');
      return dB.localeCompare(dA);
    });
}

function escapeCsvCell(val: string | number | undefined | null): string {
  const s = String(val ?? '');
  return `"${s.replace(/"/g, '""')}"`;
}

export function buildManifestsHistoryCsv(flatRows: FlatManifestCargoRow[]): string {
  const headers = [
    'تاريخ الرحلة',
    'اليوم',
    'رقم السيارة',
    'اسم السائق',
    'تصنيف البند',
    'اسم العميل / الوجهة',
    'الكمية',
    'اسم القطعة / الموديل',
    'المواصفات والتفاصيل',
    'الملاحظات',
    'المبيعات / البائع',
    'رقم أمر الشغل المرتبط',
    'سبب الإرجاع / الصيانة',
  ];

  const rows = flatRows.map((row) =>
    [
      row.normalizedDate || row.manifest.tripDate,
      row.manifest.tripDay || '',
      row.manifest.truckNumber || '',
      row.manifest.driverName || '',
      MANIFEST_ITEM_TYPE_LABELS[row.resolvedType],
      row.item.customerName || '',
      row.item.qty ?? 1,
      row.item.itemName || '',
      row.item.specsDetails || '',
      row.item.notes || '',
      row.item.salesperson || '',
      row.linkedOrder?.order_number || row.item.orderId || '',
      row.item.returnReason || '',
    ]
      .map(escapeCsvCell)
      .join(',')
  );

  return '\uFEFF' + [headers.map(escapeCsvCell).join(','), ...rows].join('\n');
}

export function buildReceiptsHistoryCsv(
  records: EnrichedReceiptRecord[],
  canReadFinance: boolean
): string {
  const baseHeaders = [
    'رقم الإقرار',
    'تاريخ الإقرار',
    'اسم العميل',
    'هاتف العميل',
    'الفرع',
    'أرقام أوامر الشغل',
    'عدد البنود',
    'حالة السداد',
    'المُصدر',
    'ملاحظات',
  ];

  const headers = canReadFinance
    ? [...baseHeaders, 'إجمالي التعاقد', 'المدفوع', 'المتبقي']
    : baseHeaders;

  const rows = records.map((rec) => {
    const r = rec.receipt;
    const baseCols: Array<string | number> = [
      r.receipt_number,
      rec.normalizedDate || r.receipt_date,
      r.customer_name || '',
      r.customer_phone || '',
      r.delivery_branch || '',
      (r.order_numbers || []).join(' | '),
      rec.itemsCount,
      rec.isSettled ? 'خالص السداد' : 'متبقي للتحصيل',
      r.issued_by_name || '',
      r.notes || '',
    ];

    const allCols = canReadFinance
      ? [
          ...baseCols,
          rec.liveContractValue,
          rec.liveDepositPaid,
          rec.liveRemainingBalance,
        ]
      : baseCols;

    return allCols.map(escapeCsvCell).join(',');
  });

  return '\uFEFF' + [headers.map(escapeCsvCell).join(','), ...rows].join('\n');
}
