import React, { useMemo, useState } from 'react';
import {
  Calendar,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  FileCheck,
  FileSpreadsheet,
  Filter,
  History,
  List,
  Layers,
  MapPin,
  Package,
  Printer,
  RotateCcw,
  Search,
  Truck,
  User,
  AlertCircle,
} from 'lucide-react';
import {
  DeliveryReceiptRecord,
  JobOrderPopulated,
  TruckManifest,
} from '../types';
import { useAuth } from '../contexts/AuthContext';
import { useFeedback } from '../contexts/FeedbackContext';
import { printElementById } from '../utils/printHelper';
import {
  PLANNING_YEARS,
  formatMonthYearArabic,
  getYearMonthsList,
} from '../utils/smartSearchEngine';
import {
  DEFAULT_LOGISTICS_FILTERS,
  LogisticsHistoryFilters,
  LogisticsHistoryScope,
  LogisticsSortBy,
  MANIFEST_ITEM_TYPE_LABELS,
  ManifestDisplayMode,
  ManifestItemType,
  ReceiptFinanceFilter,
  buildManifestsHistoryCsv,
  buildReceiptsHistoryCsv,
  extractManifestFilterOptions,
  extractReceiptFilterOptions,
  findDeliveredOrdersWithoutReceipt,
  searchDeliveryReceipts,
  searchTruckManifests,
} from '../utils/logisticsHistoryEngine';

interface LogisticsHistoryHubProps {
  orders: JobOrderPopulated[];
  manifests: TruckManifest[];
  receipts: DeliveryReceiptRecord[];
  onSelectOrder: (order: JobOrderPopulated) => void;
  onOpenManifest: (manifestId: string) => void;
  onOpenReceipt: (receiptId: string) => void;
  onCreateReceiptForOrder: (order: JobOrderPopulated) => void;
}

const ITEM_TYPE_TEXT_TONE: Record<ManifestItemType, string> = {
  delivery: 'text-emerald-700 dark:text-emerald-400',
  showroom: 'text-sky-700 dark:text-sky-400',
  accessories: 'text-amber-700 dark:text-amber-400',
  return: 'text-rose-700 dark:text-rose-400',
};

