import { Customer, JobOrderPopulated } from '../types';
import { CatalogCategoryId, FurnitureCategory } from './furnitureCatalog';
import {
  FURNITURE_CATEGORIES,
  getOrderCategory,
  inferOrderBuildType,
} from './furnitureClassifier';

export type CostBucketKey =
  | 'wood_cost'
  | 'upholstery_fabric_cost'
  | 'paint_finishing_cost'
  | 'accessories_hardware_cost'
  | 'labor_cost'
  | 'overhead_logistics_cost';

export interface CostBucketMeta {
  key: CostBucketKey;
  label: string;
  shortLabel: string;
  hint: string;
  group: 'materials' | 'labor' | 'overhead';
}

export const COST_BUCKETS: CostBucketMeta[] = [
  {
    key: 'wood_cost',
    label: 'الأخشاب والكبس والقشرة',
    shortLabel: 'الأخشاب والكبس',
    hint: 'زان، كونتر، MDF، أبلكاش، قشرة',
    group: 'materials',
  },
  {
    key: 'upholstery_fabric_cost',
    label: 'التنجيد والإسفنج والأقمشة',
    shortLabel: 'تنجيد وأقمشة',
    hint: 'إسفنج، قماش، سوست، فايبر، ميكانيزم',
    group: 'materials',
  },
  {
    key: 'paint_finishing_cost',
    label: 'الدهانات والأستر والدوكو',
    shortLabel: 'دهان وأستر',
    hint: 'سيلر، بولي يوريثان، دوكو، رش كابينة',
    group: 'materials',
  },
  {
    key: 'accessories_hardware_cost',
    label: 'الإكسسوارات والزجاج والرخام',
    shortLabel: 'إكسسوار ورخام',
    hint: 'مفصلات، مجاري، مقابض، مرايات، رخام',
    group: 'materials',
  },
  {
    key: 'labor_cost',
    label: 'مصنعيات العمالة والصنايعية',
    shortLabel: 'مصنعيات عمالة',
    hint: 'نجارة، تجميع، دهان، تنجيد، تشطيب',
    group: 'labor',
  },
  {
    key: 'overhead_logistics_cost',
    label: 'التشغيل والنقل والتركيب',
    shortLabel: 'تشغيل ونقل',
    hint: 'كهرباء، هالك، شحن، عمال رفع وتركيب',
    group: 'overhead',
  },
];

export interface CostLineItem {
  id: string;
  bucket: CostBucketKey;
  label: string;
  qty: number;
  unit: string;
  unit_price: number;
  total: number;
}

export interface OrderCostSheet {
  wood_cost: number;
  upholstery_fabric_cost: number;
  paint_finishing_cost: number;
  accessories_hardware_cost: number;
  labor_cost: number;
  overhead_logistics_cost: number;
  shared_allocated_cost?: number;
  extra_items?: CostLineItem[];
  cost_source: 'actual' | 'estimated';
  notes?: string;
  updated_at: string;
  updated_by?: string;
}

export interface CategoryCostTemplate {
  /** Target total production cost as % of contract selling price (e.g. 68 means 68%) */
  targetCostRatioPct: number;
  /** Extra percentage points added to cost when order build_type === 'مخصوص' */
  customBuildExtraPct: number;
  /** Distribution shares across the 6 buckets (should sum to 100) */
  bucketSharesPct: Record<CostBucketKey, number>;
}

export const DEFAULT_CATEGORY_COST_TEMPLATES: Record<CatalogCategoryId, CategoryCostTemplate> = {
  master_bedroom: {
    targetCostRatioPct: 68,
    customBuildExtraPct: 5,
    bucketSharesPct: {
      wood_cost: 42,
      upholstery_fabric_cost: 8,
      paint_finishing_cost: 16,
      accessories_hardware_cost: 10,
      labor_cost: 17,
      overhead_logistics_cost: 7,
    },
  },
  youth_bedroom: {
    targetCostRatioPct: 67,
    customBuildExtraPct: 5,
    bucketSharesPct: {
      wood_cost: 41,
      upholstery_fabric_cost: 7,
      paint_finishing_cost: 17,
      accessories_hardware_cost: 10,
      labor_cost: 18,
      overhead_logistics_cost: 7,
    },
  },
  dining_room: {
    targetCostRatioPct: 66,
    customBuildExtraPct: 5,
    bucketSharesPct: {
      wood_cost: 36,
      upholstery_fabric_cost: 10,
      paint_finishing_cost: 18,
      accessories_hardware_cost: 13,
      labor_cost: 16,
      overhead_logistics_cost: 7,
    },
  },
  living_room: {
    targetCostRatioPct: 65,
    customBuildExtraPct: 6,
    bucketSharesPct: {
      wood_cost: 24,
      upholstery_fabric_cost: 36,
      paint_finishing_cost: 8,
      accessories_hardware_cost: 6,
      labor_cost: 19,
      overhead_logistics_cost: 7,
    },
  },
  corner_sofa: {
    targetCostRatioPct: 64,
    customBuildExtraPct: 6,
    bucketSharesPct: {
      wood_cost: 23,
      upholstery_fabric_cost: 38,
      paint_finishing_cost: 6,
      accessories_hardware_cost: 6,
      labor_cost: 20,
      overhead_logistics_cost: 7,
    },
  },
  lazy_boy: {
    targetCostRatioPct: 67,
    customBuildExtraPct: 4,
    bucketSharesPct: {
      wood_cost: 16,
      upholstery_fabric_cost: 36,
      paint_finishing_cost: 4,
      accessories_hardware_cost: 21, // imported recliner mechanism
      labor_cost: 17,
      overhead_logistics_cost: 6,
    },
  },
  shoe_cabinet: {
    targetCostRatioPct: 62,
    customBuildExtraPct: 5,
    bucketSharesPct: {
      wood_cost: 38,
      upholstery_fabric_cost: 2,
      paint_finishing_cost: 19,
      accessories_hardware_cost: 16,
      labor_cost: 18,
      overhead_logistics_cost: 7,
    },
  },
  maintenance: {
    targetCostRatioPct: 58,
    customBuildExtraPct: 4,
    bucketSharesPct: {
      wood_cost: 10,
      upholstery_fabric_cost: 40,
      paint_finishing_cost: 10,
      accessories_hardware_cost: 7,
      labor_cost: 25,
      overhead_logistics_cost: 8,
    },
  },
};

