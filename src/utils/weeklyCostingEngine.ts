import { JobOrderPopulated, ProductionStage } from '../types';
import {
  CostBucketKey,
  createEmptyCostSheet,
  FactoryMonthlyOverheadConfig,
  mergeFactoryOverheadConfig,
  OrderCostSheet,
} from './costingEngine';
import { getTimePresetRange } from './smartSearchEngine';

export const PRODUCTION_STAGE_FLOW: ProductionStage[] = [
  'لم يبدأ',
  'نجارة عفش',
  'نجارة انتريهات',
  'خدمة وتجهيز',
  'كابينة أستر',
  'كابينة دوكو',
  'تنجيد',
  'تشطيب وتغليف',
  'جاهز للتسليم',
];

export type WarehouseCategory =
  | 'wood'
  | 'upholstery'
  | 'paint'
  | 'hardware'
  | 'packaging'
  | 'consumables';

export const WAREHOUSE_CATEGORY_LABELS: Record<WarehouseCategory, string> = {
  wood: 'أخشاب وكونتر وMDF',
  upholstery: 'أقمشة وإسفنج وتنجيد',
  paint: 'دهانات وسيلر وبولي يوريثان',
  hardware: 'إكسسوارات ومفصلات ورخام',
  packaging: 'كرتون وتغليف ولزق',
  consumables: 'مستهلكات وصنفرة وغراء',
};

export interface WarehouseItem {
  id: string;
  sku: string;
  name: string;
  category: WarehouseCategory;
  unit: string;
  unitCost: number;
  stockQty: number;
  minStockQty: number;
  updatedAt: string;
}

export const DEFAULT_WAREHOUSE_STARTER_ITEMS: WarehouseItem[] = [
  {
    id: 'wh-wood-counter18',
    sku: 'WD-CNT-18',
    name: 'لوح كونتر أرو قشرة 18 مم',
    category: 'wood',
    unit: 'لوح',
    unitCost: 1450,
    stockQty: 120,
    minStockQty: 20,
    updatedAt: '2026-11-01T00:00:00.000Z',
  },
  {
    id: 'wh-wood-beech',
    sku: 'WD-BCH-01',
    name: 'خشب زان أحمر روماني مبخر',
    category: 'wood',
    unit: 'متر',
    unitCost: 24000,
    stockQty: 12,
    minStockQty: 2,
    updatedAt: '2026-11-01T00:00:00.000Z',
  },
  {
    id: 'wh-wood-mdf',
    sku: 'WD-MDF-12',
    name: 'لوح MDF إسباني 12 مم',
    category: 'wood',
    unit: 'لوح',
    unitCost: 780,
    stockQty: 95,
    minStockQty: 15,
    updatedAt: '2026-11-01T00:00:00.000Z',
  },
  {
    id: 'wh-paint-sealer',
    sku: 'PT-SLR-01',
    name: 'بولي يوريثان وسيلر شفاف (كابينة)',
    category: 'paint',
    unit: 'جالون',
    unitCost: 1150,
    stockQty: 45,
    minStockQty: 10,
    updatedAt: '2026-11-01T00:00:00.000Z',
  },
  {
    id: 'wh-paint-duco',
    sku: 'PT-DUC-02',
    name: 'بوية دوكو فرن + مصلب وثنر',
    category: 'paint',
    unit: 'جالون',
    unitCost: 1350,
    stockQty: 38,
    minStockQty: 8,
    updatedAt: '2026-11-01T00:00:00.000Z',
  },
  {
    id: 'wh-uph-foam',
    sku: 'UP-FOM-35',
    name: 'إسفنج سوبر سوفت كثافة 35',
    category: 'upholstery',
    unit: 'لوح',
    unitCost: 920,
    stockQty: 60,
    minStockQty: 12,
    updatedAt: '2026-11-01T00:00:00.000Z',
  },
  {
    id: 'wh-uph-fabric',
    sku: 'UP-FAB-VEL',
    name: 'قماش تنجيد قطيفة تركي / كتان',
    category: 'upholstery',
    unit: 'متر',
    unitCost: 260,
    stockQty: 340,
    minStockQty: 50,
    updatedAt: '2026-11-01T00:00:00.000Z',
  },
  {
    id: 'wh-hw-hinges',
    sku: 'HW-HNG-SC',
    name: 'طقم مفصلات ومجاري درج سوفت كلوز',
    category: 'hardware',
    unit: 'طقم',
    unitCost: 420,
    stockQty: 150,
    minStockQty: 25,
    updatedAt: '2026-11-01T00:00:00.000Z',
  },
  {
    id: 'wh-pkg-wrap',
    sku: 'PK-WRP-01',
    name: 'رول بابلز وكرتون تغليف حماية',
    category: 'packaging',
    unit: 'لفة',
    unitCost: 350,
    stockQty: 55,
    minStockQty: 10,
    updatedAt: '2026-11-01T00:00:00.000Z',
  },
];

export type MaterialTxnType = 'issue' | 'return' | 'stage_waste' | 'quick_stage_expense';

