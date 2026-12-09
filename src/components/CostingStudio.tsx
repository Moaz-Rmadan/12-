import React, { useEffect, useMemo, useState } from 'react';
import { Customer, JobOrderPopulated } from '../types';
import {
  AggregatedOrderCostRow,
  aggregateOrdersCosting,
  allocateMonthlyOverheadAcrossBatch,
  allocateSharedExpenseAcrossOrders,
  buildCostingCsv,
  calculateBreakEvenMetrics,
  calculateCostSheetTotals,
  calculateMonthlyOverheadSummary,
  calculateOrderFactoryOverheadShare,
  CategoryCostTemplate,
  COST_BUCKETS,
  CostBucketKey,
  CostLineItem,
  createEmptyCostSheet,
  DEFAULT_CATEGORY_COST_TEMPLATES,
  DEFAULT_FACTORY_OVERHEAD_CONFIG,
  estimateOrderCostFromTemplate,
  FactoryMonthlyOverheadConfig,
  mergeCategoryCostTemplates,
  mergeFactoryOverheadConfig,
  OrderCostSheet,
  OVERHEAD_LINE_DEFS,
  OverheadAbsorptionBasis,
  OverheadGroupKey,
  resolveEffectiveOrderCost,
  SAMPLE_FACTORY_OVERHEAD_CONFIG,
  SharedAllocationMethod,
  sumCostLineItemsByBucket,
} from '../utils/costingEngine';
import { CatalogCategoryId, FurnitureCategory } from '../utils/furnitureCatalog';
import {
  FURNITURE_CATEGORIES,
  getOrderCategory,
  inferOrderBuildType,
  normalizeArabicText,
} from '../utils/furnitureClassifier';
import { printElementById } from '../utils/printHelper';
import { formatMonthYearArabic, getYearMonthsList, normalizeIsoDate } from '../utils/smartSearchEngine';
import { useAuth } from '../contexts/AuthContext';
import { useFeedback } from '../contexts/FeedbackContext';
import {
  Building2,
  Calculator,
  Check,
  CheckSquare,
  Download,
  Edit3,
  Layers,
  Package,
  Plus,
  Printer,
  RotateCcw,
  Save,
  Search,
  Sliders,
  Sparkles,
  Square,
  Trash2,
  User,
  Users,
} from 'lucide-react';

type StudioMode = 'single' | 'customer' | 'batch' | 'overheads';
type BatchBreakdownTab = 'customers' | 'categories' | 'orders';

const OVERHEAD_GROUP_LABELS: Record<OverheadGroupKey, string> = {
  rent: 'إيجارات المصنع والمعرض',
  utilities: 'كهرباء ومياه وغاز',
  payroll: 'رواتب إدارة ومشرفين',
  ops_marketing: 'صيانة وتسويق وإضافي',
};

interface CostingStudioProps {
  orders: JobOrderPopulated[];
  customers: Customer[];
  costTemplates?: Partial<Record<CatalogCategoryId, CategoryCostTemplate>>;
  overheadConfig?: Partial<FactoryMonthlyOverheadConfig>;
  initialOrderId?: string;
  onSaveOrderCostSheet: (orderId: string, costSheet: OrderCostSheet) => Promise<void>;
  onBatchSaveOrderCostSheets: (
    updates: Array<{ orderId: string; costSheet: OrderCostSheet }>
  ) => Promise<void>;
  onSaveCostTemplates?: (
    templates: Record<CatalogCategoryId, CategoryCostTemplate>
  ) => Promise<void>;
  onSaveOverheadConfig?: (config: FactoryMonthlyOverheadConfig) => Promise<void>;
  onOpenWeeklyCosting?: () => void;
}

const LINE_UNITS = ['قطعة', 'لوح', 'متر', 'كيلو', 'لتر', 'يومية', 'طقم', 'رحلة'];

