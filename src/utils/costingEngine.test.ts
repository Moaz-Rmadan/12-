import test from 'node:test';
import assert from 'node:assert/strict';
import {
  aggregateOrdersCosting,
  allocateMonthlyOverheadAcrossBatch,
  allocateSharedExpenseAcrossOrders,
  buildCostingCsv,
  calculateBreakEvenMetrics,
  calculateCostSheetTotals,
  calculateMonthlyOverheadSummary,
  calculateOrderFactoryOverheadShare,
  createEmptyCostSheet,
  estimateOrderCostFromTemplate,
  resolveEffectiveOrderCost,
  SAMPLE_FACTORY_OVERHEAD_CONFIG,
  sumCostLineItemsByBucket,
} from './costingEngine';
import { JobOrderPopulated } from '../types';

function createOrder(
  id: string,
  customerId: string,
  customerName: string,
  model: string,
  price: number,
  deposit = 0,
  costSheet?: JobOrderPopulated['cost_sheet']
): JobOrderPopulated {
  return {
    id,
    order_number: `JO-2026-${id}`,
    customer_id: customerId,
    room_model_code: model,
    contract_date: '2026-11-01',
    delivery_date: '2026-11-25',
    general_specs: model,
    status: 'قيد التشغيل',
    current_stage: 'نجارة عفش',
    total_price: price,
    deposit_paid: deposit,
    cost_sheet: costSheet,
    customer: {
      id: customerId,
      name: customerName,
      phone: '01000000001',
      address: 'القاهرة',
    },
  };
}

test('calculateCostSheetTotals computes materials, labor, overhead, profit and margin accurately', () => {
  const sheet = {
    ...createEmptyCostSheet('actual'),
    wood_cost: 20000,
    upholstery_fabric_cost: 5000,
    paint_finishing_cost: 8000,
    accessories_hardware_cost: 4000,
    labor_cost: 9000,
    overhead_logistics_cost: 4000,
    shared_allocated_cost: 2000,
  };

  const totals = calculateCostSheetTotals(sheet, 80000);
  assert.equal(totals.directMaterialCost, 37000);
  assert.equal(totals.laborCost, 9000);
  assert.equal(totals.overheadLogisticsCost, 4000);
  assert.equal(totals.sharedAllocatedCost, 2000);
  assert.equal(totals.totalCost, 52000);
  assert.equal(totals.grossProfit, 28000);
  assert.equal(totals.profitMarginPct, 35);
  assert.equal(totals.costRatioPct, 65);
  assert.equal(totals.isLoss, false);
});

test('calculateCostSheetTotals flags negative gross profit as loss', () => {
  const sheet = {
    ...createEmptyCostSheet('actual'),
    wood_cost: 30000,
    labor_cost: 15000,
  };
  const totals = calculateCostSheetTotals(sheet, 40000);
  assert.equal(totals.grossProfit, -5000);
  assert.equal(totals.isLoss, true);
});

test('sumCostLineItemsByBucket totals detailed items into matching buckets', () => {
  const sums = sumCostLineItemsByBucket([
    { id: '1', bucket: 'wood_cost', label: 'كونتر', qty: 10, unit: 'لوح', unit_price: 1400, total: 14000 },
    { id: '2', bucket: 'wood_cost', label: 'زان', qty: 2, unit: 'متر', unit_price: 3500, total: 7000 },
    { id: '3', bucket: 'labor_cost', label: 'نجار', qty: 1, unit: 'قطعة', unit_price: 6000, total: 6000 },
  ]);
  assert.equal(sums.wood_cost, 21000);
  assert.equal(sums.labor_cost, 6000);
  assert.equal(sums.paint_finishing_cost, 0);
});

test('estimateOrderCostFromTemplate applies category template and custom-build complexity markup', () => {
  const stdOrder = createOrder('1', 'c1', 'أحمد', 'نوم روما ستاندر', 100000);
  const customOrder = createOrder('2', 'c1', 'أحمد', 'نوم روما مخصوص', 100000);

  const stdEst = estimateOrderCostFromTemplate(stdOrder);
  const customEst = estimateOrderCostFromTemplate(customOrder);

  const stdTotal = calculateCostSheetTotals(stdEst, 100000).totalCost;
  const customTotal = calculateCostSheetTotals(customEst, 100000).totalCost;

  assert.equal(stdEst.cost_source, 'estimated');
  assert.equal(stdTotal, 68000);
  assert.equal(customTotal, 73000);
});