export function mergeCategoryCostTemplates(
  saved?: Partial<Record<CatalogCategoryId, CategoryCostTemplate>> | null
): Record<CatalogCategoryId, CategoryCostTemplate> {
  const merged: Record<CatalogCategoryId, CategoryCostTemplate> = JSON.parse(
    JSON.stringify(DEFAULT_CATEGORY_COST_TEMPLATES)
  );
  if (!saved) return merged;

  (Object.keys(merged) as CatalogCategoryId[]).forEach((catId) => {
    const incoming = saved[catId];
    if (!incoming) return;
    merged[catId] = {
      targetCostRatioPct: Number.isFinite(incoming.targetCostRatioPct)
        ? Math.max(10, Math.min(98, incoming.targetCostRatioPct))
        : merged[catId].targetCostRatioPct,
      customBuildExtraPct: Number.isFinite(incoming.customBuildExtraPct)
        ? Math.max(0, Math.min(30, incoming.customBuildExtraPct))
        : merged[catId].customBuildExtraPct,
      bucketSharesPct: {
        ...merged[catId].bucketSharesPct,
        ...(incoming.bucketSharesPct || {}),
      },
    };
  });
  return merged;
}

function roundMoney(val: number): number {
  if (!Number.isFinite(val) || val < 0) return 0;
  return Math.round(val);
}

export function createEmptyCostSheet(
  costSource: 'actual' | 'estimated' = 'actual',
  updatedBy?: string
): OrderCostSheet {
  return {
    wood_cost: 0,
    upholstery_fabric_cost: 0,
    paint_finishing_cost: 0,
    accessories_hardware_cost: 0,
    labor_cost: 0,
    overhead_logistics_cost: 0,
    shared_allocated_cost: 0,
    extra_items: [],
    cost_source: costSource,
    notes: '',
    updated_at: new Date().toISOString(),
    updated_by: updatedBy,
  };
}

export function sumCostLineItemsByBucket(
  items: CostLineItem[] | undefined
): Record<CostBucketKey, number> {
  const sums: Record<CostBucketKey, number> = {
    wood_cost: 0,
    upholstery_fabric_cost: 0,
    paint_finishing_cost: 0,
    accessories_hardware_cost: 0,
    labor_cost: 0,
    overhead_logistics_cost: 0,
  };
  if (!Array.isArray(items)) return sums;
  items.forEach((item) => {
    if (item && item.bucket in sums) {
      const lineTotal = roundMoney((Number(item.qty) || 0) * (Number(item.unit_price) || 0));
      sums[item.bucket] += lineTotal;
    }
  });
  return sums;
}

export type OverheadCategoryKey =
  | 'factory_rent'
  | 'showroom_warehouse_rent'
  | 'electricity_power'
  | 'water_gas_fuel'
  | 'admin_salaries'
  | 'supervisors_drivers_salaries'
  | 'machine_maintenance_depreciation'
  | 'marketing_comms_misc';

export type OverheadGroupKey = 'rent' | 'utilities' | 'payroll' | 'ops_marketing';

export interface OverheadLineMeta {
  key: OverheadCategoryKey;
  label: string;
  hint: string;
  group: OverheadGroupKey;
}

