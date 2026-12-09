import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildManifestPageSlices,
  ManifestCustomerGroup,
} from '../utils/manifestPagination';
import { TruckManifestItem } from '../types';

function makeItem(id: string, customerName: string, itemName: string, qty = 1, specs = 'مواصفات قياسية'): TruckManifestItem {
  return {
    id,
    customerName,
    qty,
    itemName,
    specsDetails: specs,
    notes: 'الدهان كماهو بالمعرض',
    salesperson: 'م/ بشير النجار',
  };
}

test('buildManifestPageSlices returns 1 page in 1page mode or when total items <= 1', () => {
  const groups: ManifestCustomerGroup[] = [
    {
      customerName: 'عميل 1',
      salesperson: 'بشير',
      itemsList: [makeItem('1', 'عميل 1', 'غرفة نوم')],
    },
  ];

  const onePage = buildManifestPageSlices(groups, '1page');
  assert.equal(onePage.length, 1);
  assert.equal(onePage[0].pageNumber, 1);
  assert.equal(onePage[0].totalPages, 1);

  const singleItemEvenInTwoPage = buildManifestPageSlices(groups, '2pages');
  assert.equal(singleItemEvenInTwoPage.length, 1);
});

test('buildManifestPageSlices splits multiple customer groups evenly without breaking any customer rowSpan', () => {
  const groups: ManifestCustomerGroup[] = [
    {
      customerName: 'جمال الدين شوقي',
      salesperson: 'م/ بشير النجار',
      itemsList: [
        makeItem('1', 'جمال الدين شوقي', 'نوم ريمون', 1),
        makeItem('2', 'جمال الدين شوقي', 'نوم ماركو', 1),
        makeItem('3', 'جمال الدين شوقي', 'نوم ماستر', 1),
      ],
    },
    {
      customerName: 'حسام الازمازي',
      salesperson: 'م/ محمود زايد',
      itemsList: [
        makeItem('4', 'حسام الازمازي', 'نوم ميلانو', 1),
        makeItem('5', 'حسام الازمازي', 'انتريه كوين', 1),
      ],
    },
    {
      customerName: 'هاني توفيق',
      salesperson: 'م/ محمد عبد الله',
      itemsList: [
        makeItem('6', 'هاني توفيق', 'أنتريه مارسيليا', 1),
        makeItem('7', 'هاني توفيق', 'ترابيزة مودرن', 2),
      ],
    },
  ];

  const pages = buildManifestPageSlices(groups, '2pages');
  assert.equal(pages.length, 2);
  assert.equal(pages[0].pageNumber, 1);
  assert.equal(pages[0].totalPages, 2);
  assert.equal(pages[1].pageNumber, 2);
  assert.equal(pages[1].totalPages, 2);

  // Every customer must appear in exactly ONE page (no broken customer blocks)
  const page1Custs = new Set(pages[0].groups.map((g) => g.customerName));
  const page2Custs = new Set(pages[1].groups.map((g) => g.customerName));
  for (const c of page1Custs) {
    assert.equal(page2Custs.has(c), false, `Customer ${c} should not be split across pages when >=2 customers exist`);
  }

  assert.equal(pages[0].itemsCount + pages[1].itemsCount, 7);
  assert.equal(pages[0].piecesCount + pages[1].piecesCount, 8);
});

test('buildManifestPageSlices splits single-customer large load across 2 pages and marks continuation', () => {
  const singleHugeCustomer: ManifestCustomerGroup[] = [
    {
      customerName: 'المعرض الرئيسي',
      salesperson: 'إدارة المصنع',
      itemsList: [
        makeItem('1', 'المعرض الرئيسي', 'قطعة 1'),
        makeItem('2', 'المعرض الرئيسي', 'قطعة 2'),
        makeItem('3', 'المعرض الرئيسي', 'قطعة 3'),
        makeItem('4', 'المعرض الرئيسي', 'قطعة 4'),
        makeItem('5', 'المعرض الرئيسي', 'قطعة 5'),
        makeItem('6', 'المعرض الرئيسي', 'قطعة 6'),
      ],
    },
  ];

  const pages = buildManifestPageSlices(singleHugeCustomer, '2pages');
  assert.equal(pages.length, 2);
  assert.equal(pages[0].groups[0].isContinuationChunk, false);
  assert.equal(pages[1].groups[0].isContinuationChunk, true);
  assert.equal(pages[0].itemsCount + pages[1].itemsCount, 6);
  assert.ok(pages[0].itemsCount >= 2 && pages[1].itemsCount >= 2);
});