test('allocateSharedExpenseAcrossOrders distributes proportionally and equals exact total', () => {
  const o1 = createOrder('1', 'c1', 'عميل أ', 'نوم روما', 60000);
  const o2 = createOrder('2', 'c1', 'عميل أ', 'سفرة جلاكسي', 40000);

  const allocProp = allocateSharedExpenseAcrossOrders([o1, o2], 5000, 'proportional_revenue');
  assert.equal(allocProp.get('1'), 3000);
  assert.equal(allocProp.get('2'), 2000);

  const allocEqual = allocateSharedExpenseAcrossOrders([o1, o2], 5001, 'equal');
  assert.equal((allocEqual.get('1') || 0) + (allocEqual.get('2') || 0), 5001);
});

test('aggregateOrdersCosting aggregates customer bundle and multi-customer batches accurately', () => {
  const actualSheet = {
    ...createEmptyCostSheet('actual'),
    wood_cost: 25000,
    upholstery_fabric_cost: 5000,
    paint_finishing_cost: 10000,
    accessories_hardware_cost: 5000,
    labor_cost: 10000,
    overhead_logistics_cost: 5000,
  };

  const o1 = createOrder('1', 'c1', 'كريم طارق', 'نوم روما', 100000, 40000, actualSheet);
  const o2 = createOrder('2', 'c1', 'كريم طارق', 'سفرة فرجينيا', 50000, 20000); // auto estimated 66% = 33,000
  const o3 = createOrder('3', 'c2', 'سارة محمد', 'ركنة جاجوار', 50000, 50000); // auto estimated 64% = 32,000

  const agg = aggregateOrdersCosting([o1, o2, o3], {
    extraSharedExpense: 4000, // proportional: 2000, 1000, 1000
    allocationMethod: 'proportional_revenue',
  });

  assert.equal(agg.orderCount, 3);
  assert.equal(agg.savedActualCount, 1);
  assert.equal(agg.autoEstimatedCount, 2);
  assert.equal(agg.totalRevenue, 200000);
  assert.equal(agg.totalCollected, 110000);
  assert.equal(agg.totalRemaining, 90000);
  // 60000 + 33000 + 32000 + 4000 = 129000
  assert.equal(agg.totalCost, 129000);
  assert.equal(agg.grossProfit, 71000);
  assert.equal(agg.byCustomer.length, 2);
  assert.equal(agg.byCustomer[0].customerName, 'كريم طارق');
  assert.equal(agg.byCustomer[0].orderCount, 2);
  assert.equal(agg.byCustomer[0].totalRevenue, 150000);
  // o1 (60k + 2k) + o2 (33k + 1k) = 96k
  assert.equal(agg.byCustomer[0].totalCost, 96000);
  assert.equal(agg.byCategory.length, 3);

  const csv = buildCostingCsv(agg);
  assert.equal(csv.includes('كريم طارق'), true);
  assert.equal(csv.includes('JO-2026-1'), true);
});

test('resolveEffectiveOrderCost detects saved actual vs fallback estimate', () => {
  const unsaved = createOrder('9', 'c9', 'عميل', 'ركنة أوميجا', 40000);
  const res = resolveEffectiveOrderCost(unsaved);
  assert.equal(res.isSavedActual, false);
  assert.equal(res.sheet.cost_source, 'estimated');
});

test('calculateMonthlyOverheadSummary computes pool totals, daily rates, and group sums accurately', () => {
  const summary = calculateMonthlyOverheadSummary(SAMPLE_FACTORY_OVERHEAD_CONFIG);
  // lines = 28000+22000+14500+4500+42000+21000+8500+9500 = 150000; custom = 6000; total = 156000
  assert.equal(summary.linesTotal, 150000);
  assert.equal(summary.customTotal, 6000);
  assert.equal(summary.totalMonthlyOverhead, 156000);
  assert.equal(summary.dailyOverhead26Days, 6000);
  assert.equal(summary.dailyOverhead30Days, 5200);
  // 156000 / 1300000 = 12%
  assert.equal(summary.overheadRateOfRevenuePct, 12);
  assert.equal(summary.groupTotals.rent, 50000);
  assert.equal(summary.groupTotals.utilities, 19000);
  assert.equal(summary.groupTotals.payroll, 63000);
  assert.equal(summary.groupTotals.ops_marketing, 24000);
});