export const OVERHEAD_LINE_DEFS: OverheadLineMeta[] = [
  {
    key: 'factory_rent',
    label: 'إيجار المصنع والورش',
    hint: 'إيجار ورشة النجارة وكابينة الدهان وقسم التنجيد',
    group: 'rent',
  },
  {
    key: 'showroom_warehouse_rent',
    label: 'إيجار المعرض والمخازن',
    hint: 'صالة عرض الموديلات ومخازن الأخشاب والخامات',
    group: 'rent',
  },
  {
    key: 'electricity_power',
    label: 'الكهرباء والقوى (3 فاز)',
    hint: 'فاتورة كهرباء المكابس والمناشير والكمبريسور والإضاءة',
    group: 'utilities',
  },
  {
    key: 'water_gas_fuel',
    label: 'المياه والغاز والوقود',
    hint: 'استهلاك المياه والغاز وسولار المولد والغلايات',
    group: 'utilities',
  },
  {
    key: 'admin_salaries',
    label: 'رواتب الإدارة والمحاسبة',
    hint: 'المدير، المحاسب، المهندس الفني، المبيعات والسكرتارية',
    group: 'payroll',
  },
  {
    key: 'supervisors_drivers_salaries',
    label: 'رواتب المشرفين والأمن والسائقين',
    hint: 'أجور مشرفي الجودة والسائقين والأمن والنظافة والتأمينات',
    group: 'payroll',
  },
  {
    key: 'machine_maintenance_depreciation',
    label: 'صيانة وإهلاك الماكينات والأصول',
    hint: 'سن أسلحة المناشير، فلاتر الكابينة، صيانة وإهلاك المعدات',
    group: 'ops_marketing',
  },
  {
    key: 'marketing_comms_misc',
    label: 'التسويق والاتصالات والنثريات',
    hint: 'إعلانات ممولة، إنترنت، بوفيه، ضرائب ورسوم وتراخيص',
    group: 'ops_marketing',
  },
];

export interface OverheadCustomItem {
  id: string;
  label: string;
  monthly_amount: number;
  notes?: string;
}

export type OverheadAbsorptionBasis = 'revenue_rate' | 'equal_per_order' | 'exact_batch_pool';

export interface FactoryMonthlyOverheadConfig {
  lines: Record<OverheadCategoryKey, number>;
  customItems: OverheadCustomItem[];
  monthlyTargetRevenue: number;
  monthlyTargetOrdersCount: number;
  allocationBasis: OverheadAbsorptionBasis;
  includeOverheadInProfit: boolean;
  updatedAt?: string;
}

export const DEFAULT_FACTORY_OVERHEAD_CONFIG: FactoryMonthlyOverheadConfig = {
  lines: {
    factory_rent: 0,
    showroom_warehouse_rent: 0,
    electricity_power: 0,
    water_gas_fuel: 0,
    admin_salaries: 0,
    supervisors_drivers_salaries: 0,
    machine_maintenance_depreciation: 0,
    marketing_comms_misc: 0,
  },
  customItems: [],
  monthlyTargetRevenue: 1200000,
  monthlyTargetOrdersCount: 20,
  allocationBasis: 'revenue_rate',
  includeOverheadInProfit: true,
};

export const SAMPLE_FACTORY_OVERHEAD_CONFIG: FactoryMonthlyOverheadConfig = {
  lines: {
    factory_rent: 28000,
    showroom_warehouse_rent: 22000,
    electricity_power: 14500,
    water_gas_fuel: 4500,
    admin_salaries: 42000,
    supervisors_drivers_salaries: 21000,
    machine_maintenance_depreciation: 8500,
    marketing_comms_misc: 9500,
  },
  customItems: [
    {
      id: 'sample-ins-1',
      label: 'تأمينات اجتماعية ورسوم وتراخيص شهرية',
      monthly_amount: 6000,
    },
  ],
  monthlyTargetRevenue: 1300000,
  monthlyTargetOrdersCount: 22,
  allocationBasis: 'revenue_rate',
  includeOverheadInProfit: true,
};

export function mergeFactoryOverheadConfig(
  saved?: Partial<FactoryMonthlyOverheadConfig> | null
): FactoryMonthlyOverheadConfig {
  if (!saved) {
    return JSON.parse(JSON.stringify(DEFAULT_FACTORY_OVERHEAD_CONFIG));
  }
  const mergedLines: Record<OverheadCategoryKey, number> = {
    ...DEFAULT_FACTORY_OVERHEAD_CONFIG.lines,
  };
  if (saved.lines) {
    (Object.keys(mergedLines) as OverheadCategoryKey[]).forEach((k) => {
      const val = Number(saved.lines?.[k]);
      mergedLines[k] = Number.isFinite(val) && val >= 0 ? Math.round(val) : 0;
    });
  }
  const customItems = Array.isArray(saved.customItems)
    ? saved.customItems
        .filter((it) => it && typeof it.label === 'string' && it.label.trim().length > 0)
        .map((it) => ({
          id: it.id || `oh-${Date.now()}`,
          label: it.label.trim(),
          monthly_amount: Math.max(0, Math.round(Number(it.monthly_amount) || 0)),
          notes: it.notes,
        }))
    : [];

  return {
    lines: mergedLines,
    customItems,
    monthlyTargetRevenue:
      Number.isFinite(saved.monthlyTargetRevenue) && (saved.monthlyTargetRevenue || 0) > 0
        ? Math.round(Number(saved.monthlyTargetRevenue))
        : DEFAULT_FACTORY_OVERHEAD_CONFIG.monthlyTargetRevenue,
    monthlyTargetOrdersCount:
      Number.isFinite(saved.monthlyTargetOrdersCount) && (saved.monthlyTargetOrdersCount || 0) > 0
        ? Math.round(Number(saved.monthlyTargetOrdersCount))
        : DEFAULT_FACTORY_OVERHEAD_CONFIG.monthlyTargetOrdersCount,
    allocationBasis:
      saved.allocationBasis === 'equal_per_order' ||
      saved.allocationBasis === 'exact_batch_pool' ||
      saved.allocationBasis === 'revenue_rate'
        ? saved.allocationBasis
        : DEFAULT_FACTORY_OVERHEAD_CONFIG.allocationBasis,
    includeOverheadInProfit:
      typeof saved.includeOverheadInProfit === 'boolean'
        ? saved.includeOverheadInProfit
        : true,
    updatedAt: saved.updatedAt,
  };
}