export const MATERIAL_TXN_LABELS: Record<MaterialTxnType, string> = {
  issue: 'صرف خامة من المخزن',
  return: 'مرتجع فائض للمخزن',
  stage_waste: 'هالك مباشر بالمرحلة',
  quick_stage_expense: 'منصرف مرحلة سريع (خارج المخزن)',
};

export interface StageMaterialTransaction {
  id: string;
  date: string; // YYYY-MM-DD
  weekStart: string; // Saturday YYYY-MM-DD
  type: MaterialTxnType;
  jobOrderId: string;
  orderNumber: string;
  stage: ProductionStage;
  warehouseItemId?: string;
  itemCategory?: WarehouseCategory;
  itemName: string;
  unit: string;
  qty: number;
  unitCost: number;
  totalCost: number;
  notes?: string;
  createdBy?: string;
  createdAt: string;
}

export type StaffDepartment =
  | 'factory_production'
  | 'supervisors_warehouse'
  | 'admin_management'
  | 'security'
  | 'showroom_sales'
  | 'drivers_logistics';

export const STAFF_DEPARTMENT_LABELS: Record<StaffDepartment, string> = {
  factory_production: 'عمالة الإنتاج بالمصنع',
  supervisors_warehouse: 'المشرفين وأمناء المخازن',
  admin_management: 'الإداريين والمديرين',
  security: 'موظفي الأمن والحراسة',
  showroom_sales: 'السيلز والمعارض',
  drivers_logistics: 'السائقين والتركيب',
};

export type PayModel = 'daily' | 'piece_rate' | 'both' | 'monthly_fixed';

export const PAY_MODEL_LABELS: Record<PayModel, string> = {
  daily: 'باليومية',
  piece_rate: 'بالإنتاج (مقطوعية)',
  both: 'باليومية + الإنتاج معاً',
  monthly_fixed: 'راتب شهري ثابت',
};

export interface StaffMember {
  id: string;
  name: string;
  jobTitle: string;
  department: StaffDepartment;
  payModel: PayModel;
  dailyRate: number;
  monthlySalary: number;
  defaultStage?: ProductionStage;
  isActive: boolean;
  updatedAt: string;
}

export const DEFAULT_STAFF_STARTER_ROSTER: StaffMember[] = [
  {
    id: 'st-prod-carp1',
    name: 'الأسطى حسن النجار',
    jobTitle: 'نجار عفش رئيسي',
    department: 'factory_production',
    payModel: 'both',
    dailyRate: 400,
    monthlySalary: 0,
    defaultStage: 'نجارة عفش',
    isActive: true,
    updatedAt: '2026-11-01T00:00:00.000Z',
  },
  {
    id: 'st-prod-paint1',
    name: 'الأسطى محمود استرجي',
    jobTitle: 'فني دهانات كابينة أستر ودوكو',
    department: 'factory_production',
    payModel: 'piece_rate',
    dailyRate: 0,
    monthlySalary: 0,
    defaultStage: 'كابينة أستر',
    isActive: true,
    updatedAt: '2026-11-01T00:00:00.000Z',
  },
  {
    id: 'st-prod-uph1',
    name: 'الأسطى رضا المنجد',
    jobTitle: 'صنايعي تنجيد ركن وانتريهات',
    department: 'factory_production',
    payModel: 'piece_rate',
    dailyRate: 0,
    monthlySalary: 0,
    defaultStage: 'تنجيد',
    isActive: true,
    updatedAt: '2026-11-01T00:00:00.000Z',
  },
  {
    id: 'st-prod-help1',
    name: 'عماد مساعد تشطيب وتغليف',
    jobTitle: 'عامل يومية وتشطيب',
    department: 'factory_production',
    payModel: 'daily',
    dailyRate: 300,
    monthlySalary: 0,
    defaultStage: 'تشطيب وتغليف',
    isActive: true,
    updatedAt: '2026-11-01T00:00:00.000Z',
  },
  {
    id: 'st-sup-1',
    name: 'م. طارق مشرف الإنتاج والمخزن',
    jobTitle: 'مشرف جودة وأمين مخزن',
    department: 'supervisors_warehouse',
    payModel: 'monthly_fixed',
    dailyRate: 0,
    monthlySalary: 14000,
    isActive: true,
    updatedAt: '2026-11-01T00:00:00.000Z',
  },
  {
    id: 'st-adm-1',
    name: 'أ. سامح المحاسب الإداري',
    jobTitle: 'محاسب وإداري المصنع',
    department: 'admin_management',
    payModel: 'monthly_fixed',
    dailyRate: 0,
    monthlySalary: 16000,
    isActive: true,
    updatedAt: '2026-11-01T00:00:00.000Z',
  },
  {
    id: 'st-sec-1',
    name: 'عم إبراهيم حارس المصنع',
    jobTitle: 'أمن وحراسة ليلية',
    department: 'security',
    payModel: 'monthly_fixed',
    dailyRate: 0,
    monthlySalary: 7500,
    isActive: true,
    updatedAt: '2026-11-01T00:00:00.000Z',
  },
  {
    id: 'st-sls-1',
    name: 'أ. سلمى مسؤولة مبيعات المعرض',
    jobTitle: 'سيلز المعرض الرئيسي',
    department: 'showroom_sales',
    payModel: 'monthly_fixed',
    dailyRate: 0,
    monthlySalary: 9500,
    isActive: true,
    updatedAt: '2026-11-01T00:00:00.000Z',
  },
  {
    id: 'st-drv-1',
    name: 'عادل سائق سيارة النقل',
    jobTitle: 'سائق وتوصيل',
    department: 'drivers_logistics',
    payModel: 'daily',
    dailyRate: 350,
    monthlySalary: 0,
    isActive: true,
    updatedAt: '2026-11-01T00:00:00.000Z',
  },
];