test('calculateOrderFactoryOverheadShare reconciles 4 overhead groups to exact totalOverheadShare', () => {
  const revShare = calculateOrderFactoryOverheadShare(100000, SAMPLE_FACTORY_OVERHEAD_CONFIG);
  assert.equal(revShare.totalOverheadShare, 12000);
  assert.equal(
    revShare.rentShare + revShare.utilitiesShare + revShare.payrollShare + revShare.opsMarketingShare,
    revShare.totalOverheadShare
  );

  const equalShare = calculateOrderFactoryOverheadShare(75000, {
    ...SAMPLE_FACTORY_OVERHEAD_CONFIG,
    allocationBasis: 'equal_per_order',
    monthlyTargetOrdersCount: 20,
  });
  // 156000 / 20 = 7800
  assert.equal(equalShare.totalOverheadShare, 7800);
  assert.equal(
    equalShare.rentShare +
      equalShare.utilitiesShare +
      equalShare.payrollShare +
      equalShare.opsMarketingShare,
    equalShare.totalOverheadShare
  );
});

test('allocateMonthlyOverheadAcrossBatch distributes 100% of monthly pool in exact_batch_pool mode', () => {
  const o1 = createOrder('1', 'c1', 'عميل 1', 'نوم روما', 120000);
  const o2 = createOrder('2', 'c2', 'عميل 2', 'سفرة جلاكسي', 80000);
  const o3 = createOrder('3', 'c3', 'عميل 3', 'ركنة مودرن', 50000);

  const allocs = allocateMonthlyOverheadAcrossBatch([o1, o2, o3], {
    ...SAMPLE_FACTORY_OVERHEAD_CONFIG,
    allocationBasis: 'exact_batch_pool',
  });
  const totalAllocated = (allocs.get('1') || 0) + (allocs.get('2') || 0) + (allocs.get('3') || 0);
  assert.equal(totalAllocated, 156000);
});

test('calculateBreakEvenMetrics computes monthly break-even revenue and surplus/deficit correctly', () => {
  const covered = calculateBreakEvenMetrics(156000, 1000000, 680000);
  assert.equal(covered.contributionMarginRatioPct, 32);
  assert.equal(covered.breakEvenMonthlyRevenue, 487500);
  assert.equal(covered.surplusOrDeficit, 164000);
  assert.equal(covered.isBreakEvenCovered, true);

  const deficit = calculateBreakEvenMetrics(156000, 300000, 210000);
  assert.equal(deficit.contributionMarginRatioPct, 30);
  assert.equal(deficit.breakEvenMonthlyRevenue, 520000);
  assert.equal(deficit.surplusOrDeficit, -66000);
  assert.equal(deficit.isBreakEvenCovered, false);
});

test('aggregateOrdersCosting includes factory overhead when includeFactoryOverhead is true', () => {
  const o1 = createOrder('1', 'c1', 'كريم طارق', 'نوم روما', 100000); // direct est = 68,000, overhead = 12,000
  const o2 = createOrder('2', 'c2', 'سارة محمد', 'سفرة فرجينيا', 50000); // direct est = 33,000, overhead = 6,000

  const agg = aggregateOrdersCosting([o1, o2], {
    overheadConfig: SAMPLE_FACTORY_OVERHEAD_CONFIG,
    includeFactoryOverhead: true,
  });

  assert.equal(agg.totalDirectAndSharedCost, 101000);
  assert.equal(agg.totalFactoryOverhead, 18000);
  assert.equal(agg.totalCost, 119000);
  assert.equal(agg.contributionProfit, 49000);
  assert.equal(agg.grossProfit, 31000);

  const csv = buildCostingCsv(agg);
  assert.equal(csv.includes('نصيب المصاريف الثابتة والمرافق'), true);
});