export interface MonthlyOverheadSummary {
  linesTotal: number;
  customTotal: number;
  totalMonthlyOverhead: number;
  dailyOverhead26Days: number;
  dailyOverhead30Days: number;
  overheadRateOfRevenuePct: number;
  costPerOrderCapacity: number;
  groupTotals: Record<OverheadGroupKey, number>;
}

export function calculateMonthlyOverheadSummary(
  config?: Partial<FactoryMonthlyOverheadConfig> | null
): MonthlyOverheadSummary {
  const clean = mergeFactoryOverheadConfig(config);
  const groupTotals: Record<OverheadGroupKey, number> = {
    rent: 0,
    utilities: 0,
    payroll: 0,
    ops_marketing: 0,
  };

  let linesTotal = 0;
  OVERHEAD_LINE_DEFS.forEach((def) => {
    const val = roundMoney(clean.lines[def.key]);
    linesTotal += val;
    groupTotals[def.group] += val;
  });

  const customTotal = clean.customItems.reduce(
    (sum, item) => sum + roundMoney(item.monthly_amount),
    0
  );
  groupTotals.ops_marketing += customTotal;

  const totalMonthlyOverhead = linesTotal + customTotal;
  const targetRev = Math.max(1, clean.monthlyTargetRevenue);
  const targetCount = Math.max(1, clean.monthlyTargetOrdersCount);

  return {
    linesTotal,
    customTotal,
    totalMonthlyOverhead,
    dailyOverhead26Days: Math.round(totalMonthlyOverhead / 26),
    dailyOverhead30Days: Math.round(totalMonthlyOverhead / 30),
    overheadRateOfRevenuePct:
      totalMonthlyOverhead > 0
        ? Math.round((totalMonthlyOverhead / targetRev) * 10000) / 100
        : 0,
    costPerOrderCapacity: Math.round(totalMonthlyOverhead / targetCount),
    groupTotals,
  };
}

export interface OrderOverheadShareBreakdown {
  totalOverheadShare: number;
  rentShare: number;
  utilitiesShare: number;
  payrollShare: number;
  opsMarketingShare: number;
}

export function splitOverheadIntoGroups(
  shareAmount: number,
  summary: MonthlyOverheadSummary
): OrderOverheadShareBreakdown {
  const totalShare = roundMoney(shareAmount);
  if (totalShare === 0 || summary.totalMonthlyOverhead <= 0) {
    return {
      totalOverheadShare: 0,
      rentShare: 0,
      utilitiesShare: 0,
      payrollShare: 0,
      opsMarketingShare: 0,
    };
  }
  const pool = summary.totalMonthlyOverhead;
  const rentShare = Math.round((totalShare * summary.groupTotals.rent) / pool);
  const utilitiesShare = Math.round((totalShare * summary.groupTotals.utilities) / pool);
  const payrollShare = Math.round((totalShare * summary.groupTotals.payroll) / pool);
  const used = rentShare + utilitiesShare + payrollShare;
  const opsMarketingShare = Math.max(0, totalShare - used);

  return {
    totalOverheadShare: totalShare,
    rentShare,
    utilitiesShare,
    payrollShare,
    opsMarketingShare,
  };
}

export function calculateOrderFactoryOverheadShare(
  orderPrice: number,
  config?: Partial<FactoryMonthlyOverheadConfig> | null
): OrderOverheadShareBreakdown {
  const clean = mergeFactoryOverheadConfig(config);
  const summary = calculateMonthlyOverheadSummary(clean);
  if (summary.totalMonthlyOverhead <= 0) {
    return splitOverheadIntoGroups(0, summary);
  }

  let share = 0;
  if (clean.allocationBasis === 'equal_per_order') {
    share = Math.round(
      summary.totalMonthlyOverhead / Math.max(1, clean.monthlyTargetOrdersCount)
    );
  } else {
    const rev = Math.max(0, Number(orderPrice) || 0);
    share = Math.round(
      (rev * summary.totalMonthlyOverhead) / Math.max(1, clean.monthlyTargetRevenue)
    );
  }

  return splitOverheadIntoGroups(share, summary);
}

