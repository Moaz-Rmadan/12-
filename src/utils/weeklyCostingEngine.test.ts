import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyMaterialTxnToItemStock,
  buildDefaultWeeklyOverheadsFromMonthly,
  buildSyncedOrderCostSheetFromLedger,
  buildWeeklyClosureCsv,
  calculatePayrollEntryTotals,
  computeWeeklyCostingReport,
  createPayrollEntryFromStaffMember,
  DEFAULT_STAFF_STARTER_ROSTER,
  getFactoryWeekBounds,
  shiftFactoryWeek,
  StageMaterialTransaction,
  WeeklyCostClosure,
  WeeklyPayrollEntry,
} from './weeklyCostingEngine';
import { JobOrderPopulated } from '../types';

function makeOrder(
  id: string,
  orderNumber: string,
  totalPrice: number,
  status: JobOrderPopulated['status'] = 'قيد التشغيل',
  deliveredAt?: string
): JobOrderPopulated {
  return {
    id,
    order_number: orderNumber,
    customer_id: 'cust-1',
    room_model_code: 'غرفة نوم أرو مودرن',
    contract_date: '2026-11-01',
    delivery_date: '2026-11-28',
    delivered_at: deliveredAt,
    general_specs: 'خشب زان + دهان أستر',
    status,
    current_stage: status === 'تسليم' ? 'جاهز للتسليم' : 'كابينة أستر',
    total_price: totalPrice,
    deposit_paid: 10000,
    customer: {
      id: 'cust-1',
      name: 'عميل تجريبي',
      phone: '01000000000',
      address: 'القاهرة',
    },
  };
}

test('getFactoryWeekBounds & shiftFactoryWeek align to Saturday -> Friday Egyptian factory week', () => {
  // Wednesday 2026-11-18 falls inside Saturday 2026-11-14 .. Friday 2026-11-20
  const bounds = getFactoryWeekBounds('2026-11-18');
  assert.equal(bounds.weekStart, '2026-11-14');
  assert.equal(bounds.weekEnd, '2026-11-20');
  assert.equal(bounds.id, '2026-11-14');

  const prev = shiftFactoryWeek(bounds.weekStart, -1);
  assert.equal(prev.weekStart, '2026-11-07');
  assert.equal(prev.weekEnd, '2026-11-13');

  const next = shiftFactoryWeek(bounds.weekStart, 1);
  assert.equal(next.weekStart, '2026-11-21');
  assert.equal(next.weekEnd, '2026-11-27');
});

test('calculatePayrollEntryTotals handles daily, piece_rate, both, and monthly_fixed modes accurately', () => {
  const dailyEntry: WeeklyPayrollEntry = {
    id: 'p1',
    staffId: 's1',
    staffName: 'عامل يومية',
    department: 'factory_production',
    payModel: 'daily',
    daysWorked: 6,
    dailyRate: 300,
    monthlySalary: 0,
    fixedWeeklyAmount: 0,
    overtimeOrCommission: 150,
    deductions: 50,
    pieceLogs: [{ id: 'pl1', jobOrderId: 'o1', orderNumber: 'JO-1', stage: 'تنجيد', description: 'ignored', amount: 999 }],
  };
  const dailyRes = calculatePayrollEntryTotals(dailyEntry);
  assert.equal(dailyRes.dailyPay, 1800);
  assert.equal(dailyRes.piecePay, 0);
  assert.equal(dailyRes.netPay, 1900);

  const pieceEntry: WeeklyPayrollEntry = {
    id: 'p2',
    staffId: 's2',
    staffName: 'فني مقطوعية',
    department: 'factory_production',
    payModel: 'piece_rate',
    daysWorked: 6,
    dailyRate: 500, // ignored in piece_rate
    monthlySalary: 0,
    fixedWeeklyAmount: 0,
    overtimeOrCommission: 0,
    deductions: 100,
    pieceLogs: [
      { id: 'pl1', jobOrderId: 'o1', orderNumber: 'JO-1', stage: 'كابينة أستر', description: 'دهان أستر', amount: 2500 },
      { id: 'pl2', jobOrderId: 'o2', orderNumber: 'JO-2', stage: 'كابينة دوكو', description: 'دوكو فرن', amount: 1500 },
    ],
  };
  const pieceRes = calculatePayrollEntryTotals(pieceEntry);
  assert.equal(pieceRes.dailyPay, 0);
  assert.equal(pieceRes.piecePay, 4000);
  assert.equal(pieceRes.netPay, 3900);

  // Explicit user requirement: worker paid BOTH daily AND piece-rate together
  const bothEntry: WeeklyPayrollEntry = {
    id: 'p3',
    staffId: 's3',
    staffName: 'الأسطى حسن (يومية + إنتاج)',
    department: 'factory_production',
    payModel: 'both',
    daysWorked: 5,
    dailyRate: 400,
    monthlySalary: 0,
    fixedWeeklyAmount: 0,
    overtimeOrCommission: 200,
    deductions: 100,
    pieceLogs: [
      { id: 'pl3', jobOrderId: 'o1', orderNumber: 'JO-1', stage: 'نجارة عفش', description: 'تجميع دولاب', amount: 1800 },
    ],
  };
  const bothRes = calculatePayrollEntryTotals(bothEntry);
  assert.equal(bothRes.dailyPay, 2000);
  assert.equal(bothRes.piecePay, 1800);
  assert.equal(bothRes.netPay, 3900);

  // Fixed monthly staff (pro-rated weekly + sales commission)
  const adminStaff = DEFAULT_STAFF_STARTER_ROSTER.find((s) => s.department === 'showroom_sales')!;
  const fixedEntry = createPayrollEntryFromStaffMember(adminStaff);
  fixedEntry.overtimeOrCommission = 1200; // sales commission
  const fixedRes = calculatePayrollEntryTotals(fixedEntry);
  assert.equal(fixedRes.fixedPay, Math.round(9500 / 4.3333));
  assert.equal(fixedRes.netPay, fixedRes.fixedPay + 1200);
});