export interface PieceWorkLog {
  id: string;
  jobOrderId: string;
  orderNumber: string;
  stage: ProductionStage;
  description: string;
  amount: number;
}

export interface WeeklyPayrollEntry {
  id: string;
  staffId: string;
  staffName: string;
  department: StaffDepartment;
  payModel: PayModel;
  daysWorked: number;
  dailyRate: number;
  monthlySalary: number;
  fixedWeeklyAmount: number;
  overtimeOrCommission: number;
  deductions: number;
  pieceLogs: PieceWorkLog[];
  notes?: string;
}

export interface WeeklyOverheadExpenses {
  factoryRentWeekly: number;
  showroomRentWeekly: number;
  utilitiesFactoryWeekly: number;
  utilitiesShowroomWeekly: number;
  equipmentMaintenanceWeekly: number;
  vehiclesFuelMaintenanceWeekly: number;
  generalWasteWeekly: number;
  miscAdminWeekly: number;
}

export interface WeeklyCostClosure {
  id: string; // weekStart YYYY-MM-DD (Saturday)
  weekStart: string;
  weekEnd: string; // Friday YYYY-MM-DD
  payrollEntries: WeeklyPayrollEntry[];
  overheads: WeeklyOverheadExpenses;
  notes?: string;
  isClosed?: boolean;
  closedAt?: string;
  updatedAt: string;
  updatedBy?: string;
}

function roundMoney(val: number): number {
  if (!Number.isFinite(val) || val < 0) return 0;
  return Math.round(val);
}

/**
 * Computes Saturday -> Friday Egyptian factory week bounds for any YYYY-MM-DD date string.
 */
export function getFactoryWeekBounds(referenceDateStr?: string): {
  id: string;
  weekStart: string;
  weekEnd: string;
  label: string;
} {
  let targetIso: string | undefined;
  if (referenceDateStr && /^\d{4}-\d{2}-\d{2}$/.test(referenceDateStr)) {
    targetIso = referenceDateStr;
  }
  const range = getTimePresetRange('this_week', targetIso, 'saturday')!;
  return {
    id: range.startDate,
    weekStart: range.startDate,
    weekEnd: range.endDate,
    label: `أسبوع ${range.startDate} ← ${range.endDate}`,
  };
}

export function shiftFactoryWeek(weekStartStr: string, deltaWeeks: number): {
  id: string;
  weekStart: string;
  weekEnd: string;
  label: string;
} {
  const [y, m, d] = weekStartStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d + deltaWeeks * 7);
  const pad = (n: number) => String(n).padStart(2, '0');
  const nextIso = `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;
  return getFactoryWeekBounds(nextIso);
}

/**
 * Derives balanced weekly fixed overhead defaults from FactoryMonthlyOverheadConfig (÷ 4.333 weeks/month).
 */
export function buildDefaultWeeklyOverheadsFromMonthly(
  monthlyConfig?: Partial<FactoryMonthlyOverheadConfig> | null
): WeeklyOverheadExpenses {
  const cfg = mergeFactoryOverheadConfig(monthlyConfig);
  const WEEKS_PER_MONTH = 4.3333;
  return {
    factoryRentWeekly: Math.round(cfg.lines.factory_rent / WEEKS_PER_MONTH),
    showroomRentWeekly: Math.round(cfg.lines.showroom_warehouse_rent / WEEKS_PER_MONTH),
    utilitiesFactoryWeekly: Math.round(
      (cfg.lines.electricity_power * 0.8 + cfg.lines.water_gas_fuel) / WEEKS_PER_MONTH
    ),
    utilitiesShowroomWeekly: Math.round((cfg.lines.electricity_power * 0.2) / WEEKS_PER_MONTH),
    equipmentMaintenanceWeekly: Math.round(
      cfg.lines.machine_maintenance_depreciation / WEEKS_PER_MONTH
    ),
    vehiclesFuelMaintenanceWeekly: 0,
    generalWasteWeekly: 0,
    miscAdminWeekly: Math.round(
      (cfg.lines.marketing_comms_misc +
        cfg.customItems.reduce((s, it) => s + roundMoney(it.monthly_amount), 0)) /
        WEEKS_PER_MONTH
    ),
  };
}

export function createPayrollEntryFromStaffMember(staff: StaffMember): WeeklyPayrollEntry {
  const WEEKS_PER_MONTH = 4.3333;
  const isDaily = staff.payModel === 'daily' || staff.payModel === 'both';
  const isFixed = staff.payModel === 'monthly_fixed';
  return {
    id: `pay-${staff.id}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    staffId: staff.id,
    staffName: staff.name,
    department: staff.department,
    payModel: staff.payModel,
    daysWorked: isDaily ? 6 : 0,
    dailyRate: roundMoney(staff.dailyRate),
    monthlySalary: roundMoney(staff.monthlySalary),
    fixedWeeklyAmount: isFixed ? Math.round(roundMoney(staff.monthlySalary) / WEEKS_PER_MONTH) : 0,
    overtimeOrCommission: 0,
    deductions: 0,
    pieceLogs: [],
  };
}

