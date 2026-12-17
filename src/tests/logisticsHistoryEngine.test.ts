import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_LOGISTICS_FILTERS,
  buildManifestsHistoryCsv,
  buildReceiptsHistoryCsv,
  findDeliveredOrdersWithoutReceipt,
  resolveManifestItemType,
  searchDeliveryReceipts,
  searchTruckManifests,
  sortDeliveryReceiptsChronologically,
  sortTruckManifestsChronologically,
} from '../utils/logisticsHistoryEngine';
import { canAccessTab } from '../lib/permissions';
import { DeliveryReceiptRecord, JobOrderPopulated, TruckManifest } from '../types';
import { UserProfile } from '../types/auth';

const sampleOrders: JobOrderPopulated[] = [
  {
    id: 'ord-1',
    order_number: 'JO-2026-101',
    customer_id: 'cust-1',
    room_model_code: 'RM-LIV-01',
    contract_date: '2026-02-01',
    delivery_date: '2026-03-04',
    general_specs: 'أنتريه بابل كامل',
    status: 'تسليم',
    total_price: 50000,
    deposit_paid: 40000,
    delivery_receipt_id: 'rec-1',
    delivery_receipt_number: 'DR-2026-0001',
    delivered_at: '2026-03-04',
    customer: {
      id: 'cust-1',
      name: 'أحمد سعيد',
      phone: '01012345678',
      address: 'التجمع الخامس',
    },
  },
  {
    id: 'ord-2',
    order_number: 'JO-2026-102',
    customer_id: 'cust-2',
    room_model_code: 'RM-DIN-02',
    contract_date: '2026-02-10',
    delivery_date: '2026-03-10',
    general_specs: 'غرفة سفرة مودرن 6 كراسي',
    status: 'تسليم',
    total_price: 35000,
    deposit_paid: 35000,
    delivered_at: '2026-03-10',
    customer: {
      id: 'cust-2',
      name: 'سارة محمود',
      phone: '01122334455',
      address: 'الشيخ زايد',
    },
  },
  {
    id: 'ord-3',
    order_number: 'JO-2027-015',
    customer_id: 'cust-1',
    room_model_code: 'RM-BED-09',
    contract_date: '2026-12-20',
    delivery_date: '2027-01-15',
    general_specs: 'غرفة نوم رئيسية',
    status: 'قيد التشغيل',
    total_price: 80000,
    deposit_paid: 30000,
    customer: {
      id: 'cust-1',
      name: 'أحمد سعيد',
      phone: '01012345678',
      address: 'التجمع الخامس',
    },
  },
];

const sampleManifests: TruckManifest[] = [
  {
    id: 'm-1',
    tripDate: '2026/03/04',
    tripDay: 'الأربعاء',
    truckNumber: '1697',
    driverName: 'عصام رمضان',
    items: [
      {
        id: 'i-1',
        customerName: 'أحمد سعيد',
        qty: 1,
        itemName: 'أنتريه بابل',
        specsDetails: 'كنبتين + 2 فوتيه',
        notes: 'تغليف كامل',
        salesperson: 'محمد حسين',
        orderId: 'ord-1',
      },
      {
        id: 'i-2',
        customerName: 'المعرض',
        qty: 2,
        itemName: 'طقطوقة استيل',
        specsDetails: 'دهان أستر',
        notes: 'تغذية المعرض الرئيسي',
        salesperson: 'م/ بشير النجار',
      },
      {
        id: 'i-3',
        customerName: 'نهاد حسن',
        qty: 1,
        itemName: 'باب دريسنج',
        specsDetails: 'تعديل مفصلات',
        notes: 'مرتجع صيانة للورشة',
        salesperson: 'م/ مروان هلال',
        itemType: 'return',
        returnReason: 'ضبط مفصلات',
      },
    ],
  },
  {
    id: 'm-2',
    tripDate: '2027/01/18',
    tripDay: 'الإثنين',
    truckNumber: '5510',
    driverName: 'احمد هيوس',
    items: [
      {
        id: 'i-4',
        customerName: 'سارة محمود',
        qty: 3,
        itemName: 'كراسي سفرة إضافية',
        specsDetails: 'قماش كتان رمادي',
        notes: 'تسليم التكميلي',
        salesperson: 'محمد عبد الله',
        itemType: 'accessories',
        orderId: 'ord-2',
      },
    ],
  },
];