export function allocateMonthlyOverheadAcrossBatch(
  orders: JobOrderPopulated[],
  config?: Partial<FactoryMonthlyOverheadConfig> | null
): Map<string, number> {
  const clean = mergeFactoryOverheadConfig(config);
  const summary = calculateMonthlyOverheadSummary(clean);
  const result = new Map<string, number>();

  if (orders.length === 0 || summary.totalMonthlyOverhead <= 0) {
    orders.forEach((o) => result.set(o.id, 0));
    return result;
  }

  if (clean.allocationBasis === 'exact_batch_pool') {
    return allocateSharedExpenseAcrossOrders(
      orders,
      summary.totalMonthlyOverhead,
      'proportional_revenue'
    );
  }

  orders.forEach((o) => {
    const breakdown = calculateOrderFactoryOverheadShare(o.total_price, clean);
    result.set(o.id, breakdown.totalOverheadShare);
  });

  return result;
}

export interface BreakEvenMetrics {
  totalMonthlyOverhead: number;
  contributionMarginRatioPct: number;
  breakEvenMonthlyRevenue: number;
  coveragePct: number;
  surplusOrDeficit: number;
  isBreakEvenCovered: boolean;
}

export function calculateBreakEvenMetrics(
  totalMonthlyOverhead: number,
  scopeRevenue: number,
  scopeDirectAndSharedCost: number
): BreakEvenMetrics {
  const overhead = roundMoney(totalMonthlyOverhead);
  const rev = Math.max(0, roundMoney(scopeRevenue));
  const direct = Math.max(0, roundMoney(scopeDirectAndSharedCost));
  const contribution = rev - direct;
  const cmRatio = rev > 0 ? contribution / rev : 0;
  const contributionMarginRatioPct = Math.round(cmRatio * 1000) / 10;

  const breakEvenMonthlyRevenue =
    overhead > 0 && cmRatio > 0.01 ? Math.round(overhead / cmRatio) : 0;
  const coveragePct =
    overhead > 0 ? Math.round((Math.max(0, contribution) / overhead) * 1000) / 10 : 100;
  const surplusOrDeficit = contribution - overhead;

  return {
    totalMonthlyOverhead: overhead,
    contributionMarginRatioPct,
    breakEvenMonthlyRevenue,
    coveragePct,
    surplusOrDeficit,
    isBreakEvenCovered: surplusOrDeficit >= 0,
  };
}

export interface CostSheetTotals {
  directMaterialCost: number;
  laborCost: number;
  overheadLogisticsCost: number;
  sharedAllocatedCost: number;
  directAndSharedCost: number;
  factoryOverheadCost: number;
  totalCost: number;
  totalRevenue: number;
  contributionProfit: number;
  contributionMarginPct: number;
  grossProfit: number;
  profitMarginPct: number;
  costRatioPct: number;
  isLoss: boolean;
}

export function calculateCostSheetTotals(
  sheet: Partial<OrderCostSheet> | undefined | null,
  totalPrice: number,
  factoryOverheadCost = 0
): CostSheetTotals {
  const wood = roundMoney(Number(sheet?.wood_cost) || 0);
  const upholstery = roundMoney(Number(sheet?.upholstery_fabric_cost) || 0);
  const paint = roundMoney(Number(sheet?.paint_finishing_cost) || 0);
  const accessories = roundMoney(Number(sheet?.accessories_hardware_cost) || 0);
  const labor = roundMoney(Number(sheet?.labor_cost) || 0);
  const overhead = roundMoney(Number(sheet?.overhead_logistics_cost) || 0);
  const shared = roundMoney(Number(sheet?.shared_allocated_cost) || 0);

  const directMaterialCost = wood + upholstery + paint + accessories;
  const directAndSharedCost = directMaterialCost + labor + overhead + shared;
  const allocatedFactoryOverhead = roundMoney(factoryOverheadCost);
  const totalCost = directAndSharedCost + allocatedFactoryOverhead;
  const revenue = Math.max(0, roundMoney(Number(totalPrice) || 0));
  const contributionProfit = revenue - directAndSharedCost;
  const contributionMarginPct =
    revenue > 0 ? Math.round((contributionProfit / revenue) * 1000) / 10 : 0;
  const grossProfit = revenue - totalCost;
  const profitMarginPct =
    revenue > 0 ? Math.round((grossProfit / revenue) * 1000) / 10 : 0;
  const costRatioPct =
    revenue > 0 ? Math.round((totalCost / revenue) * 1000) / 10 : 0;

  return {
    directMaterialCost,
    laborCost: labor,
    overheadLogisticsCost: overhead,
    sharedAllocatedCost: shared,
    directAndSharedCost,
    factoryOverheadCost: allocatedFactoryOverhead,
    totalCost,
    totalRevenue: revenue,
    contributionProfit,
    contributionMarginPct,
    grossProfit,
    profitMarginPct,
    costRatioPct,
    isLoss: grossProfit < 0,
  };
}

