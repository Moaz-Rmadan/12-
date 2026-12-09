import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeYearMonthIndex,
  getQuickDatesForScope,
  groupOrdersByMonthYear,
  matchesYearAndMonthFilter,
} from '../utils/orderScheduleGrouping';
import { getPopulatedOrders } from '../data/mockData';

test('matchesYearAndMonthFilter filters accurately by delivery, contract, and both axes across years and months', () => {
  const sample = {
    contract_date: '2026-11-27',
    delivery_date: '2027-12-18',
  };

  assert.equal(matchesYearAndMonthFilter(sample, '2027', 'all', 'delivery'), true);
  assert.equal(matchesYearAndMonthFilter(sample, '2026', 'all', 'delivery'), false);

  assert.equal(matchesYearAndMonthFilter(sample, '2026', 'all', 'contract'), true);
  assert.equal(matchesYearAndMonthFilter(sample, '2027', 'all', 'contract'), false);

  assert.equal(matchesYearAndMonthFilter(sample, '2026', 'all', 'both'), true);
  assert.equal(matchesYearAndMonthFilter(sample, '2027', 'all', 'both'), true);

  assert.equal(matchesYearAndMonthFilter(sample, '2027', '2027-12', 'delivery'), true);
  assert.equal(matchesYearAndMonthFilter(sample, '2026', '2026-11', 'contract'), true);
  assert.equal(matchesYearAndMonthFilter(sample, '2026', '2026-11', 'delivery'), false);
});

test('computeYearMonthIndex includes 2026 and 2027 planning years and avoids double counting on both axis', () => {
  const orders = [
    { contract_date: '2026-11-10', delivery_date: '2026-11-25' },
    { contract_date: '2026-11-19', delivery_date: '2027-01-01' },
    { contract_date: '2025-07-01', delivery_date: '2025-09-15' },
    { contract_date: '', delivery_date: '' },
  ];

  const deliveryIdx = computeYearMonthIndex(orders, 'delivery');
  assert.ok(deliveryIdx.availableYears.includes('2025'));
  assert.ok(deliveryIdx.availableYears.includes('2026'));
  assert.ok(deliveryIdx.availableYears.includes('2027'));
  assert.equal(deliveryIdx.yearCounts['2026'], 1);
  assert.equal(deliveryIdx.yearCounts['2027'], 1);
  assert.equal(deliveryIdx.monthCounts['2026-11'], 1);
  assert.equal(deliveryIdx.monthCounts['2027-01'], 1);
  assert.equal(deliveryIdx.unscheduledCount, 1);

  const bothIdx = computeYearMonthIndex(orders, 'both');
  assert.equal(bothIdx.yearCounts['2026'], 2);
  assert.equal(bothIdx.monthCounts['2026-11'], 2);
  assert.equal(bothIdx.yearCounts['2027'], 1);
});

test('groupOrdersByMonthYear groups factory orders chronologically with status & overdue totals', () => {
  const populated = getPopulatedOrders();
  const scoped = populated.filter(
    (o) =>
      o.id === 'ord-rania-hamdy-1' ||
      o.id === 'ord-ahmed-imam-3' ||
      o.id === 'ord-wael-shoukry-1' ||
      o.id === 'ord-yasser-fathy-1'
  );

  const groups = groupOrdersByMonthYear(scoped, 'delivery', 'asc', '2026-12-10');
  assert.deepEqual(
    groups.map((g) => g.monthKey),
    ['2026-12', '2027-01', '2027-12']
  );
  assert.equal(groups[0].count, 2);
  assert.equal(groups[0].overdueCount, 1); // ord-rania-hamdy-1 (2026-12-01 < 2026-12-10)
  assert.equal(groups[1].label, 'يناير 2027');
  assert.equal(groups[2].label, 'ديسمبر 2027');

  const quick = getQuickDatesForScope(scoped, 'delivery', 5);
  assert.deepEqual(
    quick.map((q) => q.date),
    ['2026-12-01', '2026-12-20', '2027-01-01', '2027-12-15']
  );
});
