import React, { useEffect, useMemo, useState } from 'react';
import { JobOrderPopulated, ProductionStage } from '../types';
import { OrderCostSheet } from '../utils/costingEngine';
import { FactoryMonthlyOverheadConfig } from '../utils/costingEngine';
import { printElementById } from '../utils/printHelper';
import { useAuth } from '../contexts/AuthContext';
import { useFeedback } from '../contexts/FeedbackContext';
import {
  applyMaterialTxnToItemStock,
  buildDefaultWeeklyOverheadsFromMonthly,
  buildSyncedOrderCostSheetFromLedger,
  buildWeeklyClosureCsv,
  calculatePayrollEntryTotals,
  computeWeeklyCostingReport,
  createPayrollEntryFromStaffMember,
  DEFAULT_STAFF_STARTER_ROSTER,
  DEFAULT_WAREHOUSE_STARTER_ITEMS,
  getFactoryWeekBounds,
  MATERIAL_TXN_LABELS,
  MaterialTxnType,
  PAY_MODEL_LABELS,
  PayModel,
  PieceWorkLog,
  PRODUCTION_STAGE_FLOW,
  shiftFactoryWeek,
  STAFF_DEPARTMENT_LABELS,
  StaffDepartment,
  StaffMember,
  StageMaterialTransaction,
  WAREHOUSE_CATEGORY_LABELS,
  WarehouseCategory,
  WarehouseItem,
  WeeklyCostClosure,
  WeeklyOverheadExpenses,
  WeeklyPayrollEntry,
} from '../utils/weeklyCostingEngine';
import {
  ArrowLeftRight,
  Building2,
  Calendar,
  Car,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Hammer,
  Layers,
  Lock,
  Package,
  Plus,
  Printer,
  RefreshCw,
  Save,
  Sparkles,
  Trash2,
  Unlock,
  UserPlus,
  Users,
  Warehouse,
  Wrench,
} from 'lucide-react';

type StudioTab = 'summary' | 'warehouse' | 'payroll' | 'expenses';

interface WeeklyCostingStudioProps {
  orders: JobOrderPopulated[];
  warehouseItems: WarehouseItem[];
  stageMaterialTxns: StageMaterialTransaction[];
  staffRoster: StaffMember[];
  weeklyCostClosures: WeeklyCostClosure[];
  monthlyOverheadConfig?: Partial<FactoryMonthlyOverheadConfig>;
  onSaveWarehouseItem: (item: WarehouseItem) => Promise<void>;
  onSaveBatchWarehouseItems: (items: WarehouseItem[]) => Promise<void>;
  onDeleteWarehouseItem: (itemId: string) => Promise<void>;
  onRecordStageMaterialTxn: (
    txn: StageMaterialTransaction,
    updatedWarehouseItem?: WarehouseItem
  ) => Promise<void>;
  onDeleteStageMaterialTxn: (
    txn: StageMaterialTransaction,
    revertedWarehouseItem?: WarehouseItem
  ) => Promise<void>;
  onSaveStaffMember: (member: StaffMember) => Promise<void>;
  onSaveBatchStaffRoster: (staff: StaffMember[]) => Promise<void>;
  onDeleteStaffMember: (staffId: string) => Promise<void>;
  onSaveWeeklyClosure: (closure: WeeklyCostClosure) => Promise<void>;
  onSyncOrderCostSheet: (orderId: string, costSheet: OrderCostSheet) => Promise<void>;
  onBatchSyncOrderCostSheets?: (
    updates: Array<{ orderId: string; costSheet: OrderCostSheet }>
  ) => Promise<void>;
  onOpenCostingStudio?: () => void;
}

const fmtMoney = (n: number) => `${Math.round(n || 0).toLocaleString('en-US')} ج.م`;