export interface PayrollEntryTotals {
  dailyPay: number;
  piecePay: number;
  fixedPay: number;
  bonusOrCommission: number;
  deductions: number;
  netPay: number;
}

export function calculatePayrollEntryTotals(entry: WeeklyPayrollEntry): PayrollEntryTotals {
  const dailyPay =
    entry.payModel === 'daily' || entry.payModel === 'both'
      ? roundMoney((Number(entry.daysWorked) || 0) * roundMoney(entry.dailyRate))
      : 0;

  const piecePay =
    entry.payModel === 'piece_rate' || entry.payModel === 'both'
      ? (entry.pieceLogs || []).reduce((s, p) => s + roundMoney(p.amount), 0)
      : 0;

  const fixedPay =
    entry.payModel === 'monthly_fixed' ? roundMoney(entry.fixedWeeklyAmount) : 0;

  const bonusOrCommission = roundMoney(entry.overtimeOrCommission);
  const deductions = roundMoney(entry.deductions);
  const netPay = Math.max(0, dailyPay + piecePay + fixedPay + bonusOrCommission - deductions);

  return {
    dailyPay,
    piecePay,
    fixedPay,
    bonusOrCommission,
    deductions,
    netPay,
  };
}

/**
 * Computes new warehouse item stockQty after recording or reverting a stage material transaction.
 */
export function applyMaterialTxnToItemStock(
  currentStockQty: number,
  txnType: MaterialTxnType,
  qty: number,
  direction: 'apply' | 'revert' = 'apply'
): number {
  const cleanQty = Math.max(0, Number(qty) || 0);
  const sign = direction === 'apply' ? 1 : -1;
  if (txnType === 'issue' || txnType === 'stage_waste') {
    return Math.max(0, Math.round((currentStockQty - sign * cleanQty) * 100) / 100);
  }
  if (txnType === 'return') {
    return Math.max(0, Math.round((currentStockQty + sign * cleanQty) * 100) / 100);
  }
  return currentStockQty;
}

export interface StageCostBreakdownRow {
  stage: ProductionStage;
  materialIssuedCost: number;
  materialReturnedCost: number;
  wasteCost: number;
  quickExpenseCost: number;
  netMaterialCost: number;
  pieceLaborCost: number;
  totalDirectCost: number;
  txnCount: number;
  ordersCount: number;
}

export interface OrderWeeklyCumulativeBreakdown {
  order: JobOrderPopulated;
  weekMaterialNetCost: number;
  weekPieceLaborCost: number;
  weekTotalDirectCost: number;
  cumulativeMaterialNetCost: number;
  cumulativePieceLaborCost: number;
  cumulativeTotalDirectCost: number;
  stageTotalsCumulative: Partial<Record<ProductionStage, number>>;
  isDeliveredThisWeek: boolean;
}

export interface WeeklyCostingReport {
  weekStart: string;
  weekEnd: string;
  // Tier 1: Direct Production Costs (Week)
  materialsIssuedNet: number;
  stageWasteDirect: number;
  quickStageExpenses: number;
  productionPieceLabor: number;
  productionDailyLabor: number;
  tier1DirectProductionTotal: number;
  // Tier 2: Factory Indirect Overhead (Week)
  supervisorsWarehousePayroll: number;
  securityPayroll: number;
  factoryRentWeekly: number;
  utilitiesFactoryWeekly: number;
  equipmentMaintenanceWeekly: number;
  generalWasteWeekly: number;
  tier2FactoryOverheadTotal: number;
  // Tier 3: Showroom, Sales, Admin & Vehicles SG&A (Week)
  showroomSalesPayroll: number;
  adminManagementPayroll: number;
  driversPayroll: number;
  showroomRentWeekly: number;
  utilitiesShowroomWeekly: number;
  vehiclesFuelMaintenanceWeekly: number;
  miscAdminWeekly: number;
  tier3SalesAdminTotal: number;
  // Combined Outflow
  totalWeeklyPayroll: number;
  grandTotalWeeklyCost: number;
  // Breakdown by Department
  payrollByDepartment: Record<StaffDepartment, number>;
  // Breakdown by Stage
  byStage: StageCostBreakdownRow[];
  // Breakdown by Order
  orderBreakdowns: OrderWeeklyCumulativeBreakdown[];
  // Delivered this week vs WIP
  deliveredOrdersCount: number;
  deliveredRevenueTotal: number;
  deliveredCumulativeDirectCost: number;
  deliveredGrossMarginBeforeOverhead: number;
  wipDirectCostAddedThisWeek: number;
}

