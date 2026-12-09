import { JobOrderPopulated } from '../types';
import { formatMonthYearArabic, normalizeIsoDate, PLANNING_YEARS } from './smartSearchEngine';

export type ScheduleDateAxis = 'delivery' | 'contract' | 'both';

export interface YearMonthIndex {
  availableYears: string[];
  yearCounts: Record<string, number>;
  monthCounts: Record<string, number>;
  unscheduledCount: number;
}

export interface MonthOrderGroup {
  monthKey: string;
  year: string;
  monthNumber: string;
  label: string;
  orders: JobOrderPopulated[];
  count: number;
  inProgressCount: number;
  readyCount: number;
  draftCount: number;
  overdueCount: number;
  totalValue: number;
  totalDeposit: number;
  remainingBalance: number;
}

export function getOrderAxisDate(
  order: Pick<JobOrderPopulated, 'delivery_date' | 'contract_date'>,
  axis: 'delivery' | 'contract'
): string {
  return normalizeIsoDate(axis === 'delivery' ? order.delivery_date : order.contract_date);
}

export function getOrderAxisMonthKey(
  order: Pick<JobOrderPopulated, 'delivery_date' | 'contract_date'>,
  axis: 'delivery' | 'contract'
): string {
  const iso = getOrderAxisDate(order, axis);
  return iso.length >= 7 ? iso.substring(0, 7) : 'unscheduled';
}

export function matchesYearAndMonthFilter(
  order: Pick<JobOrderPopulated, 'delivery_date' | 'contract_date'>,
  selectedYear: string,
  selectedMonth: string,
  axis: ScheduleDateAxis
): boolean {
  const deliveryIso = normalizeIsoDate(order.delivery_date);
  const contractIso = normalizeIsoDate(order.contract_date);

  if (selectedMonth && selectedMonth !== 'all') {
    const monthKey = selectedMonth.trim();
    if (monthKey === 'unscheduled') {
      if (axis === 'delivery') return !deliveryIso;
      if (axis === 'contract') return !contractIso;
      return !deliveryIso && !contractIso;
    }
    if (axis === 'delivery') return deliveryIso.startsWith(monthKey);
    if (axis === 'contract') return contractIso.startsWith(monthKey);
    return deliveryIso.startsWith(monthKey) || contractIso.startsWith(monthKey);
  }

  if (selectedYear && selectedYear !== 'all') {
    const yearPrefix = `${selectedYear.trim()}-`;
    if (axis === 'delivery') return deliveryIso.startsWith(yearPrefix);
    if (axis === 'contract') return contractIso.startsWith(yearPrefix);
    return deliveryIso.startsWith(yearPrefix) || contractIso.startsWith(yearPrefix);
  }

  return true;
}

export function computeYearMonthIndex(
  orders: Array<Pick<JobOrderPopulated, 'delivery_date' | 'contract_date'>>,
  axis: ScheduleDateAxis
): YearMonthIndex {
  const yearCounts: Record<string, number> = {};
  const monthCounts: Record<string, number> = {};
  const yearSet = new Set<string>(PLANNING_YEARS.map(String));
  let unscheduledCount = 0;

  for (const ord of orders) {
    const deliveryIso = normalizeIsoDate(ord.delivery_date);
    const contractIso = normalizeIsoDate(ord.contract_date);

    const yearsForOrder = new Set<string>();
    const monthsForOrder = new Set<string>();

    if (axis === 'delivery' || axis === 'both') {
      if (deliveryIso.length >= 7) {
        yearsForOrder.add(deliveryIso.substring(0, 4));
        monthsForOrder.add(deliveryIso.substring(0, 7));
      }
    }
    if (axis === 'contract' || axis === 'both') {
      if (contractIso.length >= 7) {
        yearsForOrder.add(contractIso.substring(0, 4));
        monthsForOrder.add(contractIso.substring(0, 7));
      }
    }

    if (monthsForOrder.size === 0) {
      unscheduledCount += 1;
    }

    yearsForOrder.forEach((y) => {
      yearSet.add(y);
      yearCounts[y] = (yearCounts[y] || 0) + 1;
    });

    monthsForOrder.forEach((mk) => {
      monthCounts[mk] = (monthCounts[mk] || 0) + 1;
    });
  }

  const availableYears = Array.from(yearSet).sort((a, b) => a.localeCompare(b));
  return { availableYears, yearCounts, monthCounts, unscheduledCount };
}

function getTodayIsoFallback(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function groupOrdersByMonthYear(
  orders: JobOrderPopulated[],
  primaryAxis: 'delivery' | 'contract' = 'delivery',
  sortDir: 'asc' | 'desc' = 'asc',
  referenceDateIso: string = getTodayIsoFallback()
): MonthOrderGroup[] {
  const buckets = new Map<string, JobOrderPopulated[]>();

  for (const ord of orders) {
    const key = getOrderAxisMonthKey(ord, primaryAxis);
    const existing = buckets.get(key);
    if (existing) {
      existing.push(ord);
    } else {
      buckets.set(key, [ord]);
    }
  }

  const sortedKeys = Array.from(buckets.keys()).sort((a, b) => {
    if (a === 'unscheduled' && b === 'unscheduled') return 0;
    if (a === 'unscheduled') return 1;
    if (b === 'unscheduled') return -1;
    return sortDir === 'asc' ? a.localeCompare(b) : b.localeCompare(a);
  });

  return sortedKeys.map((monthKey) => {
    const groupOrders = buckets.get(monthKey) || [];
    const [year = '', monthNumber = ''] = monthKey === 'unscheduled' ? ['', ''] : monthKey.split('-');
    const label = monthKey === 'unscheduled' ? 'أوامر بدون تاريخ محدد' : formatMonthYearArabic(monthKey);

    let inProgressCount = 0;
    let readyCount = 0;
    let draftCount = 0;
    let overdueCount = 0;
    let totalValue = 0;
    let totalDeposit = 0;

    for (const ord of groupOrders) {
      if (ord.status === 'قيد التشغيل') inProgressCount += 1;
      else if (ord.status === 'تم التنفيذ') readyCount += 1;
      else if (ord.status === 'Draft') draftCount += 1;

      const dIso = normalizeIsoDate(ord.delivery_date);
      if (!ord.is_archived && ord.status !== 'تسليم' && dIso && dIso < referenceDateIso) {
        overdueCount += 1;
      }

      const price = Number(ord.total_price) || 0;
      const paid = Number(ord.deposit_paid) || 0;
      totalValue += price;
      totalDeposit += paid;
    }

    return {
      monthKey,
      year,
      monthNumber,
      label,
      orders: groupOrders,
      count: groupOrders.length,
      inProgressCount,
      readyCount,
      draftCount,
      overdueCount,
      totalValue,
      totalDeposit,
      remainingBalance: Math.max(0, totalValue - totalDeposit),
    };
  });
}

export function getQuickDatesForScope(
  orders: Array<Pick<JobOrderPopulated, 'delivery_date' | 'contract_date'>>,
  axis: 'delivery' | 'contract' = 'delivery',
  limit: number = 8
): Array<{ date: string; count: number }> {
  const counts = new Map<string, number>();
  for (const ord of orders) {
    const iso = getOrderAxisDate(ord, axis);
    if (iso) {
      counts.set(iso, (counts.get(iso) || 0) + 1);
    }
  }
  return Array.from(counts.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(0, limit)
    .map(([date, count]) => ({ date, count }));
}