const sampleReceipts: DeliveryReceiptRecord[] = [
  {
    id: 'rec-1',
    receipt_number: 'DR-2026-0001',
    customer_id: 'cust-1',
    customer_name: 'أحمد سعيد',
    customer_phone: '01012345678',
    receipt_date: '2026-03-04',
    order_ids: ['ord-1'],
    order_numbers: ['JO-2026-101'],
    items: [
      {
        order_id: 'ord-1',
        order_number: 'JO-2026-101',
        room_model_code: 'RM-LIV-01',
        general_specs: 'أنتريه بابل كامل',
        paint_details: 'أستر جوز',
        fabric_source: 'شطا',
        dimensions_cm: '240x95',
        total_price: 50000,
        deposit_paid: 40000,
      },
    ],
    total_contract_value: 50000,
    total_deposit_paid: 40000,
    remaining_balance: 10000,
    delivery_branch: '84 جوزيف تيتو - النزهة الجديدة',
    issued_by_name: 'معاذ رمضان',
    created_at: '2026-03-04T12:00:00.000Z',
  },
  {
    id: 'rec-2',
    receipt_number: 'DR-2027-0001',
    customer_id: 'cust-3',
    customer_name: 'طارق علام',
    customer_phone: '01299887766',
    receipt_date: '2027-02-02',
    order_ids: [],
    order_numbers: ['JO-2027-008'],
    items: [],
    total_contract_value: 20000,
    total_deposit_paid: 20000,
    remaining_balance: 0,
    delivery_branch: 'فرع التجمع الخامس',
    issued_by_name: 'معاذ رمضان',
    created_at: '2027-02-02T10:00:00.000Z',
  },
];