export const CostingStudio: React.FC<CostingStudioProps> = ({
  orders,
  customers,
  costTemplates,
  overheadConfig,
  initialOrderId,
  onSaveOrderCostSheet,
  onBatchSaveOrderCostSheets,
  onSaveCostTemplates,
  onSaveOverheadConfig,
  onOpenWeeklyCosting,
}) => {
  const { userProfile, hasPerm } = useAuth();
  const { showToast } = useFeedback();
  const canEditCosts = hasPerm('finance:update');

  const resolvedTemplates = useMemo(
    () => mergeCategoryCostTemplates(costTemplates),
    [costTemplates]
  );

  const resolvedOverheadConfig = useMemo(
    () => mergeFactoryOverheadConfig(overheadConfig),
    [overheadConfig]
  );

  const customersMap = useMemo(() => {
    const map = new Map<string, Customer>();
    customers.forEach((c) => map.set(c.id, c));
    return map;
  }, [customers]);

  const activeNonArchivedOrders = useMemo(
    () => orders.filter((o) => !o.is_archived),
    [orders]
  );

  // Mode Switcher
  const [mode, setMode] = useState<StudioMode>('single');

  // Factory Monthly Overheads & Absorption State
  const [draftOverhead, setDraftOverhead] = useState<FactoryMonthlyOverheadConfig>(
    () => resolvedOverheadConfig
  );
  const [includeOverhead, setIncludeOverhead] = useState<boolean>(
    () => resolvedOverheadConfig.includeOverheadInProfit
  );
  const [isSavingOverhead, setIsSavingOverhead] = useState(false);
  const [customOverheadLabel, setCustomOverheadLabel] = useState('');
  const [customOverheadAmount, setCustomOverheadAmount] = useState<number>(0);
  const [simOrderPrice, setSimOrderPrice] = useState<number>(100000);

  useEffect(() => {
    setDraftOverhead(resolvedOverheadConfig);
    setIncludeOverhead(resolvedOverheadConfig.includeOverheadInProfit);
  }, [resolvedOverheadConfig]);

  const monthlyOverheadSummary = useMemo(
    () => calculateMonthlyOverheadSummary(draftOverhead),
    [draftOverhead]
  );

  // Portfolio contribution margin baseline for monthly Break-Even analysis
  const portfolioBreakEven = useMemo(() => {
    const agg = aggregateOrdersCosting(activeNonArchivedOrders, {
      customTemplates: resolvedTemplates,
      customersMap,
    });
    const base = calculateBreakEvenMetrics(
      monthlyOverheadSummary.totalMonthlyOverhead,
      agg.totalRevenue,
      agg.totalDirectAndSharedCost
    );
    const targetRev = Math.max(0, Number(draftOverhead.monthlyTargetRevenue) || 0);
    const targetCoveragePct =
      base.breakEvenMonthlyRevenue > 0
        ? Math.round((targetRev / base.breakEvenMonthlyRevenue) * 1000) / 10
        : 100;
    return {
      ...base,
      targetCoveragePct,
    };
  }, [
    activeNonArchivedOrders,
    resolvedTemplates,
    customersMap,
    monthlyOverheadSummary.totalMonthlyOverhead,
    draftOverhead.monthlyTargetRevenue,
  ]);

  const simulatorBreakdown = useMemo(
    () => calculateOrderFactoryOverheadShare(simOrderPrice, draftOverhead),
    [simOrderPrice, draftOverhead]
  );

  // Template Calibration Panel state
  const [showTemplatesDrawer, setShowTemplatesDrawer] = useState(false);
  const [draftTemplates, setDraftTemplates] = useState<Record<CatalogCategoryId, CategoryCostTemplate>>(
    () => resolvedTemplates
  );
  const [savingTemplates, setSavingTemplates] = useState(false);

  useEffect(() => {
    setDraftTemplates(resolvedTemplates);
  }, [resolvedTemplates]);

  // ===========================================================================
  // MODE 1: SINGLE ORDER COSTING STATE
  // ===========================================================================
  const [singleOrderQuery, setSingleOrderQuery] = useState('');
  const [selectedOrderId, setSelectedOrderId] = useState<string>(() => {
    if (initialOrderId && orders.some((o) => o.id === initialOrderId)) {
      return initialOrderId;
    }
    return orders[0]?.id || '';
  });
  const [inputSubMode, setInputSubMode] = useState<'quick' | 'detailed'>('quick');
  const [draftSheet, setDraftSheet] = useState<OrderCostSheet>(() =>
    createEmptyCostSheet('actual', userProfile?.name)
  );
  const [isSavingSingle, setIsSavingSingle] = useState(false);

  // Detailed line item composer state
  const [newItemBucket, setNewItemBucket] = useState<CostBucketKey>('wood_cost');
  const [newItemLabel, setNewItemLabel] = useState('');
  const [newItemQty, setNewItemQty] = useState<number>(1);
  const [newItemUnit, setNewItemUnit] = useState('قطعة');
  const [newItemUnitPrice, setNewItemUnitPrice] = useState<number>(0);

  useEffect(() => {
    if (initialOrderId && orders.some((o) => o.id === initialOrderId)) {
      setSelectedOrderId(initialOrderId);
      setMode('single');
    }
  }, [initialOrderId, orders]);

  const selectedOrder = useMemo(
    () => orders.find((o) => o.id === selectedOrderId) || orders[0] || null,
    [orders, selectedOrderId]
  );

  // Hydrate draftSheet whenever selectedOrder changes
  useEffect(() => {
    if (!selectedOrder) return;
    if (selectedOrder.cost_sheet) {
      setDraftSheet({
        ...createEmptyCostSheet(selectedOrder.cost_sheet.cost_source, userProfile?.name),
        ...selectedOrder.cost_sheet,
        extra_items: Array.isArray(selectedOrder.cost_sheet.extra_items)
          ? selectedOrder.cost_sheet.extra_items
          : [],
      });
    } else {
      setDraftSheet(
        estimateOrderCostFromTemplate(selectedOrder, resolvedTemplates, userProfile?.name)
      );
    }
  }, [selectedOrder?.id, selectedOrder?.cost_sheet, resolvedTemplates, userProfile?.name]);

  const filteredSingleOrders = useMemo(() => {
    const q = normalizeArabicText(singleOrderQuery);
    if (!q) return orders.slice(0, 60);
    return orders
      .filter((o) => {
        const hay = normalizeArabicText(
          `${o.order_number} ${o.customer?.name || ''} ${o.room_model_code} ${o.general_specs || ''}`
        );
        return hay.includes(q);
      })
      .slice(0, 60);
  }, [orders, singleOrderQuery]);

  const singleOverheadBreakdown = useMemo(
    () =>
      includeOverhead
        ? calculateOrderFactoryOverheadShare(selectedOrder?.total_price || 0, draftOverhead)
        : calculateOrderFactoryOverheadShare(0, DEFAULT_FACTORY_OVERHEAD_CONFIG),
    [includeOverhead, selectedOrder?.total_price, draftOverhead]
  );

  const singleTotals = useMemo(
    () =>
      calculateCostSheetTotals(
        draftSheet,
        selectedOrder?.total_price || 0,
        includeOverhead ? singleOverheadBreakdown.totalOverheadShare : 0
      ),
    [draftSheet, selectedOrder?.total_price, includeOverhead, singleOverheadBreakdown.totalOverheadShare]
  );

  const singleCategoryLabel = useMemo(() => {
    if (!selectedOrder) return '';
    const catId = getOrderCategory(selectedOrder);
    return FURNITURE_CATEGORIES.find((c) => c.id === catId)?.name || 'أخرى';
  }, [selectedOrder]);

  const handleApplyTemplateToSingle = () => {
    if (!selectedOrder) return;
    const estimated = estimateOrderCostFromTemplate(
      selectedOrder,
      resolvedTemplates,
      userProfile?.name
    );
    setDraftSheet({
      ...estimated,
      extra_items: draftSheet.extra_items || [],
    });
    showToast('تم تطبيق القالب التقديري للتصنيف. يمكنك تعديل أي خانة وحفظها.', 'info');
  };

  const handleZeroSingleSheet = () => {
    setDraftSheet({
      ...createEmptyCostSheet('actual', userProfile?.name),
      extra_items: [],
    });
  };

  const handleAddDetailedItem = () => {
    if (!newItemLabel.trim() || newItemQty <= 0 || newItemUnitPrice <= 0) {
      showToast('أدخل اسم البند والكمية وسعر الوحدة بشكل صحيح.', 'error');
      return;
    }
    const total = Math.round(newItemQty * newItemUnitPrice);
    const nextItem: CostLineItem = {
      id: `cli-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      bucket: newItemBucket,
      label: newItemLabel.trim(),
      qty: newItemQty,
      unit: newItemUnit,
      unit_price: newItemUnitPrice,
      total,
    };
    const nextItems = [...(draftSheet.extra_items || []), nextItem];
    const bucketSums = sumCostLineItemsByBucket(nextItems);
    setDraftSheet((prev) => ({
      ...prev,
      extra_items: nextItems,
      [newItemBucket]: bucketSums[newItemBucket],
      cost_source: 'actual',
    }));
    setNewItemLabel('');
    setNewItemQty(1);
    setNewItemUnitPrice(0);
  };

  const handleRemoveDetailedItem = (itemId: string) => {
    const removed = (draftSheet.extra_items || []).find((i) => i.id === itemId);
    const nextItems = (draftSheet.extra_items || []).filter((i) => i.id !== itemId);
    const bucketSums = sumCostLineItemsByBucket(nextItems);
    setDraftSheet((prev) => ({
      ...prev,
      extra_items: nextItems,
      ...(removed ? { [removed.bucket]: bucketSums[removed.bucket] } : {}),
    }));
  };

  const handleSaveSingleCost = async () => {
    if (!selectedOrder || !canEditCosts) return;
    setIsSavingSingle(true);
    try {
      const cleanSheet: OrderCostSheet = {
        ...draftSheet,
        cost_source: 'actual',
        updated_at: new Date().toISOString(),
        updated_by: userProfile?.name || userProfile?.email || 'المحاسبة',
      };
      await onSaveOrderCostSheet(selectedOrder.id, cleanSheet);
      showToast(`تم حفظ واعتماد تكلفة الأمر ${selectedOrder.order_number} بنجاح.`, 'success');
    } catch {
      showToast('تعذر حفظ التكلفة. يرجى التحقق من الصلاحيات أو الاتصال.', 'error');
    } finally {
      setIsSavingSingle(false);
    }
  };

  // ===========================================================================
  // MODE 2: SINGLE CUSTOMER BUNDLE COSTING STATE
  // ===========================================================================
  const customerGroups = useMemo(() => {
    const map = new Map<
      string,
      { id: string; name: string; phone: string; orders: JobOrderPopulated[]; totalRevenue: number }
    >();
    orders.forEach((o) => {
      const custId = o.customer_id || o.customer?.id || `unknown-${o.id}`;
      const cust = customersMap.get(custId) || o.customer;
      const entry = map.get(custId) || {
        id: custId,
        name: cust?.name || 'عميل غير مسجل',
        phone: cust?.phone || '',
        orders: [],
        totalRevenue: 0,
      };
      entry.orders.push(o);
      entry.totalRevenue += Number(o.total_price) || 0;
      map.set(custId, entry);
    });
    return Array.from(map.values()).sort(
      (a, b) => b.orders.length - a.orders.length || b.totalRevenue - a.totalRevenue
    );
  }, [orders, customersMap]);

  const [customerSearch, setCustomerSearch] = useState('');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>(
    () => customerGroups[0]?.id || ''
  );
  const [excludedCustomerOrderIds, setExcludedCustomerOrderIds] = useState<Set<string>>(
    () => new Set()
  );
  const [customerSharedExpense, setCustomerSharedExpense] = useState<number>(0);
  const [customerAllocMethod, setCustomerAllocMethod] =
    useState<SharedAllocationMethod>('proportional_revenue');
  const [isSavingCustomerBatch, setIsSavingCustomerBatch] = useState(false);

  const filteredCustomerGroups = useMemo(() => {
    const q = normalizeArabicText(customerSearch);
    if (!q) return customerGroups;
    return customerGroups.filter((g) =>
      normalizeArabicText(`${g.name} ${g.phone}`).includes(q)
    );
  }, [customerGroups, customerSearch]);

  const activeCustomerGroup = useMemo(
    () =>
      customerGroups.find((g) => g.id === selectedCustomerId) ||
      filteredCustomerGroups[0] ||
      customerGroups[0] ||
      null,
    [customerGroups, filteredCustomerGroups, selectedCustomerId]
  );

  useEffect(() => {
    setExcludedCustomerOrderIds(new Set());
    setCustomerSharedExpense(0);
  }, [activeCustomerGroup?.id]);

  const includedCustomerOrders = useMemo(() => {
    if (!activeCustomerGroup) return [];
    return activeCustomerGroup.orders.filter((o) => !excludedCustomerOrderIds.has(o.id));
  }, [activeCustomerGroup, excludedCustomerOrderIds]);

  const customerAggregation = useMemo(
    () =>
      aggregateOrdersCosting(includedCustomerOrders, {
        customTemplates: resolvedTemplates,
        extraSharedExpense: customerSharedExpense,
        allocationMethod: customerAllocMethod,
        customersMap,
        overheadConfig: draftOverhead,
        includeFactoryOverhead: includeOverhead,
      }),
    [
      includedCustomerOrders,
      resolvedTemplates,
      customerSharedExpense,
      customerAllocMethod,
      customersMap,
      draftOverhead,
      includeOverhead,
    ]
  );

  const handleSaveCustomerBundle = async () => {
    if (!canEditCosts || includedCustomerOrders.length === 0) return;
    setIsSavingCustomerBatch(true);
    try {
      const allocs = allocateSharedExpenseAcrossOrders(
        includedCustomerOrders,
        customerSharedExpense,
        customerAllocMethod
      );
      const nowIso = new Date().toISOString();
      const updates = includedCustomerOrders.map((ord) => {
        const { sheet } = resolveEffectiveOrderCost(ord, resolvedTemplates);
        const addShared = allocs.get(ord.id) || 0;
        return {
          orderId: ord.id,
          costSheet: {
            ...sheet,
            shared_allocated_cost: (sheet.shared_allocated_cost || 0) + addShared,
            cost_source: 'actual' as const,
            updated_at: nowIso,
            updated_by: userProfile?.name || 'المحاسبة',
          },
        };
      });
      await onBatchSaveOrderCostSheets(updates);
      setCustomerSharedExpense(0);
      showToast(
        `تم اعتماد وحفظ تكلفة ${updates.length} أمر شغل للعميل "${activeCustomerGroup?.name}".`,
        'success'
      );
    } catch {
      showToast('تعذر حفظ تكاليف العميل المجمعة.', 'error');
    } finally {
      setIsSavingCustomerBatch(false);
    }
  };

  // ===========================================================================
  // MODE 3: MULTI-ORDER / MULTI-CUSTOMER BATCH COSTING STATE
  // ===========================================================================
  const [batchQuery, setBatchQuery] = useState('');
  const [batchCategory, setBatchCategory] = useState<FurnitureCategory>('all');
  const [batchMonth, setBatchMonth] = useState<string>('all');
  const [batchCostFilter, setBatchCostFilter] = useState<'all' | 'actual' | 'estimated'>('all');
  const [selectedBatchOrderIds, setSelectedBatchOrderIds] = useState<Set<string>>(
    () => new Set(activeNonArchivedOrders.slice(0, 10).map((o) => o.id))
  );
  const [batchSharedExpense, setBatchSharedExpense] = useState<number>(0);
  const [batchAllocMethod, setBatchAllocMethod] =
    useState<SharedAllocationMethod>('proportional_revenue');
  const [batchBreakdownTab, setBatchBreakdownTab] = useState<BatchBreakdownTab>('customers');
  const [isSavingMultiBatch, setIsSavingMultiBatch] = useState(false);

  const months2026 = useMemo(() => getYearMonthsList(2026, 'asc'), []);
  const months2027 = useMemo(() => getYearMonthsList(2027, 'asc'), []);
  const otherMonths = useMemo(() => {
    const set = new Set<string>();
    orders.forEach((o) => {
      const norm = normalizeIsoDate(o.contract_date);
      if (norm.length >= 7) {
        const mk = norm.slice(0, 7);
        if (!mk.startsWith('2026-') && !mk.startsWith('2027-')) {
          set.add(mk);
        }
      }
    });
    return Array.from(set).sort().reverse();
  }, [orders]);

  const batchFilteredOrders = useMemo(() => {
    const q = normalizeArabicText(batchQuery);
    return orders.filter((o) => {
      if (batchCategory !== 'all' && getOrderCategory(o) !== batchCategory) {
        return false;
      }
      if (batchMonth !== 'all' && !normalizeIsoDate(o.contract_date).startsWith(batchMonth)) {
        return false;
      }
      if (batchCostFilter === 'actual' && o.cost_sheet?.cost_source !== 'actual') {
        return false;
      }
      if (batchCostFilter === 'estimated' && o.cost_sheet?.cost_source === 'actual') {
        return false;
      }
      if (q) {
        const hay = normalizeArabicText(
          `${o.order_number} ${o.customer?.name || ''} ${o.room_model_code} ${o.general_specs || ''}`
        );
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [orders, batchQuery, batchCategory, batchMonth, batchCostFilter]);

  const selectedBatchOrders = useMemo(
    () => orders.filter((o) => selectedBatchOrderIds.has(o.id)),
    [orders, selectedBatchOrderIds]
  );

  const batchAggregation = useMemo(
    () =>
      aggregateOrdersCosting(selectedBatchOrders, {
        customTemplates: resolvedTemplates,
        extraSharedExpense: batchSharedExpense,
        allocationMethod: batchAllocMethod,
        customersMap,
        overheadConfig: draftOverhead,
        includeFactoryOverhead: includeOverhead,
      }),
    [
      selectedBatchOrders,
      resolvedTemplates,
      batchSharedExpense,
      batchAllocMethod,
      customersMap,
      draftOverhead,
      includeOverhead,
    ]
  );

  const batchRowMap = useMemo(
    () => new Map(batchAggregation.orderRows.map((r) => [r.order.id, r])),
    [batchAggregation.orderRows]
  );

  const previewOverheadMap = useMemo(
    () =>
      includeOverhead
        ? allocateMonthlyOverheadAcrossBatch(batchFilteredOrders, {
            ...draftOverhead,
            // For unchecked preview rows in exact_batch_pool, fall back to revenue_rate preview
            allocationBasis:
              draftOverhead.allocationBasis === 'exact_batch_pool'
                ? 'revenue_rate'
                : draftOverhead.allocationBasis,
          })
        : new Map<string, number>(),
    [includeOverhead, batchFilteredOrders, draftOverhead]
  );

  const handleToggleBatchOrder = (orderId: string) => {
    setSelectedBatchOrderIds((prev) => {
      const next = new Set(prev);
      if (next.has(orderId)) next.delete(orderId);
      else next.add(orderId);
      return next;
    });
  };

  const handleSelectAllFiltered = () => {
    setSelectedBatchOrderIds(new Set(batchFilteredOrders.map((o) => o.id)));
  };

  const handleClearBatchSelection = () => {
    setSelectedBatchOrderIds(new Set());
  };

  const handleApplyAndSaveBatch = async () => {
    if (!canEditCosts || selectedBatchOrders.length === 0) return;
    setIsSavingMultiBatch(true);
    try {
      const allocs = allocateSharedExpenseAcrossOrders(
        selectedBatchOrders,
        batchSharedExpense,
        batchAllocMethod
      );
      const nowIso = new Date().toISOString();
      const updates = selectedBatchOrders.map((ord) => {
        const { sheet } = resolveEffectiveOrderCost(ord, resolvedTemplates);
        const addShared = allocs.get(ord.id) || 0;
        return {
          orderId: ord.id,
          costSheet: {
            ...sheet,
            shared_allocated_cost: (sheet.shared_allocated_cost || 0) + addShared,
            cost_source: 'actual' as const,
            updated_at: nowIso,
            updated_by: userProfile?.name || 'المحاسبة',
          },
        };
      });
      await onBatchSaveOrderCostSheets(updates);
      setBatchSharedExpense(0);
      showToast(
        `تم اعتماد وحفظ التكلفة وتوزيع المصروف المشترك على ${updates.length} أمر شغل بنجاح.`,
        'success'
      );
    } catch {
      showToast('تعذر حفظ دفعة التكاليف.', 'error');
    } finally {
      setIsSavingMultiBatch(false);
    }
  };

  const handleExportCsv = (agg: typeof customerAggregation, prefix: string) => {
    const csv = buildCostingCsv(agg);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${prefix}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleSaveTemplateSettings = async () => {
    if (!onSaveCostTemplates || !canEditCosts) return;
    setSavingTemplates(true);
    try {
      await onSaveCostTemplates(draftTemplates);
      showToast('تم حفظ نسب قوالب التكلفة الافتراضية للمصنع.', 'success');
      setShowTemplatesDrawer(false);
    } catch {
      showToast('تعذر حفظ قوالب التكلفة.', 'error');
    } finally {
      setSavingTemplates(false);
    }
  };

  const handleAddCustomOverheadItem = () => {
    if (!customOverheadLabel.trim() || customOverheadAmount <= 0) {
      showToast('أدخل اسم المصروف الثابت وقيمته الشهرية بشكل صحيح.', 'error');
      return;
    }
    setDraftOverhead((prev) => ({
      ...prev,
      customItems: [
        ...prev.customItems,
        {
          id: `oh-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          label: customOverheadLabel.trim(),
          monthly_amount: Math.round(customOverheadAmount),
        },
      ],
    }));
    setCustomOverheadLabel('');
    setCustomOverheadAmount(0);
  };

  const handleRemoveCustomOverheadItem = (itemId: string) => {
    setDraftOverhead((prev) => ({
      ...prev,
      customItems: prev.customItems.filter((it) => it.id !== itemId),
    }));
  };

  const handleLoadSampleOverhead = () => {
    setDraftOverhead(mergeFactoryOverheadConfig(SAMPLE_FACTORY_OVERHEAD_CONFIG));
    setIncludeOverhead(true);
    showToast(
      'تم تعبئة نموذج مصروفات مصنع استرشادي (156,000 ج.م/شهر). عدّل الأرقام بما يطابق مصنعك ثم اضغط حفظ.',
      'info'
    );
  };

  const handleZeroOverhead = () => {
    setDraftOverhead((prev) => ({
      ...mergeFactoryOverheadConfig(DEFAULT_FACTORY_OVERHEAD_CONFIG),
      monthlyTargetRevenue: prev.monthlyTargetRevenue,
      monthlyTargetOrdersCount: prev.monthlyTargetOrdersCount,
      allocationBasis: prev.allocationBasis,
      includeOverheadInProfit: prev.includeOverheadInProfit,
    }));
  };

  const handleSaveOverheadSettings = async () => {
    if (!onSaveOverheadConfig || !canEditCosts) return;
    setIsSavingOverhead(true);
    try {
      const payload: FactoryMonthlyOverheadConfig = {
        ...mergeFactoryOverheadConfig(draftOverhead),
        includeOverheadInProfit: includeOverhead,
        updatedAt: new Date().toISOString(),
      };
      await onSaveOverheadConfig(payload);
      showToast('تم حفظ مصاريف المصنع الثابتة والمرافق وتفعيلها في التكاليف.', 'success');
    } catch {
      showToast('تعذر حفظ إعدادات المصاريف الثابتة.', 'error');
    } finally {
      setIsSavingOverhead(false);
    }
  };

  // Portfolio-wide quick overview
  const portfolioCostedCount = useMemo(
    () => orders.filter((o) => o.cost_sheet?.cost_source === 'actual').length,
    [orders]
  );

  // Helper to jump from Customer/Batch row straight to Single Order editing
  const handleJumpToOrderCost = (row: AggregatedOrderCostRow) => {
    setSelectedOrderId(row.order.id);
    setMode('single');
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* HEADER CARD & MODE SWITCHER */}
      <div className="no-print bg-white dark:bg-slate-900 rounded-2xl p-5 sm:p-6 border border-slate-200 dark:border-slate-800 shadow-xs space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-[#16253B] text-[#E6C87E] flex items-center justify-center shrink-0">
              <Calculator className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white">
                مركز حساب التكاليف والربحية
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                حساب تكلفة أمر شغل واحد أو تجميعة أوامر عميل أو تشغيلة عدة عملاء · مسعّر فعلياً{' '}
                <span className="font-mono font-bold tabular-nums text-slate-700 dark:text-slate-200">
                  {portfolioCostedCount} / {orders.length}
                </span>{' '}
                أمر
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {onOpenWeeklyCosting && (
              <button
                type="button"
                onClick={onOpenWeeklyCosting}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 transition-colors"
              >
                <Building2 className="w-4 h-4 text-[#4B83B8]" />
                <span>التكاليف الأسبوعية والمخزن والرواتب</span>
              </button>
            )}
            {onSaveCostTemplates && canEditCosts && (
              <button
                type="button"
                onClick={() => setShowTemplatesDrawer((v) => !v)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                  showTemplatesDrawer
                    ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-400 text-amber-900 dark:text-amber-200'
                    : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700'
                }`}
              >
                <Sliders className="w-4 h-4" />
                <span>نسب القوالب الافتراضية</span>
              </button>
            )}
          </div>
        </div>

        {/* 4 Clear Working Modes */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div
            className="inline-flex flex-wrap items-center gap-1.5 p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700"
            role="tablist"
            aria-label="أوضاع حساب التكلفة"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'single'}
              onClick={() => setMode('single')}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-black cursor-pointer whitespace-nowrap shrink-0 ${
                mode === 'single'
                  ? 'bg-[#16253B] text-white shadow-xs'
                  : 'text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-700'
              }`}
            >
              <Package className="w-4 h-4" />
              <span>تكلفة أمر شغل واحد</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={mode === 'customer'}
              onClick={() => setMode('customer')}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-black cursor-pointer whitespace-nowrap shrink-0 ${
                mode === 'customer'
                  ? 'bg-[#16253B] text-white shadow-xs'
                  : 'text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-700'
              }`}
            >
              <User className="w-4 h-4" />
              <span>تجميعة أوامر عميل واحد</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={mode === 'batch'}
              onClick={() => setMode('batch')}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-black cursor-pointer whitespace-nowrap shrink-0 ${
                mode === 'batch'
                  ? 'bg-[#16253B] text-white shadow-xs'
                  : 'text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-700'
              }`}
            >
              <Users className="w-4 h-4" />
              <span>مجموعة أوامر وعدة عملاء</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={mode === 'overheads'}
              onClick={() => setMode('overheads')}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-black cursor-pointer whitespace-nowrap shrink-0 ${
                mode === 'overheads'
                  ? 'bg-[#16253B] text-white shadow-xs'
                  : 'text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-700'
              }`}
            >
              <Building2 className="w-4 h-4" />
              <span>المصاريف الثابتة والمرافق</span>
            </button>
          </div>
        </div>

        {/* Factory Overhead Absorption Toggle Bar (visible in costing modes 1-3) */}
        {mode !== 'overheads' && (
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
            <label
              htmlFor="toggle-include-factory-overhead"
              className="flex items-center gap-2.5 text-xs font-black text-slate-800 dark:text-slate-100 cursor-pointer"
            >
              <input
                id="toggle-include-factory-overhead"
                type="checkbox"
                checked={includeOverhead}
                onChange={(e) => setIncludeOverhead(e.target.checked)}
                className="w-4 h-4 rounded accent-[#16253B] cursor-pointer"
              />
              <span>
                تضمين نصيب الإيجار والمرافق والإدارة في التكلفة
                {monthlyOverheadSummary.totalMonthlyOverhead > 0
                  ? ` (${monthlyOverheadSummary.overheadRateOfRevenuePct}% · ${monthlyOverheadSummary.totalMonthlyOverhead.toLocaleString('en-US')} ج.م/شهر)`
                  : ' (غير مفعّل بأرقام بعد — اضبط مصاريف المصنع الشهرية)'}
              </span>
            </label>

            <button
              type="button"
              onClick={() => setMode('overheads')}
              className="inline-flex items-center gap-1.5 text-xs font-black text-[#233B5D] dark:text-[#8CB4D9] hover:underline cursor-pointer whitespace-nowrap shrink-0"
            >
              <Building2 className="w-3.5 h-3.5" />
              <span>
                {monthlyOverheadSummary.totalMonthlyOverhead > 0
                  ? 'تعديل مصاريف المصنع'
                  : 'إدخال الإيجار والكهرباء والإدارة'}
              </span>
            </button>
          </div>
        )}

        {/* Collapsible Factory Cost Templates Calibrator */}
        {showTemplatesDrawer && (
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-black text-slate-900 dark:text-white">
                  ضبط نسب التكلفة التقديرية القياسية حسب التصنيف
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  تُستخدم تلقائياً لتقدير التكلفة الأولية للأوامر التي لم تُسجل مصروفاتها الفعلية بعد.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setDraftTemplates(mergeCategoryCostTemplates(DEFAULT_CATEGORY_COST_TEMPLATES))}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                >
                  استعادة الافتراضي
                </button>
                <button
                  type="button"
                  disabled={savingTemplates}
                  onClick={handleSaveTemplateSettings}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black cursor-pointer whitespace-nowrap disabled:opacity-60"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{savingTemplates ? 'جاري الحفظ...' : 'حفظ القوالب'}</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {FURNITURE_CATEGORIES.map((cat) => {
                const tpl = draftTemplates[cat.id];
                return (
                  <div
                    key={cat.id}
                    className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2.5"
                  >
                    <div className="text-xs font-black text-slate-800 dark:text-slate-100 truncate">
                      {cat.name}
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label
                          htmlFor={`tpl-ratio-${cat.id}`}
                          className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1"
                        >
                          نسبة التكلفة %
                        </label>
                        <input
                          id={`tpl-ratio-${cat.id}`}
                          type="number"
                          min={20}
                          max={95}
                          value={tpl.targetCostRatioPct}
                          onChange={(e) => {
                            const val = Math.max(20, Math.min(95, Number(e.target.value) || 0));
                            setDraftTemplates((prev) => ({
                              ...prev,
                              [cat.id]: { ...prev[cat.id], targetCostRatioPct: val },
                            }));
                          }}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor={`tpl-custom-${cat.id}`}
                          className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1"
                        >
                          زيادة المخصوص %
                        </label>
                        <input
                          id={`tpl-custom-${cat.id}`}
                          type="number"
                          min={0}
                          max={25}
                          value={tpl.customBuildExtraPct}
                          onChange={(e) => {
                            const val = Math.max(0, Math.min(25, Number(e.target.value) || 0));
                            setDraftTemplates((prev) => ({
                              ...prev,
                              [cat.id]: { ...prev[cat.id], customBuildExtraPct: val },
                            }));
                          }}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100"
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* =================================================================== */}
      {/* VIEW 1: SINGLE JOB ORDER COSTING                                    */}
      {/* =================================================================== */}
      {mode === 'single' && (
        <div className="space-y-6">
          {/* Order Selector Toolbar */}
          <div className="no-print bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
              <div className="lg:col-span-5 space-y-1.5">
                <label
                  htmlFor="single-cost-search"
                  className="block text-xs font-black text-slate-600 dark:text-slate-300"
                >
                  ابحث عن أمر الشغل أو اسم العميل أو الموديل
                </label>
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="single-cost-search"
                    type="text"
                    value={singleOrderQuery}
                    onChange={(e) => setSingleOrderQuery(e.target.value)}
                    placeholder="مثال: JO-2026 أو طلعت أو سفرة فرجينيا..."
                    className="w-full pr-10 pl-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 outline-none focus:border-[#4B83B8]"
                  />
                </div>
              </div>

              <div className="lg:col-span-7 space-y-1.5">
                <label
                  htmlFor="single-cost-order-select"
                  className="block text-xs font-black text-slate-600 dark:text-slate-300"
                >
                  اختر أمر الشغل للحساب ({filteredSingleOrders.length})
                </label>
                <select
                  id="single-cost-order-select"
                  value={selectedOrder?.id || ''}
                  onChange={(e) => setSelectedOrderId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 cursor-pointer outline-none focus:border-[#4B83B8]"
                >
                  {filteredSingleOrders.map((o) => {
                    const statusMark = o.cost_sheet?.cost_source === 'actual' ? '✓ مسعّر فعلي' : 'تقديري';
                    return (
                      <option key={o.id} value={o.id}>
                        {o.order_number} · {o.customer?.name || 'عميل'} · {o.room_model_code} ({statusMark})
                      </option>
                    );
                  })}
                </select>
              </div>
            </div>

            {selectedOrder && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono font-black text-slate-900 dark:text-white">
                    {selectedOrder.order_number}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-bold">{selectedOrder.customer?.name || 'عميل غير مسجل'}</span>
                  <span aria-hidden="true">·</span>
                  <span>{singleCategoryLabel}</span>
                  <span aria-hidden="true">·</span>
                  <span>{inferOrderBuildType(selectedOrder)}</span>
                  <span aria-hidden="true">·</span>
                  <span
                    className={`font-bold ${
                      selectedOrder.cost_sheet?.cost_source === 'actual'
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-amber-700 dark:text-amber-400'
                    }`}
                  >
                    {selectedOrder.cost_sheet?.cost_source === 'actual'
                      ? 'تكلفة فعلية معتمدة'
                      : 'تقدير مبدئي بقالب المصنع (غير محفوظ بعد)'}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleApplyTemplateToSingle}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                    <span>تطبيق قالب التصنيف</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleZeroSingleSheet}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>تصفير</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => printElementById('printable-single-cost-sheet', 'portrait')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>طباعة A4</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {selectedOrder ? (
            <>
              {/* 4 KPI Summary Cards */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
                  <span className="text-xs font-bold text-slate-500 dark:text-slate-400 block">
                    قيمة التعاقد (البيع)
                  </span>
                  <div className="mt-1 flex items-baseline gap-1.5">
                    <span className="text-xl sm:text-2xl font-black font-mono tabular-nums text-slate-900 dark:text-white">
                      {singleTotals.totalRevenue.toLocaleString('en-US')}
                    </span>
                    <span className="text-xs font-bold text-slate-500">ج.م</span>
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 font-mono tabular-nums">
                    محصل: {(Number(selectedOrder.deposit_paid) || 0).toLocaleString('en-US')} ج.م
                  </div>
                </div>

                <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
                  <span className="text-xs font-bold text-slate-500 dark:text-slate-400 block">
                    {singleTotals.factoryOverheadCost > 0
                      ? 'إجمالي التكلفة الشاملة'
                      : 'إجمالي تكلفة التصنيع'}
                  </span>
                  <div className="mt-1 flex items-baseline gap-1.5">
                    <span className="text-xl sm:text-2xl font-black font-mono tabular-nums text-[#233B5D] dark:text-[#8CB4D9]">
                      {singleTotals.totalCost.toLocaleString('en-US')}
                    </span>
                    <span className="text-xs font-bold text-slate-500">ج.م</span>
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 font-mono tabular-nums">
                    {singleTotals.factoryOverheadCost > 0
                      ? `مباشر: ${singleTotals.directAndSharedCost.toLocaleString('en-US')} · ثوابت: ${singleTotals.factoryOverheadCost.toLocaleString('en-US')}`
                      : `نسبة التكلفة: ${singleTotals.costRatioPct}%`}
                  </div>
                </div>

                <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
                  <span className="text-xs font-bold text-slate-500 dark:text-slate-400 block">
                    {singleTotals.factoryOverheadCost > 0
                      ? 'صافي الربح الحقيقي (بعد الثوابت)'
                      : 'صافي ربح الأمر'}
                  </span>
                  <div className="mt-1 flex items-baseline gap-1.5">
                    <span
                      className={`text-xl sm:text-2xl font-black font-mono tabular-nums ${
                        singleTotals.isLoss
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-emerald-700 dark:text-emerald-400'
                      }`}
                    >
                      {singleTotals.grossProfit.toLocaleString('en-US')}
                    </span>
                    <span className="text-xs font-bold text-slate-500">ج.م</span>
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 font-mono tabular-nums">
                    {singleTotals.factoryOverheadCost > 0
                      ? `ربح التشغيل قبل الثوابت: ${singleTotals.contributionProfit.toLocaleString('en-US')} ج.م`
                      : singleTotals.isLoss
                      ? 'تنبيه: التكلفة تتجاوز سعر البيع'
                      : 'ربح تشغيلي إيجابي'}
                  </div>
                </div>

                <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
                  <span className="text-xs font-bold text-slate-500 dark:text-slate-400 block">
                    هامش الربح الصافي
                  </span>
                  <div className="mt-1 flex items-baseline gap-1.5">
                    <span
                      className={`text-xl sm:text-2xl font-black font-mono tabular-nums ${
                        singleTotals.isLoss
                          ? 'text-rose-600 dark:text-rose-400'
                          : singleTotals.profitMarginPct >= 20
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-amber-700 dark:text-amber-400'
                      }`}
                    >
                      {singleTotals.profitMarginPct}%
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 font-mono tabular-nums">
                    خامات: {singleTotals.directMaterialCost.toLocaleString('en-US')} · عمالة:{' '}
                    {singleTotals.laborCost.toLocaleString('en-US')}
                  </div>
                </div>
              </div>

              {/* Millimetric Factory Overhead Absorption Strip */}
              {includeOverhead && singleOverheadBreakdown.totalOverheadShare > 0 && (
                <div className="no-print bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-5 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs sm:text-sm font-black text-slate-900 dark:text-white">
                      <Building2 className="w-4 h-4 text-[#C6A355]" />
                      <span>تحليل نصيب الأمر من الإيجارات والمرافق والإدارة (بالملي)</span>
                    </div>
                    <div className="text-xs font-mono font-black tabular-nums text-[#233B5D] dark:text-[#8CB4D9]">
                      إجمالي المحمّل على الأمر:{' '}
                      {singleOverheadBreakdown.totalOverheadShare.toLocaleString('en-US')} ج.م
                      {draftOverhead.allocationBasis === 'equal_per_order'
                        ? ` (توزيع متساوي ÷ ${draftOverhead.monthlyTargetOrdersCount} أمر)`
                        : ` (${monthlyOverheadSummary.overheadRateOfRevenuePct}% من قيمة التعاقد)`}
                    </div>
                  </div>
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                      <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                        إيجارات المصنع والمعرض
                      </div>
                      <div className="mt-1 text-sm font-black font-mono tabular-nums text-slate-900 dark:text-white">
                        {singleOverheadBreakdown.rentShare.toLocaleString('en-US')} ج.م
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                      <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                        كهرباء ومياه وغاز
                      </div>
                      <div className="mt-1 text-sm font-black font-mono tabular-nums text-slate-900 dark:text-white">
                        {singleOverheadBreakdown.utilitiesShare.toLocaleString('en-US')} ج.م
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                      <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                        رواتب الإدارة والمشرفين
                      </div>
                      <div className="mt-1 text-sm font-black font-mono tabular-nums text-slate-900 dark:text-white">
                        {singleOverheadBreakdown.payrollShare.toLocaleString('en-US')} ج.م
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                      <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                        صيانة وإهلاك وتسويق وإضافي
                      </div>
                      <div className="mt-1 text-sm font-black font-mono tabular-nums text-slate-900 dark:text-white">
                        {singleOverheadBreakdown.opsMarketingShare.toLocaleString('en-US')} ج.م
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Cost Input Workspace (Quick 6 Buckets OR Detailed Line Items) */}
              <div className="no-print bg-white dark:bg-slate-900 rounded-2xl p-5 sm:p-6 border border-slate-200 dark:border-slate-800 shadow-xs space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
                  <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                    <button
                      type="button"
                      onClick={() => setInputSubMode('quick')}
                      className={`px-3.5 py-1.5 rounded-lg text-xs font-black cursor-pointer whitespace-nowrap ${
                        inputSubMode === 'quick'
                          ? 'bg-[#16253B] text-white'
                          : 'text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-700'
                      }`}
                    >
                      الوضع المبسط (6 خانات سريعة)
                    </button>
                    <button
                      type="button"
                      onClick={() => setInputSubMode('detailed')}
                      className={`px-3.5 py-1.5 rounded-lg text-xs font-black cursor-pointer whitespace-nowrap ${
                        inputSubMode === 'detailed'
                          ? 'bg-[#16253B] text-white'
                          : 'text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-700'
                      }`}
                    >
                      الوضع التفصيلي (كمية × سعر) ({draftSheet.extra_items?.length || 0})
                    </button>
                  </div>

                  {canEditCosts && (
                    <button
                      type="button"
                      disabled={isSavingSingle}
                      onClick={handleSaveSingleCost}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-black cursor-pointer whitespace-nowrap shrink-0 shadow-xs disabled:opacity-60"
                    >
                      <Save className="w-4 h-4" />
                      <span>{isSavingSingle ? 'جاري الحفظ...' : 'حفظ واعتماد تكلفة الأمر'}</span>
                    </button>
                  )}
                </div>

                {inputSubMode === 'quick' ? (
                  <div className="space-y-5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                      {COST_BUCKETS.map((bucket) => {
                        const val = Number(draftSheet[bucket.key]) || 0;
                        const sharePct =
                          singleTotals.totalCost > 0
                            ? Math.round((val / singleTotals.totalCost) * 100)
                            : 0;
                        return (
                          <div
                            key={bucket.key}
                            className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-2"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <label
                                htmlFor={`cost-input-${bucket.key}`}
                                className="text-xs font-black text-slate-900 dark:text-slate-100"
                              >
                                {bucket.label}
                              </label>
                              <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                                {sharePct}%
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              {bucket.hint}
                            </p>
                            <div className="relative">
                              <input
                                id={`cost-input-${bucket.key}`}
                                type="number"
                                min={0}
                                step={50}
                                value={val}
                                disabled={!canEditCosts}
                                onChange={(e) =>
                                  setDraftSheet((prev) => ({
                                    ...prev,
                                    [bucket.key]: Math.max(0, Number(e.target.value) || 0),
                                    cost_source: 'actual',
                                  }))
                                }
                                className="w-full pl-12 pr-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-mono font-black tabular-nums text-slate-900 dark:text-white outline-none focus:border-[#4B83B8]"
                              />
                              <span className="text-[11px] font-bold text-slate-400 absolute left-3 top-1/2 -translate-y-1/2">
                                ج.م
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div className="space-y-1.5">
                        <label
                          htmlFor="cost-input-shared"
                          className="block text-xs font-black text-slate-700 dark:text-slate-300"
                        >
                          نصيب مصروف مشترك (شحن مجمع / إضافي)
                        </label>
                        <input
                          id="cost-input-shared"
                          type="number"
                          min={0}
                          value={draftSheet.shared_allocated_cost || 0}
                          disabled={!canEditCosts}
                          onChange={(e) =>
                            setDraftSheet((prev) => ({
                              ...prev,
                              shared_allocated_cost: Math.max(0, Number(e.target.value) || 0),
                              cost_source: 'actual',
                            }))
                          }
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-mono font-bold tabular-nums text-slate-900 dark:text-white outline-none focus:border-[#4B83B8]"
                        />
                      </div>

                      <div className="sm:col-span-2 space-y-1.5">
                        <label
                          htmlFor="cost-input-notes"
                          className="block text-xs font-black text-slate-700 dark:text-slate-300"
                        >
                          ملاحظات التكلفة والفواتير المرجعية
                        </label>
                        <input
                          id="cost-input-notes"
                          type="text"
                          value={draftSheet.notes || ''}
                          disabled={!canEditCosts}
                          onChange={(e) =>
                            setDraftSheet((prev) => ({
                              ...prev,
                              notes: e.target.value,
                            }))
                          }
                          placeholder="مثال: شامل رخام مستورد + فرق مقاس الدولاب 280 سم..."
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 outline-none focus:border-[#4B83B8]"
                        />
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      أضف أي بنود تفصيلية بالكمية والسعر (مثل: ألواح كونتر، أمتار قماش، يوميات صنايعية)، وسيتم تجميعها تلقائياً في البند الرئيسي المقابل.
                    </p>

                    {canEditCosts && (
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 items-end">
                        <div className="sm:col-span-3 space-y-1">
                          <label htmlFor="detail-bucket-select" className="block text-[11px] font-bold text-slate-500">
                            البند الرئيسي
                          </label>
                          <select
                            id="detail-bucket-select"
                            value={newItemBucket}
                            onChange={(e) => setNewItemBucket(e.target.value as CostBucketKey)}
                            className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-900 dark:text-slate-100"
                          >
                            {COST_BUCKETS.map((b) => (
                              <option key={b.key} value={b.key}>
                                {b.shortLabel}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="sm:col-span-3 space-y-1">
                          <label htmlFor="detail-label-input" className="block text-[11px] font-bold text-slate-500">
                            وصف الخامة / الصنعة
                          </label>
                          <input
                            id="detail-label-input"
                            type="text"
                            value={newItemLabel}
                            onChange={(e) => setNewItemLabel(e.target.value)}
                            placeholder="مثال: لوح كونتر أرو"
                            className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-900 dark:text-slate-100"
                          />
                        </div>
                        <div className="sm:col-span-2 space-y-1">
                          <label htmlFor="detail-qty-input" className="block text-[11px] font-bold text-slate-500">
                            الكمية
                          </label>
                          <input
                            id="detail-qty-input"
                            type="number"
                            min={0.5}
                            step={0.5}
                            value={newItemQty}
                            onChange={(e) => setNewItemQty(Math.max(0, Number(e.target.value) || 0))}
                            className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100"
                          />
                        </div>
                        <div className="sm:col-span-1 space-y-1">
                          <label htmlFor="detail-unit-select" className="block text-[11px] font-bold text-slate-500">
                            الوحدة
                          </label>
                          <select
                            id="detail-unit-select"
                            value={newItemUnit}
                            onChange={(e) => setNewItemUnit(e.target.value)}
                            className="w-full px-2 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-900 dark:text-slate-100"
                          >
                            {LINE_UNITS.map((u) => (
                              <option key={u} value={u}>
                                {u}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="sm:col-span-2 space-y-1">
                          <label htmlFor="detail-unitprice-input" className="block text-[11px] font-bold text-slate-500">
                            سعر الوحدة
                          </label>
                          <input
                            id="detail-unitprice-input"
                            type="number"
                            min={0}
                            value={newItemUnitPrice}
                            onChange={(e) =>
                              setNewItemUnitPrice(Math.max(0, Number(e.target.value) || 0))
                            }
                            className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100"
                          />
                        </div>
                        <div className="sm:col-span-1">
                          <button
                            type="button"
                            onClick={handleAddDetailedItem}
                            className="w-full py-2 px-3 rounded-lg bg-[#233B5D] hover:bg-[#1E3352] text-white text-xs font-black cursor-pointer flex items-center justify-center gap-1 whitespace-nowrap"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>إضافة</span>
                          </button>
                        </div>
                      </div>
                    )}

                    {(draftSheet.extra_items || []).length === 0 ? (
                      <div className="text-center py-8 text-xs font-bold text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
                        لا توجد بنود تفصيلية مضافة بعد — أضف أول بند بالأعلى أو عد للوضع المبسط.
                      </div>
                    ) : (
                      <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                        <table className="w-full text-xs">
                          <thead className="bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-black">
                            <tr>
                              <th className="p-2.5 text-right">البند الرئيسي</th>
                              <th className="p-2.5 text-right">الوصف</th>
                              <th className="p-2.5 text-center">الكمية</th>
                              <th className="p-2.5 text-center">سعر الوحدة</th>
                              <th className="p-2.5 text-left">الإجمالي</th>
                              {canEditCosts && <th className="p-2.5 text-center w-12">حذف</th>}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                            {(draftSheet.extra_items || []).map((item) => {
                              const bMeta = COST_BUCKETS.find((b) => b.key === item.bucket);
                              return (
                                <tr key={item.id}>
                                  <td className="p-2.5 font-bold text-slate-600 dark:text-slate-300">
                                    {bMeta?.shortLabel || item.bucket}
                                  </td>
                                  <td className="p-2.5 font-black text-slate-900 dark:text-white">
                                    {item.label}
                                  </td>
                                  <td className="p-2.5 text-center font-mono tabular-nums">
                                    {item.qty} {item.unit}
                                  </td>
                                  <td className="p-2.5 text-center font-mono tabular-nums">
                                    {item.unit_price.toLocaleString('en-US')}
                                  </td>
                                  <td className="p-2.5 text-left font-mono font-black tabular-nums text-slate-900 dark:text-white">
                                    {item.total.toLocaleString('en-US')} ج.م
                                  </td>
                                  {canEditCosts && (
                                    <td className="p-2.5 text-center">
                                      <button
                                        type="button"
                                        onClick={() => handleRemoveDetailedItem(item.id)}
                                        aria-label={`حذف ${item.label}`}
                                        className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    </td>
                                  )}
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}

                    {(draftSheet.extra_items || []).length > 0 && (
                      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 pt-2">
                        {COST_BUCKETS.map((b) => (
                          <div
                            key={b.key}
                            className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2"
                          >
                            <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300 truncate">
                              {b.shortLabel}
                            </span>
                            <span className="text-xs font-mono font-black tabular-nums text-slate-900 dark:text-white">
                              {(Number(draftSheet[b.key]) || 0).toLocaleString('en-US')}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Hidden/Printable A4 Single Order Cost Statement */}
              <div className="hidden print:block">
                <div
                  id="printable-single-cost-sheet"
                  className="bg-white p-8 border-2 border-slate-900 text-slate-900 space-y-5"
                  style={{ direction: 'rtl' }}
                >
                  <div className="flex justify-between items-start border-b-2 border-slate-900 pb-4">
                    <div>
                      <h2 className="text-xl font-black">مصنع النجار فيرنتشر للأثاث</h2>
                      <p className="text-xs font-bold text-slate-600">
                        بيان تحليل تكلفة وربحية أمر شغل ({selectedOrder.order_number})
                      </p>
                    </div>
                    <div className="text-left text-xs font-mono">
                      <div>التاريخ: {new Date().toLocaleDateString('ar-EG')}</div>
                      <div>العميل: {selectedOrder.customer?.name || 'غير مسجل'}</div>
                    </div>
                  </div>
                  <div className="text-xs font-bold">
                    الموديل: {selectedOrder.room_model_code} · التصنيف: {singleCategoryLabel}
                  </div>
                  <table className="w-full border-collapse border border-slate-900 text-xs">
                    <thead>
                      <tr className="bg-slate-200 font-black">
                        <th className="border border-slate-900 p-2 text-right">بند التكلفة</th>
                        <th className="border border-slate-900 p-2 text-left">القيمة (ج.م)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {COST_BUCKETS.map((b) => (
                        <tr key={b.key}>
                          <td className="border border-slate-900 p-2 font-bold">{b.label}</td>
                          <td className="border border-slate-900 p-2 text-left font-mono tabular-nums">
                            {(Number(draftSheet[b.key]) || 0).toLocaleString('en-US')}
                          </td>
                        </tr>
                      ))}
                      {(draftSheet.shared_allocated_cost || 0) > 0 && (
                        <tr>
                          <td className="border border-slate-900 p-2 font-bold">نصيب مصروف مشترك</td>
                          <td className="border border-slate-900 p-2 text-left font-mono tabular-nums">
                            {(draftSheet.shared_allocated_cost || 0).toLocaleString('en-US')}
                          </td>
                        </tr>
                      )}
                      {singleTotals.factoryOverheadCost > 0 && (
                        <tr>
                          <td className="border border-slate-900 p-2 font-bold">
                            نصيب المصاريف الثابتة والمرافق (إيجار:{' '}
                            {singleOverheadBreakdown.rentShare.toLocaleString('en-US')} · مرافق:{' '}
                            {singleOverheadBreakdown.utilitiesShare.toLocaleString('en-US')} · إدارة:{' '}
                            {singleOverheadBreakdown.payrollShare.toLocaleString('en-US')} · صيانة وتسويق:{' '}
                            {singleOverheadBreakdown.opsMarketingShare.toLocaleString('en-US')})
                          </td>
                          <td className="border border-slate-900 p-2 text-left font-mono tabular-nums">
                            {singleTotals.factoryOverheadCost.toLocaleString('en-US')}
                          </td>
                        </tr>
                      )}
                      <tr className="bg-slate-100 font-black">
                        <td className="border border-slate-900 p-2">إجمالي التكلفة</td>
                        <td className="border border-slate-900 p-2 text-left font-mono tabular-nums">
                          {singleTotals.totalCost.toLocaleString('en-US')} ج.م
                        </td>
                      </tr>
                      <tr className="font-black">
                        <td className="border border-slate-900 p-2">سعر التعاقد</td>
                        <td className="border border-slate-900 p-2 text-left font-mono tabular-nums">
                          {singleTotals.totalRevenue.toLocaleString('en-US')} ج.م
                        </td>
                      </tr>
                      <tr className="bg-amber-100 font-black">
                        <td className="border border-slate-900 p-2">
                          صافي الربح ({singleTotals.profitMarginPct}%)
                        </td>
                        <td className="border border-slate-900 p-2 text-left font-mono tabular-nums">
                          {singleTotals.grossProfit.toLocaleString('en-US')} ج.م
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          ) : (
            <div className="bg-white dark:bg-slate-900 p-10 rounded-2xl border border-slate-200 dark:border-slate-800 text-center text-sm font-bold text-slate-500">
              لا توجد أوامر شغل مسجلة حتى الآن.
            </div>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* VIEW 2: SINGLE CUSTOMER BUNDLE COSTING                              */}
      {/* =================================================================== */}
      {mode === 'customer' && (
        <div className="space-y-6">
          {/* Customer Selection & Shared Expense Controls */}
          <div className="no-print bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
              <div className="lg:col-span-4 space-y-1.5">
                <label
                  htmlFor="customer-bundle-search"
                  className="block text-xs font-black text-slate-600 dark:text-slate-300"
                >
                  بحث بالعميل أو الهاتف
                </label>
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="customer-bundle-search"
                    type="text"
                    value={customerSearch}
                    onChange={(e) => setCustomerSearch(e.target.value)}
                    placeholder="اكتب اسم العميل..."
                    className="w-full pr-10 pl-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 outline-none focus:border-[#4B83B8]"
                  />
                </div>
              </div>

              <div className="lg:col-span-4 space-y-1.5">
                <label
                  htmlFor="customer-bundle-select"
                  className="block text-xs font-black text-slate-600 dark:text-slate-300"
                >
                  اختر العميل ({filteredCustomerGroups.length} عميل)
                </label>
                <select
                  id="customer-bundle-select"
                  value={activeCustomerGroup?.id || ''}
                  onChange={(e) => setSelectedCustomerId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 cursor-pointer outline-none focus:border-[#4B83B8]"
                >
                  {filteredCustomerGroups.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name} ({g.orders.length} أمر · {g.totalRevenue.toLocaleString('en-US')} ج.م)
                    </option>
                  ))}
                </select>
              </div>

              <div className="lg:col-span-2 space-y-1.5">
                <label
                  htmlFor="customer-shared-expense"
                  className="block text-xs font-black text-slate-600 dark:text-slate-300"
                >
                  مصروف شحن / تركيب مشترك
                </label>
                <input
                  id="customer-shared-expense"
                  type="number"
                  min={0}
                  step={100}
                  value={customerSharedExpense}
                  onChange={(e) =>
                    setCustomerSharedExpense(Math.max(0, Number(e.target.value) || 0))
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs sm:text-sm font-mono font-black tabular-nums text-slate-900 dark:text-white outline-none focus:border-[#4B83B8]"
                />
              </div>

              <div className="lg:col-span-2 space-y-1.5">
                <label
                  htmlFor="customer-alloc-method"
                  className="block text-xs font-black text-slate-600 dark:text-slate-300"
                >
                  طريقة التوزيع
                </label>
                <select
                  id="customer-alloc-method"
                  value={customerAllocMethod}
                  onChange={(e) =>
                    setCustomerAllocMethod(e.target.value as SharedAllocationMethod)
                  }
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-900 dark:text-slate-100 cursor-pointer"
                >
                  <option value="proportional_revenue">حسب قيمة كل أمر</option>
                  <option value="equal">بالتساوي على الأوامر</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                العميل:{' '}
                <strong className="text-slate-900 dark:text-white">
                  {activeCustomerGroup?.name || '—'}
                </strong>{' '}
                · فعلي معتمد:{' '}
                <span className="font-mono font-bold tabular-nums">
                  {customerAggregation.savedActualCount}
                </span>{' '}
                · تقديري بالقالب:{' '}
                <span className="font-mono font-bold tabular-nums">
                  {customerAggregation.autoEstimatedCount + customerAggregation.savedEstimatedCount}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {canEditCosts && (
                  <button
                    type="button"
                    disabled={isSavingCustomerBatch || includedCustomerOrders.length === 0}
                    onClick={handleSaveCustomerBundle}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>
                      {isSavingCustomerBatch
                        ? 'جاري الاعتماد...'
                        : 'اعتماد وحفظ التكاليف المجمعة للعميل'}
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleExportCsv(customerAggregation, 'customer-costing')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>تصدير CSV</span>
                </button>
                <button
                  type="button"
                  onClick={() => printElementById('printable-customer-cost-report', 'portrait')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#16253B] hover:bg-[#233B5D] text-white text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>طباعة كشف العميل</span>
                </button>
              </div>
            </div>
          </div>

          {/* Customer Aggregation Summary + Table */}
          <AggregationSummaryAndTable
            printableId="printable-customer-cost-report"
            title={`كشف تكلفة وربحية أوامر العميل: ${activeCustomerGroup?.name || ''}`}
            aggregation={customerAggregation}
            allOrdersInScope={activeCustomerGroup?.orders || []}
            isExcluded={(id) => excludedCustomerOrderIds.has(id)}
            onToggleOrder={(id) =>
              setExcludedCustomerOrderIds((prev) => {
                const next = new Set(prev);
                if (next.has(id)) next.delete(id);
                else next.add(id);
                return next;
              })
            }
            onJumpToOrder={handleJumpToOrderCost}
          />
        </div>
      )}

      {/* =================================================================== */}
      {/* VIEW 3: MULTI-ORDER / MULTI-CUSTOMER BATCH COSTING                  */}
      {/* =================================================================== */}
      {mode === 'batch' && (
        <div className="space-y-6">
          {/* Multi-Filter & Shared Expense Toolbar */}
          <div className="no-print bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
              <div className="lg:col-span-4 space-y-1.5">
                <label
                  htmlFor="batch-search-input"
                  className="block text-xs font-black text-slate-600 dark:text-slate-300"
                >
                  بحث في الأوامر والعملاء
                </label>
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="batch-search-input"
                    type="text"
                    value={batchQuery}
                    onChange={(e) => setBatchQuery(e.target.value)}
                    placeholder="ابحث باسم عميل، رقم أمر، موديل..."
                    className="w-full pr-10 pl-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 outline-none focus:border-[#4B83B8]"
                  />
                </div>
              </div>

              <div className="lg:col-span-3 space-y-1.5">
                <label
                  htmlFor="batch-category-select"
                  className="block text-xs font-black text-slate-600 dark:text-slate-300"
                >
                  التصنيف
                </label>
                <select
                  id="batch-category-select"
                  value={batchCategory}
                  onChange={(e) => setBatchCategory(e.target.value as FurnitureCategory)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-900 dark:text-slate-100 cursor-pointer"
                >
                  <option value="all">جميع التصنيفات ({orders.length})</option>
                  {FURNITURE_CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="lg:col-span-2 space-y-1.5">
                <label
                  htmlFor="batch-month-select"
                  className="block text-xs font-black text-slate-600 dark:text-slate-300"
                >
                  شهر التعاقد
                </label>
                <select
                  id="batch-month-select"
                  value={batchMonth}
                  onChange={(e) => setBatchMonth(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-900 dark:text-slate-100 cursor-pointer"
                >
                  <option value="all">كل الشهور</option>
                  <optgroup label="شهور سنة 2026">
                    {months2026.map((m) => (
                      <option key={m} value={m}>
                        {formatMonthYearArabic(m)}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="شهور سنة 2027">
                    {months2027.map((m) => (
                      <option key={m} value={m}>
                        {formatMonthYearArabic(m)}
                      </option>
                    ))}
                  </optgroup>
                  {otherMonths.length > 0 && (
                    <optgroup label="سنوات أخرى">
                      {otherMonths.map((m) => (
                        <option key={m} value={m}>
                          {formatMonthYearArabic(m)}
                        </option>
                      ))}
                    </optgroup>
                  )}
                </select>
              </div>

              <div className="lg:col-span-3 space-y-1.5">
                <label
                  htmlFor="batch-cost-filter"
                  className="block text-xs font-black text-slate-600 dark:text-slate-300"
                >
                  حالة التسعير
                </label>
                <select
                  id="batch-cost-filter"
                  value={batchCostFilter}
                  onChange={(e) =>
                    setBatchCostFilter(e.target.value as 'all' | 'actual' | 'estimated')
                  }
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-900 dark:text-slate-100 cursor-pointer"
                >
                  <option value="all">الكل (فعلي + تقديري)</option>
                  <option value="actual">مسعّر فعلياً فقط</option>
                  <option value="estimated">تقديري (لم يُعتمد بعد)</option>
                </select>
              </div>
            </div>

            {/* Shared Expense + Batch Action Bar */}
            <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
              <div className="flex flex-wrap sm:flex-nowrap items-end gap-2.5 shrink-0">
                <div className="w-full sm:w-52 space-y-1">
                  <label
                    htmlFor="batch-shared-expense"
                    className="block text-xs font-black text-slate-600 dark:text-slate-300"
                  >
                    مصروف مشترك على المحدد (ج.م)
                  </label>
                  <input
                    id="batch-shared-expense"
                    type="number"
                    min={0}
                    step={100}
                    value={batchSharedExpense}
                    onChange={(e) =>
                      setBatchSharedExpense(Math.max(0, Number(e.target.value) || 0))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs sm:text-sm font-mono font-black tabular-nums text-slate-900 dark:text-white"
                  />
                </div>

                <div className="w-full sm:w-32 space-y-1">
                  <label
                    htmlFor="batch-alloc-method"
                    className="block text-xs font-black text-slate-600 dark:text-slate-300"
                  >
                    التوزيع
                  </label>
                  <select
                    id="batch-alloc-method"
                    value={batchAllocMethod}
                    onChange={(e) => setBatchAllocMethod(e.target.value as SharedAllocationMethod)}
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-900 dark:text-slate-100 cursor-pointer"
                  >
                    <option value="proportional_revenue">نسبة السعر</option>
                    <option value="equal">بالتساوي</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={handleSelectAllFiltered}
                  className="px-2.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
                >
                  تحديد الظاهر ({batchFilteredOrders.length})
                </button>
                <button
                  type="button"
                  onClick={handleClearBatchSelection}
                  className="px-2.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
                >
                  إلغاء ({selectedBatchOrders.length})
                </button>
                {canEditCosts && (
                  <button
                    type="button"
                    disabled={isSavingMultiBatch || selectedBatchOrders.length === 0}
                    onClick={handleApplyAndSaveBatch}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>
                      {isSavingMultiBatch
                        ? 'جاري الحفظ...'
                        : `اعتماد وحفظ (${selectedBatchOrders.length})`}
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleExportCsv(batchAggregation, 'batch-costing')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>CSV</span>
                </button>
                <button
                  type="button"
                  onClick={() => printElementById('printable-batch-cost-report', 'portrait')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#16253B] hover:bg-[#233B5D] text-white text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>طباعة A4</span>
                </button>
              </div>
            </div>
          </div>

          {/* Aggregated Metrics across Selected Multi-Customer Batch */}
          <AggregationSummaryCards aggregation={batchAggregation} />

          {/* Breakdown Switcher (By Customer / By Category / Selectable Orders Table) */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
            <div className="no-print flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => setBatchBreakdownTab('customers')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-black cursor-pointer whitespace-nowrap ${
                    batchBreakdownTab === 'customers'
                      ? 'bg-[#16253B] text-white'
                      : 'text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-700'
                  }`}
                >
                  ملخص حسب العميل ({batchAggregation.byCustomer.length})
                </button>
                <button
                  type="button"
                  onClick={() => setBatchBreakdownTab('categories')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-black cursor-pointer whitespace-nowrap ${
                    batchBreakdownTab === 'categories'
                      ? 'bg-[#16253B] text-white'
                      : 'text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-700'
                  }`}
                >
                  ملخص حسب التصنيف ({batchAggregation.byCategory.length})
                </button>
                <button
                  type="button"
                  onClick={() => setBatchBreakdownTab('orders')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-black cursor-pointer whitespace-nowrap ${
                    batchBreakdownTab === 'orders'
                      ? 'bg-[#16253B] text-white'
                      : 'text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-700'
                  }`}
                >
                  تحديد وتفصيل الأوامر ({batchFilteredOrders.length})
                </button>
              </div>

              <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                محدد للحساب: {selectedBatchOrders.length} أمر · {batchAggregation.byCustomer.length}{' '}
                عميل
              </span>
            </div>

            <div id="printable-batch-cost-report" className="space-y-4">
              {batchBreakdownTab === 'customers' && (
                <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-black">
                      <tr>
                        <th className="p-3 text-right">اسم العميل</th>
                        <th className="p-3 text-center">عدد الأوامر</th>
                        <th className="p-3 text-center">فعلي معتمد</th>
                        <th className="p-3 text-left">إجمالي التعاقد</th>
                        <th className="p-3 text-left">إجمالي التكلفة</th>
                        <th className="p-3 text-left">صافي الربح</th>
                        <th className="p-3 text-center">الهامش %</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {batchAggregation.byCustomer.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="p-8 text-center text-slate-400 font-bold">
                            حدد أمر شغل واحد على الأقل من تبويب «تحديد وتفصيل الأوامر» لعرض الملخص.
                          </td>
                        </tr>
                      ) : (
                        batchAggregation.byCustomer.map((c) => (
                          <tr
                            key={c.customerId}
                            className="hover:bg-slate-50 dark:hover:bg-slate-800/40"
                          >
                            <td className="p-3 font-black text-slate-900 dark:text-white">
                              <div>{c.customerName}</div>
                              {c.customerPhone && (
                                <div className="text-[11px] font-mono text-slate-400 tabular-nums">
                                  {c.customerPhone}
                                </div>
                              )}
                            </td>
                            <td className="p-3 text-center font-mono font-bold tabular-nums">
                              {c.orderCount}
                            </td>
                            <td className="p-3 text-center font-mono tabular-nums text-slate-600 dark:text-slate-300">
                              {c.actualCostedCount} / {c.orderCount}
                            </td>
                            <td className="p-3 text-left font-mono font-bold tabular-nums">
                              {c.totalRevenue.toLocaleString('en-US')} ج.م
                            </td>
                            <td className="p-3 text-left font-mono font-bold tabular-nums text-[#233B5D] dark:text-[#8CB4D9]">
                              {c.totalCost.toLocaleString('en-US')} ج.م
                            </td>
                            <td
                              className={`p-3 text-left font-mono font-black tabular-nums ${
                                c.grossProfit < 0
                                  ? 'text-rose-600 dark:text-rose-400'
                                  : 'text-emerald-700 dark:text-emerald-400'
                              }`}
                            >
                              {c.grossProfit.toLocaleString('en-US')} ج.م
                            </td>
                            <td className="p-3 text-center font-mono font-black tabular-nums">
                              {c.profitMarginPct}%
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              )}

              {batchBreakdownTab === 'categories' && (
                <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-black">
                      <tr>
                        <th className="p-3 text-right">التصنيف الرئيسي</th>
                        <th className="p-3 text-center">عدد الأوامر</th>
                        <th className="p-3 text-left">إجمالي المبيعات</th>
                        <th className="p-3 text-left">إجمالي التكلفة</th>
                        <th className="p-3 text-left">صافي الربح</th>
                        <th className="p-3 text-center">الهامش %</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {batchAggregation.byCategory.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="p-8 text-center text-slate-400 font-bold">
                            لا توجد أوامر محددة لعرض توزيع التصنيفات.
                          </td>
                        </tr>
                      ) : (
                        batchAggregation.byCategory.map((cat) => (
                          <tr
                            key={cat.category}
                            className="hover:bg-slate-50 dark:hover:bg-slate-800/40"
                          >
                            <td className="p-3 font-black text-slate-900 dark:text-white">
                              {cat.categoryLabel}
                            </td>
                            <td className="p-3 text-center font-mono font-bold tabular-nums">
                              {cat.orderCount}
                            </td>
                            <td className="p-3 text-left font-mono font-bold tabular-nums">
                              {cat.totalRevenue.toLocaleString('en-US')} ج.م
                            </td>
                            <td className="p-3 text-left font-mono font-bold tabular-nums text-[#233B5D] dark:text-[#8CB4D9]">
                              {cat.totalCost.toLocaleString('en-US')} ج.م
                            </td>
                            <td
                              className={`p-3 text-left font-mono font-black tabular-nums ${
                                cat.grossProfit < 0
                                  ? 'text-rose-600 dark:text-rose-400'
                                  : 'text-emerald-700 dark:text-emerald-400'
                              }`}
                            >
                              {cat.grossProfit.toLocaleString('en-US')} ج.م
                            </td>
                            <td className="p-3 text-center font-mono font-black tabular-nums">
                              {cat.profitMarginPct}%
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              )}

              {batchBreakdownTab === 'orders' && (
                <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-black">
                      <tr>
                        <th className="p-3 text-center w-10">تحديد</th>
                        <th className="p-3 text-right">رقم الأمر / العميل</th>
                        <th className="p-3 text-right">الموديل</th>
                        <th className="p-3 text-left">التعاقد</th>
                        <th className="p-3 text-left">التكلفة</th>
                        <th className="p-3 text-left">صافي الربح</th>
                        <th className="p-3 text-center">الاعتماد</th>
                        <th className="p-3 text-center">تعديل</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {batchFilteredOrders.slice(0, 100).map((ord) => {
                        const isChecked = selectedBatchOrderIds.has(ord.id);
                        const activeRow = batchRowMap.get(ord.id);
                        const { sheet, isSavedActual } = resolveEffectiveOrderCost(
                          ord,
                          resolvedTemplates
                        );
                        const previewOh = previewOverheadMap.get(ord.id) || 0;
                        const totals = activeRow
                          ? activeRow.totals
                          : calculateCostSheetTotals(sheet, ord.total_price, previewOh);
                        const catLabel =
                          FURNITURE_CATEGORIES.find((c) => c.id === getOrderCategory(ord))
                            ?.shortName || 'أخرى';
                        return (
                          <tr
                            key={ord.id}
                            className={`hover:bg-slate-50 dark:hover:bg-slate-800/40 ${
                              isChecked ? 'bg-blue-50/40 dark:bg-slate-800/30' : ''
                            }`}
                          >
                            <td className="p-3 text-center">
                              <button
                                type="button"
                                onClick={() => handleToggleBatchOrder(ord.id)}
                                aria-label={`تحديد الأمر ${ord.order_number}`}
                                className="p-1 text-slate-600 dark:text-slate-300 cursor-pointer"
                              >
                                {isChecked ? (
                                  <CheckSquare className="w-4 h-4 text-[#233B5D] dark:text-[#8CB4D9]" />
                                ) : (
                                  <Square className="w-4 h-4 text-slate-400" />
                                )}
                              </button>
                            </td>
                            <td className="p-3">
                              <div className="font-mono font-black text-slate-900 dark:text-white">
                                {ord.order_number}
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 font-bold">
                                {ord.customer?.name || 'عميل غير مسجل'} · {catLabel}
                              </div>
                            </td>
                            <td className="p-3 font-bold text-slate-700 dark:text-slate-200 max-w-[200px] truncate">
                              {ord.room_model_code}
                            </td>
                            <td className="p-3 text-left font-mono font-bold tabular-nums">
                              {totals.totalRevenue.toLocaleString('en-US')}
                            </td>
                            <td className="p-3 text-left font-mono font-bold tabular-nums text-[#233B5D] dark:text-[#8CB4D9]">
                              {totals.totalCost.toLocaleString('en-US')}
                            </td>
                            <td
                              className={`p-3 text-left font-mono font-black tabular-nums ${
                                totals.isLoss
                                  ? 'text-rose-600 dark:text-rose-400'
                                  : 'text-emerald-700 dark:text-emerald-400'
                              }`}
                            >
                              {totals.grossProfit.toLocaleString('en-US')} ({totals.profitMarginPct}%)
                            </td>
                            <td className="p-3 text-center text-[11px] font-bold">
                              {isSavedActual ? (
                                <span className="text-emerald-700 dark:text-emerald-400">
                                  فعلي معتمد
                                </span>
                              ) : (
                                <span className="text-amber-700 dark:text-amber-400">تقديري</span>
                              )}
                            </td>
                            <td className="p-3 text-center">
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedOrderId(ord.id);
                                  setMode('single');
                                }}
                                aria-label={`تفصيل تكلفة ${ord.order_number}`}
                                className="p-1.5 rounded-lg text-slate-500 hover:text-[#233B5D] dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* VIEW 4: FACTORY FIXED OVERHEADS, UTILITIES & ADMIN POOL             */}
      {/* =================================================================== */}
      {mode === 'overheads' && (
        <div className="space-y-6">
          {/* Action Toolbar */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <h3 className="text-base font-black text-slate-900 dark:text-white">
                المصاريف الثابتة الشهرية للمصنع والمرافق والإدارة
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                سجّل إيجار المصنع والمعرض، الكهرباء، المياه، الغاز، ورواتب الإدارة ليتم تحميل نصيب كل أمر شغل بالملي تلقائياً.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleLoadSampleOverhead}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200 text-xs font-black cursor-pointer whitespace-nowrap shrink-0 hover:bg-amber-100 dark:hover:bg-amber-900/40"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>تعبئة نموذج مصنع استرشادي</span>
              </button>
              <button
                type="button"
                onClick={handleZeroOverhead}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>تصفير</span>
              </button>
              {canEditCosts && onSaveOverheadConfig && (
                <button
                  type="button"
                  disabled={isSavingOverhead}
                  onClick={handleSaveOverheadSettings}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>
                    {isSavingOverhead ? 'جاري الحفظ...' : 'حفظ إعدادات المصاريف الثابتة'}
                  </span>
                </button>
              )}
            </div>
          </div>

          {/* 4 Executive Overhead & Break-Even KPIs */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400 block">
                إجمالي المصروف الشهري الثابت
              </span>
              <div className="mt-1 flex items-baseline gap-1.5">
                <span className="text-xl sm:text-2xl font-black font-mono tabular-nums text-slate-900 dark:text-white">
                  {monthlyOverheadSummary.totalMonthlyOverhead.toLocaleString('en-US')}
                </span>
                <span className="text-xs font-bold text-slate-500">ج.م/شهر</span>
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 font-mono tabular-nums">
                أساسي: {monthlyOverheadSummary.linesTotal.toLocaleString('en-US')} · إضافي:{' '}
                {monthlyOverheadSummary.customTotal.toLocaleString('en-US')}
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400 block">
                تكلفة المصنع في اليوم الواحد
              </span>
              <div className="mt-1 flex items-baseline gap-1.5">
                <span className="text-xl sm:text-2xl font-black font-mono tabular-nums text-[#233B5D] dark:text-[#8CB4D9]">
                  {monthlyOverheadSummary.dailyOverhead26Days.toLocaleString('en-US')}
                </span>
                <span className="text-xs font-bold text-slate-500">ج.م/يوم عمل</span>
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 font-mono tabular-nums">
                على 26 يوم عمل · تقويمي (30 يوم):{' '}
                {monthlyOverheadSummary.dailyOverhead30Days.toLocaleString('en-US')} ج.م
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400 block">
                معامل التحميل القياسي
              </span>
              <div className="mt-1 flex items-baseline gap-1.5">
                <span className="text-xl sm:text-2xl font-black font-mono tabular-nums text-amber-700 dark:text-amber-400">
                  {monthlyOverheadSummary.overheadRateOfRevenuePct}%
                </span>
                <span className="text-xs font-bold text-slate-500">من سعر البيع</span>
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 font-mono tabular-nums">
                نصيب الأمر بالمتساوي:{' '}
                {monthlyOverheadSummary.costPerOrderCapacity.toLocaleString('en-US')} ج.م
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400 block">
                نقطة التعادل الشهرية (Break-Even)
              </span>
              <div className="mt-1 flex items-baseline gap-1.5">
                <span className="text-xl sm:text-2xl font-black font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                  {portfolioBreakEven.breakEvenMonthlyRevenue.toLocaleString('en-US')}
                </span>
                <span className="text-xs font-bold text-slate-500">ج.م مبيعات</span>
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 font-mono tabular-nums">
                هامش المساهمة: {portfolioBreakEven.contributionMarginRatioPct}% · تغطية المستهدف:{' '}
                {portfolioBreakEven.targetCoveragePct}%
              </div>
            </div>
          </div>

          {/* 8 Core Fixed Monthly Overhead Lines */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 sm:p-6 border border-slate-200 dark:border-slate-800 shadow-xs space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
              <h4 className="text-sm font-black text-slate-900 dark:text-white">
                تفصيل بنود المصاريف الثابتة والمرافق والرواتب الإدارية (شهرياً)
              </h4>
              <div className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                إيجارات: {monthlyOverheadSummary.groupTotals.rent.toLocaleString('en-US')} · مرافق:{' '}
                {monthlyOverheadSummary.groupTotals.utilities.toLocaleString('en-US')} · رواتب:{' '}
                {monthlyOverheadSummary.groupTotals.payroll.toLocaleString('en-US')} · صيانة وتسويق:{' '}
                {monthlyOverheadSummary.groupTotals.ops_marketing.toLocaleString('en-US')}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {OVERHEAD_LINE_DEFS.map((def) => {
                const val = Number(draftOverhead.lines[def.key]) || 0;
                const sharePct =
                  monthlyOverheadSummary.totalMonthlyOverhead > 0
                    ? Math.round((val / monthlyOverheadSummary.totalMonthlyOverhead) * 1000) / 10
                    : 0;
                return (
                  <div
                    key={def.key}
                    className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-[#233B5D] dark:text-[#8CB4D9]">
                        {OVERHEAD_GROUP_LABELS[def.group]}
                      </span>
                      <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {sharePct}%
                      </span>
                    </div>
                    <label
                      htmlFor={`oh-line-${def.key}`}
                      className="block text-xs font-black text-slate-900 dark:text-slate-100"
                    >
                      {def.label}
                    </label>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                      {def.hint}
                    </p>
                    <div className="relative">
                      <input
                        id={`oh-line-${def.key}`}
                        type="number"
                        min={0}
                        step={500}
                        disabled={!canEditCosts}
                        value={val}
                        onChange={(e) => {
                          const num = Math.max(0, Number(e.target.value) || 0);
                          setDraftOverhead((prev) => ({
                            ...prev,
                            lines: {
                              ...prev.lines,
                              [def.key]: num,
                            },
                          }));
                        }}
                        className="w-full pl-12 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-mono font-black tabular-nums text-slate-900 dark:text-white outline-none focus:border-[#4B83B8]"
                      />
                      <span className="text-[11px] font-bold text-slate-400 absolute left-3 top-1/2 -translate-y-1/2">
                        ج.م
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Custom Monthly Fixed Expenses */}
            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
              <div className="text-xs font-black text-slate-800 dark:text-slate-100">
                بنود شهرية ثابتة إضافية (مثل: تأمينات، ضرائب عقارية، حراسة، اشتراكات)
              </div>
              {canEditCosts && (
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                  <div className="sm:col-span-6 space-y-1">
                    <label
                      htmlFor="oh-custom-label"
                      className="block text-[11px] font-bold text-slate-500 dark:text-slate-400"
                    >
                      وصف المصروف الشهري الإضافي
                    </label>
                    <input
                      id="oh-custom-label"
                      type="text"
                      value={customOverheadLabel}
                      onChange={(e) => setCustomOverheadLabel(e.target.value)}
                      placeholder="مثال: حراسة ليلية أو صيانة مولد الكهرباء"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div className="sm:col-span-4 space-y-1">
                    <label
                      htmlFor="oh-custom-amount"
                      className="block text-[11px] font-bold text-slate-500 dark:text-slate-400"
                    >
                      القيمة الشهرية (ج.م)
                    </label>
                    <input
                      id="oh-custom-amount"
                      type="number"
                      min={0}
                      step={100}
                      value={customOverheadAmount}
                      onChange={(e) =>
                        setCustomOverheadAmount(Math.max(0, Number(e.target.value) || 0))
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono font-black tabular-nums text-slate-900 dark:text-white"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <button
                      type="button"
                      onClick={handleAddCustomOverheadItem}
                      className="w-full py-2 px-3 rounded-xl bg-[#233B5D] hover:bg-[#1E3352] text-white text-xs font-black cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>إضافة بند</span>
                    </button>
                  </div>
                </div>
              )}

              {draftOverhead.customItems.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 pt-1">
                  {draftOverhead.customItems.map((item) => (
                    <div
                      key={item.id}
                      className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
                          {item.label}
                        </div>
                        <div className="text-xs font-mono font-black tabular-nums text-[#233B5D] dark:text-[#8CB4D9]">
                          {item.monthly_amount.toLocaleString('en-US')} ج.م/شهر
                        </div>
                      </div>
                      {canEditCosts && (
                        <button
                          type="button"
                          onClick={() => handleRemoveCustomOverheadItem(item.id)}
                          aria-label={`حذف ${item.label}`}
                          className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Allocation Targets, Basis & Live Simulator */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
              <h4 className="text-sm font-black text-slate-900 dark:text-white">
                أساس تحميل المصاريف الثابتة على أوامر الشغل
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-3 space-y-1.5">
                  <label
                    htmlFor="oh-target-revenue"
                    className="block text-xs font-black text-slate-700 dark:text-slate-300"
                  >
                    المبيعات الشهرية المستهدفة
                  </label>
                  <input
                    id="oh-target-revenue"
                    type="number"
                    min={10000}
                    step={50000}
                    disabled={!canEditCosts}
                    value={draftOverhead.monthlyTargetRevenue}
                    onChange={(e) =>
                      setDraftOverhead((prev) => ({
                        ...prev,
                        monthlyTargetRevenue: Math.max(10000, Number(e.target.value) || 10000),
                      }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs sm:text-sm font-mono font-black tabular-nums text-slate-900 dark:text-white"
                  />
                </div>

                <div className="sm:col-span-3 space-y-1.5">
                  <label
                    htmlFor="oh-target-orders"
                    className="block text-xs font-black text-slate-700 dark:text-slate-300"
                  >
                    طاقة الإنتاج (أمر/شهر)
                  </label>
                  <input
                    id="oh-target-orders"
                    type="number"
                    min={1}
                    step={1}
                    disabled={!canEditCosts}
                    value={draftOverhead.monthlyTargetOrdersCount}
                    onChange={(e) =>
                      setDraftOverhead((prev) => ({
                        ...prev,
                        monthlyTargetOrdersCount: Math.max(1, Number(e.target.value) || 1),
                      }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs sm:text-sm font-mono font-black tabular-nums text-slate-900 dark:text-white"
                  />
                </div>

                <div className="sm:col-span-6 space-y-1.5">
                  <label
                    htmlFor="oh-allocation-basis"
                    className="block text-xs font-black text-slate-700 dark:text-slate-300"
                  >
                    طريقة التحميل المعتمدة
                  </label>
                  <select
                    id="oh-allocation-basis"
                    disabled={!canEditCosts}
                    value={draftOverhead.allocationBasis}
                    onChange={(e) =>
                      setDraftOverhead((prev) => ({
                        ...prev,
                        allocationBasis: e.target.value as OverheadAbsorptionBasis,
                      }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-900 dark:text-slate-100 cursor-pointer"
                  >
                    <option value="revenue_rate">نسبة دقيقة من سعر التعاقد (الأنسب)</option>
                    <option value="equal_per_order">بالتساوي على طاقة الأوامر الشهرية</option>
                    <option value="exact_batch_pool">
                      توزيع 100% من مصروف الشهر على الدفعة المحددة
                    </option>
                  </select>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {draftOverhead.allocationBasis === 'revenue_rate' && (
                  <span>
                    <strong>المعيار المحاسبي الموصى به:</strong> يُحمَّل كل أمر بنسبة{' '}
                    <strong className="font-mono">
                      {monthlyOverheadSummary.overheadRateOfRevenuePct}%
                    </strong>{' '}
                    من قيمة تعاقده (إجمالي الثوابت ÷ المبيعات الشهرية المستهدفة)، حتى لا تُظلم
                    القطع الصغيرة مثل الجزامات بنفس عبء غرف النوم الكبيرة.
                  </span>
                )}
                {draftOverhead.allocationBasis === 'equal_per_order' && (
                  <span>
                    <strong>التحميل المتساوي على الطاقة:</strong> يُقسَّم إجمالي مصروف الشهر بالتساوي
                    على {draftOverhead.monthlyTargetOrdersCount} أمر، بحيث يتحمل كل أمر{' '}
                    <strong className="font-mono">
                      {monthlyOverheadSummary.costPerOrderCapacity.toLocaleString('en-US')} ج.م
                    </strong>{' '}
                    بغض النظر عن سعر البيع.
                  </span>
                )}
                {draftOverhead.allocationBasis === 'exact_batch_pool' && (
                  <span>
                    <strong>تصفية 100% من مصروف الشهر على الدفعة:</strong> عند فتح تبويب «مجموعة أوامر
                    وعدة عملاء» وتحديد تشغيلات الشهر بالكامل، يتم توزيع كامل مبلغ{' '}
                    <strong className="font-mono">
                      {monthlyOverheadSummary.totalMonthlyOverhead.toLocaleString('en-US')} ج.م
                    </strong>{' '}
                    بالكامل على تلك الدفعة دون أي فرق جنيه واحد.
                  </span>
                )}
              </div>
            </div>

            {/* Instant Order Overhead Simulator */}
            <div className="lg:col-span-5 bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-sm font-black text-slate-900 dark:text-white">
                  اختبار سريع: كم نصيب أمر الشغل؟
                </h4>
                <span className="text-sm font-black font-mono tabular-nums text-[#233B5D] dark:text-[#8CB4D9]">
                  {simulatorBreakdown.totalOverheadShare.toLocaleString('en-US')} ج.م
                </span>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="oh-sim-order-price"
                  className="block text-xs font-bold text-slate-600 dark:text-slate-300"
                >
                  جرّب سعر تعاقد غرفة أو قطعة (ج.م)
                </label>
                <input
                  id="oh-sim-order-price"
                  type="number"
                  min={0}
                  step={5000}
                  value={simOrderPrice}
                  onChange={(e) => setSimOrderPrice(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-mono font-black tabular-nums text-slate-900 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                  <div className="text-[11px] text-slate-500">نصيب الإيجارات</div>
                  <div className="font-mono font-black tabular-nums text-slate-900 dark:text-white mt-0.5">
                    {simulatorBreakdown.rentShare.toLocaleString('en-US')} ج.م
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                  <div className="text-[11px] text-slate-500">كهرباء ومياه وغاز</div>
                  <div className="font-mono font-black tabular-nums text-slate-900 dark:text-white mt-0.5">
                    {simulatorBreakdown.utilitiesShare.toLocaleString('en-US')} ج.م
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                  <div className="text-[11px] text-slate-500">رواتب الإدارة والمشرفين</div>
                  <div className="font-mono font-black tabular-nums text-slate-900 dark:text-white mt-0.5">
                    {simulatorBreakdown.payrollShare.toLocaleString('en-US')} ج.م
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                  <div className="text-[11px] text-slate-500">صيانة وتسويق وإضافي</div>
                  <div className="font-mono font-black tabular-nums text-slate-900 dark:text-white mt-0.5">
                    {simulatorBreakdown.opsMarketingShare.toLocaleString('en-US')} ج.م
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

/* ============================================================================
 * SUB-COMPONENTS FOR CLEAN AGGREGATION SUMMARY & BREAKDOWN TABLE
 * ============================================================================ */

const AggregationSummaryCards: React.FC<{
  aggregation: ReturnType<typeof aggregateOrdersCosting>;
}> = ({ aggregation }) => {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <span className="text-xs font-bold text-slate-500 dark:text-slate-400 block">
            إجمالي عقود النطاق ({aggregation.orderCount} أمر)
          </span>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span className="text-xl sm:text-2xl font-black font-mono tabular-nums text-slate-900 dark:text-white">
              {aggregation.totalRevenue.toLocaleString('en-US')}
            </span>
            <span className="text-xs font-bold text-slate-500">ج.م</span>
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 font-mono tabular-nums">
            محصل: {aggregation.totalCollected.toLocaleString('en-US')} · متبقي:{' '}
            {aggregation.totalRemaining.toLocaleString('en-US')}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <span className="text-xs font-bold text-slate-500 dark:text-slate-400 block">
            إجمالي التكاليف المجمعة
          </span>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span className="text-xl sm:text-2xl font-black font-mono tabular-nums text-[#233B5D] dark:text-[#8CB4D9]">
              {aggregation.totalCost.toLocaleString('en-US')}
            </span>
            <span className="text-xs font-bold text-slate-500">ج.م</span>
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 font-mono tabular-nums">
            {aggregation.totalFactoryOverhead > 0
              ? `مباشر ومشترك: ${aggregation.totalDirectAndSharedCost.toLocaleString('en-US')} · مصاريف ثابتة: ${aggregation.totalFactoryOverhead.toLocaleString('en-US')}`
              : `خامات: ${aggregation.totalDirectMaterials.toLocaleString('en-US')} · مصنعيات: ${aggregation.totalLabor.toLocaleString('en-US')}`}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <span className="text-xs font-bold text-slate-500 dark:text-slate-400 block">
            {aggregation.totalFactoryOverhead > 0
              ? 'صافي الربح الحقيقي (بعد الثوابت)'
              : 'صافي الربح الإجمالي'}
          </span>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span
              className={`text-xl sm:text-2xl font-black font-mono tabular-nums ${
                aggregation.grossProfit < 0
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-emerald-700 dark:text-emerald-400'
              }`}
            >
              {aggregation.grossProfit.toLocaleString('en-US')}
            </span>
            <span className="text-xs font-bold text-slate-500">ج.م</span>
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 font-mono tabular-nums">
            {aggregation.totalFactoryOverhead > 0
              ? `قبل الثوابت (هامش مساهمة): ${aggregation.contributionProfit.toLocaleString('en-US')} ج.م`
              : `نقل ومشترك: ${(aggregation.totalOverheadLogistics + aggregation.totalSharedExpense).toLocaleString('en-US')} ج.م`}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <span className="text-xs font-bold text-slate-500 dark:text-slate-400 block">
            هامش الربح المرجح
          </span>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span
              className={`text-xl sm:text-2xl font-black font-mono tabular-nums ${
                aggregation.grossProfit < 0
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-emerald-700 dark:text-emerald-400'
              }`}
            >
              {aggregation.profitMarginPct}%
            </span>
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 font-mono tabular-nums">
            فعلي: {aggregation.savedActualCount} · تقديري:{' '}
            {aggregation.autoEstimatedCount + aggregation.savedEstimatedCount}
          </div>
        </div>
      </div>

      {/* Compact 6-Bucket Distribution Bar */}
      <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2 text-xs font-black text-slate-800 dark:text-slate-100">
            <Layers className="w-4 h-4 text-[#C6A355]" />
            <span>توزيع بنود التكلفة في النطاق</span>
          </div>
          <span className="text-[11px] font-mono tabular-nums text-slate-500">
            إجمالي البنود: {aggregation.totalCost.toLocaleString('en-US')} ج.م
            {aggregation.totalFactoryOverhead > 0
              ? ` (شامل ${aggregation.totalFactoryOverhead.toLocaleString('en-US')} مصاريف ثابتة)`
              : ''}
          </span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {COST_BUCKETS.map((b) => {
            const amount = aggregation.bucketTotals[b.key] || 0;
            const pct =
              aggregation.totalCost > 0 ? Math.round((amount / aggregation.totalCost) * 100) : 0;
            return (
              <div
                key={b.key}
                className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700"
              >
                <div className="text-[11px] font-bold text-slate-600 dark:text-slate-300 truncate">
                  {b.shortLabel}
                </div>
                <div className="flex items-baseline justify-between mt-1">
                  <span className="text-sm font-black font-mono tabular-nums text-slate-900 dark:text-white">
                    {amount.toLocaleString('en-US')}
                  </span>
                  <span className="text-[10px] font-mono tabular-nums text-slate-500">{pct}%</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

const AggregationSummaryAndTable: React.FC<{
  printableId: string;
  title: string;
  aggregation: ReturnType<typeof aggregateOrdersCosting>;
  allOrdersInScope: JobOrderPopulated[];
  isExcluded: (id: string) => boolean;
  onToggleOrder: (id: string) => void;
  onJumpToOrder: (row: AggregatedOrderCostRow) => void;
}> = ({
  printableId,
  title,
  aggregation,
  allOrdersInScope,
  isExcluded,
  onToggleOrder,
  onJumpToOrder,
}) => {
  const rowMap = useMemo(
    () => new Map(aggregation.orderRows.map((r) => [r.order.id, r])),
    [aggregation.orderRows]
  );

  return (
    <div id={printableId} className="space-y-4">
      <AggregationSummaryCards aggregation={aggregation} />

      <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-black text-slate-900 dark:text-white">{title}</h3>
          <span className="text-xs font-mono tabular-nums text-slate-500">
            {aggregation.orderCount} / {allOrdersInScope.length} أمر مشمول في الحسبة
          </span>
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-black">
              <tr>
                <th className="no-print p-3 text-center w-10">شامل</th>
                <th className="p-3 text-right">رقم الأمر</th>
                <th className="p-3 text-right">الموديل والتصنيف</th>
                <th className="p-3 text-left">سعر البيع</th>
                <th className="p-3 text-left">خامات ومصنعيات</th>
                <th className="p-3 text-left">مشترك</th>
                <th className="p-3 text-left">ثوابت ومرافق</th>
                <th className="p-3 text-left">إجمالي التكلفة</th>
                <th className="p-3 text-left">صافي الربح</th>
                <th className="no-print p-3 text-center">تعديل</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {allOrdersInScope.map((ord) => {
                const excluded = isExcluded(ord.id);
                const row = rowMap.get(ord.id);
                const catLabel =
                  FURNITURE_CATEGORIES.find((c) => c.id === getOrderCategory(ord))?.shortName ||
                  'أخرى';
                return (
                  <tr
                    key={ord.id}
                    className={`hover:bg-slate-50 dark:hover:bg-slate-800/40 ${
                      excluded ? 'opacity-50' : ''
                    }`}
                  >
                    <td className="no-print p-3 text-center">
                      <button
                        type="button"
                        onClick={() => onToggleOrder(ord.id)}
                        aria-label={`تضمين ${ord.order_number}`}
                        className="p-1 cursor-pointer"
                      >
                        {!excluded ? (
                          <Check className="w-4 h-4 text-emerald-600" />
                        ) : (
                          <Square className="w-4 h-4 text-slate-400" />
                        )}
                      </button>
                    </td>
                    <td className="p-3">
                      <div className="font-mono font-black text-slate-900 dark:text-white">
                        {ord.order_number}
                      </div>
                      <div className="text-[11px] font-bold text-slate-400">{ord.status}</div>
                    </td>
                    <td className="p-3">
                      <div className="font-bold text-slate-800 dark:text-slate-100">
                        {ord.room_model_code}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {catLabel} ·{' '}
                        {row?.isSavedActual ? 'فعلي معتمد' : 'تقديري بالقالب'}
                      </div>
                    </td>
                    <td className="p-3 text-left font-mono font-bold tabular-nums">
                      {(Number(ord.total_price) || 0).toLocaleString('en-US')}
                    </td>
                    <td className="p-3 text-left font-mono tabular-nums text-slate-600 dark:text-slate-300">
                      {row
                        ? (row.totals.directMaterialCost + row.totals.laborCost + row.totals.overheadLogisticsCost).toLocaleString(
                            'en-US'
                          )
                        : '—'}
                    </td>
                    <td className="p-3 text-left font-mono tabular-nums text-slate-500">
                      {row ? row.totals.sharedAllocatedCost.toLocaleString('en-US') : '—'}
                    </td>
                    <td className="p-3 text-left font-mono tabular-nums text-amber-700 dark:text-amber-400">
                      {row ? row.totals.factoryOverheadCost.toLocaleString('en-US') : '—'}
                    </td>
                    <td className="p-3 text-left font-mono font-bold tabular-nums text-[#233B5D] dark:text-[#8CB4D9]">
                      {row ? row.totals.totalCost.toLocaleString('en-US') : '—'}
                    </td>
                    <td
                      className={`p-3 text-left font-mono font-black tabular-nums ${
                        row?.totals.isLoss
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-emerald-700 dark:text-emerald-400'
                      }`}
                    >
                      {row
                        ? `${row.totals.grossProfit.toLocaleString('en-US')} (${row.totals.profitMarginPct}%)`
                        : '—'}
                    </td>
                    <td className="no-print p-3 text-center">
                      {row && (
                        <button
                          type="button"
                          onClick={() => onJumpToOrder(row)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer whitespace-nowrap"
                        >
                          <Edit3 className="w-3 h-3" />
                          <span>تفصيل</span>
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