export function computeWeeklyCostingReport(params: {
  weekStart: string;
  weekEnd: string;
  orders: JobOrderPopulated[];
  closure?: Partial<WeeklyCostClosure> | null;
  allMaterialTxns: StageMaterialTransaction[];
  allClosures?: WeeklyCostClosure[];
}): WeeklyCostingReport {
  const { weekStart, weekEnd, orders, closure, allMaterialTxns, allClosures = [] } = params;

  const weekTxns = allMaterialTxns.filter(
    (t) => t.weekStart === weekStart || (t.date >= weekStart && t.date <= weekEnd)
  );

  // Build cumulative closures list ensuring current draft closure overrides stored one for weekStart
  const closureByWeek = new Map<string, Partial<WeeklyCostClosure>>();
  allClosures.forEach((c) => closureByWeek.set(c.weekStart, c));
  if (closure) {
    closureByWeek.set(weekStart, closure);
  }

  const payrollEntries = closure?.payrollEntries || [];
  const overheads: WeeklyOverheadExpenses = {
    factoryRentWeekly: roundMoney(closure?.overheads?.factoryRentWeekly || 0),
    showroomRentWeekly: roundMoney(closure?.overheads?.showroomRentWeekly || 0),
    utilitiesFactoryWeekly: roundMoney(closure?.overheads?.utilitiesFactoryWeekly || 0),
    utilitiesShowroomWeekly: roundMoney(closure?.overheads?.utilitiesShowroomWeekly || 0),
    equipmentMaintenanceWeekly: roundMoney(closure?.overheads?.equipmentMaintenanceWeekly || 0),
    vehiclesFuelMaintenanceWeekly: roundMoney(
      closure?.overheads?.vehiclesFuelMaintenanceWeekly || 0
    ),
    generalWasteWeekly: roundMoney(closure?.overheads?.generalWasteWeekly || 0),
    miscAdminWeekly: roundMoney(closure?.overheads?.miscAdminWeekly || 0),
  };

  // Payroll aggregation
  const payrollByDepartment: Record<StaffDepartment, number> = {
    factory_production: 0,
    supervisors_warehouse: 0,
    admin_management: 0,
    security: 0,
    showroom_sales: 0,
    drivers_logistics: 0,
  };

  let productionPieceLabor = 0;
  let productionDailyLabor = 0;
  let totalWeeklyPayroll = 0;

  const weekPieceByOrder = new Map<string, number>();
  const weekPieceByStage = new Map<ProductionStage, number>();

  payrollEntries.forEach((entry) => {
    const t = calculatePayrollEntryTotals(entry);
    totalWeeklyPayroll += t.netPay;
    payrollByDepartment[entry.department] =
      (payrollByDepartment[entry.department] || 0) + t.netPay;

    if (entry.department === 'factory_production') {
      productionPieceLabor += t.piecePay;
      productionDailyLabor += Math.max(0, t.netPay - t.piecePay);
    } else {
      // If non-production logged piece work, still track piece pay per order
      productionPieceLabor += t.piecePay;
    }

    (entry.pieceLogs || []).forEach((log) => {
      const amt = roundMoney(log.amount);
      if (amt > 0) {
        weekPieceByOrder.set(log.jobOrderId, (weekPieceByOrder.get(log.jobOrderId) || 0) + amt);
        weekPieceByStage.set(log.stage, (weekPieceByStage.get(log.stage) || 0) + amt);
      }
    });
  });

  // Materials aggregation for the week & by stage
  let materialsIssuedNet = 0;
  let stageWasteDirect = 0;
  let quickStageExpenses = 0;

  const stageMap = new Map<
    ProductionStage,
    StageCostBreakdownRow & { _orders: Set<string> }
  >();
  PRODUCTION_STAGE_FLOW.forEach((st) => {
    stageMap.set(st, {
      stage: st,
      materialIssuedCost: 0,
      materialReturnedCost: 0,
      wasteCost: 0,
      quickExpenseCost: 0,
      netMaterialCost: 0,
      pieceLaborCost: weekPieceByStage.get(st) || 0,
      totalDirectCost: weekPieceByStage.get(st) || 0,
      txnCount: 0,
      ordersCount: 0,
      _orders: new Set<string>(),
    });
  });

  const weekMaterialNetByOrder = new Map<string, number>();

  weekTxns.forEach((txn) => {
    const cost = roundMoney(txn.totalCost || txn.qty * txn.unitCost);
    const stRow = stageMap.get(txn.stage) || stageMap.get('لم يبدأ')!;
    stRow.txnCount += 1;
    if (txn.jobOrderId) stRow._orders.add(txn.jobOrderId);

    if (txn.type === 'issue') {
      materialsIssuedNet += cost;
      stRow.materialIssuedCost += cost;
      weekMaterialNetByOrder.set(
        txn.jobOrderId,
        (weekMaterialNetByOrder.get(txn.jobOrderId) || 0) + cost
      );
    } else if (txn.type === 'return') {
      materialsIssuedNet -= cost;
      stRow.materialReturnedCost += cost;
      weekMaterialNetByOrder.set(
        txn.jobOrderId,
        (weekMaterialNetByOrder.get(txn.jobOrderId) || 0) - cost
      );
    } else if (txn.type === 'stage_waste') {
      stageWasteDirect += cost;
      stRow.wasteCost += cost;
      weekMaterialNetByOrder.set(
        txn.jobOrderId,
        (weekMaterialNetByOrder.get(txn.jobOrderId) || 0) + cost
      );
    } else if (txn.type === 'quick_stage_expense') {
      quickStageExpenses += cost;
      stRow.quickExpenseCost += cost;
      weekMaterialNetByOrder.set(
        txn.jobOrderId,
        (weekMaterialNetByOrder.get(txn.jobOrderId) || 0) + cost
      );
    }
  });

  // Also include orders touched by pieceLogs in stage _orders sets
  payrollEntries.forEach((entry) => {
    (entry.pieceLogs || []).forEach((log) => {
      const stRow = stageMap.get(log.stage);
      if (stRow && log.jobOrderId) {
        stRow._orders.add(log.jobOrderId);
      }
    });
  });

  const byStage: StageCostBreakdownRow[] = Array.from(stageMap.values()).map((row) => {
    const netMaterialCost = Math.max(
      0,
      row.materialIssuedCost - row.materialReturnedCost + row.wasteCost + row.quickExpenseCost
    );
    return {
      stage: row.stage,
      materialIssuedCost: row.materialIssuedCost,
      materialReturnedCost: row.materialReturnedCost,
      wasteCost: row.wasteCost,
      quickExpenseCost: row.quickExpenseCost,
      netMaterialCost,
      pieceLaborCost: row.pieceLaborCost,
      totalDirectCost: netMaterialCost + row.pieceLaborCost,
      txnCount: row.txnCount,
      ordersCount: row._orders.size,
    };
  });

  // Cumulative order costs across ALL weeks up to & including weekEnd
  const cumMatByOrder = new Map<string, number>();
  const cumPieceByOrder = new Map<string, number>();
  const cumStageByOrder = new Map<string, Partial<Record<ProductionStage, number>>>();

  const addCumStage = (orderId: string, stage: ProductionStage, delta: number) => {
    const prev = cumStageByOrder.get(orderId) || {};
    prev[stage] = Math.max(0, (prev[stage] || 0) + delta);
    cumStageByOrder.set(orderId, prev);
  };

  allMaterialTxns
    .filter((t) => t.date <= weekEnd)
    .forEach((t) => {
      const cost = roundMoney(t.totalCost || t.qty * t.unitCost);
      const delta = t.type === 'return' ? -cost : cost;
      cumMatByOrder.set(t.jobOrderId, (cumMatByOrder.get(t.jobOrderId) || 0) + delta);
      addCumStage(t.jobOrderId, t.stage, delta);
    });

  Array.from(closureByWeek.entries())
    .filter(([wk]) => wk <= weekStart)
    .forEach(([, wkClosure]) => {
      (wkClosure.payrollEntries || []).forEach((entry) => {
        (entry.pieceLogs || []).forEach((log) => {
          const amt = roundMoney(log.amount);
          if (amt > 0) {
            cumPieceByOrder.set(log.jobOrderId, (cumPieceByOrder.get(log.jobOrderId) || 0) + amt);
            addCumStage(log.jobOrderId, log.stage, amt);
          }
        });
      });
    });

  // Identify relevant orders (touched this week OR delivered this week)
  const relevantOrderIds = new Set<string>();
  weekMaterialNetByOrder.forEach((_, id) => relevantOrderIds.add(id));
  weekPieceByOrder.forEach((_, id) => relevantOrderIds.add(id));

  const ordersMap = new Map(orders.map((o) => [o.id, o]));
  let deliveredOrdersCount = 0;
  let deliveredRevenueTotal = 0;
  let deliveredCumulativeDirectCost = 0;
  let wipDirectCostAddedThisWeek = 0;

  orders.forEach((o) => {
    const isDelivThisWeek =
      o.status === 'تسليم' &&
      Boolean(o.delivered_at) &&
      o.delivered_at! >= weekStart &&
      o.delivered_at! <= weekEnd;
    if (isDelivThisWeek) {
      relevantOrderIds.add(o.id);
    }
  });

  const orderBreakdowns: OrderWeeklyCumulativeBreakdown[] = Array.from(relevantOrderIds)
    .map((id) => ordersMap.get(id))
    .filter((o): o is JobOrderPopulated => Boolean(o))
    .map((order) => {
      const weekMat = Math.max(0, weekMaterialNetByOrder.get(order.id) || 0);
      const weekPiece = weekPieceByOrder.get(order.id) || 0;
      const weekTotal = weekMat + weekPiece;

      const cumMat = Math.max(0, cumMatByOrder.get(order.id) || 0);
      const cumPiece = cumPieceByOrder.get(order.id) || 0;
      const cumTotal = cumMat + cumPiece;

      const isDeliveredThisWeek =
        order.status === 'تسليم' &&
        Boolean(order.delivered_at) &&
        order.delivered_at! >= weekStart &&
        order.delivered_at! <= weekEnd;

      if (isDeliveredThisWeek) {
        deliveredOrdersCount += 1;
        deliveredRevenueTotal += roundMoney(order.total_price);
        deliveredCumulativeDirectCost += cumTotal;
      } else {
        wipDirectCostAddedThisWeek += weekTotal;
      }

      return {
        order,
        weekMaterialNetCost: weekMat,
        weekPieceLaborCost: weekPiece,
        weekTotalDirectCost: weekTotal,
        cumulativeMaterialNetCost: cumMat,
        cumulativePieceLaborCost: cumPiece,
        cumulativeTotalDirectCost: cumTotal,
        stageTotalsCumulative: cumStageByOrder.get(order.id) || {},
        isDeliveredThisWeek,
      };
    })
    .sort((a, b) => b.weekTotalDirectCost - a.weekTotalDirectCost);

  const cleanMaterialsIssuedNet = Math.max(0, materialsIssuedNet);
  const tier1DirectProductionTotal =
    cleanMaterialsIssuedNet +
    stageWasteDirect +
    quickStageExpenses +
    productionPieceLabor +
    productionDailyLabor;

  const supervisorsWarehousePayroll = payrollByDepartment.supervisors_warehouse;
  const securityPayroll = payrollByDepartment.security;
  const tier2FactoryOverheadTotal =
    supervisorsWarehousePayroll +
    securityPayroll +
    overheads.factoryRentWeekly +
    overheads.utilitiesFactoryWeekly +
    overheads.equipmentMaintenanceWeekly +
    overheads.generalWasteWeekly;

  const showroomSalesPayroll = payrollByDepartment.showroom_sales;
  const adminManagementPayroll = payrollByDepartment.admin_management;
  const driversPayroll = payrollByDepartment.drivers_logistics;
  const tier3SalesAdminTotal =
    showroomSalesPayroll +
    adminManagementPayroll +
    driversPayroll +
    overheads.showroomRentWeekly +
    overheads.utilitiesShowroomWeekly +
    overheads.vehiclesFuelMaintenanceWeekly +
    overheads.miscAdminWeekly;

  const grandTotalWeeklyCost =
    tier1DirectProductionTotal + tier2FactoryOverheadTotal + tier3SalesAdminTotal;

  return {
    weekStart,
    weekEnd,
    materialsIssuedNet: cleanMaterialsIssuedNet,
    stageWasteDirect,
    quickStageExpenses,
    productionPieceLabor,
    productionDailyLabor,
    tier1DirectProductionTotal,
    supervisorsWarehousePayroll,
    securityPayroll,
    factoryRentWeekly: overheads.factoryRentWeekly,
    utilitiesFactoryWeekly: overheads.utilitiesFactoryWeekly,
    equipmentMaintenanceWeekly: overheads.equipmentMaintenanceWeekly,
    generalWasteWeekly: overheads.generalWasteWeekly,
    tier2FactoryOverheadTotal,
    showroomSalesPayroll,
    adminManagementPayroll,
    driversPayroll,
    showroomRentWeekly: overheads.showroomRentWeekly,
    utilitiesShowroomWeekly: overheads.utilitiesShowroomWeekly,
    vehiclesFuelMaintenanceWeekly: overheads.vehiclesFuelMaintenanceWeekly,
    miscAdminWeekly: overheads.miscAdminWeekly,
    tier3SalesAdminTotal,
    totalWeeklyPayroll,
    grandTotalWeeklyCost,
    payrollByDepartment,
    byStage,
    orderBreakdowns,
    deliveredOrdersCount,
    deliveredRevenueTotal,
    deliveredCumulativeDirectCost,
    deliveredGrossMarginBeforeOverhead: deliveredRevenueTotal - deliveredCumulativeDirectCost,
    wipDirectCostAddedThisWeek,
  };
}