export const WeeklyCostingStudio: React.FC<WeeklyCostingStudioProps> = ({
  orders,
  warehouseItems,
  stageMaterialTxns,
  staffRoster,
  weeklyCostClosures,
  monthlyOverheadConfig,
  onSaveWarehouseItem,
  onSaveBatchWarehouseItems,
  onDeleteWarehouseItem,
  onRecordStageMaterialTxn,
  onDeleteStageMaterialTxn,
  onSaveStaffMember,
  onSaveBatchStaffRoster,
  onDeleteStaffMember,
  onSaveWeeklyClosure,
  onSyncOrderCostSheet,
  onBatchSyncOrderCostSheets,
  onOpenCostingStudio,
}) => {
  const { userProfile, hasPerm } = useAuth();
  const { showToast } = useFeedback();
  const canEditFinance = hasPerm('finance:update');
  const canRecordWarehouse =
    canEditFinance || hasPerm('order:update_production_fields') || hasPerm('order:update_stage');

  const [activeTab, setActiveTab] = useState<StudioTab>('summary');
  const [selectedWeek, setSelectedWeek] = useState(() => getFactoryWeekBounds());

  // Find stored closure for active week or build draft baseline
  const storedClosureForWeek = useMemo(
    () => weeklyCostClosures.find((c) => c.weekStart === selectedWeek.weekStart),
    [weeklyCostClosures, selectedWeek.weekStart]
  );

  const [draftPayroll, setDraftPayroll] = useState<WeeklyPayrollEntry[]>([]);
  const [draftOverheads, setDraftOverheads] = useState<WeeklyOverheadExpenses>(() =>
    buildDefaultWeeklyOverheadsFromMonthly(monthlyOverheadConfig)
  );
  const [draftNotes, setDraftNotes] = useState<string>('');
  const [draftIsClosed, setDraftIsClosed] = useState<boolean>(false);
  const [isSavingClosure, setIsSavingClosure] = useState<boolean>(false);
  const [isSyncingAllOrders, setIsSyncingAllOrders] = useState<boolean>(false);

  // Sync draft state whenever active week or stored closure updates
  useEffect(() => {
    if (storedClosureForWeek) {
      setDraftPayroll(storedClosureForWeek.payrollEntries || []);
      setDraftOverheads({
        factoryRentWeekly: storedClosureForWeek.overheads?.factoryRentWeekly || 0,
        showroomRentWeekly: storedClosureForWeek.overheads?.showroomRentWeekly || 0,
        utilitiesFactoryWeekly: storedClosureForWeek.overheads?.utilitiesFactoryWeekly || 0,
        utilitiesShowroomWeekly: storedClosureForWeek.overheads?.utilitiesShowroomWeekly || 0,
        equipmentMaintenanceWeekly: storedClosureForWeek.overheads?.equipmentMaintenanceWeekly || 0,
        vehiclesFuelMaintenanceWeekly:
          storedClosureForWeek.overheads?.vehiclesFuelMaintenanceWeekly || 0,
        generalWasteWeekly: storedClosureForWeek.overheads?.generalWasteWeekly || 0,
        miscAdminWeekly: storedClosureForWeek.overheads?.miscAdminWeekly || 0,
      });
      setDraftNotes(storedClosureForWeek.notes || '');
      setDraftIsClosed(Boolean(storedClosureForWeek.isClosed));
    } else {
      setDraftPayroll([]);
      setDraftOverheads(buildDefaultWeeklyOverheadsFromMonthly(monthlyOverheadConfig));
      setDraftNotes('');
      setDraftIsClosed(false);
    }
  }, [selectedWeek.weekStart, storedClosureForWeek]);

  const draftClosureObject: WeeklyCostClosure = useMemo(
    () => ({
      id: selectedWeek.weekStart,
      weekStart: selectedWeek.weekStart,
      weekEnd: selectedWeek.weekEnd,
      payrollEntries: draftPayroll,
      overheads: draftOverheads,
      notes: draftNotes,
      isClosed: draftIsClosed,
      updatedAt: new Date().toISOString(),
      updatedBy: userProfile?.name || 'الإدارة',
    }),
    [selectedWeek, draftPayroll, draftOverheads, draftNotes, draftIsClosed, userProfile?.name]
  );

  // Live Weekly Costing Report
  const report = useMemo(
    () =>
      computeWeeklyCostingReport({
        weekStart: selectedWeek.weekStart,
        weekEnd: selectedWeek.weekEnd,
        orders,
        closure: draftClosureObject,
        allMaterialTxns: stageMaterialTxns,
        allClosures: weeklyCostClosures,
      }),
    [selectedWeek, orders, draftClosureObject, stageMaterialTxns, weeklyCostClosures]
  );

  const [showAllStages, setShowAllStages] = useState<boolean>(false);
  const visibleStages = useMemo(() => {
    if (showAllStages) return report.byStage;
    const active = report.byStage.filter((s) => s.totalDirectCost > 0 || s.txnCount > 0);
    return active.length > 0 ? active : report.byStage.slice(0, 6);
  }, [report.byStage, showAllStages]);

  // ---------------------------------------------------------------------------
  // WAREHOUSE & STAGE TRANSACTIONS STATE
  // ---------------------------------------------------------------------------
  const sortedOrders = useMemo(
    () =>
      [...orders].sort((a, b) => {
        if (a.status !== 'تسليم' && b.status === 'تسليم') return -1;
        if (a.status === 'تسليم' && b.status !== 'تسليم') return 1;
        return (b.order_number || '').localeCompare(a.order_number || '');
      }),
    [orders]
  );

  const [txnType, setTxnType] = useState<MaterialTxnType>('issue');
  const [txnOrderId, setTxnOrderId] = useState<string>(() => sortedOrders[0]?.id || '');
  const [txnStage, setTxnStage] = useState<ProductionStage>('نجارة عفش');
  const [txnDate, setTxnDate] = useState<string>(() => selectedWeek.weekStart);
  const [txnWarehouseItemId, setTxnWarehouseItemId] = useState<string>(
    () => warehouseItems[0]?.id || ''
  );
  const [txnQty, setTxnQty] = useState<number>(1);
  const [txnQuickName, setTxnQuickName] = useState<string>('');
  const [txnQuickCategory, setTxnQuickCategory] = useState<WarehouseCategory>('consumables');
  const [txnQuickUnit, setTxnQuickUnit] = useState<string>('مقطوعية');
  const [txnQuickUnitCost, setTxnQuickUnitCost] = useState<number>(0);
  const [txnNotes, setTxnNotes] = useState<string>('');
  const [txnFilterStage, setTxnFilterStage] = useState<string>('all');
  const [isRecordingTxn, setIsRecordingTxn] = useState<boolean>(false);

  // New warehouse item inline form
  const [showNewItemForm, setShowNewItemForm] = useState<boolean>(false);
  const [newItemSku, setNewItemSku] = useState<string>('');
  const [newItemName, setNewItemName] = useState<string>('');
  const [newItemCat, setNewItemCat] = useState<WarehouseCategory>('wood');
  const [newItemUnit, setNewItemUnit] = useState<string>('لوح');
  const [newItemCost, setNewItemCost] = useState<number>(0);
  const [newItemStock, setNewItemStock] = useState<number>(0);
  const [newItemMin, setNewItemMin] = useState<number>(10);

  // Sync default selections when lists populate
  useEffect(() => {
    if (!txnOrderId && sortedOrders[0]) {
      setTxnOrderId(sortedOrders[0].id);
    }
  }, [txnOrderId, sortedOrders]);

  useEffect(() => {
    if (!txnWarehouseItemId && warehouseItems[0]) {
      setTxnWarehouseItemId(warehouseItems[0].id);
    } else if (txnWarehouseItemId && !warehouseItems.some((w) => w.id === txnWarehouseItemId)) {
      setTxnWarehouseItemId(warehouseItems[0]?.id || '');
    }
  }, [txnWarehouseItemId, warehouseItems]);

  useEffect(() => {
    if (txnDate < selectedWeek.weekStart || txnDate > selectedWeek.weekEnd) {
      setTxnDate(selectedWeek.weekStart);
    }
  }, [selectedWeek.weekStart, selectedWeek.weekEnd, txnDate]);

  const weekTxns = useMemo(
    () =>
      stageMaterialTxns.filter(
        (t) =>
          (t.weekStart === selectedWeek.weekStart ||
            (t.date >= selectedWeek.weekStart && t.date <= selectedWeek.weekEnd)) &&
          (txnFilterStage === 'all' || t.stage === txnFilterStage)
      ),
    [stageMaterialTxns, selectedWeek, txnFilterStage]
  );

  // ---------------------------------------------------------------------------
  // PAYROLL & STAFF ROSTER STATE
  // ---------------------------------------------------------------------------
  const [deptFilter, setDeptFilter] = useState<'all' | StaffDepartment>('all');
  const [expandedPieceStaffId, setExpandedPieceStaffId] = useState<string | null>(null);
  const [newPieceOrderId, setNewPieceOrderId] = useState<string>('');
  const [newPieceStage, setNewPieceStage] = useState<ProductionStage>('نجارة عفش');
  const [newPieceDesc, setNewPieceDesc] = useState<string>('');
  const [newPieceAmount, setNewPieceAmount] = useState<number>(0);

  // New staff member inline form
  const [showNewStaffForm, setShowNewStaffForm] = useState<boolean>(false);
  const [newStaffName, setNewStaffName] = useState<string>('');
  const [newStaffTitle, setNewStaffTitle] = useState<string>('');
  const [newStaffDept, setNewStaffDept] = useState<StaffDepartment>('factory_production');
  const [newStaffPayModel, setNewStaffPayModel] = useState<PayModel>('both');
  const [newStaffDailyRate, setNewStaffDailyRate] = useState<number>(350);
  const [newStaffMonthlySalary, setNewStaffMonthlySalary] = useState<number>(0);
  const [newStaffStage, setNewStaffStage] = useState<ProductionStage>('نجارة عفش');

  useEffect(() => {
    if (!newPieceOrderId && sortedOrders[0]) {
      setNewPieceOrderId(sortedOrders[0].id);
    }
  }, [newPieceOrderId, sortedOrders]);

  const filteredPayrollEntries = useMemo(
    () =>
      deptFilter === 'all'
        ? draftPayroll
        : draftPayroll.filter((e) => e.department === deptFilter),
    [draftPayroll, deptFilter]
  );

  // ---------------------------------------------------------------------------
  // HANDLERS: WAREHOUSE & STAGE MATERIAL TXNS
  // ---------------------------------------------------------------------------
  const handleLoadStarterWarehouse = async () => {
    if (!canRecordWarehouse) return;
    try {
      await onSaveBatchWarehouseItems(DEFAULT_WAREHOUSE_STARTER_ITEMS);
      showToast('تم تحميل دليل خامات المخزن الاسترشادي (9 أصناف) بنجاح.', 'success');
    } catch {
      showToast('تعذر تحميل دليل المخزن.', 'error');
    }
  };

  const handleCreateWarehouseItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canRecordWarehouse) return;
    if (!newItemName.trim() || newItemCost < 0) {
      showToast('أدخل اسم الصنف والتكلفة بشكل صحيح.', 'error');
      return;
    }
    const item: WarehouseItem = {
      id: `wh-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      sku: newItemSku.trim() || `MAT-${Date.now().toString().slice(-4)}`,
      name: newItemName.trim(),
      category: newItemCat,
      unit: newItemUnit.trim() || 'قطعة',
      unitCost: Math.max(0, Number(newItemCost) || 0),
      stockQty: Math.max(0, Number(newItemStock) || 0),
      minStockQty: Math.max(0, Number(newItemMin) || 0),
      updatedAt: new Date().toISOString(),
    };
    try {
      await onSaveWarehouseItem(item);
      setTxnWarehouseItemId(item.id);
      setNewItemSku('');
      setNewItemName('');
      setNewItemCost(0);
      setNewItemStock(0);
      setShowNewItemForm(false);
      showToast(`تمت إضافة "${item.name}" للمخزن بنجاح.`, 'success');
    } catch {
      showToast('تعذر حفظ الصنف الجديد بالمخزن.', 'error');
    }
  };

  const handleAdjustItemStock = async (item: WarehouseItem, deltaQty: number) => {
    if (!canRecordWarehouse) return;
    const updated: WarehouseItem = {
      ...item,
      stockQty: Math.max(0, Math.round((item.stockQty + deltaQty) * 100) / 100),
      updatedAt: new Date().toISOString(),
    };
    await onSaveWarehouseItem(updated);
  };

  const handleSubmitStageMaterialTxn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canRecordWarehouse) return;
    const targetOrder = orders.find((o) => o.id === txnOrderId);
    if (!targetOrder) {
      showToast('اختر أمر الشغل أولاً لتحميل التكلفة عليه.', 'error');
      return;
    }
    const qty = Math.max(0, Number(txnQty) || 0);
    if (qty <= 0) {
      showToast('يجب أن تكون الكمية أكبر من صفر.', 'error');
      return;
    }

    const effectiveDate = txnDate || selectedWeek.weekStart;
    const weekBounds = getFactoryWeekBounds(effectiveDate);

    if (txnType === 'quick_stage_expense') {
      if (!txnQuickName.trim() || txnQuickUnitCost <= 0) {
        showToast('أدخل بيان المنصرف وتكلفته بشكل صحيح.', 'error');
        return;
      }
      const totalCost = Math.round(qty * txnQuickUnitCost);
      const txn: StageMaterialTransaction = {
        id: `mtxn-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        date: effectiveDate,
        weekStart: weekBounds.weekStart,
        type: txnType,
        jobOrderId: targetOrder.id,
        orderNumber: targetOrder.order_number,
        stage: txnStage,
        itemCategory: txnQuickCategory,
        itemName: txnQuickName.trim(),
        unit: txnQuickUnit.trim() || 'مقطوعية',
        qty,
        unitCost: Math.round(txnQuickUnitCost),
        totalCost,
        notes: txnNotes.trim() || undefined,
        createdBy: userProfile?.name || 'المخزن',
        createdAt: new Date().toISOString(),
      };
      setIsRecordingTxn(true);
      try {
        await onRecordStageMaterialTxn(txn, undefined);
        setTxnQuickName('');
        setTxnQuickUnitCost(0);
        setTxnQty(1);
        setTxnNotes('');
        showToast(`تم تسجيل منصرف مرحلة (${txnStage}) للأمر ${targetOrder.order_number}.`, 'success');
      } finally {
        setIsRecordingTxn(false);
      }
      return;
    }

    const whItem = warehouseItems.find((w) => w.id === txnWarehouseItemId);
    if (!whItem) {
      showToast('اختر الصنف من المخزن أو قم بتحميل دليل المخزن أولاً.', 'error');
      return;
    }
    if ((txnType === 'issue' || txnType === 'stage_waste') && whItem.stockQty < qty) {
      showToast(
        `الرصيد المتاح في المخزن (${whItem.stockQty} ${whItem.unit}) أقل من الكمية المطلوبة (${qty}).`,
        'error'
      );
      return;
    }

    const newStock = applyMaterialTxnToItemStock(whItem.stockQty, txnType, qty, 'apply');
    const updatedItem: WarehouseItem = {
      ...whItem,
      stockQty: newStock,
      updatedAt: new Date().toISOString(),
    };
    const totalCost = Math.round(qty * whItem.unitCost);
    const txn: StageMaterialTransaction = {
      id: `mtxn-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      date: effectiveDate,
      weekStart: weekBounds.weekStart,
      type: txnType,
      jobOrderId: targetOrder.id,
      orderNumber: targetOrder.order_number,
      stage: txnStage,
      warehouseItemId: whItem.id,
      itemCategory: whItem.category,
      itemName: whItem.name,
      unit: whItem.unit,
      qty,
      unitCost: whItem.unitCost,
      totalCost,
      notes: txnNotes.trim() || undefined,
      createdBy: userProfile?.name || 'المخزن',
      createdAt: new Date().toISOString(),
    };

    setIsRecordingTxn(true);
    try {
      await onRecordStageMaterialTxn(txn, updatedItem);
      setTxnQty(1);
      setTxnNotes('');
      showToast(
        `تم تسجيل ${MATERIAL_TXN_LABELS[txnType]} (${whItem.name}) وتحديث الرصيد إلى ${newStock} ${whItem.unit}.`,
        'success'
      );
    } finally {
      setIsRecordingTxn(false);
    }
  };

  const handleRevertAndDeleteTxn = async (txn: StageMaterialTransaction) => {
    if (!canEditFinance) return;
    let revertedItem: WarehouseItem | undefined;
    if (txn.warehouseItemId && txn.type !== 'quick_stage_expense') {
      const existing = warehouseItems.find((w) => w.id === txn.warehouseItemId);
      if (existing) {
        revertedItem = {
          ...existing,
          stockQty: applyMaterialTxnToItemStock(existing.stockQty, txn.type, txn.qty, 'revert'),
          updatedAt: new Date().toISOString(),
        };
      }
    }
    await onDeleteStageMaterialTxn(txn, revertedItem);
    showToast('تم إلغاء الحركة وإرجاع رصيد المخزن تلقائياً.', 'info');
  };

  // ---------------------------------------------------------------------------
  // HANDLERS: PAYROLL & WEEKLY CLOSURE
  // ---------------------------------------------------------------------------
  const handleLoadStarterStaffAndPopulate = async () => {
    if (!canEditFinance) return;
    try {
      await onSaveBatchStaffRoster(DEFAULT_STAFF_STARTER_ROSTER);
      const entries = DEFAULT_STAFF_STARTER_ROSTER.map(createPayrollEntryFromStaffMember);
      setDraftPayroll(entries);
      showToast(
        'تم تحميل طاقم المصنع والمعرض الاسترشادي (9 موظفين: يومية + مقطوعية + الاثنين معاً + شهري).',
        'success'
      );
    } catch {
      showToast('تعذر تحميل هيكل العمالة.', 'error');
    }
  };

  const handlePopulateWeekFromRoster = () => {
    if (!canEditFinance) return;
    if (staffRoster.length === 0) {
      handleLoadStarterStaffAndPopulate();
      return;
    }
    const existingStaffIds = new Set(draftPayroll.map((p) => p.staffId));
    const missingEntries = staffRoster
      .filter((s) => s.isActive && !existingStaffIds.has(s.id))
      .map(createPayrollEntryFromStaffMember);
    if (missingEntries.length === 0) {
      showToast('كل الموظفين النشطين مسجلون بالفعل في كشف هذا الأسبوع.', 'info');
      return;
    }
    setDraftPayroll((prev) => [...prev, ...missingEntries]);
    showToast(`تمت إضافة ${missingEntries.length} موظف لكشف رواتب هذا الأسبوع.`, 'success');
  };

  const handleAddNewStaffMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditFinance) return;
    if (!newStaffName.trim()) {
      showToast('أدخل اسم الموظف أو الصنايعي.', 'error');
      return;
    }
    const member: StaffMember = {
      id: `st-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: newStaffName.trim(),
      jobTitle: newStaffTitle.trim() || STAFF_DEPARTMENT_LABELS[newStaffDept],
      department: newStaffDept,
      payModel: newStaffPayModel,
      dailyRate:
        newStaffPayModel === 'daily' || newStaffPayModel === 'both'
          ? Math.max(0, Number(newStaffDailyRate) || 0)
          : 0,
      monthlySalary:
        newStaffPayModel === 'monthly_fixed'
          ? Math.max(0, Number(newStaffMonthlySalary) || 0)
          : 0,
      defaultStage: newStaffDept === 'factory_production' ? newStaffStage : undefined,
      isActive: true,
      updatedAt: new Date().toISOString(),
    };
    await onSaveStaffMember(member);
    setDraftPayroll((prev) => [...prev, createPayrollEntryFromStaffMember(member)]);
    setNewStaffName('');
    setNewStaffTitle('');
    setShowNewStaffForm(false);
    showToast(`تمت إضافة "${member.name}" وإدراجه في كشف الأسبوع.`, 'success');
  };

  const handleUpdatePayrollEntry = (entryId: string, patch: Partial<WeeklyPayrollEntry>) => {
    setDraftPayroll((prev) => prev.map((e) => (e.id === entryId ? { ...e, ...patch } : e)));
  };

  const handleAddPieceLogToEntry = (entryId: string) => {
    const order = orders.find((o) => o.id === newPieceOrderId);
    if (!order) {
      showToast('اختر أمر الشغل للمقطوعية.', 'error');
      return;
    }
    if (newPieceAmount <= 0) {
      showToast('أدخل قيمة المقطوعية بالجنيه.', 'error');
      return;
    }
    const log: PieceWorkLog = {
      id: `pl-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      jobOrderId: order.id,
      orderNumber: order.order_number,
      stage: newPieceStage,
      description: newPieceDesc.trim() || `شغل ${newPieceStage}`,
      amount: Math.round(newPieceAmount),
    };
    setDraftPayroll((prev) =>
      prev.map((e) =>
        e.id === entryId ? { ...e, pieceLogs: [...(e.pieceLogs || []), log] } : e
      )
    );
    setNewPieceDesc('');
    setNewPieceAmount(0);
  };

  const handleRemovePieceLogFromEntry = (entryId: string, logId: string) => {
    setDraftPayroll((prev) =>
      prev.map((e) =>
        e.id === entryId
          ? { ...e, pieceLogs: (e.pieceLogs || []).filter((l) => l.id !== logId) }
          : e
      )
    );
  };

  const handleSaveCurrentWeekClosure = async (lockWeek = draftIsClosed) => {
    if (!canEditFinance) return;
    setIsSavingClosure(true);
    try {
      const payload: WeeklyCostClosure = {
        ...draftClosureObject,
        isClosed: lockWeek,
        closedAt: lockWeek ? draftClosureObject.closedAt || new Date().toISOString() : undefined,
        updatedAt: new Date().toISOString(),
        updatedBy: userProfile?.name || 'الإدارة',
      };
      await onSaveWeeklyClosure(payload);
      setDraftIsClosed(lockWeek);
      showToast(
        lockWeek
          ? `تم حفظ وإقفال حسابات أسبوع ${selectedWeek.weekStart} بنجاح.`
          : `تم حفظ بيانات أسبوع ${selectedWeek.weekStart} بنجاح.`,
        'success'
      );
    } catch {
      showToast('تعذر حفظ كشف الإقفال الأسبوعي.', 'error');
    } finally {
      setIsSavingClosure(false);
    }
  };

  const handleSyncSingleOrderCost = async (order: JobOrderPopulated) => {
    if (!canEditFinance) return;
    const sheet = buildSyncedOrderCostSheetFromLedger({
      order,
      allMaterialTxns: stageMaterialTxns,
      allClosures: [
        ...weeklyCostClosures.filter((c) => c.weekStart !== draftClosureObject.weekStart),
        draftClosureObject,
      ],
      updatedBy: userProfile?.name || 'المحاسبة الأسبوعية',
    });
    await onSyncOrderCostSheet(order.id, sheet);
    showToast(`تم ترحيل تكلفة المخزن والمقطوعيات للأمر ${order.order_number}.`, 'success');
  };

  const handleBatchSyncAllWeekOrders = async () => {
    if (!canEditFinance || !onBatchSyncOrderCostSheets || report.orderBreakdowns.length === 0) {
      return;
    }
    setIsSyncingAllOrders(true);
    try {
      const mergedClosures = [
        ...weeklyCostClosures.filter((c) => c.weekStart !== draftClosureObject.weekStart),
        draftClosureObject,
      ];
      const updates = report.orderBreakdowns.map((row) => ({
        orderId: row.order.id,
        costSheet: buildSyncedOrderCostSheetFromLedger({
          order: row.order,
          allMaterialTxns: stageMaterialTxns,
          allClosures: mergedClosures,
          updatedBy: userProfile?.name || 'المحاسبة الأسبوعية',
        }),
      }));
      await onBatchSyncOrderCostSheets(updates);
      showToast(`تم ترحيل التكلفة الفعلية التراكمية لـ ${updates.length} أمر شغل بنجاح.`, 'success');
    } finally {
      setIsSyncingAllOrders(false);
    }
  };

  const handleExportWeeklyCsv = () => {
    const csv = buildWeeklyClosureCsv(report);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `weekly-cost-closure-${selectedWeek.weekStart}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleQuickSetupAllStarter = async () => {
    if (!canEditFinance) return;
    await onSaveBatchWarehouseItems(DEFAULT_WAREHOUSE_STARTER_ITEMS);
    await onSaveBatchStaffRoster(DEFAULT_STAFF_STARTER_ROSTER);
    setDraftPayroll(DEFAULT_STAFF_STARTER_ROSTER.map(createPayrollEntryFromStaffMember));
    showToast('تم تفعيل المخزن والعمالة الاسترشادية جاهزة للتعديل والحساب الأسبوعي.', 'success');
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* HEADER CARD & WEEK NAVIGATOR */}
      <div className="no-print bg-white dark:bg-slate-900 rounded-2xl p-5 sm:p-6 border border-slate-200 dark:border-slate-800 shadow-xs space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-[#16253B] text-[#E6C87E] flex items-center justify-center shrink-0">
              <Warehouse className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white">
                التكاليف الأسبوعية والمخزن والرواتب
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                إقفال أسبوعي (السبت ← الجمعة) لصرف خامات المراحل، رواتب اليومية والإنتاج والمشرفين والسيلز، والإيجارات والسيارات
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onOpenCostingStudio && (
              <button
                type="button"
                onClick={onOpenCostingStudio}
                className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
              >
                <ArrowLeftRight className="w-3.5 h-3.5 text-[#4B83B8]" />
                <span>تسعير الأوامر</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleExportWeeklyCsv}
              className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5 text-emerald-600" />
              <span>تصدير CSV</span>
            </button>
            <button
              type="button"
              onClick={() => printElementById('weekly-costing-print-area', 'portrait')}
              className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-[#16253B] hover:bg-[#1E3250] text-white text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
            >
              <Printer className="w-3.5 h-3.5 text-[#E6C87E]" />
              <span>طباعة التقرير</span>
            </button>
          </div>
        </div>

        {/* Week Selector Bar */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedWeek(shiftFactoryWeek(selectedWeek.weekStart, -1))}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap shrink-0"
            >
              <ChevronRight className="w-4 h-4" />
              <span>الأسبوع السابق</span>
            </button>

            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg bg-[#16253B] text-white text-xs font-mono font-bold tabular-nums">
              <Calendar className="w-3.5 h-3.5 text-[#E6C87E]" />
              <span>
                {selectedWeek.weekStart} ← {selectedWeek.weekEnd}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setSelectedWeek(shiftFactoryWeek(selectedWeek.weekStart, 1))}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>الأسبوع التالي</span>
              <ChevronLeft className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => setSelectedWeek(getFactoryWeekBounds())}
              className="px-2.5 py-1.5 rounded-lg text-xs font-bold text-[#4B83B8] dark:text-[#8CB4D9] hover:bg-white dark:hover:bg-slate-900 cursor-pointer whitespace-nowrap shrink-0"
            >
              الأسبوع الحالي
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <label
                htmlFor="weekly-jump-date"
                className="text-xs font-bold text-slate-600 dark:text-slate-300 whitespace-nowrap"
              >
                انتقال لتاريخ:
              </label>
              <input
                id="weekly-jump-date"
                type="date"
                value={selectedWeek.weekStart}
                onChange={(e) => {
                  if (e.target.value) setSelectedWeek(getFactoryWeekBounds(e.target.value));
                }}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono font-bold text-slate-900 dark:text-slate-100"
              />
            </div>

            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold ${
                draftIsClosed
                  ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                  : 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800'
              }`}
            >
              {draftIsClosed ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
              <span>{draftIsClosed ? 'أسبوع مقفل ومعتمد' : 'أسبوع مفتوح للتحرير'}</span>
            </span>
          </div>
        </div>

        {/* 4 Inner Tabs */}
        <div
          className="inline-flex flex-wrap items-center gap-1.5 p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700"
          role="tablist"
          aria-label="أقسام التكاليف الأسبوعية"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'summary'}
            onClick={() => setActiveTab('summary')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-black cursor-pointer whitespace-nowrap shrink-0 ${
              activeTab === 'summary'
                ? 'bg-[#16253B] text-white shadow-xs'
                : 'text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-700'
            }`}
          >
            <Layers className="w-4 h-4" />
            <span>ملخص الإقفال الأسبوعي</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'warehouse'}
            onClick={() => setActiveTab('warehouse')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-black cursor-pointer whitespace-nowrap shrink-0 ${
              activeTab === 'warehouse'
                ? 'bg-[#16253B] text-white shadow-xs'
                : 'text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-700'
            }`}
          >
            <Package className="w-4 h-4" />
            <span>المخزن وصرف المراحل ({weekTxns.length})</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'payroll'}
            onClick={() => setActiveTab('payroll')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-black cursor-pointer whitespace-nowrap shrink-0 ${
              activeTab === 'payroll'
                ? 'bg-[#16253B] text-white shadow-xs'
                : 'text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-700'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>الرواتب والأجور الأسبوعية ({draftPayroll.length})</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'expenses'}
            onClick={() => setActiveTab('expenses')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-black cursor-pointer whitespace-nowrap shrink-0 ${
              activeTab === 'expenses'
                ? 'bg-[#16253B] text-white shadow-xs'
                : 'text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-700'
            }`}
          >
            <Building2 className="w-4 h-4" />
            <span>المصاريف الأسبوعية والسيارات</span>
          </button>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* TAB 1: WEEKLY CLOSURE SUMMARY (PRINTABLE AREA)                        */}
      {/* ===================================================================== */}
      {activeTab === 'summary' && (
        <div id="weekly-costing-print-area" className="space-y-6">
          {warehouseItems.length === 0 && draftPayroll.length === 0 && canEditFinance && (
            <div className="no-print bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <h3 className="text-sm font-black text-amber-950 dark:text-amber-100">
                  ابدأ الإقفال الأسبوعي بخطوة واحدة
                </h3>
                <p className="text-xs text-amber-800 dark:text-amber-200/90">
                  يمكنك تحميل دليل خامات المخزن الاسترشادي وطاقم المصنع (يومية + مقطوعية + الاثنين معاً + رواتب ثابتة) لتجربة الحساب الأسبوعي فوراً وتعديله لاحقاً.
                </p>
              </div>
              <button
                type="button"
                onClick={handleQuickSetupAllStarter}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#16253B] hover:bg-[#1E3250] text-white text-xs font-black cursor-pointer whitespace-nowrap shrink-0"
              >
                <Sparkles className="w-4 h-4 text-[#E6C87E]" />
                <span>تجهيز المخزن والعمالة الاسترشادي</span>
              </button>
            </div>
          )}

          {/* Print Header Only */}
          <div className="hidden print:block border-b-2 border-slate-800 pb-3 mb-4">
            <h1 className="text-xl font-black text-slate-900">
              تقرير الإقفال الأسبوعي للتكاليف والمخزن والرواتب — النجار فيرنتشر
            </h1>
            <p className="text-xs font-bold text-slate-600 mt-1">
              الفترة: {selectedWeek.weekStart} إلى {selectedWeek.weekEnd}
            </p>
          </div>

          {/* 4 KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-xs">
              <div className="text-xs font-bold text-slate-500 dark:text-slate-400">
                إجمالي مصروفات الأسبوع الشامل
              </div>
              <div className="text-2xl font-black font-mono tabular-nums text-slate-900 dark:text-white mt-1.5">
                {fmtMoney(report.grandTotalWeeklyCost)}
              </div>
              <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400 mt-2">
                رواتب الأسبوع:{' '}
                <span className="font-mono tabular-nums text-slate-800 dark:text-slate-200">
                  {fmtMoney(report.totalWeeklyPayroll)}
                </span>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-xs">
              <div className="text-xs font-bold text-slate-500 dark:text-slate-400">
                تكلفة التصنيع المباشرة (مراحل + خامات + عمالة)
              </div>
              <div className="text-2xl font-black font-mono tabular-nums text-[#233B5D] dark:text-[#8CB4D9] mt-1.5">
                {fmtMoney(report.tier1DirectProductionTotal)}
              </div>
              <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400 mt-2">
                خامات صافية:{' '}
                <span className="font-mono tabular-nums text-slate-800 dark:text-slate-200">
                  {fmtMoney(report.materialsIssuedNet)}
                </span>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-xs">
              <div className="text-xs font-bold text-slate-500 dark:text-slate-400">
                أوامر مُسلّمة هذا الأسبوع ({report.deliveredOrdersCount})
              </div>
              <div className="text-2xl font-black font-mono tabular-nums text-emerald-700 dark:text-emerald-400 mt-1.5">
                {fmtMoney(report.deliveredRevenueTotal)}
              </div>
              <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400 mt-2">
                تكلفة مباشرة تراكمية:{' '}
                <span className="font-mono tabular-nums text-slate-800 dark:text-slate-200">
                  {fmtMoney(report.deliveredCumulativeDirectCost)}
                </span>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-xs">
              <div className="text-xs font-bold text-slate-500 dark:text-slate-400">
                تكلفة مُضافة على أوامر تحت التشغيل (WIP)
              </div>
              <div className="text-2xl font-black font-mono tabular-nums text-amber-700 dark:text-amber-400 mt-1.5">
                {fmtMoney(report.wipDirectCostAddedThisWeek)}
              </div>
              <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400 mt-2">
                إجمالي التشغيل + المعارض والسيارات:{' '}
                <span className="font-mono tabular-nums text-slate-800 dark:text-slate-200">
                  {fmtMoney(report.tier2FactoryOverheadTotal + report.tier3SalesAdminTotal)}
                </span>
              </div>
            </div>
          </div>

          {/* 3-Tier Accounting P&L Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* Tier 1 */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex items-center justify-between pb-2.5 border-b border-slate-100 dark:border-slate-800">
                <h3 className="text-sm font-black text-slate-900 dark:text-white">
                  1. التصنيع المباشر للمراحل
                </h3>
                <span className="text-sm font-black font-mono tabular-nums text-[#233B5D] dark:text-[#8CB4D9]">
                  {fmtMoney(report.tier1DirectProductionTotal)}
                </span>
              </div>
              <div className="space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-600 dark:text-slate-400">صافي خامات منصرفة للمراحل</span>
                  <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100">
                    {fmtMoney(report.materialsIssuedNet)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600 dark:text-slate-400">هوالك مباشرة على المراحل</span>
                  <span className="font-mono font-bold tabular-nums text-rose-600 dark:text-rose-400">
                    {fmtMoney(report.stageWasteDirect)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600 dark:text-slate-400">منصرف مراحل سريع</span>
                  <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100">
                    {fmtMoney(report.quickStageExpenses)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600 dark:text-slate-400">أجور الإنتاج بالمقطوعية</span>
                  <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100">
                    {fmtMoney(report.productionPieceLabor)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600 dark:text-slate-400">يوميات عمالة الإنتاج</span>
                  <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100">
                    {fmtMoney(report.productionDailyLabor)}
                  </span>
                </div>
              </div>
            </div>

            {/* Tier 2 */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex items-center justify-between pb-2.5 border-b border-slate-100 dark:border-slate-800">
                <h3 className="text-sm font-black text-slate-900 dark:text-white">
                  2. تشغيل المصنع غير المباشر
                </h3>
                <span className="text-sm font-black font-mono tabular-nums text-slate-900 dark:text-white">
                  {fmtMoney(report.tier2FactoryOverheadTotal)}
                </span>
              </div>
              <div className="space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-600 dark:text-slate-400">رواتب المشرفين وأمناء المخازن</span>
                  <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100">
                    {fmtMoney(report.supervisorsWarehousePayroll)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600 dark:text-slate-400">رواتب الأمن والحراسة</span>
                  <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100">
                    {fmtMoney(report.securityPayroll)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600 dark:text-slate-400">إيجار المصنع الأسبوعي</span>
                  <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100">
                    {fmtMoney(report.factoryRentWeekly)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600 dark:text-slate-400">كهرباء ومياه وغاز المصنع</span>
                  <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100">
                    {fmtMoney(report.utilitiesFactoryWeekly)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600 dark:text-slate-400">صيانة المعدات والهوالك العامة</span>
                  <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100">
                    {fmtMoney(report.equipmentMaintenanceWeekly + report.generalWasteWeekly)}
                  </span>
                </div>
              </div>
            </div>

            {/* Tier 3 */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex items-center justify-between pb-2.5 border-b border-slate-100 dark:border-slate-800">
                <h3 className="text-sm font-black text-slate-900 dark:text-white">
                  3. المعارض والإدارة والسيارات
                </h3>
                <span className="text-sm font-black font-mono tabular-nums text-slate-900 dark:text-white">
                  {fmtMoney(report.tier3SalesAdminTotal)}
                </span>
              </div>
              <div className="space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-600 dark:text-slate-400">السيلز والمعارض + العمولات</span>
                  <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100">
                    {fmtMoney(report.showroomSalesPayroll)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600 dark:text-slate-400">الإداريين والمديرين</span>
                  <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100">
                    {fmtMoney(report.adminManagementPayroll)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600 dark:text-slate-400">السائقين والتركيب</span>
                  <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100">
                    {fmtMoney(report.driversPayroll)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600 dark:text-slate-400">إيجار ومرافق المعارض</span>
                  <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100">
                    {fmtMoney(report.showroomRentWeekly + report.utilitiesShowroomWeekly)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600 dark:text-slate-400">صيانة ووقود السيارات + نثريات</span>
                  <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100">
                    {fmtMoney(report.vehiclesFuelMaintenanceWeekly + report.miscAdminWeekly)}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Stage-by-Stage Cost Matrix */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs">
            <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-black text-slate-900 dark:text-white">
                  توزيع تكلفة الأسبوع حسب مرحلة الإنتاج
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  تجميع منصرف المخزن مطروحاً منه المرتجع + الهالك + أجر المقطوعية لكل مرحلة
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAllStages((v) => !v)}
                className="no-print text-xs font-bold text-[#4B83B8] dark:text-[#8CB4D9] hover:underline cursor-pointer"
              >
                {showAllStages ? 'إظهار المراحل النشطة فقط' : 'إظهار كل المراحل التسعة'}
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 font-black border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="py-3 px-4">المرحلة</th>
                    <th className="py-3 px-3 text-center">الأوامر</th>
                    <th className="py-3 px-3">منصرف خامات</th>
                    <th className="py-3 px-3">مرتجع</th>
                    <th className="py-3 px-3">هالك / سريع</th>
                    <th className="py-3 px-3">مقطوعية إنتاج</th>
                    <th className="py-3 px-4">الإجمالي المباشر</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {visibleStages.map((row) => (
                    <tr
                      key={row.stage}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-2.5 px-4 font-bold text-slate-900 dark:text-slate-100">
                        {row.stage}
                      </td>
                      <td className="py-2.5 px-3 text-center font-mono font-bold tabular-nums text-slate-700 dark:text-slate-300">
                        {row.ordersCount}
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-slate-800 dark:text-slate-200">
                        {fmtMoney(row.materialIssuedCost)}
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                        {row.materialReturnedCost > 0 ? `-${fmtMoney(row.materialReturnedCost)}` : '0'}
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-rose-600 dark:text-rose-400">
                        {fmtMoney(row.wasteCost + row.quickExpenseCost)}
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-slate-800 dark:text-slate-200">
                        {fmtMoney(row.pieceLaborCost)}
                      </td>
                      <td className="py-2.5 px-4 font-mono font-black tabular-nums text-slate-900 dark:text-white">
                        {fmtMoney(row.totalDirectCost)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Order-by-Order Cost Breakdown & Cost Sheet Sync */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs">
            <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-black text-slate-900 dark:text-white">
                  أوامر الشغل المتأثرة هذا الأسبوع والتكلفة التراكمية حتى التسليم ({report.orderBreakdowns.length})
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  يربط كل خامات المخزن ومقطوعيات العمال عبر كل الأسابيع لحساب التكلفة الفعلية التراكمية لكل أمر
                </p>
              </div>
              {canEditFinance && onBatchSyncOrderCostSheets && report.orderBreakdowns.length > 0 && (
                <button
                  type="button"
                  disabled={isSyncingAllOrders}
                  onClick={handleBatchSyncAllWeekOrders}
                  className="no-print inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-black cursor-pointer whitespace-nowrap shrink-0"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isSyncingAllOrders ? 'animate-spin' : ''}`} />
                  <span>ترحيل كل الأوامر لشيت التكلفة</span>
                </button>
              )}
            </div>

            {report.orderBreakdowns.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                لا توجد حركات صرف خامات أو مقطوعيات إنتاج مسجلة على أوامر شغل في هذا الأسبوع حتى الآن.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-right text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 font-black border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="py-3 px-4">أمر الشغل</th>
                      <th className="py-3 px-3">العميل / الموديل</th>
                      <th className="py-3 px-3">الوضع</th>
                      <th className="py-3 px-3">مصروف الأسبوع</th>
                      <th className="py-3 px-3">التراكمي حتى الآن</th>
                      <th className="py-3 px-3">سعر العقد</th>
                      <th className="py-3 px-4 no-print">ترحيل للتسعير</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {report.orderBreakdowns.map((row) => (
                      <tr
                        key={row.order.id}
                        className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                      >
                        <td className="py-3 px-4 font-mono font-black text-slate-900 dark:text-white whitespace-nowrap">
                          {row.order.order_number}
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-bold text-slate-900 dark:text-slate-100">
                            {row.order.customer?.name || 'عميل'}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[220px]">
                            {row.order.room_model_code}
                          </div>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <span
                            className={`inline-block px-2 py-0.5 rounded-md text-[11px] font-bold ${
                              row.isDeliveredThisWeek
                                ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                                : 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300'
                            }`}
                          >
                            {row.isDeliveredThisWeek ? 'مُسلّم هذا الأسبوع' : row.order.current_stage}
                          </span>
                        </td>
                        <td className="py-3 px-3 font-mono font-bold tabular-nums text-slate-800 dark:text-slate-200 whitespace-nowrap">
                          {fmtMoney(row.weekTotalDirectCost)}
                        </td>
                        <td className="py-3 px-3 font-mono font-black tabular-nums text-[#233B5D] dark:text-[#8CB4D9] whitespace-nowrap">
                          {fmtMoney(row.cumulativeTotalDirectCost)}
                        </td>
                        <td className="py-3 px-3 font-mono font-bold tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                          {fmtMoney(row.order.total_price)}
                        </td>
                        <td className="py-3 px-4 no-print whitespace-nowrap">
                          {canEditFinance && (
                            <button
                              type="button"
                              onClick={() => handleSyncSingleOrderCost(row.order)}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-[11px] font-bold cursor-pointer whitespace-nowrap"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                              <span>ترحيل لتكلفة الأمر</span>
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 2: WAREHOUSE & STAGE MATERIAL CONSUMPTION                         */}
      {/* ===================================================================== */}
      {activeTab === 'warehouse' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left Form: Record Stage Material Issue / Return / Waste */}
            <form
              onSubmit={handleSubmitStageMaterialTxn}
              className="lg:col-span-5 bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4"
            >
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <Hammer className="w-4 h-4 text-[#4B83B8]" />
                  <span>تسجيل حركة صرف / مرتجع / هالك على مرحلة</span>
                </h3>
              </div>

              {/* Txn Type Selector */}
              <div className="grid grid-cols-2 gap-2">
                {(['issue', 'return', 'stage_waste', 'quick_stage_expense'] as MaterialTxnType[]).map(
                  (t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setTxnType(t)}
                      className={`px-3 py-2 rounded-xl text-xs font-bold text-right border transition-colors cursor-pointer ${
                        txnType === t
                          ? 'bg-[#16253B] text-white border-[#16253B]'
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                      }`}
                    >
                      {MATERIAL_TXN_LABELS[t]}
                    </button>
                  )
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="txn-order-select"
                    className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1"
                  >
                    أمر الشغل
                  </label>
                  <select
                    id="txn-order-select"
                    value={txnOrderId}
                    onChange={(e) => setTxnOrderId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-900 dark:text-slate-100"
                  >
                    {sortedOrders.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.order_number} · {o.customer?.name || 'عميل'} ({o.room_model_code})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="txn-stage-select"
                    className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1"
                  >
                    مرحلة الإنتاج
                  </label>
                  <select
                    id="txn-stage-select"
                    value={txnStage}
                    onChange={(e) => setTxnStage(e.target.value as ProductionStage)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-900 dark:text-slate-100"
                  >
                    {PRODUCTION_STAGE_FLOW.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="txn-date-input"
                    className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1"
                  >
                    تاريخ الحركة
                  </label>
                  <input
                    id="txn-date-input"
                    type="date"
                    value={txnDate}
                    onChange={(e) => setTxnDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono font-bold text-slate-900 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label
                    htmlFor="txn-qty-input"
                    className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1"
                  >
                    الكمية
                  </label>
                  <input
                    id="txn-qty-input"
                    type="number"
                    min={0.1}
                    step="any"
                    value={txnQty}
                    onChange={(e) => setTxnQty(Number(e.target.value) || 0)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              {txnType !== 'quick_stage_expense' ? (
                <div>
                  <label
                    htmlFor="txn-item-select"
                    className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1"
                  >
                    صنف الخامة من المخزن ({warehouseItems.length} صنف)
                  </label>
                  {warehouseItems.length === 0 ? (
                    <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-200 flex items-center justify-between gap-2">
                      <span>المخزن فارغ حالياً</span>
                      <button
                        type="button"
                        onClick={handleLoadStarterWarehouse}
                        className="px-3 py-1.5 rounded-lg bg-[#16253B] text-white text-xs font-bold cursor-pointer whitespace-nowrap"
                      >
                        تحميل خامات استرشادية
                      </button>
                    </div>
                  ) : (
                    <select
                      id="txn-item-select"
                      value={txnWarehouseItemId}
                      onChange={(e) => setTxnWarehouseItemId(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-900 dark:text-slate-100"
                    >
                      {warehouseItems.map((it) => (
                        <option key={it.id} value={it.id}>
                          {it.name} — متاح: {it.stockQty} {it.unit} ({it.unitCost.toLocaleString()} ج.م)
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  <div>
                    <label
                      htmlFor="txn-quick-name"
                      className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1"
                    >
                      بيان المنصرف السريع للمرحلة
                    </label>
                    <input
                      id="txn-quick-name"
                      type="text"
                      value={txnQuickName}
                      onChange={(e) => setTxnQuickName(e.target.value)}
                      placeholder="مثال: صنفرة وغراء ومسامير إضافية..."
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label
                        htmlFor="txn-quick-cat"
                        className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1"
                      >
                        التصنيف
                      </label>
                      <select
                        id="txn-quick-cat"
                        value={txnQuickCategory}
                        onChange={(e) => setTxnQuickCategory(e.target.value as WarehouseCategory)}
                        className="w-full px-2 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-900 dark:text-slate-100"
                      >
                        {Object.entries(WAREHOUSE_CATEGORY_LABELS).map(([k, lbl]) => (
                          <option key={k} value={k}>
                            {lbl}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label
                        htmlFor="txn-quick-unit"
                        className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1"
                      >
                        الوحدة
                      </label>
                      <input
                        id="txn-quick-unit"
                        type="text"
                        value={txnQuickUnit}
                        onChange={(e) => setTxnQuickUnit(e.target.value)}
                        className="w-full px-2 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-900 dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="txn-quick-cost"
                        className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1"
                      >
                        سعر الوحدة (ج.م)
                      </label>
                      <input
                        id="txn-quick-cost"
                        type="number"
                        min={0}
                        value={txnQuickUnitCost}
                        onChange={(e) => setTxnQuickUnitCost(Number(e.target.value) || 0)}
                        className="w-full px-2 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100"
                      />
                    </div>
                  </div>
                </div>
              )}

              <div>
                <label
                  htmlFor="txn-notes-input"
                  className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1"
                >
                  ملاحظات الصرف / اسم المستلم (اختياري)
                </label>
                <input
                  id="txn-notes-input"
                  type="text"
                  value={txnNotes}
                  onChange={(e) => setTxnNotes(e.target.value)}
                  placeholder="مثال: صرف للأسطى حسن — دولاب 3 ضلفة..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-900 dark:text-slate-100"
                />
              </div>

              {canRecordWarehouse && (
                <button
                  type="submit"
                  disabled={isRecordingTxn}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#16253B] hover:bg-[#1E3250] disabled:opacity-60 text-white text-xs font-black cursor-pointer"
                >
                  <Plus className="w-4 h-4 text-[#E6C87E]" />
                  <span>تسجيل الحركة وتحميلها على المرحلة</span>
                </button>
              )}
            </form>

            {/* Right Panel: Weekly Stage Material Transactions Log */}
            <div className="lg:col-span-7 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden flex flex-col">
              <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-black text-slate-900 dark:text-white">
                    سجل حركات المخزن خلال الأسبوع ({weekTxns.length})
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    كل حركة صرف تقلل رصيد المخزن وتُحمل فوراً على تكلفة الأمر والمرحلة
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <label htmlFor="txn-filter-stage" className="sr-only">
                    تصفية حسب المرحلة
                  </label>
                  <select
                    id="txn-filter-stage"
                    value={txnFilterStage}
                    onChange={(e) => setTxnFilterStage(e.target.value)}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-800 dark:text-slate-100"
                  >
                    <option value="all">كل المراحل</option>
                    {PRODUCTION_STAGE_FLOW.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {weekTxns.length === 0 ? (
                <div className="p-10 text-center text-xs text-slate-500 dark:text-slate-400">
                  لم يتم تسجيل أي حركات صرف خامات في هذا الأسبوع بعد.
                </div>
              ) : (
                <div className="overflow-x-auto flex-1">
                  <table className="w-full text-right text-xs">
                    <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 font-black border-b border-slate-200 dark:border-slate-800">
                      <tr>
                        <th className="py-2.5 px-3">التاريخ / النوع</th>
                        <th className="py-2.5 px-3">الأمر والمرحلة</th>
                        <th className="py-2.5 px-3">الصنف والكمية</th>
                        <th className="py-2.5 px-3">القيمة</th>
                        <th className="py-2.5 px-3">إجراء</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {weekTxns.map((tx) => (
                        <tr key={tx.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                          <td className="py-2.5 px-3">
                            <div className="font-mono font-bold text-slate-700 dark:text-slate-300">
                              {tx.date}
                            </div>
                            <span
                              className={`inline-block mt-0.5 text-[11px] font-bold ${
                                tx.type === 'return'
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : tx.type === 'stage_waste'
                                  ? 'text-rose-600 dark:text-rose-400'
                                  : 'text-slate-600 dark:text-slate-400'
                              }`}
                            >
                              {MATERIAL_TXN_LABELS[tx.type]}
                            </span>
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="font-mono font-black text-slate-900 dark:text-white">
                              {tx.orderNumber}
                            </div>
                            <div className="text-[11px] font-bold text-[#4B83B8] dark:text-[#8CB4D9]">
                              {tx.stage}
                            </div>
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="font-bold text-slate-900 dark:text-slate-100">
                              {tx.itemName}
                            </div>
                            <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                              {tx.qty} {tx.unit} × {tx.unitCost.toLocaleString()}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 font-mono font-black tabular-nums text-slate-900 dark:text-white whitespace-nowrap">
                            {tx.type === 'return' ? '-' : ''}
                            {fmtMoney(tx.totalCost)}
                          </td>
                          <td className="py-2.5 px-3">
                            {canEditFinance && (
                              <button
                                type="button"
                                onClick={() => handleRevertAndDeleteTxn(tx)}
                                title="حذف وإرجاع الرصيد للمخزن"
                                className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          {/* Warehouse Stock Catalog */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-black text-slate-900 dark:text-white">
                  أرصدة مخزن الخامات ومواد التشطيب ({warehouseItems.length})
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  متابعة الكميات المتاحة بالمخزن وسعر الصرف للمراحل وتنبيهات الحد الأدنى
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {warehouseItems.length === 0 && canRecordWarehouse && (
                  <button
                    type="button"
                    onClick={handleLoadStarterWarehouse}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200 text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>تحميل 9 خامات استرشادية</span>
                  </button>
                )}
                {canRecordWarehouse && (
                  <button
                    type="button"
                    onClick={() => setShowNewItemForm((v) => !v)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#16253B] hover:bg-[#1E3250] text-white text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5 text-[#E6C87E]" />
                    <span>إضافة صنف خامة جديد</span>
                  </button>
                )}
              </div>
            </div>

            {showNewItemForm && (
              <form
                onSubmit={handleCreateWarehouseItem}
                className="p-4 sm:p-5 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-700 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-3 items-end"
              >
                <div className="lg:col-span-2">
                  <label
                    htmlFor="new-wh-name"
                    className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1"
                  >
                    اسم الخامة
                  </label>
                  <input
                    id="new-wh-name"
                    type="text"
                    required
                    value={newItemName}
                    onChange={(e) => setNewItemName(e.target.value)}
                    placeholder="مثال: لوح كونتر 18 مم قشرة أرو"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label
                    htmlFor="new-wh-cat"
                    className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1"
                  >
                    الفئة
                  </label>
                  <select
                    id="new-wh-cat"
                    value={newItemCat}
                    onChange={(e) => setNewItemCat(e.target.value as WarehouseCategory)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-900 dark:text-slate-100"
                  >
                    {Object.entries(WAREHOUSE_CATEGORY_LABELS).map(([k, lbl]) => (
                      <option key={k} value={k}>
                        {lbl}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="new-wh-unit"
                    className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1"
                  >
                    الوحدة
                  </label>
                  <input
                    id="new-wh-unit"
                    type="text"
                    value={newItemUnit}
                    onChange={(e) => setNewItemUnit(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label
                    htmlFor="new-wh-cost"
                    className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1"
                  >
                    سعر الوحدة
                  </label>
                  <input
                    id="new-wh-cost"
                    type="number"
                    min={0}
                    value={newItemCost}
                    onChange={(e) => setNewItemCost(Number(e.target.value) || 0)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono font-bold text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label
                    htmlFor="new-wh-stock"
                    className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1"
                  >
                    الرصيد الحالي
                  </label>
                  <input
                    id="new-wh-stock"
                    type="number"
                    min={0}
                    step="any"
                    value={newItemStock}
                    onChange={(e) => setNewItemStock(Number(e.target.value) || 0)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono font-bold text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <button
                    type="submit"
                    className="w-full px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black cursor-pointer whitespace-nowrap"
                  >
                    حفظ الصنف
                  </button>
                </div>
              </form>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 font-black border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="py-3 px-4">الكود</th>
                    <th className="py-3 px-3">الصنف</th>
                    <th className="py-3 px-3">الفئة</th>
                    <th className="py-3 px-3">سعر الوحدة</th>
                    <th className="py-3 px-3">الرصيد المتاح</th>
                    <th className="py-3 px-4">تغذية سريعة / حذف</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {warehouseItems.map((it) => {
                    const isLow = it.stockQty <= it.minStockQty;
                    return (
                      <tr key={it.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                        <td className="py-2.5 px-4 font-mono font-bold text-slate-500 dark:text-slate-400">
                          {it.sku}
                        </td>
                        <td className="py-2.5 px-3 font-bold text-slate-900 dark:text-slate-100">
                          {it.name}
                        </td>
                        <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300">
                          {WAREHOUSE_CATEGORY_LABELS[it.category]}
                        </td>
                        <td className="py-2.5 px-3 font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100">
                          {fmtMoney(it.unitCost)} / {it.unit}
                        </td>
                        <td className="py-2.5 px-3">
                          <span
                            className={`font-mono font-black tabular-nums ${
                              isLow
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-emerald-700 dark:text-emerald-400'
                            }`}
                          >
                            {it.stockQty} {it.unit}
                          </span>
                          {isLow && (
                            <span className="mr-2 text-[10px] font-bold text-rose-600 dark:text-rose-400">
                              (حد الطلب: {it.minStockQty})
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-4">
                          <div className="flex items-center gap-1.5">
                            {canRecordWarehouse && (
                              <button
                                type="button"
                                onClick={() => handleAdjustItemStock(it, 10)}
                                className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-[11px] font-mono font-bold cursor-pointer"
                              >
                                +10 توريد
                              </button>
                            )}
                            {canEditFinance && (
                              <button
                                type="button"
                                onClick={() => onDeleteWarehouseItem(it.id)}
                                className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                                title="حذف الصنف"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 3: WEEKLY PAYROLL (DAILY / PIECE / BOTH / MONTHLY FIXED)          */}
      {/* ===================================================================== */}
      {activeTab === 'payroll' && (
        <div className="space-y-6">
          {/* Payroll Action Bar */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <h3 className="text-sm font-black text-slate-900 dark:text-white">
                  كشف رواتب الأسبوع ({selectedWeek.weekStart} ← {selectedWeek.weekEnd})
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  يدعم المحاسبة باليومية، بالإنتاج (مقطوعية مربوطة بأمر الشغل والمرحلة)، بالاثنين معاً، أو بالراتب الشهري الثابت + العمولات
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {canEditFinance && (
                  <>
                    <button
                      type="button"
                      onClick={handlePopulateWeekFromRoster}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Users className="w-3.5 h-3.5 text-[#4B83B8]" />
                      <span>
                        {staffRoster.length === 0
                          ? 'تحميل الطاقم الاسترشادي (9 موظفين)'
                          : 'إدراج كل طاقم المصنع للأسبوع'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setShowNewStaffForm((v) => !v)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <UserPlus className="w-3.5 h-3.5 text-emerald-600" />
                      <span>إضافة عامل / موظف جديد</span>
                    </button>

                    <button
                      type="button"
                      disabled={isSavingClosure}
                      onClick={() => handleSaveCurrentWeekClosure(draftIsClosed)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#16253B] hover:bg-[#1E3250] disabled:opacity-60 text-white text-xs font-black cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Save className="w-3.5 h-3.5 text-[#E6C87E]" />
                      <span>{isSavingClosure ? 'جاري الحفظ...' : 'حفظ كشف الرواتب'}</span>
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Department Filter Strip */}
            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setDeptFilter('all')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer whitespace-nowrap ${
                  deptFilter === 'all'
                    ? 'bg-[#16253B] text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                }`}
              >
                الكل ({fmtMoney(report.totalWeeklyPayroll)})
              </button>
              {(Object.keys(STAFF_DEPARTMENT_LABELS) as StaffDepartment[]).map((dept) => (
                <button
                  key={dept}
                  type="button"
                  onClick={() => setDeptFilter(dept)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer whitespace-nowrap ${
                    deptFilter === dept
                      ? 'bg-[#16253B] text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  {STAFF_DEPARTMENT_LABELS[dept]} ({fmtMoney(report.payrollByDepartment[dept])})
                </button>
              ))}
            </div>

            {/* Add New Staff Inline Form */}
            {showNewStaffForm && (
              <form
                onSubmit={handleAddNewStaffMember}
                className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end"
              >
                <div className="lg:col-span-2">
                  <label
                    htmlFor="new-staff-name"
                    className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1"
                  >
                    الاسم الكامل
                  </label>
                  <input
                    id="new-staff-name"
                    type="text"
                    required
                    value={newStaffName}
                    onChange={(e) => setNewStaffName(e.target.value)}
                    placeholder="مثال: الأسطى كريم النجار"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label
                    htmlFor="new-staff-dept"
                    className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1"
                  >
                    القسم
                  </label>
                  <select
                    id="new-staff-dept"
                    value={newStaffDept}
                    onChange={(e) => setNewStaffDept(e.target.value as StaffDepartment)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-900 dark:text-slate-100"
                  >
                    {Object.entries(STAFF_DEPARTMENT_LABELS).map(([k, lbl]) => (
                      <option key={k} value={k}>
                        {lbl}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="new-staff-model"
                    className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1"
                  >
                    نظام المحاسبة
                  </label>
                  <select
                    id="new-staff-model"
                    value={newStaffPayModel}
                    onChange={(e) => setNewStaffPayModel(e.target.value as PayModel)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-900 dark:text-slate-100"
                  >
                    {Object.entries(PAY_MODEL_LABELS).map(([k, lbl]) => (
                      <option key={k} value={k}>
                        {lbl}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  {newStaffPayModel === 'monthly_fixed' ? (
                    <>
                      <label
                        htmlFor="new-staff-monthly"
                        className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1"
                      >
                        الراتب الشهري
                      </label>
                      <input
                        id="new-staff-monthly"
                        type="number"
                        min={0}
                        value={newStaffMonthlySalary}
                        onChange={(e) => setNewStaffMonthlySalary(Number(e.target.value) || 0)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono font-bold text-slate-900 dark:text-slate-100"
                      />
                    </>
                  ) : (
                    <>
                      <label
                        htmlFor="new-staff-daily"
                        className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1"
                      >
                        أجر اليومية (ج.م)
                      </label>
                      <input
                        id="new-staff-daily"
                        type="number"
                        min={0}
                        disabled={newStaffPayModel === 'piece_rate'}
                        value={newStaffPayModel === 'piece_rate' ? 0 : newStaffDailyRate}
                        onChange={(e) => setNewStaffDailyRate(Number(e.target.value) || 0)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono font-bold text-slate-900 dark:text-slate-100 disabled:opacity-50"
                      />
                    </>
                  )}
                </div>
                <div>
                  <button
                    type="submit"
                    className="w-full px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black cursor-pointer"
                  >
                    حفظ وإدراج
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* Payroll Cards */}
          {filteredPayrollEntries.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-10 border border-slate-200 dark:border-slate-800 text-center space-y-3">
              <p className="text-sm font-bold text-slate-600 dark:text-slate-300">
                لا يوجد موظفون مدرجون في كشف هذا الأسبوع بعد.
              </p>
              {canEditFinance && (
                <button
                  type="button"
                  onClick={handlePopulateWeekFromRoster}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#16253B] text-white text-xs font-black cursor-pointer"
                >
                  <Sparkles className="w-4 h-4 text-[#E6C87E]" />
                  <span>تعبئة الطاقم في كشف الأسبوع</span>
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {filteredPayrollEntries.map((entry) => {
                const totals = calculatePayrollEntryTotals(entry);
                const supportsDaily = entry.payModel === 'daily' || entry.payModel === 'both';
                const supportsPiece =
                  entry.payModel === 'piece_rate' || entry.payModel === 'both';
                const isExpanded = expandedPieceStaffId === entry.id;

                return (
                  <div
                    key={entry.id}
                    className="bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-5 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4"
                  >
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
                      {/* Identity & Pay Mode */}
                      <div className="lg:col-span-3 space-y-1">
                        <div className="text-sm font-black text-slate-900 dark:text-white">
                          {entry.staffName}
                        </div>
                        <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                          {STAFF_DEPARTMENT_LABELS[entry.department]}
                        </div>
                        <div className="pt-1">
                          <label htmlFor={`paymodel-${entry.id}`} className="sr-only">
                            نظام الحساب
                          </label>
                          <select
                            id={`paymodel-${entry.id}`}
                            disabled={!canEditFinance}
                            value={entry.payModel}
                            onChange={(e) =>
                              handleUpdatePayrollEntry(entry.id, {
                                payModel: e.target.value as PayModel,
                              })
                            }
                            className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[11px] font-bold text-slate-800 dark:text-slate-100"
                          >
                            {Object.entries(PAY_MODEL_LABELS).map(([k, lbl]) => (
                              <option key={k} value={k}>
                                {lbl}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      {/* Pay Inputs */}
                      <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-6 gap-2.5 items-end">
                        {supportsDaily && (
                          <>
                            <div>
                              <label
                                htmlFor={`days-${entry.id}`}
                                className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1"
                              >
                                أيام العمل
                              </label>
                              <input
                                id={`days-${entry.id}`}
                                type="number"
                                min={0}
                                max={7}
                                step={0.5}
                                disabled={!canEditFinance}
                                value={entry.daysWorked}
                                onChange={(e) =>
                                  handleUpdatePayrollEntry(entry.id, {
                                    daysWorked: Math.max(0, Number(e.target.value) || 0),
                                  })
                                }
                                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100"
                              />
                            </div>
                            <div>
                              <label
                                htmlFor={`rate-${entry.id}`}
                                className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1"
                              >
                                أجر اليومية
                              </label>
                              <input
                                id={`rate-${entry.id}`}
                                type="number"
                                min={0}
                                disabled={!canEditFinance}
                                value={entry.dailyRate}
                                onChange={(e) =>
                                  handleUpdatePayrollEntry(entry.id, {
                                    dailyRate: Math.max(0, Number(e.target.value) || 0),
                                  })
                                }
                                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100"
                              />
                            </div>
                          </>
                        )}

                        {entry.payModel === 'monthly_fixed' && (
                          <div className="col-span-2 sm:col-span-4">
                            <label
                              htmlFor={`fixed-${entry.id}`}
                              className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1"
                            >
                              نصيب الأسبوع (الشهري {entry.monthlySalary.toLocaleString()} ÷ 4.33)
                            </label>
                            <input
                              id={`fixed-${entry.id}`}
                              type="number"
                              min={0}
                              disabled={!canEditFinance}
                              value={entry.fixedWeeklyAmount}
                              onChange={(e) =>
                                handleUpdatePayrollEntry(entry.id, {
                                  fixedWeeklyAmount: Math.max(0, Number(e.target.value) || 0),
                                })
                              }
                              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100"
                            />
                          </div>
                        )}

                        {supportsPiece && (
                          <div
                            className={
                              entry.payModel === 'piece_rate'
                                ? 'col-span-2 sm:col-span-4'
                                : 'col-span-2 sm:col-span-2'
                            }
                          >
                            <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1">
                              مقطوعيات الإنتاج ({entry.pieceLogs.length})
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedPieceStaffId(isExpanded ? null : entry.id)
                              }
                              className="w-full px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-mono font-black tabular-nums text-[#233B5D] dark:text-[#8CB4D9] text-right cursor-pointer whitespace-nowrap"
                            >
                              {fmtMoney(totals.piecePay)} · {isExpanded ? 'إخفاء' : '+ إضافة شغل'}
                            </button>
                          </div>
                        )}

                        {entry.payModel === 'daily' && <div className="hidden sm:block sm:col-span-2" />}

                        <div>
                          <label
                            htmlFor={`bonus-${entry.id}`}
                            className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1"
                          >
                            {entry.department === 'showroom_sales'
                              ? 'عمولة / حافز'
                              : 'إضافي / حافز'}
                          </label>
                          <input
                            id={`bonus-${entry.id}`}
                            type="number"
                            min={0}
                            disabled={!canEditFinance}
                            value={entry.overtimeOrCommission}
                            onChange={(e) =>
                              handleUpdatePayrollEntry(entry.id, {
                                overtimeOrCommission: Math.max(0, Number(e.target.value) || 0),
                              })
                            }
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100"
                          />
                        </div>

                        <div>
                          <label
                            htmlFor={`ded-${entry.id}`}
                            className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1"
                          >
                            خصم / سلفة
                          </label>
                          <input
                            id={`ded-${entry.id}`}
                            type="number"
                            min={0}
                            disabled={!canEditFinance}
                            value={entry.deductions}
                            onChange={(e) =>
                              handleUpdatePayrollEntry(entry.id, {
                                deductions: Math.max(0, Number(e.target.value) || 0),
                              })
                            }
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono font-bold tabular-nums text-rose-600 dark:text-rose-400"
                          />
                        </div>
                      </div>

                      {/* Net Weekly Pay */}
                      <div className="lg:col-span-2 flex items-center justify-between lg:justify-end gap-3 pt-2 lg:pt-0 border-t lg:border-t-0 border-slate-100 dark:border-slate-800">
                        <div className="text-right lg:text-left">
                          <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                            صافي المستحق
                          </div>
                          <div className="text-base font-black font-mono tabular-nums text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                            {fmtMoney(totals.netPay)}
                          </div>
                          {entry.payModel === 'both' && (
                            <div className="text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                              يومية {totals.dailyPay.toLocaleString()} + إنتاج{' '}
                              {totals.piecePay.toLocaleString()}
                            </div>
                          )}
                        </div>
                        {canEditFinance && (
                          <button
                            type="button"
                            onClick={() =>
                              setDraftPayroll((prev) => prev.filter((p) => p.id !== entry.id))
                            }
                            className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                            title="استبعاد من كشف هذا الأسبوع"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Expandable Piece-Work Logs Drawer */}
                    {isExpanded && supportsPiece && (
                      <div className="pt-3 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 rounded-xl p-3.5 space-y-3">
                        <div className="text-xs font-black text-slate-800 dark:text-slate-100">
                          تسجيل مقطوعيات الإنتاج لـ ({entry.staffName}) وربطها بأمر الشغل والمرحلة
                        </div>

                        {canEditFinance && (
                          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
                            <div className="sm:col-span-3">
                              <label
                                htmlFor={`pl-ord-${entry.id}`}
                                className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1"
                              >
                                أمر الشغل
                              </label>
                              <select
                                id={`pl-ord-${entry.id}`}
                                value={newPieceOrderId}
                                onChange={(e) => setNewPieceOrderId(e.target.value)}
                                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-900 dark:text-slate-100"
                              >
                                {sortedOrders.map((o) => (
                                  <option key={o.id} value={o.id}>
                                    {o.order_number} · {o.customer?.name || 'عميل'}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div className="sm:col-span-3">
                              <label
                                htmlFor={`pl-stg-${entry.id}`}
                                className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1"
                              >
                                المرحلة
                              </label>
                              <select
                                id={`pl-stg-${entry.id}`}
                                value={newPieceStage}
                                onChange={(e) =>
                                  setNewPieceStage(e.target.value as ProductionStage)
                                }
                                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-900 dark:text-slate-100"
                              >
                                {PRODUCTION_STAGE_FLOW.map((st) => (
                                  <option key={st} value={st}>
                                    {st}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div className="sm:col-span-2">
                              <label
                                htmlFor={`pl-desc-${entry.id}`}
                                className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1"
                              >
                                البيان
                              </label>
                              <input
                                id={`pl-desc-${entry.id}`}
                                type="text"
                                value={newPieceDesc}
                                onChange={(e) => setNewPieceDesc(e.target.value)}
                                placeholder="تنجيد كنب / نجارة..."
                                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-900 dark:text-slate-100"
                              />
                            </div>
                            <div className="sm:col-span-2">
                              <label
                                htmlFor={`pl-amt-${entry.id}`}
                                className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1"
                              >
                                القيمة (ج.م)
                              </label>
                              <input
                                id={`pl-amt-${entry.id}`}
                                type="number"
                                min={0}
                                value={newPieceAmount}
                                onChange={(e) => setNewPieceAmount(Number(e.target.value) || 0)}
                                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono font-bold text-slate-900 dark:text-slate-100"
                              />
                            </div>
                            <div className="sm:col-span-2">
                              <button
                                type="button"
                                aria-label="إضافة مقطوعية"
                                onClick={() => handleAddPieceLogToEntry(entry.id)}
                                className="w-full py-1.5 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black cursor-pointer whitespace-nowrap"
                              >
                                + إضافة مقطوعية
                              </button>
                            </div>
                          </div>
                        )}

                        {entry.pieceLogs.length > 0 && (
                          <div className="space-y-1.5">
                            {entry.pieceLogs.map((pl) => (
                              <div
                                key={pl.id}
                                className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                              >
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-mono font-black text-slate-900 dark:text-white">
                                    {pl.orderNumber}
                                  </span>
                                  <span className="text-[#4B83B8] dark:text-[#8CB4D9] font-bold">
                                    {pl.stage}
                                  </span>
                                  <span className="text-slate-600 dark:text-slate-300">
                                    {pl.description}
                                  </span>
                                </div>
                                <div className="flex items-center gap-2">
                                  <span className="font-mono font-black tabular-nums text-slate-900 dark:text-white">
                                    {fmtMoney(pl.amount)}
                                  </span>
                                  {canEditFinance && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleRemovePieceLogFromEntry(entry.id, pl.id)
                                      }
                                      className="text-rose-600 hover:underline cursor-pointer"
                                    >
                                      حذف
                                    </button>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Master Staff Roster Directory */}
          {staffRoster.length > 0 && (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
              <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                <h3 className="text-sm font-black text-slate-900 dark:text-white">
                  دليل العمالة والموظفين الدائم ({staffRoster.length})
                </h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-right text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 font-black border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="py-2.5 px-4">الاسم</th>
                      <th className="py-2.5 px-3">القسم / المسمى</th>
                      <th className="py-2.5 px-3">نظام المحاسبة</th>
                      <th className="py-2.5 px-3">اليومية / الشهري</th>
                      <th className="py-2.5 px-4">حذف من الدليل</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {staffRoster.map((st) => (
                      <tr key={st.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                        <td className="py-2.5 px-4 font-bold text-slate-900 dark:text-white">
                          {st.name}
                        </td>
                        <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300">
                          {STAFF_DEPARTMENT_LABELS[st.department]} · {st.jobTitle}
                        </td>
                        <td className="py-2.5 px-3 font-bold text-[#233B5D] dark:text-[#8CB4D9]">
                          {PAY_MODEL_LABELS[st.payModel]}
                        </td>
                        <td className="py-2.5 px-3 font-mono font-bold tabular-nums text-slate-800 dark:text-slate-200">
                          {st.payModel === 'monthly_fixed'
                            ? `${st.monthlySalary.toLocaleString()} ج.م / شهر`
                            : st.payModel === 'piece_rate'
                            ? 'حسب المقطوعية'
                            : `${st.dailyRate.toLocaleString()} ج.م / يوم`}
                        </td>
                        <td className="py-2.5 px-4">
                          {canEditFinance && (
                            <button
                              type="button"
                              onClick={() => onDeleteStaffMember(st.id)}
                              className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 4: WEEKLY OVERHEADS (RENT, UTILITIES, EQUIPMENT & VEHICLES)       */}
      {/* ===================================================================== */}
      {activeTab === 'expenses' && (
        <div className="space-y-6">
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 sm:p-6 border border-slate-200 dark:border-slate-800 shadow-xs space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
              <div>
                <h3 className="text-base font-black text-slate-900 dark:text-white">
                  مصاريف التشغيل والإيجارات والمرافق وصيانة المعدات والسيارات الأسبوعية
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  سجّل مصروفات الأسبوع الفعلية أو اسحب الحصة الأسبوعية (÷ 4.333) من الإعدادات الشهرية وعدّل عليها
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setDraftOverheads(buildDefaultWeeklyOverheadsFromMonthly(monthlyOverheadConfig));
                  showToast('تم استيراد الحصة الأسبوعية التقديرية من المصاريف الشهرية.', 'info');
                }}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
              >
                <RefreshCw className="w-3.5 h-3.5 text-[#4B83B8]" />
                <span>استيراد الحصة الأسبوعية من إعدادات الشهر</span>
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Group 1: Factory Indirect Overheads */}
              <div className="p-4 sm:p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-4">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                    <Wrench className="w-4 h-4 text-[#4B83B8]" />
                    <span>مصاريف المصنع والورش الأسبوعية</span>
                  </h4>
                  <span className="font-mono font-black tabular-nums text-xs text-slate-700 dark:text-slate-200">
                    {fmtMoney(
                      draftOverheads.factoryRentWeekly +
                        draftOverheads.utilitiesFactoryWeekly +
                        draftOverheads.equipmentMaintenanceWeekly +
                        draftOverheads.generalWasteWeekly
                    )}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="oh-factory-rent"
                      className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1"
                    >
                      إيجار المصنع الأسبوعي
                    </label>
                    <input
                      id="oh-factory-rent"
                      type="number"
                      min={0}
                      disabled={!canEditFinance}
                      value={draftOverheads.factoryRentWeekly}
                      onChange={(e) =>
                        setDraftOverheads((p) => ({
                          ...p,
                          factoryRentWeekly: Math.max(0, Number(e.target.value) || 0),
                        }))
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="oh-factory-util"
                      className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1"
                    >
                      كهرباء ومياه وغاز المصنع
                    </label>
                    <input
                      id="oh-factory-util"
                      type="number"
                      min={0}
                      disabled={!canEditFinance}
                      value={draftOverheads.utilitiesFactoryWeekly}
                      onChange={(e) =>
                        setDraftOverheads((p) => ({
                          ...p,
                          utilitiesFactoryWeekly: Math.max(0, Number(e.target.value) || 0),
                        }))
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="oh-equip-maint"
                      className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1"
                    >
                      صيانة المعدات والماكينات
                    </label>
                    <input
                      id="oh-equip-maint"
                      type="number"
                      min={0}
                      disabled={!canEditFinance}
                      value={draftOverheads.equipmentMaintenanceWeekly}
                      onChange={(e) =>
                        setDraftOverheads((p) => ({
                          ...p,
                          equipmentMaintenanceWeekly: Math.max(0, Number(e.target.value) || 0),
                        }))
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="oh-gen-waste"
                      className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1"
                    >
                      الهوالك العامة غير المحملة على أمر
                    </label>
                    <input
                      id="oh-gen-waste"
                      type="number"
                      min={0}
                      disabled={!canEditFinance}
                      value={draftOverheads.generalWasteWeekly}
                      onChange={(e) =>
                        setDraftOverheads((p) => ({
                          ...p,
                          generalWasteWeekly: Math.max(0, Number(e.target.value) || 0),
                        }))
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono font-bold tabular-nums text-rose-600 dark:text-rose-400"
                    />
                  </div>
                </div>
              </div>

              {/* Group 2: Showroom, Vehicles & Misc SG&A */}
              <div className="p-4 sm:p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-4">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                    <Car className="w-4 h-4 text-[#4B83B8]" />
                    <span>المعارض والسيارات والنثريات الأسبوعية</span>
                  </h4>
                  <span className="font-mono font-black tabular-nums text-xs text-slate-700 dark:text-slate-200">
                    {fmtMoney(
                      draftOverheads.showroomRentWeekly +
                        draftOverheads.utilitiesShowroomWeekly +
                        draftOverheads.vehiclesFuelMaintenanceWeekly +
                        draftOverheads.miscAdminWeekly
                    )}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="oh-showroom-rent"
                      className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1"
                    >
                      إيجار المعارض والمخازن
                    </label>
                    <input
                      id="oh-showroom-rent"
                      type="number"
                      min={0}
                      disabled={!canEditFinance}
                      value={draftOverheads.showroomRentWeekly}
                      onChange={(e) =>
                        setDraftOverheads((p) => ({
                          ...p,
                          showroomRentWeekly: Math.max(0, Number(e.target.value) || 0),
                        }))
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="oh-showroom-util"
                      className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1"
                    >
                      كهرباء ومرافق المعارض
                    </label>
                    <input
                      id="oh-showroom-util"
                      type="number"
                      min={0}
                      disabled={!canEditFinance}
                      value={draftOverheads.utilitiesShowroomWeekly}
                      onChange={(e) =>
                        setDraftOverheads((p) => ({
                          ...p,
                          utilitiesShowroomWeekly: Math.max(0, Number(e.target.value) || 0),
                        }))
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="oh-vehicles-maint"
                      className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1"
                    >
                      صيانة ووقود وكاوتش السيارات
                    </label>
                    <input
                      id="oh-vehicles-maint"
                      type="number"
                      min={0}
                      disabled={!canEditFinance}
                      value={draftOverheads.vehiclesFuelMaintenanceWeekly}
                      onChange={(e) =>
                        setDraftOverheads((p) => ({
                          ...p,
                          vehiclesFuelMaintenanceWeekly: Math.max(0, Number(e.target.value) || 0),
                        }))
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="oh-misc-admin"
                      className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1"
                    >
                      نثريات إدارية وتسويق وإنترنت
                    </label>
                    <input
                      id="oh-misc-admin"
                      type="number"
                      min={0}
                      disabled={!canEditFinance}
                      value={draftOverheads.miscAdminWeekly}
                      onChange={(e) =>
                        setDraftOverheads((p) => ({
                          ...p,
                          miscAdminWeekly: Math.max(0, Number(e.target.value) || 0),
                        }))
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100"
                    />
                  </div>
                </div>
              </div>
            </div>

            <div>
              <label
                htmlFor="closure-notes"
                className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5"
              >
                ملاحظات الإقفال الأسبوعي (اختياري)
              </label>
              <textarea
                id="closure-notes"
                rows={2}
                disabled={!canEditFinance}
                value={draftNotes}
                onChange={(e) => setDraftNotes(e.target.value)}
                placeholder="مثال: شمل هذا الأسبوع صيانة سيارة النقل الكبيرة وحافز إضافي لقسم التنجيد..."
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-900 dark:text-slate-100"
              />
            </div>

            {canEditFinance && (
              <div className="flex flex-wrap items-center justify-end gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  disabled={isSavingClosure}
                  onClick={() => handleSaveCurrentWeekClosure(false)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 text-xs font-black cursor-pointer whitespace-nowrap"
                >
                  <Save className="w-4 h-4 text-[#4B83B8]" />
                  <span>حفظ كمسودة مفتوحة</span>
                </button>
                <button
                  type="button"
                  disabled={isSavingClosure}
                  onClick={() => handleSaveCurrentWeekClosure(true)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#16253B] hover:bg-[#1E3250] text-white text-xs font-black cursor-pointer whitespace-nowrap"
                >
                  <Lock className="w-4 h-4 text-[#E6C87E]" />
                  <span>حفظ واعتماد إقفال الأسبوع</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