describe('logisticsHistoryEngine', () => {
  test('infers legacy manifest item types accurately', () => {
    assert.equal(resolveManifestItemType(sampleManifests[0].items[0]), 'delivery');
    assert.equal(resolveManifestItemType(sampleManifests[0].items[1]), 'showroom');
    assert.equal(resolveManifestItemType(sampleManifests[0].items[2]), 'return');
    assert.equal(resolveManifestItemType(sampleManifests[1].items[0]), 'accessories');
  });

  test('sorts manifests and receipts chronologically newest-first', () => {
    const sortedManifests = sortTruckManifestsChronologically(sampleManifests, 'desc');
    assert.equal(sortedManifests[0].id, 'm-2');
    assert.equal(sortedManifests[1].id, 'm-1');

    const sortedReceipts = sortDeliveryReceiptsChronologically(sampleReceipts, 'desc');
    assert.equal(sortedReceipts[0].id, 'rec-2');
    assert.equal(sortedReceipts[1].id, 'rec-1');
  });

  test('searches truck manifests by normalized Arabic query, driver, year, and itemType', () => {
    const allRes = searchTruckManifests(sampleManifests, sampleOrders, DEFAULT_LOGISTICS_FILTERS);
    assert.equal(allRes.summary.totalTrips, 2);
    assert.equal(allRes.summary.totalLineItems, 4);
    assert.equal(allRes.summary.totalPieces, 7);

    // Search with Arabic alef normalization ("احمد") matches "أحمد سعيد" and "احمد هيوس"
    const queryRes = searchTruckManifests(sampleManifests, sampleOrders, {
      ...DEFAULT_LOGISTICS_FILTERS,
      query: 'احمد سعيد',
    });
    assert.equal(queryRes.summary.totalTrips, 1);
    assert.equal(queryRes.records[0].manifest.id, 'm-1');
    assert.equal(queryRes.records[0].matchedItems.length, 1);
    assert.equal(queryRes.records[0].matchedItems[0].item.itemName, 'أنتريه بابل');

    // Filter by itemType = return
    const returnRes = searchTruckManifests(sampleManifests, sampleOrders, {
      ...DEFAULT_LOGISTICS_FILTERS,
      manifestItemType: 'return',
    });
    assert.equal(returnRes.summary.totalTrips, 1);
    assert.equal(returnRes.summary.returnCount, 1);

    // Filter by year 2027
    const yearRes = searchTruckManifests(sampleManifests, sampleOrders, {
      ...DEFAULT_LOGISTICS_FILTERS,
      selectedYear: '2027',
    });
    assert.equal(yearRes.summary.totalTrips, 1);
    assert.equal(yearRes.records[0].manifest.id, 'm-2');
  });

  test('searches delivery receipts by receipt number, branch, finance status, and date range', () => {
    const unpaidRes = searchDeliveryReceipts(sampleReceipts, sampleOrders, {
      ...DEFAULT_LOGISTICS_FILTERS,
      receiptFinanceFilter: 'unpaid',
    });
    assert.equal(unpaidRes.summary.totalReceipts, 1);
    assert.equal(unpaidRes.records[0].receipt.receipt_number, 'DR-2026-0001');
    assert.equal(unpaidRes.summary.totalRemainingBalance, 10000);

    const branchRes = searchDeliveryReceipts(sampleReceipts, sampleOrders, {
      ...DEFAULT_LOGISTICS_FILTERS,
      branch: 'فرع التجمع الخامس',
    });
    assert.equal(branchRes.summary.totalReceipts, 1);
    assert.equal(branchRes.records[0].receipt.receipt_number, 'DR-2027-0001');
    assert.equal(branchRes.records[0].isSettled, true);
  });

  test('reconciles delivered orders that lack a saved delivery receipt', () => {
    const missing = findDeliveredOrdersWithoutReceipt(
      sampleOrders,
      sampleReceipts,
      DEFAULT_LOGISTICS_FILTERS
    );
    assert.equal(missing.length, 1);
    assert.equal(missing[0].id, 'ord-2');
  });

  test('exports CSV with UTF-8 BOM and redacts finance columns when unauthorized', () => {
    const manifestSearch = searchTruckManifests(
      sampleManifests,
      sampleOrders,
      DEFAULT_LOGISTICS_FILTERS
    );
    const manifestCsv = buildManifestsHistoryCsv(manifestSearch.flatItems);
    assert.ok(manifestCsv.startsWith('\uFEFF'));
    assert.ok(manifestCsv.includes('JO-2026-101'));

    const receiptSearch = searchDeliveryReceipts(
      sampleReceipts,
      sampleOrders,
      DEFAULT_LOGISTICS_FILTERS
    );
    const redactedCsv = buildReceiptsHistoryCsv(receiptSearch.records, false);
    assert.ok(!redactedCsv.includes('إجمالي التعاقد'));
    assert.ok(!redactedCsv.includes('50000'));

    const fullCsv = buildReceiptsHistoryCsv(receiptSearch.records, true);
    assert.ok(fullCsv.includes('إجمالي التعاقد'));
    assert.ok(fullCsv.includes('50000'));
  });

  test('enforces RBAC access for logistics-history tab', () => {
    const makeUser = (role: UserProfile['role'], isActive = true): UserProfile => ({
      uid: `u-${role}`,
      email: `${role}@test.local`,
      name: role,
      role,
      isActive,
      createdAt: '2026-01-01',
      updatedAt: '2026-01-01',
    });

    assert.equal(canAccessTab(makeUser('admin'), 'logistics-history'), true);
    assert.equal(canAccessTab(makeUser('operations'), 'logistics-history'), true);
    assert.equal(canAccessTab(makeUser('accounting'), 'logistics-history'), true);
    assert.equal(canAccessTab(makeUser('sales'), 'logistics-history'), true);
    assert.equal(canAccessTab(makeUser('admin', false), 'logistics-history'), false);
    assert.equal(canAccessTab(null, 'logistics-history'), false);
  });
});