export function estimateOrderCostFromTemplate(
  order: JobOrderPopulated,
  customTemplates?: Partial<Record<CatalogCategoryId, CategoryCostTemplate>> | null,
  updatedBy?: string
): OrderCostSheet {
  const templates = mergeCategoryCostTemplates(customTemplates);
  const rawCategory = getOrderCategory(order);
  const catId: CatalogCategoryId =
    rawCategory !== 'all' && rawCategory !== 'other'
      ? rawCategory
      : 'master_bedroom';

  const tpl = templates[catId];
  const buildType = inferOrderBuildType(order);
  const revenue = Math.max(0, Number(order.total_price) || 0);

  let effectiveRatio = tpl.targetCostRatioPct;
  if (buildType === 'مخصوص') {
    effectiveRatio = Math.min(95, effectiveRatio + tpl.customBuildExtraPct);
  } else if (buildType === 'تعديل وصيانة') {
    effectiveRatio = Math.min(95, effectiveRatio);
  }

  const targetTotalCost = Math.round((revenue * effectiveRatio) / 100);
  const shareSum = Object.values(tpl.bucketSharesPct).reduce((s, v) => s + (Number(v) || 0), 0) || 100;

  const wood_cost = Math.round((targetTotalCost * tpl.bucketSharesPct.wood_cost) / shareSum);
  const upholstery_fabric_cost = Math.round(
    (targetTotalCost * tpl.bucketSharesPct.upholstery_fabric_cost) / shareSum
  );
  const paint_finishing_cost = Math.round(
    (targetTotalCost * tpl.bucketSharesPct.paint_finishing_cost) / shareSum
  );
  const accessories_hardware_cost = Math.round(
    (targetTotalCost * tpl.bucketSharesPct.accessories_hardware_cost) / shareSum
  );
  const labor_cost = Math.round((targetTotalCost * tpl.bucketSharesPct.labor_cost) / shareSum);
  const allocatedSoFar =
    wood_cost +
    upholstery_fabric_cost +
    paint_finishing_cost +
    accessories_hardware_cost +
    labor_cost;
  const overhead_logistics_cost = Math.max(0, targetTotalCost - allocatedSoFar);

  return {
    wood_cost,
    upholstery_fabric_cost,
    paint_finishing_cost,
    accessories_hardware_cost,
    labor_cost,
    overhead_logistics_cost,
    shared_allocated_cost: Number(order.cost_sheet?.shared_allocated_cost) || 0,
    extra_items: [],
    cost_source: 'estimated',
    notes: `تقدير آلي بناءً على قالب (${catId}) · ${buildType}`,
    updated_at: new Date().toISOString(),
    updated_by: updatedBy,
  };
}

export function resolveEffectiveOrderCost(
  order: JobOrderPopulated,
  customTemplates?: Partial<Record<CatalogCategoryId, CategoryCostTemplate>> | null
): { sheet: OrderCostSheet; isSavedActual: boolean } {
  if (order.cost_sheet) {
    return {
      sheet: {
        ...createEmptyCostSheet(order.cost_sheet.cost_source || 'actual'),
        ...order.cost_sheet,
      },
      isSavedActual: order.cost_sheet.cost_source === 'actual',
    };
  }
  return {
    sheet: estimateOrderCostFromTemplate(order, customTemplates),
    isSavedActual: false,
  };
}

export type SharedAllocationMethod = 'proportional_revenue' | 'equal';

/**
 * Distributes a shared cost (e.g. a delivery truck trip, installation team day-rate, or workshop overhead)
 * cleanly across multiple orders with exact rounding reconciliation.
 */
export function allocateSharedExpenseAcrossOrders(
  orders: JobOrderPopulated[],
  totalSharedExpense: number,
  method: SharedAllocationMethod = 'proportional_revenue'
): Map<string, number> {
  const result = new Map<string, number>();
  const targetTotal = roundMoney(totalSharedExpense);
  if (orders.length === 0 || targetTotal === 0) {
    orders.forEach((o) => result.set(o.id, 0));
    return result;
  }

  if (method === 'equal' || orders.every((o) => (Number(o.total_price) || 0) <= 0)) {
    const base = Math.floor(targetTotal / orders.length);
    let remainder = targetTotal - base * orders.length;
    orders.forEach((o) => {
      const extra = remainder > 0 ? 1 : 0;
      if (remainder > 0) remainder -= 1;
      result.set(o.id, base + extra);
    });
    return result;
  }

  const totalRev = orders.reduce((sum, o) => sum + Math.max(0, Number(o.total_price) || 0), 0);
  if (totalRev <= 0) {
    return allocateSharedExpenseAcrossOrders(orders, targetTotal, 'equal');
  }

  let running = 0;
  orders.forEach((o, idx) => {
    if (idx === orders.length - 1) {
      result.set(o.id, Math.max(0, targetTotal - running));
      return;
    }
    const share = Math.round((targetTotal * Math.max(0, Number(o.total_price) || 0)) / totalRev);
    running += share;
    result.set(o.id, share);
  });

  return result;
}

export interface AggregatedOrderCostRow {
  order: JobOrderPopulated;
  category: FurnitureCategory;
  categoryLabel: string;
  sheet: OrderCostSheet;
  totals: CostSheetTotals;
  isSaved: boolean;
  isSavedActual: boolean;
}

export interface CustomerCostSummary {
  customerId: string;
  customerName: string;
  customerPhone: string;
  orderCount: number;
  actualCostedCount: number;
  totalRevenue: number;
  totalCollected: number;
  totalCost: number;
  grossProfit: number;
  profitMarginPct: number;
}

