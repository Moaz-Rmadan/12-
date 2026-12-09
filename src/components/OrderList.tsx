import React, { useState, useMemo } from 'react';
import { JobOrderPopulated, OrderStatus, ProductionStage, CreateJobOrderPayload, Customer } from '../types';
import {
  Search,
  Filter,
  Eye,
  Trash2,
  Calendar,
  User,
  Ruler,
  Scissors,
  Edit3,
  FileSpreadsheet,
  ArrowUpDown,
  X,
  Clock,
  Bed,
  BedDouble,
  Armchair,
  Sofa,
  RotateCcw,
  Boxes,
  Utensils,
  Layers,
  CalendarDays,
  Archive,
  Activity,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  FileCheck,
  Check,
  PackageCheck,
  Wrench,
  LayoutGrid,
  ListTree,
} from 'lucide-react';
import { BatchOrderImportModal } from './BatchOrderImportModal';
import { useAuth } from '../contexts/AuthContext';
import { useFeedback } from '../contexts/FeedbackContext';
import { canApproveDraft, canCancelOrder, isValidStatusTransition } from '../lib/permissions';
import { isActiveWorkshopOrder, isArchivedOrder, isDeliveredActiveOrder } from '../utils/orderLifecycle';
import { formatMonthYearArabic, getYearMonthsList, normalizeIsoDate } from '../utils/smartSearchEngine';
import {
  ScheduleDateAxis,
  computeYearMonthIndex,
  getQuickDatesForScope,
  groupOrdersByMonthYear,
  matchesYearAndMonthFilter,
  MonthOrderGroup,
} from '../utils/orderScheduleGrouping';
import {
  FURNITURE_CATEGORIES,
  getOrderCategory,
  getCategoryBadge,
  FurnitureCategory,
} from '../utils/furnitureClassifier';

interface OrderListProps {
  orders: JobOrderPopulated[];
  customers?: Customer[];
  onSelectOrder: (order: JobOrderPopulated) => void;
  onEditOrder: (order: JobOrderPopulated) => void;
  onOpenDeliveryReceipt?: (order: JobOrderPopulated) => void;
  onUpdateStatus: (id: string, newStatus: OrderStatus) => void;
  onUpdateStage?: (id: string, newStage: ProductionStage) => void;
  onUpdateArchiveStatus?: (id: string, isArchived: boolean) => void;
  onDeleteOrder: (id: string) => void;
  onAddBatchOrders?: (ordersList: CreateJobOrderPayload[]) => Promise<number>;
  activeFilter: string;
  setActiveFilter: (status: string) => void;
  onNavigateToDashboard?: () => void;
  onOpenDeliveries?: () => void;
  onOpenArchive?: () => void;
}

