import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getCategoryCounts,
  getOrderCategory,
  inferOrderBuildType,
  inferOrderTaxonomy,
  normalizeArabicText,
} from './furnitureClassifier';
import {
  buildRoomModelCode,
  cloneDefaultCatalog,
  mergeCatalogConfig,
} from './furnitureCatalog';
import { JobOrderPopulated } from '../types';

function createMockOrder(
  model: string,
  specs: string,
  notes = '',
  overrides: Partial<JobOrderPopulated> = {}
): JobOrderPopulated {
  return {
    id: 'test-1',
    order_number: 'JO-TEST-01',
    customer_id: 'cust-1',
    room_model_code: model,
    contract_date: '2026-11-01',
    delivery_date: '2026-11-20',
    general_specs: specs,
    status: 'قيد التشغيل',
    current_stage: 'نجارة عفش',
    total_price: 50000,
    deposit_paid: 20000,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    job_details: {
      id: 'det-1',
      job_order_id: 'test-1',
      dimensions_cm: '180x200',
      wood_type: 'زان',
      paint_details: 'دوكو',
      fabric_source: 'المصنع',
      color_code: 'C-01',
      batch_number: 'B-10',
      installation_notes: notes,
      created_at: new Date().toISOString(),
    },
    attachments: [],
    ...overrides,
  };
}

test('normalizes Arabic orthography consistently', () => {
  assert.equal(normalizeArabicText('أنتريه فينيسيا — سُفرة مِهراجا'), 'انتريه فينيسيا — سفره مهراجا');
  assert.equal(normalizeArabicText('رُكنة   حرف L '), 'ركنه حرف l');
});

test('classifies all 8 core furniture categories accurately', () => {
  assert.equal(
    getOrderCategory(createMockOrder('غرفة نوم كينج ماستر', 'سرير 180 ودولاب جرار وتسريحة')),
    'master_bedroom'
  );
  assert.equal(
    getOrderCategory(createMockOrder('دولاب شبابي', 'غرفة شبابي سرير 120 سم')),
    'youth_bedroom'
  );
  assert.equal(
    getOrderCategory(createMockOrder('سفرة جلاكسي 8 كراسي', 'طاولة سفرة خشب زان وبوفيه')),
    'dining_room'
  );
  assert.equal(
    getOrderCategory(createMockOrder('صالون كلاسيك', 'خشب زان مدهب تنجيد قطيفة')),
    'living_room'
  );
  assert.equal(
    getOrderCategory(createMockOrder('ركنة جاكوار حرف L', 'تنجيد قماش قطيفة رمادي')),
    'corner_sofa'
  );
  assert.equal(
    getOrderCategory(createMockOrder('كرسي مريح', 'كرسي ليزي بوي جلد كابتونيه')),
    'lazy_boy'
  );
  assert.equal(
    getOrderCategory(createMockOrder('ترابيزة تليفزيون + وحدة علوية مضيئة', 'قشرة أرو مع دهان دوكو')),
    'shoe_cabinet'
  );
  assert.equal(
    getOrderCategory(createMockOrder('تغيير قماش كرسي ليزي بوي', 'تجديد وتنجيد قماش كتان')),
    'maintenance'
  );
  assert.equal(
    getOrderCategory(createMockOrder('كسوه وتغير قماش بافات وخدديات', 'شغل تنجيد')),
    'maintenance'
  );
});

test('resolves overlapping model names by explicit room type first', () => {
  assert.equal(getOrderCategory(createMockOrder('نوم فينيسيا', '')), 'master_bedroom');
  assert.equal(getOrderCategory(createMockOrder('ركنة فينيسيا', '')), 'corner_sofa');
  assert.equal(getOrderCategory(createMockOrder('انتريه فينسيا', '')), 'living_room');

  assert.equal(getOrderCategory(createMockOrder('نوم مارفيل مخصوص', '')), 'master_bedroom');
  assert.equal(getOrderCategory(createMockOrder('انترية مارفيل', '')), 'living_room');

  assert.equal(getOrderCategory(createMockOrder('1 نيش روما', 'نيش غرفة سفرة')), 'dining_room');
  assert.equal(getOrderCategory(createMockOrder('نيش نيو بيلا', '')), 'dining_room');
  assert.equal(getOrderCategory(createMockOrder('نوم روما ستاندر', '')), 'master_bedroom');
});