test('applyMaterialTxnToItemStock updates stock safely for issue, stage_waste, return, and quick_stage_expense', () => {
  assert.equal(applyMaterialTxnToItemStock(100, 'issue', 12, 'apply'), 88);
  assert.equal(applyMaterialTxnToItemStock(88, 'issue', 12, 'revert'), 100);
  assert.equal(applyMaterialTxnToItemStock(88, 'stage_waste', 3, 'apply'), 85);
  assert.equal(applyMaterialTxnToItemStock(85, 'return', 5, 'apply'), 90);
  assert.equal(applyMaterialTxnToItemStock(90, 'quick_stage_expense', 10, 'apply'), 90);
  assert.equal(applyMaterialTxnToItemStock(4, 'issue', 10, 'apply'), 0);
});

test('computeWeeklyCostingReport separates 3 cost tiers, tracks cumulative multi-week order cost & delivered vs WIP', () => {
  const deliveredOrder = makeOrder('ord-deliv', 'JO-2026-0101', 90000, 'تسليم', '2026-11-18');
  const wipOrder = makeOrder('ord-wip', 'JO-2026-0102', 60000, 'قيد التشغيل');

  const allMaterialTxns: StageMaterialTransaction[] = [
    // Prior week carpentry issue for deliveredOrder
    {
      id: 'tx-prev',
      date: '2026-11-10',
      weekStart: '2026-11-07',
      type: 'issue',
      jobOrderId: 'ord-deliv',
      orderNumber: 'JO-2026-0101',
      stage: 'نجارة عفش',
      warehouseItemId: 'wh-wood-counter18',
      itemCategory: 'wood',
      itemName: 'لوح كونتر',
      unit: 'لوح',
      qty: 10,
      unitCost: 1450,
      totalCost: 14500,
      createdAt: '2026-11-10T10:00:00Z',
    },
    // Current week paint issue + return + waste + quick expense
    {
      id: 'tx-cur-1',
      date: '2026-11-15',
      weekStart: '2026-11-14',
      type: 'issue',
      jobOrderId: 'ord-deliv',
      orderNumber: 'JO-2026-0101',
      stage: 'كابينة أستر',
      warehouseItemId: 'wh-paint-sealer',
      itemCategory: 'paint',
      itemName: 'سيلر وبولي يوريثان',
      unit: 'جالون',
      qty: 6,
      unitCost: 1000,
      totalCost: 6000,
      createdAt: '2026-11-15T10:00:00Z',
    },
    {
      id: 'tx-cur-2',
      date: '2026-11-16',
      weekStart: '2026-11-14',
      type: 'return',
      jobOrderId: 'ord-deliv',
      orderNumber: 'JO-2026-0101',
      stage: 'كابينة أستر',
      warehouseItemId: 'wh-paint-sealer',
      itemCategory: 'paint',
      itemName: 'سيلر وبولي يوريثان',
      unit: 'جالون',
      qty: 1,
      unitCost: 1000,
      totalCost: 1000,
      createdAt: '2026-11-16T10:00:00Z',
    },
    {
      id: 'tx-cur-3',
      date: '2026-11-17',
      weekStart: '2026-11-14',
      type: 'stage_waste',
      jobOrderId: 'ord-wip',
      orderNumber: 'JO-2026-0102',
      stage: 'نجارة عفش',
      itemName: 'هالك قص كونتر',
      unit: 'لوح',
      qty: 1,
      unitCost: 800,
      totalCost: 800,
      createdAt: '2026-11-17T10:00:00Z',
    },
    {
      id: 'tx-cur-4',
      date: '2026-11-18',
      weekStart: '2026-11-14',
      type: 'quick_stage_expense',
      jobOrderId: 'ord-wip',
      orderNumber: 'JO-2026-0102',
      stage: 'تشطيب وتغليف',
      itemName: 'ورق صنفرة وغراء سريع',
      unit: 'مقطوعية',
      qty: 1,
      unitCost: 450,
      totalCost: 450,
      createdAt: '2026-11-18T10:00:00Z',
    },
  ];

  const prevClosure: WeeklyCostClosure = {
    id: '2026-11-07',
    weekStart: '2026-11-07',
    weekEnd: '2026-11-13',
    payrollEntries: [
      {
        id: 'prev-pay-1',
        staffId: 'st-prod-carp1',
        staffName: 'الأسطى حسن',
        department: 'factory_production',
        payModel: 'both',
        daysWorked: 6,
        dailyRate: 400,
        monthlySalary: 0,
        fixedWeeklyAmount: 0,
        overtimeOrCommission: 0,
        deductions: 0,
        pieceLogs: [
          {
            id: 'pl-prev',
            jobOrderId: 'ord-deliv',
            orderNumber: 'JO-2026-0101',
            stage: 'نجارة عفش',
            description: 'نجارة الغرفة',
            amount: 5000,
          },
        ],
      },
    ],
    overheads: buildDefaultWeeklyOverheadsFromMonthly(null),
    updatedAt: '2026-11-13T20:00:00Z',
  };

  const currentClosure: WeeklyCostClosure = {
    id: '2026-11-14',
    weekStart: '2026-11-14',
    weekEnd: '2026-11-20',
    payrollEntries: [
      {
        id: 'cur-pay-prod',
        staffId: 'st-prod-carp1',
        staffName: 'الأسطى حسن (يومية + إنتاج)',
        department: 'factory_production',
        payModel: 'both',
        daysWorked: 5,
        dailyRate: 400,
        monthlySalary: 0,
        fixedWeeklyAmount: 0,
        overtimeOrCommission: 0,
        deductions: 0,
        pieceLogs: [
          {
            id: 'pl-cur-1',
            jobOrderId: 'ord-deliv',
            orderNumber: 'JO-2026-0101',
            stage: 'كابينة أستر',
            description: 'دهان أستر كامل',
            amount: 3000,
          },
          {
            id: 'pl-cur-2',
            jobOrderId: 'ord-wip',
            orderNumber: 'JO-2026-0102',
            stage: 'نجارة عفش',
            description: 'شاسيه مبدئي',
            amount: 1200,
          },
        ],
      },
      {
        id: 'cur-pay-sup',
        staffId: 'st-sup-1',
        staffName: 'مشرف ومخزن',
        department: 'supervisors_warehouse',
        payModel: 'monthly_fixed',
        daysWorked: 0,
        dailyRate: 0,
        monthlySalary: 13000,
        fixedWeeklyAmount: 3000,
        overtimeOrCommission: 0,
        deductions: 0,
        pieceLogs: [],
      },
      {
        id: 'cur-pay-sec',
        staffId: 'st-sec-1',
        staffName: 'أمن وحراسة',
        department: 'security',
        payModel: 'monthly_fixed',
        daysWorked: 0,
        dailyRate: 0,
        monthlySalary: 6500,
        fixedWeeklyAmount: 1500,
        overtimeOrCommission: 0,
        deductions: 0,
        pieceLogs: [],
      },
      {
        id: 'cur-pay-adm',
        staffId: 'st-adm-1',
        staffName: 'إداري المصنع',
        department: 'admin_management',
        payModel: 'monthly_fixed',
        daysWorked: 0,
        dailyRate: 0,
        monthlySalary: 15000,
        fixedWeeklyAmount: 3500,
        overtimeOrCommission: 0,
        deductions: 0,
        pieceLogs: [],
      },
      {
        id: 'cur-pay-sls',
        staffId: 'st-sls-1',
        staffName: 'سيلز المعرض',
        department: 'showroom_sales',
        payModel: 'monthly_fixed',
        daysWorked: 0,
        dailyRate: 0,
        monthlySalary: 8666,
        fixedWeeklyAmount: 2000,
        overtimeOrCommission: 500,
        deductions: 0,
        pieceLogs: [],
      },
      {
        id: 'cur-pay-drv',
        staffId: 'st-drv-1',
        staffName: 'سائق التوصيل',
        department: 'drivers_logistics',
        payModel: 'daily',
        daysWorked: 4,
        dailyRate: 350,
        monthlySalary: 0,
        fixedWeeklyAmount: 0,
        overtimeOrCommission: 0,
        deductions: 0,
        pieceLogs: [],
      },
    ],
    overheads: {
      factoryRentWeekly: 7000,
      showroomRentWeekly: 4000,
      utilitiesFactoryWeekly: 2200,
      utilitiesShowroomWeekly: 600,
      equipmentMaintenanceWeekly: 1100,
      vehiclesFuelMaintenanceWeekly: 1800,
      generalWasteWeekly: 500,
      miscAdminWeekly: 700,
    },
    updatedAt: '2026-11-20T12:00:00Z',
  };

  const report = computeWeeklyCostingReport({
    weekStart: '2026-11-14',
    weekEnd: '2026-11-20',
    orders: [deliveredOrder, wipOrder],
    closure: currentClosure,
    allMaterialTxns,
    allClosures: [prevClosure, currentClosure],
  });

  // Tier 1: Direct week
  assert.equal(report.materialsIssuedNet, 5000); // 6000 - 1000
  assert.equal(report.stageWasteDirect, 800);
  assert.equal(report.quickStageExpenses, 450);
  assert.equal(report.productionPieceLabor, 4200); // 3000 + 1200
  assert.equal(report.productionDailyLabor, 2000); // 5 * 400
  assert.equal(report.tier1DirectProductionTotal, 5000 + 800 + 450 + 4200 + 2000);

  // Tier 2: Factory overhead week
  assert.equal(report.supervisorsWarehousePayroll, 3000);
  assert.equal(report.securityPayroll, 1500);
  assert.equal(report.tier2FactoryOverheadTotal, 3000 + 1500 + 7000 + 2200 + 1100 + 500);

  // Tier 3: Showroom, Sales, Admin, Drivers & Vehicles SG&A
  assert.equal(report.showroomSalesPayroll, 2500);
  assert.equal(report.adminManagementPayroll, 3500);
  assert.equal(report.driversPayroll, 1400);
  assert.equal(report.tier3SalesAdminTotal, 2500 + 3500 + 1400 + 4000 + 600 + 1800 + 700);

  // Cumulative order costing for delivered order across both weeks
  const delivRow = report.orderBreakdowns.find((r) => r.order.id === 'ord-deliv')!;
  assert.equal(delivRow.isDeliveredThisWeek, true);
  assert.equal(delivRow.weekMaterialNetCost, 5000);
  assert.equal(delivRow.weekPieceLaborCost, 3000);
  assert.equal(delivRow.cumulativeMaterialNetCost, 14500 + 5000); // 19500
  assert.equal(delivRow.cumulativePieceLaborCost, 5000 + 3000); // 8000
  assert.equal(delivRow.cumulativeTotalDirectCost, 27500);

  assert.equal(report.deliveredOrdersCount, 1);
  assert.equal(report.deliveredRevenueTotal, 90000);
  assert.equal(report.deliveredCumulativeDirectCost, 27500);
  assert.equal(report.deliveredGrossMarginBeforeOverhead, 90000 - 27500);

  // WIP added this week: ord-wip (800 + 450 + 1200 = 2450)
  assert.equal(report.wipDirectCostAddedThisWeek, 2450);

  // Sync to OrderCostSheet
  const syncedSheet = buildSyncedOrderCostSheetFromLedger({
    order: deliveredOrder,
    allMaterialTxns,
    allClosures: [prevClosure, currentClosure],
    updatedBy: 'أ. سامح',
  });
  assert.equal(syncedSheet.wood_cost, 14500);
  assert.equal(syncedSheet.paint_finishing_cost, 5000);
  assert.equal(syncedSheet.labor_cost, 8000);
  assert.equal(syncedSheet.cost_source, 'actual');

  // CSV export contains BOM and weekly grand total
  const csv = buildWeeklyClosureCsv(report);
  assert.ok(csv.startsWith('\uFEFF'));
  assert.ok(csv.includes(String(report.grandTotalWeeklyCost)));
});