function triggerCsvDownload(filename: string, csvContent: string) {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export const LogisticsHistoryHub: React.FC<LogisticsHistoryHubProps> = ({
  orders,
  manifests,
  receipts,
  onSelectOrder,
  onOpenManifest,
  onOpenReceipt,
  onCreateReceiptForOrder,
}) => {
  const { hasPerm } = useAuth();
  const { showToast } = useFeedback();

  const canReadFinance = hasPerm('finance:read');
  const canManageManifest = hasPerm('manifest:manage');
  const canManageDelivery = hasPerm('delivery:manage');

  const [scope, setScope] = useState<LogisticsHistoryScope>('all');
  const [manifestDisplayMode, setManifestDisplayMode] = useState<ManifestDisplayMode>('trips');
  const [filters, setFilters] = useState<LogisticsHistoryFilters>(DEFAULT_LOGISTICS_FILTERS);
  const [expandedManifestIds, setExpandedManifestIds] = useState<Record<string, boolean>>({});
  const [expandedReceiptIds, setExpandedReceiptIds] = useState<Record<string, boolean>>({});
  const [showUnlinkedDelivered, setShowUnlinkedDelivered] = useState<boolean>(false);

  const ordersById = useMemo(() => {
    const map = new Map<string, JobOrderPopulated>();
    orders.forEach((o) => map.set(o.id, o));
    return map;
  }, [orders]);

  const manifestFilterOptions = useMemo(
    () => extractManifestFilterOptions(manifests),
    [manifests]
  );

  const receiptFilterOptions = useMemo(
    () => extractReceiptFilterOptions(receipts),
    [receipts]
  );

  const availableYears = useMemo(() => {
    const set = new Set<string>(PLANNING_YEARS.map(String));
    manifestFilterOptions.years.forEach((y) => set.add(y));
    receiptFilterOptions.years.forEach((y) => set.add(y));
    return Array.from(set).sort().reverse();
  }, [manifestFilterOptions.years, receiptFilterOptions.years]);

  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    PLANNING_YEARS.forEach((y) => {
      getYearMonthsList(y).forEach((m) => set.add(m));
    });
    manifestFilterOptions.months.forEach((m) => set.add(m));
    receiptFilterOptions.months.forEach((m) => set.add(m));
    const list = Array.from(set).sort().reverse();
    if (filters.selectedYear !== 'all') {
      return list.filter((m) => m.startsWith(filters.selectedYear));
    }
    return list;
  }, [filters.selectedYear, manifestFilterOptions.months, receiptFilterOptions.months]);

  const manifestSearchResult = useMemo(
    () => searchTruckManifests(manifests, orders, filters),
    [manifests, orders, filters]
  );

  const receiptSearchResult = useMemo(
    () => searchDeliveryReceipts(receipts, orders, filters),
    [receipts, orders, filters]
  );

  const unlinkedDeliveredOrders = useMemo(
    () => findDeliveredOrdersWithoutReceipt(orders, receipts, filters),
    [orders, receipts, filters]
  );

  const hasActiveFilters = useMemo(() => {
    return (
      filters.query.trim() !== '' ||
      filters.selectedYear !== 'all' ||
      filters.selectedMonth !== 'all' ||
      filters.dateFrom !== '' ||
      filters.dateTo !== '' ||
      filters.driver !== 'all' ||
      filters.truckNumber !== 'all' ||
      filters.manifestItemType !== 'all' ||
      filters.branch !== 'all' ||
      filters.receiptFinanceFilter !== 'all' ||
      filters.sortBy !== 'date_desc'
    );
  }, [filters]);

  const resetFilters = () => {
    setFilters(DEFAULT_LOGISTICS_FILTERS);
  };

  const toggleManifestExpanded = (id: string) => {
    setExpandedManifestIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const toggleReceiptExpanded = (id: string) => {
    setExpandedReceiptIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleExportManifestsCsv = () => {
    if (manifestSearchResult.flatItems.length === 0) {
      showToast('لا توجد بنود حمولات مطابقة للتصدير.', 'error');
      return;
    }
    const csv = buildManifestsHistoryCsv(manifestSearchResult.flatItems);
    triggerCsvDownload(`سجل-حمولات-العربيات-${new Date().toISOString().slice(0, 10)}.csv`, csv);
    showToast('تم تصدير سجل الحمولات إلى ملف CSV بنجاح.', 'success');
  };

  const handleExportReceiptsCsv = () => {
    if (receiptSearchResult.records.length === 0) {
      showToast('لا توجد إقرارات تسليم مطابقة للتصدير.', 'error');
      return;
    }
    const csv = buildReceiptsHistoryCsv(receiptSearchResult.records, canReadFinance);
    triggerCsvDownload(`سجل-إقرارات-التسليم-${new Date().toISOString().slice(0, 10)}.csv`, csv);
    showToast('تم تصدير سجل إقرارات التسليم إلى ملف CSV بنجاح.', 'success');
  };

  const handlePrintReport = () => {
    printElementById('logistics-history-print-report', 'portrait');
  };

  const showManifestsSection = scope === 'all' || scope === 'manifests';
  const showReceiptsSection = scope === 'all' || scope === 'receipts';

  return (
    <div className="space-y-5">
      {/* Top Header & Scope Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-lg bg-[#16253B] text-[#C6A355] flex items-center justify-center shrink-0">
              <History className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-black text-slate-900 dark:text-slate-100">
                سجل وبحث الحمولات وإقرارات التسليم الشامل
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                أرشيف موحّد لكل رحلات شحن العربيات وكل إقرارات استلام العملاء المسجلة منذ بداية تشغيل النظام مع بحث متعدد المحاور.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleExportManifestsCsv}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
              <span>تصدير الحمولات CSV</span>
            </button>

            <button
              type="button"
              onClick={handleExportReceiptsCsv}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-sky-600" />
              <span>تصدير الإقرارات CSV</span>
            </button>

            <button
              type="button"
              onClick={handlePrintReport}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-black bg-[#16253B] text-white hover:bg-[#1E3352] transition-colors cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5 text-[#C6A355]" />
              <span>طباعة السجل A4</span>
            </button>
          </div>
        </div>

        {/* Scope Segmented Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
          <div className="inline-flex flex-wrap items-center gap-1.5 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/80">
            <button
              type="button"
              onClick={() => setScope('all')}
              className={`px-3 py-1.5 rounded-md text-xs font-bold transition-colors cursor-pointer font-mono tabular-nums ${
                scope === 'all'
                  ? 'bg-white dark:bg-slate-900 text-[#16253B] dark:text-white shadow-2xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <span className="font-sans">السجل الموحد</span> ({manifestSearchResult.summary.totalTrips + receiptSearchResult.summary.totalReceipts})
            </button>
            <button
              type="button"
              onClick={() => setScope('manifests')}
              className={`px-3 py-1.5 rounded-md text-xs font-bold transition-colors cursor-pointer font-mono tabular-nums ${
                scope === 'manifests'
                  ? 'bg-white dark:bg-slate-900 text-[#16253B] dark:text-white shadow-2xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <span className="font-sans">حمولات العربيات</span> ({manifestSearchResult.summary.totalTrips})
            </button>
            <button
              type="button"
              onClick={() => setScope('receipts')}
              className={`px-3 py-1.5 rounded-md text-xs font-bold transition-colors cursor-pointer font-mono tabular-nums ${
                scope === 'receipts'
                  ? 'bg-white dark:bg-slate-900 text-[#16253B] dark:text-white shadow-2xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <span className="font-sans">إقرارات التسليم</span> ({receiptSearchResult.summary.totalReceipts})
            </button>
          </div>

          {unlinkedDeliveredOrders.length > 0 && (
            <button
              type="button"
              onClick={() => setShowUnlinkedDelivered((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-950/50 transition-colors cursor-pointer font-mono tabular-nums"
            >
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span className="font-sans">
                {showUnlinkedDelivered ? 'إخفاء' : 'عرض'} أوامر مُسلمة بدون إقرار ({unlinkedDeliveredOrders.length})
              </span>
            </button>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
            <Truck className="w-3.5 h-3.5 text-[#4B83B8]" />
            <span>رحلات الشحن (الحمولات)</span>
          </div>
          <div className="mt-1.5 text-2xl font-black text-slate-900 dark:text-slate-100 font-mono tabular-nums">
            {manifestSearchResult.summary.totalTrips}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {manifestSearchResult.summary.uniqueDriversCount} سائق · {manifestSearchResult.summary.uniqueTrucksCount} سيارة
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
            <Package className="w-3.5 h-3.5 text-emerald-600" />
            <span>القطع المنقولة في الحمولات</span>
          </div>
          <div className="mt-1.5 text-2xl font-black text-slate-900 dark:text-slate-100 font-mono tabular-nums">
            {manifestSearchResult.summary.totalPieces}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {manifestSearchResult.summary.deliveryCount} عملاء · {manifestSearchResult.summary.showroomCount} معرض · {manifestSearchResult.summary.returnCount} مرتجع
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
            <FileCheck className="w-3.5 h-3.5 text-[#C6A355]" />
            <span>إقرارات التسليم الصادرة</span>
          </div>
          <div className="mt-1.5 text-2xl font-black text-slate-900 dark:text-slate-100 font-mono tabular-nums">
            {receiptSearchResult.summary.totalReceipts}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {receiptSearchResult.summary.totalLinkedOrders} أمر شغل مربوط بالإقرارات
          </div>
        </div>

        {canReadFinance ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
              موقف سداد الإقرارات
            </div>
            <div className="mt-1.5 text-xl font-black text-slate-900 dark:text-slate-100 font-mono tabular-nums">
              {receiptSearchResult.summary.totalContractValue.toLocaleString('ar-EG')} ج.م
            </div>
            <div className="mt-1 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {receiptSearchResult.summary.settledCount} خالص · متبقي {receiptSearchResult.summary.totalRemainingBalance.toLocaleString('ar-EG')} ج.م
            </div>
          </div>
        ) : (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
              حالة التسليمات بدون إقرار
            </div>
            <div className="mt-1.5 text-2xl font-black text-slate-900 dark:text-slate-100 font-mono tabular-nums">
              {unlinkedDeliveredOrders.length}
            </div>
            <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              أوامر مُسلمة بانتظار إصدار إقرار
            </div>
          </div>
        )}
      </div>

      {/* Multi-Axis Search & Filter Toolbar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
        <div className="flex flex-col lg:flex-row gap-3">
          <div className="relative flex-1">
            <input
              type="text"
              value={filters.query}
              onChange={(e) => setFilters((prev) => ({ ...prev, query: e.target.value }))}
              placeholder="ابحث بأي كلمة: اسم العميل، الهاتف، السائق، رقم العربية، الصنف، المواصفات، رقم الإقرار DR-...، رقم الأمر JO-...، الفرع..."
              className="w-full pl-9 pr-3.5 py-2.5 text-xs font-bold rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#4B83B8]"
            />
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={filters.selectedYear}
              onChange={(e) =>
                setFilters((prev) => ({
                  ...prev,
                  selectedYear: e.target.value,
                  selectedMonth:
                    e.target.value !== 'all' && !prev.selectedMonth.startsWith(e.target.value)
                      ? 'all'
                      : prev.selectedMonth,
                }))
              }
              aria-label="تصفية حسب السنة"
              className="text-xs font-bold bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-2 text-slate-800 dark:text-slate-200 cursor-pointer"
            >
              <option value="all">كل السنوات</option>
              {availableYears.map((y) => (
                <option key={y} value={y}>
                  سنة {y}
                </option>
              ))}
            </select>

            <select
              value={filters.selectedMonth}
              onChange={(e) => setFilters((prev) => ({ ...prev, selectedMonth: e.target.value }))}
              aria-label="تصفية حسب الشهر"
              className="text-xs font-bold bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-2 text-slate-800 dark:text-slate-200 cursor-pointer"
            >
              <option value="all">كل الشهور</option>
              {availableMonths.map((ym) => (
                <option key={ym} value={ym}>
                  {formatMonthYearArabic(ym)} ({ym})
                </option>
              ))}
            </select>

            <select
              value={filters.sortBy}
              onChange={(e) =>
                setFilters((prev) => ({ ...prev, sortBy: e.target.value as LogisticsSortBy }))
              }
              aria-label="الترتيب"
              className="text-xs font-bold bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-2 text-slate-800 dark:text-slate-200 cursor-pointer"
            >
              <option value="date_desc">الأحدث أولاً</option>
              <option value="date_asc">الأقدم أولاً</option>
              <option value="items_desc">الأكثر بنوداً</option>
              {canReadFinance && <option value="remaining_desc">الأعلى متبقي تحصيل</option>}
            </select>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg text-xs font-bold text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 hover:bg-rose-100 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>تصفير</span>
              </button>
            )}
          </div>
        </div>

        {/* Detailed Sub-Filters Row */}
        <div className="flex flex-wrap items-center gap-2.5 pt-2.5 border-t border-slate-200/80 dark:border-slate-800 text-xs">
          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-500 dark:text-slate-400">
            <Filter className="w-3.5 h-3.5" />
            <span>فلاتر متقدمة:</span>
          </span>

          <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-600 dark:text-slate-300">
            <span>من:</span>
            <input
              type="date"
              value={filters.dateFrom}
              onChange={(e) => setFilters((prev) => ({ ...prev, dateFrom: e.target.value }))}
              className="text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-2 py-1 text-slate-800 dark:text-slate-200"
            />
          </label>

          <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-600 dark:text-slate-300">
            <span>إلى:</span>
            <input
              type="date"
              value={filters.dateTo}
              onChange={(e) => setFilters((prev) => ({ ...prev, dateTo: e.target.value }))}
              className="text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-2 py-1 text-slate-800 dark:text-slate-200"
            />
          </label>

          {showManifestsSection && (
            <>
              <select
                value={filters.driver}
                onChange={(e) => setFilters((prev) => ({ ...prev, driver: e.target.value }))}
                aria-label="تصفية حسب السائق"
                className="text-xs font-bold bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-800 dark:text-slate-200 cursor-pointer"
              >
                <option value="all">كل السائقين</option>
                {manifestFilterOptions.drivers.map((d) => (
                  <option key={d} value={d}>
                    السائق: {d}
                  </option>
                ))}
              </select>

              <select
                value={filters.truckNumber}
                onChange={(e) => setFilters((prev) => ({ ...prev, truckNumber: e.target.value }))}
                aria-label="تصفية حسب رقم السيارة"
                className="text-xs font-bold bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-800 dark:text-slate-200 cursor-pointer"
              >
                <option value="all">كل العربيات</option>
                {manifestFilterOptions.trucks.map((t) => (
                  <option key={t} value={t}>
                    عربية: {t}
                  </option>
                ))}
              </select>

              <select
                value={filters.manifestItemType}
                onChange={(e) =>
                  setFilters((prev) => ({
                    ...prev,
                    manifestItemType: e.target.value as 'all' | ManifestItemType,
                  }))
                }
                aria-label="تصفية حسب تصنيف البند"
                className="text-xs font-bold bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-800 dark:text-slate-200 cursor-pointer"
              >
                <option value="all">كل بنود الحمولة</option>
                <option value="delivery">تسليم عميل</option>
                <option value="showroom">للمعرض</option>
                <option value="accessories">نواقص وتكميلي</option>
                <option value="return">مرتجع / صيانة</option>
              </select>
            </>
          )}

          {showReceiptsSection && (
            <>
              <select
                value={filters.branch}
                onChange={(e) => setFilters((prev) => ({ ...prev, branch: e.target.value }))}
                aria-label="تصفية حسب الفرع"
                className="text-xs font-bold bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-800 dark:text-slate-200 cursor-pointer"
              >
                <option value="all">كل الفروع</option>
                {receiptFilterOptions.branches.map((b) => (
                  <option key={b} value={b}>
                    فرع: {b}
                  </option>
                ))}
              </select>

              {canReadFinance && (
                <select
                  value={filters.receiptFinanceFilter}
                  onChange={(e) =>
                    setFilters((prev) => ({
                      ...prev,
                      receiptFinanceFilter: e.target.value as ReceiptFinanceFilter,
                    }))
                  }
                  aria-label="تصفية حسب حالة السداد"
                  className="text-xs font-bold bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-800 dark:text-slate-200 cursor-pointer"
                >
                  <option value="all">كل حالات السداد</option>
                  <option value="settled">خالص السداد</option>
                  <option value="unpaid">متبقي للتحصيل</option>
                </select>
              )}
            </>
          )}
        </div>
      </div>

      {/* Optional Reconciliation Drawer: Delivered Orders Without Saved Receipt */}
      {showUnlinkedDelivered && unlinkedDeliveredOrders.length > 0 && (
        <section className="bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-800 rounded-xl overflow-hidden">
          <div className="px-4 py-3 bg-amber-50/70 dark:bg-amber-950/30 border-b border-amber-200 dark:border-amber-800 flex items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-black text-slate-900 dark:text-slate-100">
                أوامر بحالة «تسليم» ولم يصدر لها إقرار استلام محفوظ حتى الآن ({unlinkedDeliveredOrders.length})
              </h3>
              <p className="text-[11px] text-slate-600 dark:text-slate-400">
                أوامر تم تسليمها قبل تفعيل التوثيق الرقمي أو بدون ربط إقرار — يمكنك إصدار إقرار رسمي لها بضغطة واحدة.
              </p>
            </div>
          </div>

          <div className="divide-y divide-slate-200 dark:divide-slate-800 max-h-80 overflow-y-auto">
            {unlinkedDeliveredOrders.map((ord) => (
              <div
                key={ord.id}
                className="px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs hover:bg-slate-50 dark:hover:bg-slate-800/40"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-black text-[#16253B] dark:text-sky-300 tabular-nums">
                      {ord.order_number}
                    </span>
                    <span className="text-slate-300">·</span>
                    <span className="font-bold text-slate-900 dark:text-slate-100">
                      {ord.customer?.name || 'عميل'}
                    </span>
                    <span className="text-slate-300">·</span>
                    <span className="font-mono text-slate-500 tabular-nums">
                      {ord.delivered_at || ord.delivery_date || '—'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {ord.room_model_code} — {ord.general_specs}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onSelectOrder(ord)}
                    className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    كارت الأمر
                  </button>
                  {canManageDelivery && (
                    <button
                      type="button"
                      onClick={() => onCreateReceiptForOrder(ord)}
                      className="px-2.5 py-1.5 rounded-lg text-[11px] font-black bg-[#16253B] text-white hover:bg-[#1E3352] cursor-pointer"
                    >
                      إصدار إقرار استلام
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* SECTION 1: TRUCK MANIFESTS HISTORY */}
      {showManifestsSection && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Truck className="w-4 h-4 text-[#4B83B8]" />
              <div>
                <h3 className="text-sm font-black text-slate-900 dark:text-slate-100">
                  سجل حمولات العربيات (شيتات الشحن)
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                  {manifestSearchResult.summary.totalTrips} رحلة · {manifestSearchResult.summary.totalLineItems} بند · {manifestSearchResult.summary.totalPieces} قطعة
                </p>
              </div>
            </div>

            <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 self-start sm:self-auto">
              <button
                type="button"
                onClick={() => setManifestDisplayMode('trips')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-bold cursor-pointer transition-colors ${
                  manifestDisplayMode === 'trips'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Layers className="w-3 h-3" />
                <span>حسب الرحلات</span>
              </button>
              <button
                type="button"
                onClick={() => setManifestDisplayMode('items')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-bold cursor-pointer transition-colors ${
                  manifestDisplayMode === 'items'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <List className="w-3 h-3" />
                <span>جدول القطع ({manifestSearchResult.flatItems.length})</span>
              </button>
            </div>
          </div>

          {manifestSearchResult.records.length === 0 ? (
            <div className="py-12 px-4 text-center space-y-2">
              <Truck className="w-10 h-10 text-slate-300 dark:text-slate-700 mx-auto" />
              <p className="text-sm font-bold text-slate-700 dark:text-slate-300">
                لا توجد حمولات سيارات مطابقة لمعايير البحث الحالية
              </p>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="text-xs font-bold text-[#4B83B8] hover:underline cursor-pointer"
                >
                  عرض كل الحمولات المسجلة
                </button>
              )}
            </div>
          ) : manifestDisplayMode === 'trips' ? (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {manifestSearchResult.records.map((rec) => {
                const m = rec.manifest;
                const isExpanded = Boolean(expandedManifestIds[m.id] || filters.query.trim() !== '');
                return (
                  <div key={m.id} className="p-4 space-y-3 hover:bg-slate-50/60 dark:hover:bg-slate-800/30 transition-colors">
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-mono font-black text-slate-900 dark:text-slate-100 tabular-nums inline-flex items-center gap-1">
                            <Calendar className="w-3.5 h-3.5 text-[#4B83B8]" />
                            {rec.normalizedDate || m.tripDate}
                          </span>
                          <span className="text-slate-300 dark:text-slate-700">·</span>
                          <span className="font-bold text-slate-700 dark:text-slate-300">
                            {m.tripDay || '—'}
                          </span>
                          <span className="text-slate-300 dark:text-slate-700">·</span>
                          <span className="font-mono font-bold text-slate-800 dark:text-slate-200 tabular-nums">
                            عربية {m.truckNumber || '—'}
                          </span>
                          <span className="text-slate-300 dark:text-slate-700">·</span>
                          <span className="font-bold text-slate-700 dark:text-slate-300 inline-flex items-center gap-1">
                            <User className="w-3 h-3 text-slate-400" />
                            {m.driverName || 'سائق غير مسجل'}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                          <span>{rec.matchedItems.length} بند معروض</span>
                          <span>·</span>
                          <span>{rec.totalPieces} قطعة إجمالاً</span>
                          {rec.deliveryCount > 0 && (
                            <>
                              <span>·</span>
                              <span className="text-emerald-700 dark:text-emerald-400 font-sans font-bold">
                                {rec.deliveryCount} تسليم عميل
                              </span>
                            </>
                          )}
                          {rec.showroomCount > 0 && (
                            <>
                              <span>·</span>
                              <span className="text-sky-700 dark:text-sky-400 font-sans font-bold">
                                {rec.showroomCount} للمعرض
                              </span>
                            </>
                          )}
                          {rec.accessoriesCount > 0 && (
                            <>
                              <span>·</span>
                              <span className="text-amber-700 dark:text-amber-400 font-sans font-bold">
                                {rec.accessoriesCount} نواقص
                              </span>
                            </>
                          )}
                          {rec.returnCount > 0 && (
                            <>
                              <span>·</span>
                              <span className="text-rose-700 dark:text-rose-400 font-sans font-bold">
                                {rec.returnCount} مرتجع
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => toggleManifestExpanded(m.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                          <span>{isExpanded ? 'إخفاء البنود' : `عرض البنود (${rec.matchedItems.length})`}</span>
                        </button>

                        {canManageManifest && (
                          <button
                            type="button"
                            onClick={() => onOpenManifest(m.id)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-black bg-[#16253B] text-white hover:bg-[#1E3352] cursor-pointer"
                          >
                            <ExternalLink className="w-3.5 h-3.5 text-[#C6A355]" />
                            <span>فتح بشيت الحمولة</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
                        <table className="w-full text-right text-xs border-collapse">
                          <thead className="bg-slate-50 dark:bg-slate-800/70 text-[11px] text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                            <tr>
                              <th className="py-2 px-3 font-bold">#</th>
                              <th className="py-2 px-3 font-bold">التصنيف</th>
                              <th className="py-2 px-3 font-bold">العميل / الوجهة</th>
                              <th className="py-2 px-3 font-bold">الكمية</th>
                              <th className="py-2 px-3 font-bold">القطعة / الموديل</th>
                              <th className="py-2 px-3 font-bold">المواصفات والملاحظات</th>
                              <th className="py-2 px-3 font-bold">البائع</th>
                              <th className="py-2 px-3 font-bold">أمر الشغل</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                            {rec.matchedItems.map((entry, idx) => {
                              const it = entry.item;
                              return (
                                <tr key={it.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                                  <td className="py-2 px-3 font-mono tabular-nums text-slate-400">
                                    {idx + 1}
                                  </td>
                                  <td className={`py-2 px-3 font-bold whitespace-nowrap ${ITEM_TYPE_TEXT_TONE[entry.resolvedType]}`}>
                                    {MANIFEST_ITEM_TYPE_LABELS[entry.resolvedType]}
                                  </td>
                                  <td className="py-2 px-3 font-bold text-slate-900 dark:text-slate-100">
                                    {it.customerName || '—'}
                                  </td>
                                  <td className="py-2 px-3 font-mono font-bold tabular-nums text-slate-800 dark:text-slate-200">
                                    {it.qty}
                                  </td>
                                  <td className="py-2 px-3 font-bold text-slate-800 dark:text-slate-200">
                                    {it.itemName}
                                  </td>
                                  <td className="py-2 px-3 text-slate-600 dark:text-slate-300 max-w-xs">
                                    <div>{it.specsDetails || '—'}</div>
                                    {it.notes && (
                                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                        ملاحظة: {it.notes}
                                      </div>
                                    )}
                                    {it.returnReason && (
                                      <div className="text-[11px] text-rose-600 dark:text-rose-400 font-bold">
                                        سبب الإرجاع: {it.returnReason}
                                      </div>
                                    )}
                                  </td>
                                  <td className="py-2 px-3 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                                    {it.salesperson || '—'}
                                  </td>
                                  <td className="py-2 px-3 whitespace-nowrap">
                                    {entry.linkedOrder ? (
                                      <button
                                        type="button"
                                        onClick={() => onSelectOrder(entry.linkedOrder!)}
                                        className="font-mono font-bold text-[#4B83B8] hover:underline cursor-pointer tabular-nums"
                                      >
                                        {entry.linkedOrder.order_number}
                                      </button>
                                    ) : (
                                      <span className="text-slate-400">—</span>
                                    )}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs border-collapse">
                <thead className="bg-slate-50 dark:bg-slate-800/70 text-[11px] text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="py-2.5 px-3 font-bold">التاريخ</th>
                    <th className="py-2.5 px-3 font-bold">السيارة / السائق</th>
                    <th className="py-2.5 px-3 font-bold">التصنيف</th>
                    <th className="py-2.5 px-3 font-bold">العميل / الوجهة</th>
                    <th className="py-2.5 px-3 font-bold">الكمية</th>
                    <th className="py-2.5 px-3 font-bold">القطعة</th>
                    <th className="py-2.5 px-3 font-bold">التفاصيل والملاحظات</th>
                    <th className="py-2.5 px-3 font-bold">إجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {manifestSearchResult.flatItems.map((row) => (
                    <tr
                      key={`${row.manifest.id}-${row.item.id}`}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                    >
                      <td className="py-2.5 px-3 font-mono tabular-nums whitespace-nowrap text-slate-700 dark:text-slate-200">
                        {row.normalizedDate || row.manifest.tripDate}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap text-slate-700 dark:text-slate-300">
                        <span className="font-mono font-bold tabular-nums">{row.manifest.truckNumber || '—'}</span>
                        {' · '}
                        <span>{row.manifest.driverName || '—'}</span>
                      </td>
                      <td className={`py-2.5 px-3 font-bold whitespace-nowrap ${ITEM_TYPE_TEXT_TONE[row.resolvedType]}`}>
                        {MANIFEST_ITEM_TYPE_LABELS[row.resolvedType]}
                      </td>
                      <td className="py-2.5 px-3 font-bold text-slate-900 dark:text-slate-100">
                        {row.item.customerName || '—'}
                      </td>
                      <td className="py-2.5 px-3 font-mono font-bold tabular-nums text-slate-800 dark:text-slate-200">
                        {row.item.qty}
                      </td>
                      <td className="py-2.5 px-3 font-bold text-slate-800 dark:text-slate-200">
                        {row.item.itemName}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300 max-w-xs">
                        <div>{row.item.specsDetails || '—'}</div>
                        {row.item.notes && (
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {row.item.notes}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          {row.linkedOrder && (
                            <button
                              type="button"
                              onClick={() => onSelectOrder(row.linkedOrder!)}
                              className="font-mono font-bold text-[#4B83B8] hover:underline cursor-pointer tabular-nums"
                            >
                              {row.linkedOrder.order_number}
                            </button>
                          )}
                          {canManageManifest && (
                            <button
                              type="button"
                              onClick={() => onOpenManifest(row.manifest.id)}
                              className="text-[11px] font-bold text-slate-700 dark:text-slate-300 hover:text-[#16253B] dark:hover:text-white underline cursor-pointer"
                            >
                              فتح الرحلة
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* SECTION 2: DELIVERY RECEIPTS HISTORY */}
      {showReceiptsSection && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <FileCheck className="w-4 h-4 text-[#C6A355]" />
              <div>
                <h3 className="text-sm font-black text-slate-900 dark:text-slate-100">
                  سجل إقرارات التسليم الصادرة للعملاء
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                  {receiptSearchResult.summary.totalReceipts} إقرار · {receiptSearchResult.summary.totalLinkedOrders} أمر شغل مربوط
                  {canReadFinance && (
                    <> · {receiptSearchResult.summary.settledCount} خالص السداد · {receiptSearchResult.summary.unpaidCount} متبقي للتحصيل</>
                  )}
                </p>
              </div>
            </div>
          </div>

          {receiptSearchResult.records.length === 0 ? (
            <div className="py-12 px-4 text-center space-y-2">
              <FileCheck className="w-10 h-10 text-slate-300 dark:text-slate-700 mx-auto" />
              <p className="text-sm font-bold text-slate-700 dark:text-slate-300">
                لا توجد إقرارات تسليم مطابقة لمعايير البحث الحالية
              </p>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="text-xs font-bold text-[#4B83B8] hover:underline cursor-pointer"
                >
                  عرض كل إقرارات التسليم
                </button>
              )}
            </div>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {receiptSearchResult.records.map((rec) => {
                const r = rec.receipt;
                const isExpanded = Boolean(expandedReceiptIds[r.id]);
                return (
                  <div key={r.id} className="p-4 space-y-3 hover:bg-slate-50/60 dark:hover:bg-slate-800/30 transition-colors">
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-mono font-black text-[#16253B] dark:text-[#C6A355] tabular-nums">
                            {r.receipt_number}
                          </span>
                          <span className="text-slate-300 dark:text-slate-700">·</span>
                          <span className="font-mono font-bold text-slate-700 dark:text-slate-300 tabular-nums">
                            {rec.normalizedDate || r.receipt_date}
                          </span>
                          <span className="text-slate-300 dark:text-slate-700">·</span>
                          <span className="font-black text-slate-900 dark:text-slate-100">
                            {r.customer_name}
                          </span>
                          {r.customer_phone && (
                            <>
                              <span className="text-slate-300 dark:text-slate-700">·</span>
                              <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                                {r.customer_phone}
                              </span>
                            </>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                          {r.delivery_branch && (
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="w-3 h-3" />
                              {r.delivery_branch}
                            </span>
                          )}
                          {r.delivery_branch && <span>·</span>}
                          <span className="font-mono tabular-nums">
                            الأوامر: {(r.order_numbers || []).join('، ') || '—'}
                          </span>
                          {r.issued_by_name && (
                            <>
                              <span>·</span>
                              <span>المصدر: {r.issued_by_name}</span>
                            </>
                          )}
                          {canReadFinance && (
                            <>
                              <span>·</span>
                              <span className="font-mono tabular-nums font-bold text-slate-700 dark:text-slate-200">
                                الإجمالي: {rec.liveContractValue.toLocaleString('ar-EG')} ج.م
                              </span>
                              <span>·</span>
                              <span
                                className={`font-mono tabular-nums font-black ${
                                  rec.isSettled
                                    ? 'text-emerald-700 dark:text-emerald-400'
                                    : 'text-rose-700 dark:text-rose-400'
                                }`}
                              >
                                {rec.isSettled
                                  ? 'خالص السداد'
                                  : `متبقي: ${rec.liveRemainingBalance.toLocaleString('ar-EG')} ج.م`}
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => toggleReceiptExpanded(r.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                          <span>{isExpanded ? 'إخفاء التفاصيل' : `التفاصيل (${rec.itemsCount})`}</span>
                        </button>

                        {canManageDelivery && (
                          <button
                            type="button"
                            onClick={() => onOpenReceipt(r.id)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-black bg-[#16253B] text-white hover:bg-[#1E3352] cursor-pointer"
                          >
                            <Printer className="w-3.5 h-3.5 text-[#C6A355]" />
                            <span>عرض وطباعة الإقرار</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="space-y-2.5">
                        <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
                          <table className="w-full text-right text-xs border-collapse">
                            <thead className="bg-slate-50 dark:bg-slate-800/70 text-[11px] text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                              <tr>
                                <th className="py-2 px-3 font-bold">رقم الأمر</th>
                                <th className="py-2 px-3 font-bold">كود الموديل</th>
                                <th className="py-2 px-3 font-bold">المواصفات</th>
                                <th className="py-2 px-3 font-bold">الدهان</th>
                                <th className="py-2 px-3 font-bold">القماش</th>
                                <th className="py-2 px-3 font-bold">المقاسات</th>
                                <th className="py-2 px-3 font-bold">الكارت</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                              {(r.items || []).map((item) => {
                                const liveOrder = ordersById.get(item.order_id);
                                return (
                                  <tr key={item.order_id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                                    <td className="py-2 px-3 font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap">
                                      {item.order_number}
                                    </td>
                                    <td className="py-2 px-3 font-mono text-slate-700 dark:text-slate-300">
                                      {item.room_model_code}
                                    </td>
                                    <td className="py-2 px-3 text-slate-700 dark:text-slate-200 max-w-xs">
                                      {item.general_specs}
                                    </td>
                                    <td className="py-2 px-3 text-slate-600 dark:text-slate-300">
                                      {item.paint_details || '—'}
                                    </td>
                                    <td className="py-2 px-3 text-slate-600 dark:text-slate-300">
                                      {item.fabric_source || '—'}
                                    </td>
                                    <td className="py-2 px-3 text-slate-600 dark:text-slate-300">
                                      {item.dimensions_cm || '—'}
                                    </td>
                                    <td className="py-2 px-3 whitespace-nowrap">
                                      {liveOrder ? (
                                        <button
                                          type="button"
                                          onClick={() => onSelectOrder(liveOrder)}
                                          className="text-xs font-bold text-[#4B83B8] hover:underline cursor-pointer"
                                        >
                                          فتح الكارت
                                        </button>
                                      ) : (
                                        <span className="text-slate-400">غير متاح</span>
                                      )}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                        {r.notes && (
                          <p className="text-[11px] text-slate-600 dark:text-slate-400">
                            <strong>ملاحظات الإقرار:</strong> {r.notes}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Hidden A4 Printable Report */}
      <div className="hidden">
        <div id="logistics-history-print-report" dir="rtl" className="p-6 bg-white text-slate-900 text-xs space-y-6">
          <div className="border-b-2 border-slate-900 pb-3 flex items-center justify-between">
            <div>
              <h1 className="text-lg font-black">السجل التاريخي للحمولات وإقرارات التسليم</h1>
              <p className="text-[11px] text-slate-600 mt-0.5">
                تاريخ الطباعة: {new Date().toISOString().slice(0, 10)}
                {filters.query.trim() ? ` · عبارة البحث: "${filters.query.trim()}"` : ''}
              </p>
            </div>
            <div className="text-left font-mono text-[11px]">
              <div>رحلات الشحن: {manifestSearchResult.summary.totalTrips}</div>
              <div>إقرارات التسليم: {receiptSearchResult.summary.totalReceipts}</div>
            </div>
          </div>

          {showManifestsSection && manifestSearchResult.flatItems.length > 0 && (
            <div className="space-y-2">
              <h2 className="text-sm font-black">أولاً: كشف حمولات العربيات ({manifestSearchResult.summary.totalTrips} رحلة)</h2>
              <table className="w-full border-collapse border border-slate-400 text-[10px]">
                <thead>
                  <tr className="bg-slate-100">
                    <th className="border border-slate-400 p-1.5">التاريخ</th>
                    <th className="border border-slate-400 p-1.5">العربية / السائق</th>
                    <th className="border border-slate-400 p-1.5">التصنيف</th>
                    <th className="border border-slate-400 p-1.5">العميل / الوجهة</th>
                    <th className="border border-slate-400 p-1.5">الكمية</th>
                    <th className="border border-slate-400 p-1.5">الصنف</th>
                    <th className="border border-slate-400 p-1.5">التفاصيل والملاحظات</th>
                  </tr>
                </thead>
                <tbody>
                  {manifestSearchResult.flatItems.map((row) => (
                    <tr key={`print-${row.manifest.id}-${row.item.id}`}>
                      <td className="border border-slate-300 p-1.5 font-mono">{row.normalizedDate || row.manifest.tripDate}</td>
                      <td className="border border-slate-300 p-1.5">{row.manifest.truckNumber} — {row.manifest.driverName}</td>
                      <td className="border border-slate-300 p-1.5">{MANIFEST_ITEM_TYPE_LABELS[row.resolvedType]}</td>
                      <td className="border border-slate-300 p-1.5 font-bold">{row.item.customerName}</td>
                      <td className="border border-slate-300 p-1.5 font-mono text-center">{row.item.qty}</td>
                      <td className="border border-slate-300 p-1.5 font-bold">{row.item.itemName}</td>
                      <td className="border border-slate-300 p-1.5">
                        {row.item.specsDetails} {row.item.notes ? `(${row.item.notes})` : ''}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {showReceiptsSection && receiptSearchResult.records.length > 0 && (
            <div className="space-y-2">
              <h2 className="text-sm font-black">ثانياً: سجل إقرارات التسليم ({receiptSearchResult.records.length} إقرار)</h2>
              <table className="w-full border-collapse border border-slate-400 text-[10px]">
                <thead>
                  <tr className="bg-slate-100">
                    <th className="border border-slate-400 p-1.5">رقم الإقرار</th>
                    <th className="border border-slate-400 p-1.5">التاريخ</th>
                    <th className="border border-slate-400 p-1.5">العميل</th>
                    <th className="border border-slate-400 p-1.5">الهاتف</th>
                    <th className="border border-slate-400 p-1.5">أوامر الشغل</th>
                    <th className="border border-slate-400 p-1.5">الفرع</th>
                    {canReadFinance && (
                      <>
                        <th className="border border-slate-400 p-1.5">الإجمالي</th>
                        <th className="border border-slate-400 p-1.5">المتبقي</th>
                      </>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {receiptSearchResult.records.map((rec) => (
                    <tr key={`print-rec-${rec.receipt.id}`}>
                      <td className="border border-slate-300 p-1.5 font-mono font-bold">{rec.receipt.receipt_number}</td>
                      <td className="border border-slate-300 p-1.5 font-mono">{rec.normalizedDate || rec.receipt.receipt_date}</td>
                      <td className="border border-slate-300 p-1.5 font-bold">{rec.receipt.customer_name}</td>
                      <td className="border border-slate-300 p-1.5 font-mono">{rec.receipt.customer_phone}</td>
                      <td className="border border-slate-300 p-1.5 font-mono">{(rec.receipt.order_numbers || []).join('، ')}</td>
                      <td className="border border-slate-300 p-1.5">{rec.receipt.delivery_branch || '—'}</td>
                      {canReadFinance && (
                        <>
                          <td className="border border-slate-300 p-1.5 font-mono">{rec.liveContractValue.toLocaleString('ar-EG')}</td>
                          <td className="border border-slate-300 p-1.5 font-mono">{rec.liveRemainingBalance.toLocaleString('ar-EG')}</td>
                        </>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