export interface CategoryCostSummary {
  category: FurnitureCategory;
  categoryLabel: string;
  orderCount: number;
  actualCostedCount: number;
  totalRevenue: number;
  totalCost: number;
  grossProfit: number;
  profitMarginPct: number;
}

export interface OrdersCostingAggregation {
  orderCount: number;
  savedActualCount: number;
  savedEstimatedCount: number;
  autoEstimatedCount: number;
  totalRevenue: number;
  totalCollected: number;
  totalRemaining: number;
  totalDirectMaterials: number;
  totalLabor: number;
  totalOverheadLogistics: number;
  totalSharedExpense: number;
  totalFactoryOverhead: number;
  totalDirectAndSharedCost: number;
  totalCost: number;
  contributionProfit: number;
  grossProfit: number;
  profitMarginPct: number;
  costRatioPct: number;
  bucketTotals: Record<CostBucketKey, number>;
  orderRows: AggregatedOrderCostRow[];
  byCustomer: CustomerCostSummary[];
  byCategory: CategoryCostSummary[];
}

export function aggregateOrdersCosting(
  orders: JobOrderPopulated[],
  options?: {
    customTemplates?: Partial<Record<CatalogCategoryId, CategoryCostTemplate>> | null;
    extraSharedExpense?: number;
    allocationMethod?: SharedAllocationMethod;
    customersMap?: Map<string, Customer>;
    overheadConfig?: Partial<FactoryMonthlyOverheadConfig> | null;
    includeFactoryOverhead?: boolean;
  }
): OrdersCostingAggregation {
  const bucketTotals: Record<CostBucketKey, number> = {
    wood_cost: 0,
    upholstery_fabric_cost: 0,
    paint_finishing_cost: 0,
    accessories_hardware_cost: 0,
    labor_cost: 0,
    overhead_logistics_cost: 0,
  };

  const extraShared = roundMoney(options?.extraSharedExpense || 0);
  const sharedAllocations = allocateSharedExpenseAcrossOrders(
    orders,
    extraShared,
    options?.allocationMethod || 'proportional_revenue'
  );
  const factoryOverheadAllocations = options?.includeFactoryOverhead
    ? allocateMonthlyOverheadAcrossBatch(orders, options?.overheadConfig)
    : new Map<string, number>();

  let savedActualCount = 0;
  let savedEstimatedCount = 0;
  let autoEstimatedCount = 0;
  let totalRevenue = 0;
  let totalCollected = 0;
  let totalDirectMaterials = 0;
  let totalLabor = 0;
  let totalOverheadLogistics = 0;
  let totalSharedExpense = 0;
  let totalFactoryOverhead = 0;

  const customerMap = new Map<string, CustomerCostSummary>();
  const categoryMap = new Map<FurnitureCategory, CategoryCostSummary>();
  const orderRows: AggregatedOrderCostRow[] = [];

  orders.forEach((order) => {
    const isSaved = Boolean(order.cost_sheet);
    const { sheet: baseSheet, isSavedActual } = resolveEffectiveOrderCost(
      order,
      options?.customTemplates
    );

    if (isSavedActual) savedActualCount += 1;
    else if (isSaved) savedEstimatedCount += 1;
    else autoEstimatedCount += 1;

    const batchSharedAdd = sharedAllocations.get(order.id) || 0;
    const effectiveSheet: OrderCostSheet = {
      ...baseSheet,
      shared_allocated_cost: roundMoney((baseSheet.shared_allocated_cost || 0) + batchSharedAdd),
    };

    const orderFactoryOverhead = factoryOverheadAllocations.get(order.id) || 0;
    const totals = calculateCostSheetTotals(effectiveSheet, order.total_price, orderFactoryOverhead);
    const category = getOrderCategory(order);
    const catMeta = FURNITURE_CATEGORIES.find((c) => c.id === category);
    const categoryLabel = catMeta?.shortName || 'أخرى';

    totalRevenue += totals.totalRevenue;
    totalCollected += Math.max(0, roundMoney(Number(order.deposit_paid) || 0));
    totalDirectMaterials += totals.directMaterialCost;
    totalLabor += totals.laborCost;
    totalOverheadLogistics += totals.overheadLogisticsCost;
    totalSharedExpense += totals.sharedAllocatedCost;
    totalFactoryOverhead += totals.factoryOverheadCost;

    bucketTotals.wood_cost += roundMoney(effectiveSheet.wood_cost);
    bucketTotals.upholstery_fabric_cost += roundMoney(effectiveSheet.upholstery_fabric_cost);
    bucketTotals.paint_finishing_cost += roundMoney(effectiveSheet.paint_finishing_cost);
    bucketTotals.accessories_hardware_cost += roundMoney(effectiveSheet.accessories_hardware_cost);
    bucketTotals.labor_cost += roundMoney(effectiveSheet.labor_cost);
    bucketTotals.overhead_logistics_cost += roundMoney(effectiveSheet.overhead_logistics_cost);

    orderRows.push({
      order,
      category,
      categoryLabel,
      sheet: effectiveSheet,
      totals,
      isSaved,
      isSavedActual,
    });

    const custId = order.customer_id || order.customer?.id || `unknown-${order.id}`;
    const custRef = options?.customersMap?.get(custId) || order.customer;
    const custName = custRef?.name || 'عميل غير مسجل';
    const custPhone = custRef?.phone || '';

    const prevCust = customerMap.get(custId) || {
      customerId: custId,
      customerName: custName,
      customerPhone: custPhone,
      orderCount: 0,
      actualCostedCount: 0,
      totalRevenue: 0,
      totalCollected: 0,
      totalCost: 0,
      grossProfit: 0,
      profitMarginPct: 0,
    };

    prevCust.orderCount += 1;
    if (isSavedActual) prevCust.actualCostedCount += 1;
    prevCust.totalRevenue += totals.totalRevenue;
    prevCust.totalCollected += Math.max(0, roundMoney(Number(order.deposit_paid) || 0));
    prevCust.totalCost += totals.totalCost;
    prevCust.grossProfit = prevCust.totalRevenue - prevCust.totalCost;
    prevCust.profitMarginPct =
      prevCust.totalRevenue > 0
        ? Math.round((prevCust.grossProfit / prevCust.totalRevenue) * 1000) / 10
        : 0;
    customerMap.set(custId, prevCust);

    const prevCat = categoryMap.get(category) || {
      category,
      categoryLabel,
      orderCount: 0,
      actualCostedCount: 0,
      totalRevenue: 0,
      totalCost: 0,
      grossProfit: 0,
      profitMarginPct: 0,
    };
    prevCat.orderCount += 1;
    if (isSavedActual) prevCat.actualCostedCount += 1;
    prevCat.totalRevenue += totals.totalRevenue;
    prevCat.totalCost += totals.totalCost;
    prevCat.grossProfit = prevCat.totalRevenue - prevCat.totalCost;
    prevCat.profitMarginPct =
      prevCat.totalRevenue > 0
        ? Math.round((prevCat.grossProfit / prevCat.totalRevenue) * 1000) / 10
        : 0;
    categoryMap.set(category, prevCat);
  });

  const totalDirectAndSharedCost =
    totalDirectMaterials + totalLabor + totalOverheadLogistics + totalSharedExpense;
  const totalCost = totalDirectAndSharedCost + totalFactoryOverhead;
  const contributionProfit = totalRevenue - totalDirectAndSharedCost;
  const grossProfit = totalRevenue - totalCost;
  const profitMarginPct =
    totalRevenue > 0 ? Math.round((grossProfit / totalRevenue) * 1000) / 10 : 0;
  const costRatioPct =
    totalRevenue > 0 ? Math.round((totalCost / totalRevenue) * 1000) / 10 : 0;

  return {
    orderCount: orders.length,
    savedActualCount,
    savedEstimatedCount,
    autoEstimatedCount,
    totalRevenue,
    totalCollected,
    totalRemaining: Math.max(0, totalRevenue - totalCollected),
    totalDirectMaterials,
    totalLabor,
    totalOverheadLogistics,
    totalSharedExpense,
    totalFactoryOverhead,
    totalDirectAndSharedCost,
    totalCost,
    contributionProfit,
    grossProfit,
    profitMarginPct,
    costRatioPct,
    bucketTotals,
    orderRows,
    byCustomer: Array.from(customerMap.values()).sort((a, b) => b.totalRevenue - a.totalRevenue),
    byCategory: Array.from(categoryMap.values()).sort((a, b) => b.totalRevenue - a.totalRevenue),
  };
}