test('prioritizes room_model_code over general_specs cross-references', () => {
  const livingWithDiningNote = createMockOrder(
    'انترية مارفيل',
    'تكون درجة دهان الرجول مطابقة لغرفة سفرة العميل'
  );
  assert.equal(getOrderCategory(livingWithDiningNote), 'living_room');
});

test('prioritizes explicit saved category override when set on order', () => {
  const overridden = createMockOrder('روما', 'مقاس خاص', '', { category: 'dining_room' });
  assert.equal(getOrderCategory(overridden), 'dining_room');
});

test('inferOrderTaxonomy normalizes canonical model names without collapsing distinct dining models', () => {
  const veniceCorner = inferOrderTaxonomy(createMockOrder('ركنه فنيسا مودرن', ''));
  assert.equal(veniceCorner.category, 'corner_sofa');
  assert.equal(veniceCorner.canonicalModel, 'ركنة فينيسيا');

  const veniceLiving = inferOrderTaxonomy(createMockOrder('انتريه فينسيا', ''));
  assert.equal(veniceLiving.category, 'living_room');
  assert.equal(veniceLiving.canonicalModel, 'انتريه فينيسيا');

  const jaguar = inferOrderTaxonomy(createMockOrder('ركنه جاجور', ''));
  assert.equal(jaguar.canonicalModel, 'ركنة جاجوار');

  const maharaja = inferOrderTaxonomy(createMockOrder('سفرة مهراجا', ''));
  const galaxy = inferOrderTaxonomy(createMockOrder('سفره جلاكسي', ''));
  assert.equal(maharaja.canonicalModel, 'سفرة مهراجا');
  assert.equal(galaxy.canonicalModel, 'سفرة جلاكسي');
  assert.notEqual(maharaja.canonicalModel, galaxy.canonicalModel);
});

test('inferOrderBuildType detects standard, custom, and maintenance jobs', () => {
  assert.equal(inferOrderBuildType(createMockOrder('نوم روما ستاندر', '')), 'ستاندر');
  assert.equal(inferOrderBuildType(createMockOrder('نوم روما مخصوص', 'حسب الصورة')), 'مخصوص');
  assert.equal(inferOrderBuildType(createMockOrder('تغيير قماش انتريه', '')), 'تعديل وصيانة');
});

test('getCategoryCounts summarizes all 8 categories accurately', () => {
  const orders = [
    createMockOrder('نوم روما', ''),
    createMockOrder('غرفة شبابي ليدو', ''),
    createMockOrder('سفرة فرجينيا', ''),
    createMockOrder('انتريه مارسيليا', ''),
    createMockOrder('ركنة جاجوار', ''),
    createMockOrder('ليزي بوي كهرباء', ''),
    createMockOrder('جزامة مودرن', ''),
    createMockOrder('تغيير قماش كرسي', ''),
  ];
  const counts = getCategoryCounts(orders);
  assert.equal(counts.all, 8);
  assert.equal(counts.master_bedroom, 1);
  assert.equal(counts.youth_bedroom, 1);
  assert.equal(counts.dining_room, 1);
  assert.equal(counts.living_room, 1);
  assert.equal(counts.corner_sofa, 1);
  assert.equal(counts.lazy_boy, 1);
  assert.equal(counts.shoe_cabinet, 1);
  assert.equal(counts.maintenance, 1);
  assert.equal(counts.other, 0);
});

test('buildRoomModelCode & mergeCatalogConfig manage structured workshop catalog cleanly', () => {
  assert.equal(
    buildRoomModelCode({
      category: 'dining_room',
      modelName: 'جلاكسي',
      buildType: 'مخصوص',
    }),
    'سفرة جلاكسي مخصوص'
  );
  assert.equal(
    buildRoomModelCode({
      category: 'living_room',
      modelName: 'انتريه النجار',
      buildType: 'ستاندر',
    }),
    'انتريه النجار ستاندر'
  );

  const defaults = cloneDefaultCatalog();
  const merged = mergeCatalogConfig({
    categories: {
      ...defaults.categories,
      dining_room: {
        ...defaults.categories.dining_room,
        models: ['فرجينيا', 'موديل اختبار جديد', 'فرجينيا'],
      },
    },
  });
  assert.deepEqual(merged.categories.dining_room.models, ['فرجينيا', 'موديل اختبار جديد']);
  assert.equal(merged.categories.maintenance.models.includes('تغيير قماش'), true);
});