function mapTxnToCostBucket(txn: StageMaterialTransaction): CostBucketKey {
  if (txn.itemCategory === 'wood') return 'wood_cost';
  if (txn.itemCategory === 'upholstery') return 'upholstery_fabric_cost';
  if (txn.itemCategory === 'paint') return 'paint_finishing_cost';
  if (txn.itemCategory === 'hardware') return 'accessories_hardware_cost';
  if (txn.itemCategory === 'packaging' || txn.itemCategory === 'consumables') {
    return 'overhead_logistics_cost';
  }
  if (txn.stage === 'نجارة عفش' || txn.stage === 'نجارة انتريهات' || txn.stage === 'خدمة وتجهيز') {
    return 'wood_cost';
  }
  if (txn.stage === 'كابينة أستر' || txn.stage === 'كابينة دوكو') {
    return 'paint_finishing_cost';
  }
  if (txn.stage === 'تنجيد') {
    return 'upholstery_fabric_cost';
  }
  return 'overhead_logistics_cost';
}

/**
 * Converts all warehouse stage material issues/returns and piece-rate payroll logs
 * recorded for a JobOrder into an authoritative OrderCostSheet for CostingStudio.
 */
export function buildSyncedOrderCostSheetFromLedger(params: {
  order: JobOrderPopulated;
  allMaterialTxns: StageMaterialTransaction[];
  allClosures: WeeklyCostClosure[];
  updatedBy?: string;
}): OrderCostSheet {
  const { order, allMaterialTxns, allClosures, updatedBy } = params;
  const sheet = createEmptyCostSheet('actual', updatedBy);
  sheet.shared_allocated_cost = order.cost_sheet?.shared_allocated_cost || 0;

  allMaterialTxns
    .filter((t) => t.jobOrderId === order.id)
    .forEach((t) => {
      const bucket = mapTxnToCostBucket(t);
      const cost = roundMoney(t.totalCost || t.qty * t.unitCost);
      if (t.type === 'return') {
        sheet[bucket] = Math.max(0, sheet[bucket] - cost);
      } else {
        sheet[bucket] += cost;
      }
    });

  let pieceLabor = 0;
  allClosures.forEach((c) => {
    (c.payrollEntries || []).forEach((entry) => {
      (entry.pieceLogs || []).forEach((log) => {
        if (log.jobOrderId === order.id) {
          pieceLabor += roundMoney(log.amount);
        }
      });
    });
  });
  sheet.labor_cost += pieceLabor;
  sheet.notes = `مُرحّل آلياً من المخزن ومقطوعيات المراحل (${allMaterialTxns.filter((t) => t.jobOrderId === order.id).length} حركة مخزنية)`;
  sheet.updated_at = new Date().toISOString();

  return sheet;
}