export const OrderList: React.FC<OrderListProps> = ({
  orders,
  customers = [],
  onSelectOrder,
  onEditOrder,
  onOpenDeliveryReceipt,
  onUpdateStatus,
  onUpdateStage,
  onUpdateArchiveStatus,
  onDeleteOrder,
  onAddBatchOrders,
  activeFilter,
  setActiveFilter,
  onNavigateToDashboard,
  onOpenDeliveries,
  onOpenArchive,
}) => {
  const { userProfile, hasPerm } = useAuth();
  const { showToast, confirmAction } = useFeedback();

  // General text query (Order number, Specs, Model code)
  const [generalSearch, setGeneralSearch] = useState('');

  // Dedicated Customer Name Search
  const [customerNameSearch, setCustomerNameSearch] = useState('');

  // Dedicated Delivery / Contract Date Filter
  const [deliveryDateFilter, setDeliveryDateFilter] = useState('');

  // Dedicated Furniture Category Filter
  const [selectedCategory, setSelectedCategory] = useState<FurnitureCategory>('all');

  // Dedicated Production Stage Filter ('all' | ProductionStage)
  const [selectedStage, setSelectedStage] = useState<string>('all');

  // Year & Month Organization Controls
  const [dateAxis, setDateAxis] = useState<ScheduleDateAxis>('delivery');
  const [selectedYear, setSelectedYear] = useState<string>('all');
  const [selectedMonth, setSelectedMonth] = useState<string>('all');
  const [viewMode, setViewMode] = useState<'grouped' | 'grid'>('grouped');
  const [collapsedMonths, setCollapsedMonths] = useState<Record<string, boolean>>({});

  // Sort order by delivery date or contract date
  const [sortBy, setSortBy] = useState<'delivery_asc' | 'delivery_desc' | 'contract_desc' | 'order_number'>('delivery_asc');

  // Modal states
  const [orderToDelete, setOrderToDelete] = useState<JobOrderPopulated | null>(null);
  const [isBatchImportOpen, setIsBatchImportOpen] = useState(false);

  const activeWorkshopOrders = useMemo(() => orders.filter(isActiveWorkshopOrder), [orders]);
  const deliveredQueueCount = useMemo(() => orders.filter(isDeliveredActiveOrder).length, [orders]);
  const archivedQueueCount = useMemo(() => orders.filter(isArchivedOrder).length, [orders]);

  // Orders within the current status tab (used for accurate Year & Month counts)
  const queueOrdersForIndex = useMemo(() => {
    return orders.filter((ord) => {
      if (activeFilter === 'الأرشيف') return Boolean(ord.is_archived);
      if (activeFilter === 'تسليم') return !ord.is_archived && ord.status === 'تسليم';
      if (!isActiveWorkshopOrder(ord)) return false;
      if (activeFilter === 'مسودة') return ord.status === 'Draft';
      if (activeFilter !== 'الكل') return ord.status === activeFilter;
      return true;
    });
  }, [orders, activeFilter]);

  // Extract unique customer names with active order counts for quick selector
  const customerOptions = useMemo(() => {
    const map = new Map<string, number>();
    activeWorkshopOrders.forEach((o) => {
      const name = o.customer?.name?.trim();
      if (name) {
        map.set(name, (map.get(name) || 0) + 1);
      }
    });
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [activeWorkshopOrders]);

  // Year & Month index across current status queue
  const yearMonthIndex = useMemo(
    () => computeYearMonthIndex(queueOrdersForIndex, dateAxis),
    [queueOrdersForIndex, dateAxis]
  );

  const months2026 = useMemo(() => getYearMonthsList(2026, 'asc'), []);
  const months2027 = useMemo(() => getYearMonthsList(2027, 'asc'), []);
  const otherMonths = useMemo(() => {
    return Object.keys(yearMonthIndex.monthCounts)
      .filter((mk) => !mk.startsWith('2026-') && !mk.startsWith('2027-'))
      .sort()
      .reverse();
  }, [yearMonthIndex.monthCounts]);

  // Months shown in the interactive Month Timeline Ribbon
  const timelineMonths = useMemo(() => {
    if (selectedYear !== 'all' && /^\d{4}$/.test(selectedYear)) {
      return getYearMonthsList(parseInt(selectedYear, 10), 'asc');
    }
    return Object.keys(yearMonthIndex.monthCounts)
      .filter((mk) => (yearMonthIndex.monthCounts[mk] || 0) > 0)
      .sort((a, b) => a.localeCompare(b));
  }, [selectedYear, yearMonthIndex.monthCounts]);

  // Base orders matching Year & Month (before day filter) for dynamic quick dates
  const yearMonthScopedOrders = useMemo(() => {
    return queueOrdersForIndex.filter((ord) =>
      matchesYearAndMonthFilter(ord, selectedYear, selectedMonth, dateAxis)
    );
  }, [queueOrdersForIndex, selectedYear, selectedMonth, dateAxis]);

  const dynamicQuickDates = useMemo(() => {
    const primaryAxis: 'delivery' | 'contract' = dateAxis === 'contract' ? 'contract' : 'delivery';
    return getQuickDatesForScope(yearMonthScopedOrders, primaryAxis, 10);
  }, [yearMonthScopedOrders, dateAxis]);

  // Helper to render Category Icon safely
  const renderCategoryIcon = (iconType: string, className: string = 'w-3.5 h-3.5') => {
    switch (iconType) {
      case 'bed-double':
        return <BedDouble className={className} />;
      case 'armchair':
        return <Armchair className={className} />;
      case 'bed':
        return <Bed className={className} />;
      case 'sofa':
        return <Sofa className={className} />;
      case 'rotate':
        return <RotateCcw className={className} />;
      case 'boxes':
        return <Boxes className={className} />;
      case 'utensils':
        return <Utensils className={className} />;
      case 'wrench':
        return <Wrench className={className} />;
      default:
        return <Layers className={className} />;
    }
  };

  const handleSelectYear = (year: string) => {
    setSelectedYear(year);
    setDeliveryDateFilter('');
    if (year === 'all') {
      return;
    }
    if (selectedMonth !== 'all' && !selectedMonth.startsWith(`${year}-`)) {
      setSelectedMonth('all');
    }
  };

  const handleSelectMonth = (monthKey: string) => {
    setSelectedMonth(monthKey);
    setDeliveryDateFilter('');
    if (/^\d{4}-\d{2}$/.test(monthKey)) {
      setSelectedYear(monthKey.substring(0, 4));
    } else if (monthKey === 'unscheduled') {
      setSelectedYear('all');
    }
  };

  const handleSelectDateAxis = (axis: ScheduleDateAxis) => {
    setDateAxis(axis);
    if (axis === 'contract' && sortBy !== 'contract_desc') {
      setSortBy('contract_desc');
    } else if (axis === 'delivery' && sortBy === 'contract_desc') {
      setSortBy('delivery_asc');
    }
  };

  // Reset all filters
  const handleResetFilters = () => {
    setGeneralSearch('');
    setCustomerNameSearch('');
    setDeliveryDateFilter('');
    setSelectedCategory('all');
    setSelectedStage('all');
    setSelectedYear('all');
    setSelectedMonth('all');
    setActiveFilter('الكل');
    setSortBy('delivery_asc');
    setCollapsedMonths({});
  };

  const hasActiveFilters =
    generalSearch.trim() !== '' ||
    customerNameSearch.trim() !== '' ||
    deliveryDateFilter.trim() !== '' ||
    activeFilter !== 'الكل' ||
    selectedCategory !== 'all' ||
    selectedStage !== 'all' ||
    selectedYear !== 'all' ||
    selectedMonth !== 'all';

  // Filter & Sort Pipeline
  const filteredAndSortedOrders = useMemo(() => {
    return queueOrdersForIndex
      .filter((ord) => {
        // 1. Production Stage Filter
        if (selectedStage !== 'all') {
          const ordStage = ord.current_stage || 'لم يبدأ';
          if (ordStage !== selectedStage) {
            return false;
          }
        }

        // 2. Customer Name Filter
        if (customerNameSearch.trim()) {
          const custQ = customerNameSearch.toLowerCase().trim();
          const custName = (ord.customer?.name || '').toLowerCase();
          if (!custName.includes(custQ)) {
            return false;
          }
        }

        // 3. Furniture Category Filter
        if (selectedCategory !== 'all') {
          const ordCat = getOrderCategory(ord);
          if (ordCat !== selectedCategory) {
            return false;
          }
        }

        // 4. Year & Month Filter
        if (!matchesYearAndMonthFilter(ord, selectedYear, selectedMonth, dateAxis)) {
          return false;
        }

        // 5. Specific Day Filter
        if (deliveryDateFilter.trim()) {
          const dateQ = normalizeIsoDate(deliveryDateFilter) || deliveryDateFilter.trim();
          const ordDelivery = normalizeIsoDate(ord.delivery_date);
          const ordContract = normalizeIsoDate(ord.contract_date);
          if (dateAxis === 'delivery' && !ordDelivery.startsWith(dateQ)) return false;
          if (dateAxis === 'contract' && !ordContract.startsWith(dateQ)) return false;
          if (dateAxis === 'both' && !ordDelivery.startsWith(dateQ) && !ordContract.startsWith(dateQ)) {
            return false;
          }
        }

        // 6. General Search
        if (generalSearch.trim()) {
          const q = generalSearch.toLowerCase().trim();
          const matches =
            ord.order_number.toLowerCase().includes(q) ||
            ord.room_model_code.toLowerCase().includes(q) ||
            ord.general_specs.toLowerCase().includes(q) ||
            (ord.customer?.phone && ord.customer.phone.includes(q)) ||
            (ord.job_details?.dimensions_cm && ord.job_details.dimensions_cm.toLowerCase().includes(q)) ||
            (ord.job_details?.paint_details && ord.job_details.paint_details.toLowerCase().includes(q)) ||
            (ord.job_details?.wood_type && ord.job_details.wood_type.toLowerCase().includes(q));

          if (!matches) return false;
        }

        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'delivery_asc') {
          return (normalizeIsoDate(a.delivery_date) || a.delivery_date || '9999').localeCompare(
            normalizeIsoDate(b.delivery_date) || b.delivery_date || '9999'
          );
        }
        if (sortBy === 'delivery_desc') {
          return (normalizeIsoDate(b.delivery_date) || b.delivery_date || '').localeCompare(
            normalizeIsoDate(a.delivery_date) || a.delivery_date || ''
          );
        }
        if (sortBy === 'contract_desc') {
          return (normalizeIsoDate(b.contract_date) || b.contract_date || '').localeCompare(
            normalizeIsoDate(a.contract_date) || a.contract_date || ''
          );
        }
        if (sortBy === 'order_number') {
          return a.order_number.localeCompare(b.order_number);
        }
        return 0;
      });
  }, [
    queueOrdersForIndex,
    selectedStage,
    customerNameSearch,
    selectedCategory,
    selectedYear,
    selectedMonth,
    dateAxis,
    deliveryDateFilter,
    generalSearch,
    sortBy,
  ]);

  // Remove duplicate IDs if any
  const uniqueFilteredOrders = useMemo(
    () => Array.from(new Map(filteredAndSortedOrders.map((o) => [o.id, o])).values()),
    [filteredAndSortedOrders]
  );

  // Grouped Month-Year buckets for organized operational view
  const monthOrderGroups: MonthOrderGroup[] = useMemo(() => {
    const primaryAxis: 'delivery' | 'contract' = dateAxis === 'contract' ? 'contract' : 'delivery';
    const groupDir: 'asc' | 'desc' =
      sortBy === 'delivery_desc' || sortBy === 'contract_desc' ? 'desc' : 'asc';
    return groupOrdersByMonthYear(uniqueFilteredOrders, primaryAxis, groupDir);
  }, [uniqueFilteredOrders, dateAxis, sortBy]);

  const toggleMonthCollapse = (monthKey: string) => {
    setCollapsedMonths((prev) => ({
      ...prev,
      [monthKey]: !prev[monthKey],
    }));
  };

  const allGroupsCollapsed =
    monthOrderGroups.length > 0 && monthOrderGroups.every((g) => Boolean(collapsedMonths[g.monthKey]));

  const handleToggleCollapseAll = () => {
    if (allGroupsCollapsed) {
      setCollapsedMonths({});
    } else {
      const next: Record<string, boolean> = {};
      monthOrderGroups.forEach((g) => {
        next[g.monthKey] = true;
      });
      setCollapsedMonths(next);
    }
  };

  const getStatusStyle = (status: OrderStatus) => {
    switch (status) {
      case 'Draft':
        return 'bg-slate-200 text-slate-800 border-slate-300 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700';
      case 'قيد التشغيل':
        return 'bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-950/80 dark:text-amber-300 dark:border-amber-800';
      case 'تم التنفيذ':
        return 'bg-emerald-100 text-emerald-900 border-emerald-300 dark:bg-emerald-950/80 dark:text-emerald-300 dark:border-emerald-800';
      case 'تسليم':
        return 'bg-indigo-100 text-indigo-900 border-indigo-300 dark:bg-indigo-950/80 dark:text-indigo-300 dark:border-indigo-800';
      default:
        return 'bg-slate-100 text-slate-800 border-slate-200';
    }
  };

  // Helper to format days remaining or delivery date alert
  const getDeliveryBadge = (deliveryDateStr: string) => {
    const normalized = normalizeIsoDate(deliveryDateStr);
    if (!normalized) return null;
    const parts = normalized.split('-');
    if (parts.length === 3) {
      const targetDate = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const diffTime = targetDate.getTime() - today.getTime();
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

      if (diffDays < 0) {
        return (
          <span className="text-[10px] bg-rose-100 text-rose-800 dark:bg-rose-950/80 dark:text-rose-300 font-bold px-2 py-0.5 rounded-full border border-rose-300">
            مستحق التسليم
          </span>
        );
      }
      if (diffDays <= 7) {
        return (
          <span className="text-[10px] bg-amber-100 text-amber-900 dark:bg-amber-950/80 dark:text-amber-300 font-bold px-2 py-0.5 rounded-full border border-amber-300">
            تسليم خلال {diffDays} أيام
          </span>
        );
      }
      return (
        <span className="text-[10px] bg-blue-50 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300 font-bold px-2 py-0.5 rounded-full border border-blue-200 dark:border-blue-800">
          متبقي {diffDays} يوم
        </span>
      );
    }
    return null;
  };

  return (
    <div className="space-y-6">
      
      {/* PROFESSIONAL MULTI-CRITERIA SEARCH & FILTER SUITE */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
        
        {/* ROW 1: PRIMARY SEARCH CONTROLS (CUSTOMER, MONTH, DATE, GENERAL) */}
        <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800/80 space-y-4">
          
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 sm:gap-4 items-center">
            
            {/* 1. Dedicated Search by Customer Name */}
            <div className="sm:col-span-6 lg:col-span-3 relative">
              <label className="block text-[10px] sm:text-[11px] font-black text-slate-700 dark:text-slate-300 mb-1 flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                  <span>بحث باسم العميل:</span>
                </span>
                {customerNameSearch && (
                  <button
                    onClick={() => setCustomerNameSearch('')}
                    className="text-[10px] text-rose-500 hover:text-rose-700 font-bold cursor-pointer"
                  >
                    مسح
                  </button>
                )}
              </label>

              <div className="relative">
                <input
                  type="text"
                  placeholder="سلمى، طلعت، مايكل، عصام..."
                  value={customerNameSearch}
                  onChange={(e) => setCustomerNameSearch(e.target.value)}
                  className="w-full pl-8 pr-3 py-2 text-xs font-bold rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500/60 focus:border-amber-500 shadow-2xs"
                />
                <User className="w-4 h-4 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            </div>

            {/* 2. Dedicated Filter by Month (بشهر معين) */}
            <div className="sm:col-span-6 lg:col-span-3 relative">
              <label className="block text-[10px] sm:text-[11px] font-black text-slate-700 dark:text-slate-300 mb-1 flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <CalendarDays className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                  <span>تصفية بشهر معين:</span>
                </span>
                {selectedMonth !== 'all' && (
                  <button
                    onClick={() => handleSelectMonth('all')}
                    className="text-[10px] text-rose-500 hover:text-rose-700 font-bold cursor-pointer"
                  >
                    مسح
                  </button>
                )}
              </label>

              <div className="relative">
                <select
                  value={selectedMonth}
                  aria-label="تصفية بشهر معين"
                  onChange={(e) => handleSelectMonth(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-black rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500/60 focus:border-amber-500 cursor-pointer shadow-2xs"
                >
                  <option value="all">
                    جميع الشهور ({queueOrdersForIndex.length} أمر)
                  </option>
                  <optgroup label="شهور سنة 2026">
                    {months2026.map((mk) => (
                      <option key={mk} value={mk}>
                        {formatMonthYearArabic(mk)} ({yearMonthIndex.monthCounts[mk] || 0})
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="شهور سنة 2027">
                    {months2027.map((mk) => (
                      <option key={mk} value={mk}>
                        {formatMonthYearArabic(mk)} ({yearMonthIndex.monthCounts[mk] || 0})
                      </option>
                    ))}
                  </optgroup>
                  {otherMonths.length > 0 && (
                    <optgroup label="سنوات أخرى">
                      {otherMonths.map((mk) => (
                        <option key={mk} value={mk}>
                          {formatMonthYearArabic(mk)} ({yearMonthIndex.monthCounts[mk] || 0})
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {yearMonthIndex.unscheduledCount > 0 && (
                    <option value="unscheduled">
                      بدون تاريخ محدد ({yearMonthIndex.unscheduledCount})
                    </option>
                  )}
                </select>
              </div>
            </div>

            {/* 3. Specific Date Picker */}
            <div className="sm:col-span-6 lg:col-span-3 relative">
              <label className="block text-[10px] sm:text-[11px] font-black text-slate-700 dark:text-slate-300 mb-1 flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                  <span>{dateAxis === 'contract' ? 'تاريخ تعاقد محدد:' : 'تاريخ تسليم محدد:'}</span>
                </span>
                {deliveryDateFilter && (
                  <button
                    onClick={() => setDeliveryDateFilter('')}
                    className="text-[10px] text-rose-500 hover:text-rose-700 font-bold cursor-pointer"
                  >
                    مسح
                  </button>
                )}
              </label>

              <div className="relative">
                <input
                  type="date"
                  value={deliveryDateFilter}
                  onChange={(e) => {
                    const val = e.target.value;
                    setDeliveryDateFilter(val);
                    setSelectedMonth('all');
                    if (val && /^\d{4}/.test(val)) {
                      setSelectedYear(val.substring(0, 4));
                    }
                  }}
                  className="w-full px-3 py-2 text-xs font-mono font-black rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500/60 focus:border-amber-500 shadow-2xs tabular-nums"
                />
              </div>
            </div>

            {/* 4. General Search (Order # / Specs / Room Code) */}
            <div className="sm:col-span-6 lg:col-span-3 relative">
              <label className="block text-[10px] sm:text-[11px] font-black text-slate-700 dark:text-slate-300 mb-1 flex items-center gap-1.5">
                <Search className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                <span>رقم الأمر أو الموديل:</span>
              </label>

              <div className="relative">
                <input
                  type="text"
                  placeholder="JO-2026، روما، زان..."
                  value={generalSearch}
                  onChange={(e) => setGeneralSearch(e.target.value)}
                  className="w-full pl-8 pr-3 py-2 text-xs font-bold rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500/60 focus:border-amber-500 shadow-2xs"
                />
                <Search className="w-4 h-4 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            </div>

          </div>

          {/* MASTER ROOM & FURNITURE CLASSIFICATION TRANSFERRED TO EXECUTIVE DASHBOARD */}
          <div className="pt-2.5 pb-1 border-t border-slate-100 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-3 bg-[#EBF3FA]/60 dark:bg-slate-800/40 px-3.5 py-2.5 rounded-xl border border-[#4B83B8]/30">
            <div className="flex items-center gap-2.5">
              <div className="p-1.5 rounded-lg bg-[#233B5D]/10 text-[#233B5D] dark:text-[#4B83B8]">
                <Layers className="w-4 h-4 stroke-[2.2]" />
              </div>
              <div>
                <h4 className="text-xs font-black text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <span>حصر وتصنيف غرف وعفش الورشة</span>
                  <span className="text-[10px] bg-[#233B5D] text-white px-2 py-0.5 rounded-full font-bold">
                    مركز الاستعلام والداشبورد
                  </span>
                </h4>
                <p className="text-[10px] text-slate-500 dark:text-slate-400">
                  تم نقل شاشات الحصر الكمي والمالي وتوزيع مسار مراحل الغرف إلى الداشبورد للاستعلام الشامل.
                </p>
              </div>
            </div>

            {onNavigateToDashboard && (
              <button
                type="button"
                onClick={onNavigateToDashboard}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#233B5D] hover:bg-[#1E3352] text-white text-xs font-bold transition-all hover:shadow-xs active:scale-95 cursor-pointer shrink-0"
              >
                <span>عرض حصر الغرف في الداشبورد</span>
                <ChevronRight className="w-3.5 h-3.5 rotate-180" />
              </button>
            )}
          </div>

          {/* QUICK CUSTOMER NAME SELECTOR CHIPS */}
          {customerOptions.length > 0 && (
            <div className="pt-2 flex items-center gap-1.5 overflow-x-auto scrollbar-none pb-1 border-t border-slate-100 dark:border-slate-800/60">
              <span className="text-[11px] font-bold text-slate-400 shrink-0 ml-1">عملاء الورشة:</span>
              {customerOptions.map(([cName, count]) => {
                const isSelected = customerNameSearch.trim() === cName.trim();
                return (
                  <button
                    key={cName}
                    onClick={() => setCustomerNameSearch(isSelected ? '' : cName)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                      isSelected
                        ? 'bg-[#233B5D] text-white shadow-xs'
                        : 'bg-slate-100 hover:bg-[#EBF3FA] hover:text-[#233B5D] dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <span>{cName}</span>
                    <span className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                      isSelected ? 'bg-[#16253B] text-amber-200' : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-400'
                    }`}>
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* YEAR & MONTH OPERATIONS TIMELINE PLANNER */}
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800/80 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              {/* Year Tabs */}
              <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl overflow-x-auto scrollbar-none">
                <button
                  type="button"
                  onClick={() => handleSelectYear('all')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-black transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums ${
                    selectedYear === 'all'
                      ? 'bg-[#16253B] text-white shadow-2xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  كل السنوات ({queueOrdersForIndex.length})
                </button>
                {yearMonthIndex.availableYears.map((yr) => {
                  const yrCount = yearMonthIndex.yearCounts[yr] || 0;
                  const isActive = selectedYear === yr;
                  return (
                    <button
                      key={yr}
                      type="button"
                      onClick={() => handleSelectYear(yr)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-black transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums ${
                        isActive
                          ? 'bg-[#233B5D] text-white shadow-2xs'
                          : 'text-slate-700 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-slate-700/70'
                      }`}
                    >
                      سنة {yr} ({yrCount})
                    </button>
                  );
                })}
              </div>

              {/* Date Axis + Display Mode Controls */}
              <div className="flex flex-wrap items-center gap-2">
                {/* Date Axis Toggle */}
                <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
                  <button
                    type="button"
                    onClick={() => handleSelectDateAxis('delivery')}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      dateAxis === 'delivery'
                        ? 'bg-white dark:bg-slate-900 text-[#233B5D] dark:text-[#8CB4D9] shadow-2xs font-black'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                    }`}
                  >
                    حسب الاستلام
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectDateAxis('contract')}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      dateAxis === 'contract'
                        ? 'bg-white dark:bg-slate-900 text-[#233B5D] dark:text-[#8CB4D9] shadow-2xs font-black'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                    }`}
                  >
                    حسب التعاقد
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectDateAxis('both')}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      dateAxis === 'both'
                        ? 'bg-white dark:bg-slate-900 text-[#233B5D] dark:text-[#8CB4D9] shadow-2xs font-black'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                    }`}
                  >
                    كلاهما
                  </button>
                </div>

                {/* View Mode Toggle */}
                <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setViewMode('grouped')}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      viewMode === 'grouped'
                        ? 'bg-[#233B5D] text-white shadow-2xs font-black'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                    }`}
                  >
                    <ListTree className="w-3.5 h-3.5" />
                    <span>مجمع بالشهور والسنين</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('grid')}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      viewMode === 'grid'
                        ? 'bg-[#233B5D] text-white shadow-2xs font-black'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                    }`}
                  >
                    <LayoutGrid className="w-3.5 h-3.5" />
                    <span>شبكة عامة</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Interactive Month Timeline Ribbon */}
            <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none pb-1">
              <button
                type="button"
                onClick={() => handleSelectMonth('all')}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-black transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums border ${
                  selectedMonth === 'all'
                    ? 'bg-[#16253B] text-white border-[#16253B]'
                    : 'bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-[#4B83B8]'
                }`}
              >
                {selectedYear === 'all' ? 'كل الشهور' : `كل شهور ${selectedYear}`}
              </button>

              {timelineMonths.map((mk) => {
                const count = yearMonthIndex.monthCounts[mk] || 0;
                const isSelected = selectedMonth === mk;
                return (
                  <button
                    key={mk}
                    type="button"
                    onClick={() => handleSelectMonth(isSelected ? 'all' : mk)}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums border ${
                      isSelected
                        ? 'bg-[#233B5D] text-white border-[#233B5D] shadow-2xs font-black'
                        : count > 0
                        ? 'bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-[#EBF3FA] hover:border-[#4B83B8]/60'
                        : 'bg-slate-50/70 dark:bg-slate-900/40 text-slate-400 dark:text-slate-600 border-slate-200/70 dark:border-slate-800 hover:text-slate-600'
                    }`}
                  >
                    <span>{formatMonthYearArabic(mk)}</span>
                    <span className="mx-1 opacity-75">·</span>
                    <span>{count}</span>
                  </button>
                );
              })}
            </div>

            {/* Dynamic Upcoming/Scoped Day Presets + Sorting Control */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800/60">
              <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none">
                <span className="text-[11px] font-bold text-slate-400 shrink-0 ml-1 flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-[#4B83B8]" />
                  <span>{dateAxis === 'contract' ? 'تواريخ التعاقد بالنطاق:' : 'مواعيد التسليم بالنطاق:'}</span>
                </span>

                <button
                  type="button"
                  onClick={() => setDeliveryDateFilter('')}
                  className={`px-2.5 py-1 text-xs font-bold rounded-lg cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                    !deliveryDateFilter
                      ? 'bg-[#16253B] text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900'
                  }`}
                >
                  كل الأيام
                </button>

                {dynamicQuickDates.map(({ date, count }) => {
                  const isActive = deliveryDateFilter === date;
                  return (
                    <button
                      key={date}
                      type="button"
                      onClick={() => setDeliveryDateFilter(isActive ? '' : date)}
                      className={`px-2.5 py-1 text-xs font-mono font-bold rounded-lg cursor-pointer transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                        isActive
                          ? 'bg-amber-800 text-amber-100 shadow-2xs'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-[#EBF3FA] hover:text-[#233B5D]'
                      }`}
                    >
                      {date} ({count})
                    </button>
                  );
                })}
              </div>

              {/* Sorting Control */}
              <div className="flex items-center gap-1.5 shrink-0">
                <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />
                <span className="text-[11px] text-slate-400 font-bold">ترتيب:</span>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as any)}
                  aria-label="ترتيب أوامر الشغل"
                  className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1 font-bold cursor-pointer text-slate-700 dark:text-slate-200"
                >
                  <option value="delivery_asc">الأقرب موعد تسليم أولاً</option>
                  <option value="delivery_desc">الأبعد موعد تسليم</option>
                  <option value="contract_desc">الأحدث تاريخ تعاقد</option>
                  <option value="order_number">رقم أمر الشغل</option>
                </select>
              </div>
            </div>
          </div>

          {/* PRODUCTION STAGE FILTERS BAR */}
          <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none pt-2 pb-1 px-1 border-t border-slate-200/60 dark:border-slate-800">
            <span className="text-[11px] font-black text-purple-900 dark:text-purple-300 shrink-0 flex items-center gap-1 ml-1">
              <Activity className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
              <span>مرحلة الورشة:</span>
            </span>

            <button
              onClick={() => setSelectedStage('all')}
              className={`px-2.5 py-1 text-xs font-bold rounded-lg cursor-pointer transition-colors shrink-0 ${
                selectedStage === 'all'
                  ? 'bg-purple-950 text-purple-200 font-black shadow-2xs'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
            >
              كل المراحل
            </button>

            {[
              { id: 'لم يبدأ', label: 'لم يبدأ' },
              { id: 'نجارة عفش', label: 'نجارة عفش' },
              { id: 'نجارة انتريهات', label: 'نجارة انتريهات' },
              { id: 'خدمة وتجهيز', label: 'خدمة وتجهيز' },
              { id: 'كابينة أستر', label: 'كابينة أستر' },
              { id: 'كابينة دوكو', label: 'كابينة دوكو' },
              { id: 'تنجيد', label: 'تنجيد' },
              { id: 'تشطيب وتغليف', label: 'تشطيب وتغليف' },
              { id: 'جاهز للتسليم', label: 'جاهز للتسليم' },
            ].map((stg) => (
              <button
                key={stg.id}
                onClick={() => setSelectedStage(stg.id)}
                className={`px-2.5 py-1 text-xs font-bold rounded-lg cursor-pointer transition-colors shrink-0 whitespace-nowrap ${
                  selectedStage === stg.id
                    ? 'bg-purple-800 text-purple-100 shadow-2xs font-black'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900'
                }`}
              >
                {stg.label}
              </button>
            ))}
          </div>

        </div>

        {/* ROW 2: STATUS TABS & ACTIONS */}
        <div className="p-2 sm:p-3 bg-slate-50/80 dark:bg-slate-850 px-3 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          
          {/* Active Workshop Status Filters */}
          <div className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-xl overflow-x-auto scrollbar-none max-w-full snap-x">
            {['الكل', 'مسودة', 'قيد التشغيل', 'تم التنفيذ'].map((filter) => {
              const isActive = activeFilter === filter;
              return (
                <button
                  key={filter}
                  onClick={() => setActiveFilter(filter)}
                  className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all whitespace-nowrap cursor-pointer shrink-0 min-h-[32px] snap-start ${
                    isActive
                      ? 'bg-white dark:bg-slate-900 text-[#16253B] dark:text-[#8CB4D9] shadow-2xs font-black'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                  }`}
                >
                  {filter === 'الكل' ? 'الجارية بالورش' : filter}
                </button>
              );
            })}
          </div>

          {/* Results Summary & Lifecycle Shortcuts */}
          <div className="flex items-center justify-between sm:justify-end w-full sm:w-auto gap-2 sm:gap-2.5 pt-1.5 sm:pt-0 border-t sm:border-t-0 border-slate-200/60 dark:border-slate-800 flex-wrap">
            <span className="text-[10px] sm:text-xs font-bold text-slate-500 dark:text-slate-400 tabular-nums">
              عرض <strong className="text-[#233B5D] dark:text-[#8CB4D9] font-mono text-sm">{uniqueFilteredOrders.length}</strong> من <span className="font-mono">{queueOrdersForIndex.length}</span>
              {viewMode === 'grouped' && monthOrderGroups.length > 0 && (
                <> · <span>{monthOrderGroups.length} شهر</span></>
              )}
            </span>

            <div className="flex items-center gap-2 flex-wrap">
              {viewMode === 'grouped' && monthOrderGroups.length > 1 && (
                <button
                  type="button"
                  onClick={handleToggleCollapseAll}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  {allGroupsCollapsed ? (
                    <>
                      <ChevronDown className="w-3.5 h-3.5" />
                      <span>فتح كل الشهور</span>
                    </>
                  ) : (
                    <>
                      <ChevronUp className="w-3.5 h-3.5" />
                      <span>طي كل الشهور</span>
                    </>
                  )}
                </button>
              )}

              {onOpenDeliveries && (
                <button
                  type="button"
                  onClick={onOpenDeliveries}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold text-indigo-800 dark:text-indigo-200 bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 hover:bg-indigo-100 transition-colors cursor-pointer shrink-0"
                  title="الانتقال إلى سجل التسليمات للأوامر الخارجة من المصنع"
                >
                  <PackageCheck className="w-3.5 h-3.5" />
                  <span>التسليمات ({deliveredQueueCount})</span>
                </button>
              )}

              {onOpenArchive && (
                <button
                  type="button"
                  onClick={onOpenArchive}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-200 transition-colors cursor-pointer shrink-0"
                  title="فتح الأرشيف والسجل التاريخي للمصنع"
                >
                  <Archive className="w-3.5 h-3.5" />
                  <span>الأرشيف ({archivedQueueCount})</span>
                </button>
              )}

              {hasActiveFilters && (
                <button
                  onClick={handleResetFilters}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/60 hover:bg-rose-100 transition-colors cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>إلغاء الفلاتر</span>
                </button>
              )}

              {onAddBatchOrders && hasPerm('order:create') && (
                <button
                  onClick={() => setIsBatchImportOpen(true)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-[#233B5D] dark:text-blue-200 bg-[#EBF3FA] hover:bg-blue-100 dark:bg-slate-800 border border-[#4B83B8]/40 dark:border-slate-700 transition-colors cursor-pointer shrink-0"
                  title="استيراد وتوزيع أوامر الشغل والعملاء تلقائياً"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-[#4B83B8]" />
                  <span className="hidden xs:inline">استيراد وفرز</span>
                  <span className="xs:hidden">استيراد</span>
                </button>
              )}
            </div>
          </div>

        </div>

        {/* ACTIVE FILTER SUMMARY ROW (Clean typographic chips) */}
        {hasActiveFilters && (
          <div className="px-4 py-2 bg-amber-50/60 dark:bg-amber-950/20 border-t border-amber-200/40 dark:border-amber-900/30 flex flex-wrap items-center gap-2 text-xs">
            <span className="font-bold text-amber-950 dark:text-amber-300 text-[11px]">الفلاتر النشطة:</span>

            {customerNameSearch && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-white dark:bg-slate-800 border border-amber-300 text-amber-900 dark:text-amber-200 font-bold">
                العميل: {customerNameSearch}
                <button onClick={() => setCustomerNameSearch('')} className="hover:text-rose-600 cursor-pointer">
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}

            {selectedCategory !== 'all' && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-amber-100 dark:bg-amber-950/80 border border-amber-400 text-amber-950 dark:text-amber-200 font-black">
                {renderCategoryIcon(FURNITURE_CATEGORIES.find((c) => c.id === selectedCategory)?.iconType || '', 'w-3.5 h-3.5 text-amber-700')}
                <span>النوع: {FURNITURE_CATEGORIES.find((c) => c.id === selectedCategory)?.name}</span>
                <button onClick={() => setSelectedCategory('all')} className="hover:text-rose-600 cursor-pointer">
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}

            {selectedYear !== 'all' && selectedMonth === 'all' && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-white dark:bg-slate-800 border border-amber-300 text-amber-900 dark:text-amber-200 font-bold tabular-nums">
                السنة: {selectedYear}
                <button onClick={() => handleSelectYear('all')} className="hover:text-rose-600 cursor-pointer">
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}

            {selectedMonth !== 'all' && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-white dark:bg-slate-800 border border-amber-300 text-amber-900 dark:text-amber-200 font-bold">
                الشهر: {selectedMonth === 'unscheduled' ? 'بدون تاريخ محدد' : formatMonthYearArabic(selectedMonth)}
                <button onClick={() => handleSelectMonth('all')} className="hover:text-rose-600 cursor-pointer">
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}

            {deliveryDateFilter && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-white dark:bg-slate-800 border border-amber-300 text-amber-900 dark:text-amber-200 font-bold font-mono tabular-nums">
                التاريخ: {deliveryDateFilter}
                <button onClick={() => setDeliveryDateFilter('')} className="hover:text-rose-600 cursor-pointer">
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}

            {generalSearch && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-white dark:bg-slate-800 border border-amber-300 text-amber-900 dark:text-amber-200 font-bold">
                كلمة البحث: {generalSearch}
                <button onClick={() => setGeneralSearch('')} className="hover:text-rose-600 cursor-pointer">
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}

            {activeFilter !== 'الكل' && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-white dark:bg-slate-800 border border-amber-300 text-amber-900 dark:text-amber-200 font-bold">
                الحالة: {activeFilter}
                <button onClick={() => setActiveFilter('الكل')} className="hover:text-rose-600 cursor-pointer">
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}
          </div>
        )}

      </div>

      {/* Orders View: Grouped by Month & Year OR Flat Grid */}
      {uniqueFilteredOrders.length === 0 ? (
        <div className="text-center py-16 bg-white dark:bg-slate-900 rounded-2xl border border-dashed border-slate-300 dark:border-slate-800 space-y-3">
          <Filter className="w-12 h-12 text-slate-300 mx-auto" />
          <h3 className="text-base font-extrabold text-slate-800 dark:text-slate-200">
            لا توجد أوامر شغل تطابق معايير البحث والفلترة
          </h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            تأكد من كتابة اسم العميل بشكل صحيح أو جرب اختيار سنة أو شهر آخر أو الضغط على إلغاء الفلاتر.
          </p>
          <button
            onClick={handleResetFilters}
            className="px-4 py-2 text-xs font-bold bg-amber-800 text-white rounded-xl hover:bg-amber-700 transition-colors cursor-pointer inline-flex items-center gap-1.5"
          >
            <span>إعادة عرض جميع الأوامر</span>
          </button>
        </div>
      ) : (() => {
        const renderOrderCard = (ord: JobOrderPopulated) => {
          const ordCategory = getOrderCategory(ord);
          const catInfo = getCategoryBadge(ordCategory);
          const canEditThisOrder =
            userProfile?.role === 'admin' ||
            userProfile?.role === 'operations' ||
            (userProfile?.role === 'sales' && ord.status === 'Draft');
          const canChangeStage = hasPerm('order:update_stage');
          const canArchiveOrder = hasPerm('order:update_production_fields');
          const canDeleteOrder = canCancelOrder(userProfile);
          const canManageStatus =
            userProfile?.role === 'admin' ||
            userProfile?.role === 'operations' ||
            userProfile?.role === 'accounting';

          const statusGradient =
            ord.status === 'Draft'
              ? 'from-slate-500 via-slate-400 to-slate-600'
              : ord.status === 'قيد التشغيل'
              ? 'from-[#233B5D] via-[#4B83B8] to-[#C6A355]'
              : ord.status === 'تم التنفيذ'
              ? 'from-emerald-600 via-teal-500 to-emerald-500'
              : 'from-blue-600 via-indigo-500 to-indigo-700';

          return (
            <div
              key={ord.id}
              className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs hover:shadow-xl hover:shadow-slate-900/5 hover:border-[#4B83B8]/80 dark:hover:border-[#4B83B8]/60 card-motion flex flex-col justify-between overflow-hidden group relative"
            >
              {/* Dynamic Top Gradient Accent Strip */}
              <div className={`absolute top-0 inset-x-0 h-1.5 bg-gradient-to-r ${statusGradient} opacity-90 transition-opacity duration-300 group-hover:opacity-100`} />

              <div>
                {/* Order Top Banner */}
                <div className="p-4 bg-slate-50/90 dark:bg-slate-800/60 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-mono text-xs font-black px-2.5 py-1 rounded-lg bg-[#16253B] text-white shadow-2xs tracking-wider tabular-nums shrink-0">
                      {ord.order_number}
                    </span>
                    <span className="text-[11px] font-extrabold font-mono text-slate-700 dark:text-slate-300 truncate tabular-nums">
                      {ord.room_model_code}
                    </span>
                  </div>

                  <span className={`px-3 py-1 rounded-full text-xs font-extrabold border shadow-2xs ${getStatusStyle(ord.status)} shrink-0`}>
                    {ord.status === 'Draft' ? 'مسودة' : ord.status}
                  </span>
                </div>

                {/* Card Body */}
                <div className="p-5 space-y-4">
                  {/* General Specs Title + Clean Typographic Metadata Line */}
                  <div className="space-y-1.5">
                    <h3 className="text-sm font-black text-slate-900 dark:text-slate-100 group-hover:text-[#233B5D] dark:group-hover:text-[#8CB4D9] transition-colors line-clamp-2 leading-relaxed">
                      {ord.general_specs}
                    </h3>
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold text-slate-500 dark:text-slate-400">
                      {catInfo && <span>{catInfo.shortName}</span>}
                      {catInfo && <span>·</span>}
                      <span className="text-[#233B5D] dark:text-[#8CB4D9]">
                        {ord.current_stage || 'لم يبدأ'}
                      </span>
                      {ord.delivery_receipt_number && (
                        <>
                          <span>·</span>
                          <span className="text-emerald-700 dark:text-emerald-400 font-mono">
                            إقرار {ord.delivery_receipt_number}
                          </span>
                        </>
                      )}
                      {ord.updated_at && ord.created_at && ord.updated_at !== ord.created_at && (
                        <>
                          <span>·</span>
                          <span className="text-amber-700 dark:text-amber-400">معدّل</span>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Customer Info Card */}
                  <div className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800 transition-colors">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-7 h-7 rounded-full bg-[#233B5D]/15 text-[#233B5D] dark:text-[#8CB4D9] flex items-center justify-center font-black text-xs shrink-0">
                          {ord.customer?.name ? ord.customer.name.slice(0, 1) : <User className="w-3.5 h-3.5" />}
                        </div>
                        <span className="font-extrabold text-slate-900 dark:text-slate-100 text-sm tracking-tight truncate">
                          {ord.customer?.name || 'عميل غير مسجل'}
                        </span>
                      </div>
                      <span className="text-xs text-[#233B5D] dark:text-blue-200 font-bold font-mono bg-white dark:bg-slate-800 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 shadow-2xs tabular-nums shrink-0">
                        {ord.customer?.phone || 'بدون هاتف'}
                      </span>
                    </div>
                  </div>

                  {/* Specs Snapshot */}
                  <div className="grid grid-cols-1 gap-2 text-xs text-slate-600 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-850/60 p-2.5 rounded-xl border border-slate-200/60 dark:border-slate-800">
                    <div className="flex items-center gap-2">
                      <div className="p-1 rounded bg-[#EBF3FA] dark:bg-slate-800 text-[#233B5D] dark:text-[#8CB4D9] shrink-0">
                        <Ruler className="w-3.5 h-3.5" />
                      </div>
                      <span className="truncate">
                        المقاسات: <strong className="font-mono text-slate-900 dark:text-slate-100 font-bold">{ord.job_details?.dimensions_cm || 'حسب الكارت المعتمد'}</strong>
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <div className="p-1 rounded bg-[#EBF3FA] dark:bg-slate-800 text-[#233B5D] dark:text-[#8CB4D9] shrink-0">
                        <Scissors className="w-3.5 h-3.5" />
                      </div>
                      <span className="truncate">
                        التنجيد: <strong className="text-slate-900 dark:text-slate-100 font-bold">{ord.job_details?.fabric_source || ord.job_details?.color_code || 'كما بالمعرض'}</strong>
                      </span>
                    </div>
                  </div>

                  {/* Contract & Delivery Schedule Dates + Due Countdown */}
                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2">
                      <div className="p-1.5 rounded-lg bg-[#EBF3FA] dark:bg-slate-800 text-[#233B5D] dark:text-[#8CB4D9] shadow-2xs">
                        <Calendar className="w-4 h-4" />
                      </div>
                      <div className="flex items-center gap-3">
                        <div>
                          <span className="text-[10px] text-slate-400 font-bold block leading-none">تعاقد:</span>
                          <strong className="font-mono text-[11px] font-bold text-slate-600 dark:text-slate-300 tabular-nums">
                            {normalizeIsoDate(ord.contract_date) || ord.contract_date || '—'}
                          </strong>
                        </div>
                        <span className="text-slate-300 dark:text-slate-700">|</span>
                        <div>
                          <span className="text-[10px] text-slate-400 font-bold block leading-none">الاستلام:</span>
                          <strong className="font-mono text-xs font-black text-slate-900 dark:text-slate-100 tabular-nums">
                            {normalizeIsoDate(ord.delivery_date) || ord.delivery_date || '—'}
                          </strong>
                        </div>
                      </div>
                    </div>

                    <div className="tabular-nums">
                      {getDeliveryBadge(ord.delivery_date)}
                    </div>
                  </div>
                </div>
              </div>

              {/* Card Footer Actions (RBAC Enforced) */}
              <div className="p-3 bg-slate-50/95 dark:bg-slate-800/80 border-t border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-2 flex-wrap">
                <button
                  onClick={() => onSelectOrder(ord)}
                  className="flex-1 flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-black text-white bg-gradient-to-r from-[#16253B] via-[#233B5D] to-[#1E3352] hover:from-[#1E3352] hover:to-[#16253B] shadow-sm hover:shadow-md transition-all cursor-pointer active:scale-95 group/btn"
                >
                  <Eye className="w-4 h-4 text-[#C6A355] transition-transform duration-200 group-hover/btn:scale-110" />
                  <span>كارت الورشة</span>
                </button>

                {canEditThisOrder && (
                  <button
                    onClick={() => onEditOrder(ord)}
                    className="flex items-center justify-center gap-1 px-3 py-2.5 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 transition-all cursor-pointer active:scale-95 shadow-2xs"
                    title="تعديل بيانات ومواصفات الأمر"
                  >
                    <Edit3 className="w-3.5 h-3.5 text-[#233B5D] dark:text-[#8CB4D9]" />
                    <span>تعديل</span>
                  </button>
                )}

                {onOpenDeliveryReceipt && hasPerm('delivery:manage') && (
                  <button
                    onClick={() => onOpenDeliveryReceipt(ord)}
                    aria-label={`إقرار استلام العميل لأمر ${ord.order_number}`}
                    className={`flex items-center justify-center gap-1 px-3 py-2.5 rounded-xl text-xs font-black transition-all cursor-pointer active:scale-95 shadow-2xs border ${
                      ord.delivery_receipt_number
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-300 hover:bg-emerald-100 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-700'
                        : 'bg-white text-emerald-700 border-emerald-200 hover:bg-emerald-50 dark:bg-slate-800 dark:text-emerald-300 dark:border-emerald-800'
                    }`}
                    title={
                      ord.delivery_receipt_number
                        ? `عرض إقرار الاستلام المرتبط (${ord.delivery_receipt_number})`
                        : 'إصدار وربط إقرار استلام العميل لهذا الأمر'
                    }
                  >
                    <FileCheck className="w-3.5 h-3.5" />
                    <span>{ord.delivery_receipt_number ? 'الإقرار' : 'إقرار استلام'}</span>
                  </button>
                )}

                <div className="flex items-center gap-1 flex-wrap">
                  {ord.status === 'Draft' ? (
                    canApproveDraft(userProfile) && (
                      <button
                        type="button"
                        onClick={() => onUpdateStatus(ord.id, 'قيد التشغيل')}
                        className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl text-[11px] font-black bg-emerald-600 hover:bg-emerald-700 text-white shadow-2xs cursor-pointer"
                        title="اعتماد المسودة وتحويلها للتشغيل"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>اعتماد</span>
                      </button>
                    )
                  ) : (
                    canManageStatus && (
                      <select
                        value={ord.status}
                        onChange={async (e) => {
                          const targetStatus = e.target.value as OrderStatus;
                          const transition = isValidStatusTransition(ord.status, targetStatus, userProfile);
                          if (!transition.allowed) {
                            showToast(transition.error || 'انتقال الحالة غير مصرح به لهذا الدور', 'error');
                            return;
                          }
                          if (targetStatus === 'تسليم' && ord.status !== 'تسليم') {
                            const ok = await confirmAction({
                              title: `تأكيد تسليم الأمر ${ord.order_number}`,
                              message:
                                'بمجرد تأكيد التسليم، سيختفي الأمر تلقائياً من طابور أوامر الشغل الجارية وينتقل إلى "التسليمات" لمتابعة إقرار الاستلام وتحصيل باقي الحساب قبل الأرشفة.',
                              confirmLabel: 'تأكيد التسليم والنقل',
                              tone: 'primary',
                            });
                            if (!ok) return;
                          }
                          onUpdateStatus(ord.id, targetStatus);
                        }}
                        aria-label="تغيير حالة الأمر"
                        className="text-[11px] bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-2 py-2 font-black cursor-pointer text-slate-800 dark:text-slate-200 focus:ring-2 focus:ring-[#4B83B8]/50 shadow-2xs hover:border-[#4B83B8] transition-colors"
                        title="تغيير حالة الأمر"
                      >
                        <option value="قيد التشغيل">قيد التشغيل</option>
                        <option value="تم التنفيذ">تم التنفيذ</option>
                        <option value="تسليم">تسليم</option>
                      </select>
                    )
                  )}

                  {onUpdateStage && canChangeStage && (
                    <select
                      value={ord.current_stage || 'لم يبدأ'}
                      onChange={(e) => onUpdateStage(ord.id, e.target.value as ProductionStage)}
                      aria-label="تغيير مرحلة الورشة والإنتاج"
                      className="text-[11px] bg-purple-50 dark:bg-purple-950/80 border border-purple-300 dark:border-purple-800 rounded-xl px-2 py-2 font-black cursor-pointer text-purple-950 dark:text-purple-200 focus:ring-2 focus:ring-purple-500/50 shadow-2xs hover:border-purple-400 transition-colors"
                      title="تغيير مرحلة الورشة والإنتاج الحالية"
                    >
                      <option value="لم يبدأ">لم يبدأ</option>
                      <option value="نجارة عفش">نجارة عفش</option>
                      <option value="نجارة انتريهات">نجارة انتريهات</option>
                      <option value="خدمة وتجهيز">خدمة وتجهيز</option>
                      <option value="كابينة أستر">كابينة أستر</option>
                      <option value="كابينة دوكو">كابينة دوكو</option>
                      <option value="تنجيد">تنجيد</option>
                      <option value="تشطيب وتغليف">تشطيب وتغليف</option>
                      <option value="جاهز للتسليم">جاهز للتسليم</option>
                    </select>
                  )}

                  {canDeleteOrder && (
                    <button
                      onClick={() => setOrderToDelete(ord)}
                      aria-label="حذف أمر الشغل"
                      className="p-2 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer active:scale-90"
                      title="حذف الأمر"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}

                  {onUpdateArchiveStatus && canArchiveOrder && (
                    <button
                      onClick={() => onUpdateArchiveStatus(ord.id, !ord.is_archived)}
                      className={`p-2 rounded-xl transition-all cursor-pointer active:scale-90 ${
                        ord.is_archived
                          ? 'text-emerald-700 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:text-emerald-300'
                          : 'text-[#233B5D] bg-[#EBF3FA] hover:bg-blue-100 dark:bg-slate-800 dark:text-blue-300'
                      }`}
                      title={ord.is_archived ? 'استعادة من الأرشيف' : 'أرشفة أمر الشغل'}
                    >
                      <Archive className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        };

        if (viewMode === 'grid') {
          return (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {uniqueFilteredOrders.map(renderOrderCard)}
            </div>
          );
        }

        const canViewFinance = hasPerm('finance:read');
        const axisLabel = dateAxis === 'contract' ? 'حسب تاريخ التعاقد' : 'حسب موعد التسليم';

        return (
          <div className="space-y-8">
            {monthOrderGroups.map((group) => {
              const isCollapsed = Boolean(collapsedMonths[group.monthKey]);
              const isFocusedMonth = selectedMonth === group.monthKey;

              return (
                <section key={group.monthKey} className="space-y-4">
                  {/* Month-Year Operational Section Header */}
                  <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <button
                        type="button"
                        onClick={() => toggleMonthCollapse(group.monthKey)}
                        className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-[#EBF3FA] text-[#233B5D] dark:text-[#8CB4D9] transition-colors cursor-pointer shrink-0"
                        aria-label={isCollapsed ? `فتح أوامر ${group.label}` : `طي أوامر ${group.label}`}
                      >
                        {isCollapsed ? (
                          <ChevronDown className="w-4 h-4" />
                        ) : (
                          <ChevronUp className="w-4 h-4" />
                        )}
                      </button>

                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="text-base font-black text-slate-900 dark:text-slate-100">
                            {group.label}
                          </h3>
                          <span className="text-xs font-bold text-slate-400">·</span>
                          <span className="text-xs font-extrabold text-[#233B5D] dark:text-[#8CB4D9] tabular-nums">
                            {group.count} أمر
                          </span>
                          <span className="text-xs text-slate-400">·</span>
                          <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                            {axisLabel}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                          <span>قيد التشغيل: {group.inProgressCount}</span>
                          <span>·</span>
                          <span className="text-emerald-700 dark:text-emerald-400">
                            تم التنفيذ: {group.readyCount}
                          </span>
                          {group.draftCount > 0 && (
                            <>
                              <span>·</span>
                              <span>مسودة: {group.draftCount}</span>
                            </>
                          )}
                          {group.overdueCount > 0 && (
                            <>
                              <span>·</span>
                              <span className="text-rose-600 dark:text-rose-400 font-black">
                                مستحق: {group.overdueCount}
                              </span>
                            </>
                          )}
                          {canViewFinance && (
                            <>
                              <span>·</span>
                              <span className="text-slate-700 dark:text-slate-300 font-mono">
                                القيمة: {group.totalValue.toLocaleString('en-US')} ج.م
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleSelectMonth(isFocusedMonth ? 'all' : group.monthKey)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer border ${
                          isFocusedMonth
                            ? 'bg-[#233B5D] text-white border-[#233B5D]'
                            : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-[#EBF3FA] hover:text-[#233B5D]'
                        }`}
                      >
                        {isFocusedMonth ? 'عرض جميع الشهور' : 'تركيز على هذا الشهر'}
                      </button>
                    </div>
                  </div>

                  {/* Month Cards Grid */}
                  {!isCollapsed && (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                      {group.orders.map(renderOrderCard)}
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        );
      })()}

      {/* Delete Confirmation Modal */}
      {orderToDelete && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex items-center gap-3 text-rose-600 dark:text-rose-400">
              <div className="p-3 bg-rose-100 dark:bg-rose-950/80 rounded-full">
                <Trash2 className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
                  تأكيد حذف أمر الشغل
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  رقم الأمر: <strong className="font-mono text-amber-700">{orderToDelete.order_number}</strong>
                </p>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 text-xs text-slate-700 dark:text-slate-300 space-y-1.5 border border-slate-200 dark:border-slate-700">
              <p><strong>العميل:</strong> {orderToDelete.customer?.name || 'غير مسجل'}</p>
              <p><strong>المواصفات:</strong> {orderToDelete.general_specs}</p>
              <p className="text-rose-600 dark:text-rose-400 font-bold text-[11px] pt-1">
                * هل أنت متأكد من الحذف النهائي؟ سينمسح الأمر من قاعدة البيانات.
              </p>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                onClick={() => setOrderToDelete(null)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                إلغاء
              </button>
              <button
                onClick={() => {
                  onDeleteOrder(orderToDelete.id);
                  setOrderToDelete(null);
                }}
                className="px-5 py-2 rounded-xl text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 shadow-sm transition-colors cursor-pointer"
              >
                تأكيد الحذف نهائياً
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Batch Import Orders Modal */}
      {isBatchImportOpen && onAddBatchOrders && (
        <BatchOrderImportModal
          isOpen={isBatchImportOpen}
          onClose={() => setIsBatchImportOpen(false)}
          onImport={onAddBatchOrders}
          existingCustomers={customers}
        />
      )}

    </div>
  );
};