export function buildCostingCsv(aggregation: OrdersCostingAggregation): string {
  const headers = [
    'رقم الأمر',
    'العميل',
    'التصنيف',
    'الموديل',
    'سعر التعاقد',
    'أخشاب وكبس',
    'تنجيد وأقمشة',
    'دهان وأستر',
    'إكسسوار ورخام',
    'مصنعيات عمالة',
    'تشغيل ونقل',
    'نصيب مصروف مشترك',
    'نصيب المصاريف الثابتة والمرافق',
    'إجمالي التكلفة',
    'صافي الربح',
    'هامش الربح %',
    'حالة التكلفة',
  ];

  const escapeCsv = (val: unknown) => `"${String(val ?? '').replace(/"/g, '""')}"`;

  const rows = aggregation.orderRows.map((row) => [
    row.order.order_number,
    row.order.customer?.name || 'غير مسجل',
    row.categoryLabel,
    row.order.room_model_code,
    row.totals.totalRevenue,
    roundMoney(row.sheet.wood_cost),
    roundMoney(row.sheet.upholstery_fabric_cost),
    roundMoney(row.sheet.paint_finishing_cost),
    roundMoney(row.sheet.accessories_hardware_cost),
    roundMoney(row.sheet.labor_cost),
    roundMoney(row.sheet.overhead_logistics_cost),
    row.totals.sharedAllocatedCost,
    row.totals.factoryOverheadCost,
    row.totals.totalCost,
    row.totals.grossProfit,
    `${row.totals.profitMarginPct}%`,
    row.isSavedActual ? 'فعلي معتمد' : row.isSaved ? 'تقديري محفوظ' : 'تقديري بالقالب',
  ]);

  return '\uFEFF' + [headers, ...rows].map((r) => r.map(escapeCsv).join(',')).join('\n');
}