export function buildWeeklyClosureCsv(report: WeeklyCostingReport): string {
  const headers = [
    'الفترة',
    'البند / البيان',
    'الفئة المحاسبية',
    'القيمة (ج.م)',
  ];
  const period = `${report.weekStart} إلى ${report.weekEnd}`;
  const rows: Array<[string, string, string, number]> = [
    [period, 'صافي الخامات المنصرفة للمراحل', '1. تصنيع مباشر', report.materialsIssuedNet],
    [period, 'هوالك مباشرة على المراحل', '1. تصنيع مباشر', report.stageWasteDirect],
    [period, 'منصرف مراحل سريع', '1. تصنيع مباشر', report.quickStageExpenses],
    [period, 'أجور الإنتاج بالمقطوعية', '1. تصنيع مباشر', report.productionPieceLabor],
    [period, 'أجور عمالة الإنتاج باليومية', '1. تصنيع مباشر', report.productionDailyLabor],
    [period, 'رواتب المشرفين وأمناء المخازن', '2. تشغيل مصنع غير مباشر', report.supervisorsWarehousePayroll],
    [period, 'رواتب الأمن والحراسة', '2. تشغيل مصنع غير مباشر', report.securityPayroll],
    [period, 'إيجار المصنع الأسبوعي', '2. تشغيل مصنع غير مباشر', report.factoryRentWeekly],
    [period, 'كهرباء ومياه وغاز المصنع', '2. تشغيل مصنع غير مباشر', report.utilitiesFactoryWeekly],
    [period, 'صيانة المعدات والماكينات', '2. تشغيل مصنع غير مباشر', report.equipmentMaintenanceWeekly],
    [period, 'هوالك عامة للورشة', '2. تشغيل مصنع غير مباشر', report.generalWasteWeekly],
    [period, 'رواتب وعمولات السيلز والمعارض', '3. معارض وإدارة وسيارات', report.showroomSalesPayroll],
    [period, 'رواتب الإداريين والمديرين', '3. معارض وإدارة وسيارات', report.adminManagementPayroll],
    [period, 'أجور السائقين والتركيب', '3. معارض وإدارة وسيارات', report.driversPayroll],
    [period, 'إيجار المعارض والمخازن الأسبوعي', '3. معارض وإدارة وسيارات', report.showroomRentWeekly],
    [period, 'مرافق وكهرباء المعارض', '3. معارض وإدارة وسيارات', report.utilitiesShowroomWeekly],
    [period, 'صيانة ووقود ومصاريف السيارات', '3. معارض وإدارة وسيارات', report.vehiclesFuelMaintenanceWeekly],
    [period, 'نثريات ورسوم أسبوعية', '3. معارض وإدارة وسيارات', report.miscAdminWeekly],
    [period, 'الإجمالي الأسبوعي الشامل', 'إجمالي', report.grandTotalWeeklyCost],
  ];

  const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  return '\uFEFF' + [headers, ...rows].map((r) => r.map(esc).join(',')).join('\n');
}
