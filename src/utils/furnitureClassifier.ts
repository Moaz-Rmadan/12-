import { JobOrderPopulated } from '../types';
import {
  CatalogCategoryId,
  FurnitureCategory,
  OrderBuildType,
} from './furnitureCatalog';

export type { CatalogCategoryId, FurnitureCategory, OrderBuildType };

export interface CategoryInfo {
  id: CatalogCategoryId;
  name: string;
  shortName: string;
  iconType: string;
  colorBorder: string;
  activeClass: string;
  badgeClass: string;
  dotColor: string;
}

export const FURNITURE_CATEGORIES: CategoryInfo[] = [
  {
    id: 'master_bedroom',
    name: 'غرفة نوم كبيرة (ماستر)',
    shortName: 'نوم كبيرة',
    iconType: 'bed-double',
    colorBorder: 'border-amber-400 dark:border-amber-600',
    activeClass: 'bg-amber-900 text-amber-100 ring-2 ring-amber-500 shadow-md',
    badgeClass:
      'bg-amber-100 text-amber-950 dark:bg-amber-950/80 dark:text-amber-300 border-amber-300 dark:border-amber-800',
    dotColor: 'bg-amber-500',
  },
  {
    id: 'youth_bedroom',
    name: 'غرفة شبابي / أطفال',
    shortName: 'غرفة شبابي',
    iconType: 'bed',
    colorBorder: 'border-indigo-400 dark:border-indigo-600',
    activeClass: 'bg-indigo-900 text-indigo-100 ring-2 ring-indigo-500 shadow-md',
    badgeClass:
      'bg-indigo-100 text-indigo-950 dark:bg-indigo-950/80 dark:text-indigo-300 border-indigo-300 dark:border-indigo-800',
    dotColor: 'bg-indigo-500',
  },
  {
    id: 'dining_room',
    name: 'غرفة سفرة وبوفيه',
    shortName: 'سفرة',
    iconType: 'utensils',
    colorBorder: 'border-teal-400 dark:border-teal-600',
    activeClass: 'bg-teal-900 text-teal-100 ring-2 ring-teal-500 shadow-md',
    badgeClass:
      'bg-teal-100 text-teal-950 dark:bg-teal-950/80 dark:text-teal-300 border-teal-300 dark:border-teal-800',
    dotColor: 'bg-teal-500',
  },
  {
    id: 'living_room',
    name: 'انتريه وصالون',
    shortName: 'انتريه وصالون',
    iconType: 'armchair',
    colorBorder: 'border-blue-400 dark:border-blue-600',
    activeClass: 'bg-blue-900 text-blue-100 ring-2 ring-blue-500 shadow-md',
    badgeClass:
      'bg-blue-100 text-blue-950 dark:bg-blue-950/80 dark:text-blue-300 border-blue-300 dark:border-blue-800',
    dotColor: 'bg-blue-500',
  },
  {
    id: 'corner_sofa',
    name: 'ركنة مودرن وزاوية',
    shortName: 'ركنة',
    iconType: 'sofa',
    colorBorder: 'border-emerald-400 dark:border-emerald-600',
    activeClass: 'bg-emerald-900 text-emerald-100 ring-2 ring-emerald-500 shadow-md',
    badgeClass:
      'bg-emerald-100 text-emerald-950 dark:bg-emerald-950/80 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800',
    dotColor: 'bg-emerald-500',
  },
  {
    id: 'lazy_boy',
    name: 'كرسي ليزي بوي ريلاينر',
    shortName: 'ليزي بوي',
    iconType: 'rotate',
    colorBorder: 'border-rose-400 dark:border-rose-600',
    activeClass: 'bg-rose-900 text-rose-100 ring-2 ring-rose-500 shadow-md',
    badgeClass:
      'bg-rose-100 text-rose-950 dark:bg-rose-950/80 dark:text-rose-300 border-rose-300 dark:border-rose-800',
    dotColor: 'bg-rose-500',
  },
  {
    id: 'shoe_cabinet',
    name: 'جزامة ومكتبات ومكملات',
    shortName: 'جزامة ومكملات',
    iconType: 'boxes',
    colorBorder: 'border-purple-400 dark:border-purple-600',
    activeClass: 'bg-purple-900 text-purple-100 ring-2 ring-purple-500 shadow-md',
    badgeClass:
      'bg-purple-100 text-purple-950 dark:bg-purple-950/80 dark:text-purple-300 border-purple-300 dark:border-purple-800',
    dotColor: 'bg-purple-500',
  },
  {
    id: 'maintenance',
    name: 'تنجيد وصيانة وتعديلات',
    shortName: 'صيانة وتجديد',
    iconType: 'wrench',
    colorBorder: 'border-slate-400 dark:border-slate-600',
    activeClass: 'bg-slate-800 text-slate-100 ring-2 ring-slate-500 shadow-md',
    badgeClass:
      'bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-slate-200 border-slate-300 dark:border-slate-700',
    dotColor: 'bg-slate-500',
  },
];

const VALID_CATEGORY_SET = new Set<string>(FURNITURE_CATEGORIES.map((c) => c.id));

/**
 * Normalizes Arabic & Latin text for reliable keyword and model matching:
 * - Unifies Alef variants (أ إ آ -> ا)
 * - Unifies Taa Marbuta / Haa (ة -> ه)
 * - Unifies Alef Maksura / Yaa (ى -> ي)
 * - Strips Arabic diacritics and tatweel
 * - Collapses extra whitespace
 */
export function normalizeArabicText(input: string | undefined | null): string {
  if (!input) return '';
  return input
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/\s+/g, ' ')
    .trim();
}

function includesAny(text: string, terms: string[]): boolean {
  return terms.some((term) => text.includes(term));
}

/**
 * Stage A: Explicit room/piece type matching (highest accuracy, beats shared model names).
 */
function matchExplicitCategoryType(normalizedText: string): CatalogCategoryId | null {
  if (!normalizedText) return null;

  // 1. Pure maintenance / re-upholstery jobs
  if (
    includesAny(normalizedText, [
      'تغيير قماش',
      'تغير قماش',
      'كسوه',
      'صيانه',
      'اصلاح',
      'ترميم',
      'تعديل دهان',
    ])
  ) {
    return 'maintenance';
  }

  // 2. Lazy Boy Recliners
  if (includesAny(normalizedText, ['ليزي', 'ريلاينر', 'lazy'])) {
    return 'lazy_boy';
  }

  // 3. Youth / Kids Bedrooms (must run before master bedroom)
  if (
    includesAny(normalizedText, [
      'شبابي',
      'اطفال',
      '2 سرير 1.20',
      'سرير 1.20',
      'سرير 120',
      'تاضروس',
      'ميرنا',
    ])
  ) {
    return 'youth_bedroom';
  }

  // 4. Corner Sofas (must run before general sofa/table complements)
  if (normalizedText.includes('ركنه') || normalizedText.includes('corner')) {
    return 'corner_sofa';
  }

  // 5. Dining Rooms, Display Cabinets (نيش) & Buffets (must run before shared model names like روما)
  if (includesAny(normalizedText, ['سفره', 'نيش', 'بوفيه', 'dining'])) {
    return 'dining_room';
  }

  // 6. Living Rooms, Salons & Sofas
  if (
    includesAny(normalizedText, [
      'انتريه',
      'صالون',
      'كنبه',
      'كنبتين',
      'فوتيه',
      'saloon',
      'sofa',
    ])
  ) {
    return 'living_room';
  }

  // 7. Master Bedrooms & Bedroom Pieces (must run before shared model names like مارفيل / فينيسيا)
  if (
    includesAny(normalizedText, [
      'نوم',
      'دولاب',
      'دريسنج',
      'سرير',
      'كمود',
      'تسريحه',
      'bedroom',
      'bed',
    ])
  ) {
    return 'master_bedroom';
  }

  // 8. Shoe Cabinets, TV Units, Tables, Consoles, Coffee Corners & Desks
  if (
    includesAny(normalizedText, [
      'جزام',
      'مكتبه',
      'ترابيزه تليفزيون',
      'ترابيزه تلفزيون',
      'ترابيزه وسط',
      'ترابيزه سلم',
      'ترابيزه مناظر',
      'ترابيزات',
      'كونسول',
      'كوفي كورنر',
      'برواز مرايا',
      'مكتب',
      'shoe',
    ])
  ) {
    return 'shoe_cabinet';
  }

  return null;
}

/**
 * Stage B: Model-name-only fallback when no explicit room/piece keyword is present.
 */
function matchModelFallbackCategory(normalizedText: string): CatalogCategoryId | null {
  if (!normalizedText) return null;

  if (includesAny(normalizedText, ['جاكوار', 'جاجور', 'جاجوار', 'اوميجا'])) {
    return 'corner_sofa';
  }

  if (
    includesAny(normalizedText, [
      'روجينا',
      'ريماس',
      'اكسات',
      'لاتويا',
      'ليدو',
      'مكه',
    ])
  ) {
    return 'youth_bedroom';
  }

  if (
    includesAny(normalizedText, [
      'مهراجا',
      'جلاكسي',
      'جالاكسي',
      'شجره',
      'روشيه',
      'نيو بيلا',
      'بيضاوي',
      'فرجينيا',
      'فيرجينيا',
    ])
  ) {
    return 'dining_room';
  }

  if (
    includesAny(normalizedText, [
      'مارسيليا',
      'مارسيلليا',
      'مارسليا',
      'لوجي',
      'فاصوليا',
      'مارفيل',
      'النجار',
      'كوين',
      'جولي',
      'باندا',
      'بابل',
      'لاين',
      'مايوركا',
    ])
  ) {
    return 'living_room';
  }

  if (includesAny(normalizedText, ['منجاوي', 'عش النحل'])) {
    return 'shoe_cabinet';
  }

  if (
    includesAny(normalizedText, [
      'روما',
      'ميلانو',
      'سيدار',
      'ماسه',
      'نيو دريم',
      'دريم',
      'بنوكيو',
      'مدريد',
      'فينيسيا',
      'فنيسيا',
      'فينسيا',
      'فينسا',
      'فنيسا',
    ])
  ) {
    return 'master_bedroom';
  }

  return null;
}

export function getOrderCategory(order: JobOrderPopulated): FurnitureCategory {
  // 0. Explicit saved category always takes precedence
  if (order.category && VALID_CATEGORY_SET.has(order.category)) {
    return order.category;
  }

  const normalizedModelCode = normalizeArabicText(order.room_model_code);
  const normalizedSpecs = normalizeArabicText(
    `${order.general_specs || ''} ${order.job_details?.installation_notes || ''}`
  );

  // 1. Check explicit room/piece type in room_model_code FIRST
  const explicitFromCode = matchExplicitCategoryType(normalizedModelCode);
  if (explicitFromCode) return explicitFromCode;

  // 2. Check model-only fallback in room_model_code before reading general_specs
  // (prevents notes like "تكون درجة الدهان مثل السفرة" from overriding "انترية مارفيل")
  const modelFromCode = matchModelFallbackCategory(normalizedModelCode);
  if (modelFromCode) return modelFromCode;

  // 3. Fallback to general_specs + installation_notes for generic codes (e.g. RM-BED-LUX-01)
  const explicitFromSpecs = matchExplicitCategoryType(normalizedSpecs);
  if (explicitFromSpecs) return explicitFromSpecs;

  const modelFromSpecs = matchModelFallbackCategory(normalizedSpecs);
  if (modelFromSpecs) return modelFromSpecs;

  return 'other';
}

export function getCategoryCounts(
  orders: JobOrderPopulated[]
): Record<FurnitureCategory, number> {
  const counts: Record<FurnitureCategory, number> = {
    all: orders.length,
    master_bedroom: 0,
    youth_bedroom: 0,
    dining_room: 0,
    living_room: 0,
    corner_sofa: 0,
    lazy_boy: 0,
    shoe_cabinet: 0,
    maintenance: 0,
    other: 0,
  };

  orders.forEach((o) => {
    const cat = getOrderCategory(o);
    counts[cat] = (counts[cat] || 0) + 1;
  });

  return counts;
}

export function getCategoryBadge(category: FurnitureCategory): CategoryInfo | undefined {
  return FURNITURE_CATEGORIES.find((c) => c.id === category);
}

export function inferOrderBuildType(order: JobOrderPopulated): OrderBuildType {
  if (order.build_type) return order.build_type;
  const text = normalizeArabicText(`${order.room_model_code || ''} ${order.general_specs || ''}`);
  if (
    includesAny(text, ['تغيير قماش', 'تغير قماش', 'كسوه', 'صيانه', 'اصلاح', 'ترميم'])
  ) {
    return 'تعديل وصيانة';
  }
  if (includesAny(text, ['مخصوص', 'عموله', 'من صوره', 'حسب الصوره', 'تعديل'])) {
    return 'مخصوص';
  }
  return 'ستاندر';
}

const CANONICAL_MODELS_BY_CATEGORY: Array<{
  category: CatalogCategoryId;
  patterns: Array<{ match: string[]; label: string }>;
  fallbackLabel: string;
}> = [
  {
    category: 'master_bedroom',
    patterns: [
      { match: ['روما'], label: 'نوم روما' },
      { match: ['فينيسيا', 'فنيسيا', 'فينسيا', 'فينسا', 'فنيسا'], label: 'نوم فينيسيا' },
      { match: ['ميلانو'], label: 'نوم ميلانو' },
      { match: ['سيدار'], label: 'نوم سيدار' },
      { match: ['ماسه'], label: 'نوم ماسة' },
      { match: ['نيو دريم', 'دريم'], label: 'نوم نيو دريم' },
      { match: ['فيرجينيا', 'فرجينيا'], label: 'نوم فيرجينيا' },
      { match: ['مارفيل'], label: 'نوم مارفيل' },
      { match: ['بنوكيو'], label: 'نوم بنوكيو' },
      { match: ['مدريد'], label: 'نوم مدريد' },
      { match: ['ليدو'], label: 'نوم ليدو' },
      { match: ['دريسنج'], label: 'تقفيل دريسنج' },
    ],
    fallbackLabel: 'نوم ماستر مخصوص',
  },
  {
    category: 'youth_bedroom',
    patterns: [
      { match: ['ليدو'], label: 'شبابي ليدو' },
      { match: ['اكسات'], label: 'شبابي اكسات' },
      { match: ['ريماس'], label: 'شبابي ريماس' },
      { match: ['مكه'], label: 'شبابي مكة' },
      { match: ['لاتويا'], label: 'شبابي لاتويا' },
      { match: ['بنوكيو'], label: 'شبابي بنوكيو' },
      { match: ['مدريد'], label: 'شبابي مدريد' },
      { match: ['تاضروس'], label: 'شبابي تاضروس' },
      { match: ['ميرنا'], label: 'شبابي ميرنا' },
      { match: ['روجينا'], label: 'شبابي روجينا' },
      { match: ['ميلانو'], label: 'شبابي ميلانو' },
      { match: ['روما'], label: 'شبابي روما' },
    ],
    fallbackLabel: 'غرفة شبابي مخصوص',
  },
  {
    category: 'dining_room',
    patterns: [
      { match: ['فرجينيا', 'فيرجينيا'], label: 'سفرة فرجينيا' },
      { match: ['مهراجا'], label: 'سفرة مهراجا' },
      { match: ['جلاكسي', 'جالاكسي'], label: 'سفرة جلاكسي' },
      { match: ['شجره'], label: 'سفرة شجرة' },
      { match: ['روشيه'], label: 'سفرة روشيه' },
      { match: ['بيضاوي'], label: 'سفرة بيضاوي' },
      { match: ['نيو بيلا'], label: 'نيش / سفرة نيو بيلا' },
      { match: ['روما'], label: 'نيش / سفرة روما' },
    ],
    fallbackLabel: 'سفرة مودرن مخصوص',
  },
  {
    category: 'living_room',
    patterns: [
      { match: ['النجار'], label: 'انتريه النجار' },
      { match: ['مارسيليا', 'مارسيلليا', 'مارسليا'], label: 'انتريه مارسيليا' },
      { match: ['مارفيل'], label: 'انتريه مارفيل' },
      { match: ['فينيسيا', 'فنيسيا', 'فينسيا', 'فينسا', 'فنيسا'], label: 'انتريه فينيسيا' },
      { match: ['بابل'], label: 'انتريه بابل' },
      { match: ['لوجي'], label: 'انتريه لوجي' },
      { match: ['كوين'], label: 'انتريه كوين' },
      { match: ['فاصوليا'], label: 'انتريه فاصوليا' },
      { match: ['جولي', 'باندا'], label: 'انتريه جولي (باندا)' },
      { match: ['لاين'], label: 'انتريه لاين' },
      { match: ['ريلاكس'], label: 'انتريه ريلاكس' },
      { match: ['مايوركا'], label: 'انتريه مايوركا' },
      { match: ['صالون'], label: 'طقم صالون' },
    ],
    fallbackLabel: 'انتريه مودرن مخصوص',
  },
  {
    category: 'corner_sofa',
    patterns: [
      { match: ['فينيسيا', 'فنيسيا', 'فينسيا', 'فينسا', 'فنيسا'], label: 'ركنة فينيسيا' },
      { match: ['جاجوار', 'جاكوار', 'جاجور'], label: 'ركنة جاجوار' },
      { match: ['اوميجا'], label: 'ركنة أوميجا' },
      { match: ['ريلاكس'], label: 'ركنة ريلاكس' },
      { match: ['سحاره'], label: 'ركنة سرير وسحارة' },
      { match: ['حرف u'], label: 'ركنة حرف U' },
    ],
    fallbackLabel: 'ركنة مودرن مخصوص',
  },
  {
    category: 'lazy_boy',
    patterns: [
      { match: ['كهرباء'], label: 'كرسي ليزي بوي كهرباء' },
      { match: ['مانيوال', 'مانول'], label: 'كرسي ليزي بوي مانيوال' },
    ],
    fallbackLabel: 'كرسي ليزي بوي',
  },
  {
    category: 'shoe_cabinet',
    patterns: [
      { match: ['منجاوي'], label: 'مكتبة منجاوي' },
      { match: ['عش النحل'], label: 'مكتبة عش النحل' },
      { match: ['كوفي كورنر'], label: 'كوفي كورنر' },
      { match: ['جزام'], label: 'جزامة مودرن' },
      { match: ['تلفزيون', 'تليفزيون'], label: 'مكتبة / ترابيزة تليفزيون' },
      { match: ['كونسول'], label: 'كونسول' },
      { match: ['ترابيزه وسط'], label: 'ترابيزة وسط' },
      { match: ['ترابيزه سلم'], label: 'ترابيزة سلم' },
      { match: ['مناظر'], label: 'ترابيزة مناظر' },
      { match: ['برواز مرايا'], label: 'برواز مرايا' },
      { match: ['مكتبه', 'مكتب'], label: 'مكتبة / مكتب مخصوص' },
    ],
    fallbackLabel: 'جزامة ومكملات',
  },
  {
    category: 'maintenance',
    patterns: [
      { match: ['ليزي'], label: 'تغيير قماش ليزي بوي' },
      { match: ['بافات', 'خدديات'], label: 'كسوة بافات وخدديات' },
      { match: ['قماش'], label: 'تغيير قماش وتنجيد' },
    ],
    fallbackLabel: 'صيانة وتجديد',
  },
];

export interface InferredOrderTaxonomy {
  category: FurnitureCategory;
  canonicalModel: string;
  buildType: OrderBuildType;
  subCategory?: string;
}

/**
 * Resolves full taxonomy & canonical model name for reporting and UI defaults.
 * Fixes spelling variants (فنيسيا/فينيسيا, جاجور/جاكوار, سفره/سفرة) without
 * collapsing distinct models together.
 */
export function inferOrderTaxonomy(order: JobOrderPopulated): InferredOrderTaxonomy {
  const category = getOrderCategory(order);
  const buildType = inferOrderBuildType(order);

  // If explicitly structured model_name is stored on the order, prefer it cleanly
  if (order.model_name && order.model_name.trim()) {
    const cleanExplicit = order.model_name.trim();
    const catShort =
      category === 'master_bedroom'
        ? 'نوم'
        : category === 'youth_bedroom'
        ? 'شبابي'
        : category === 'dining_room'
        ? 'سفرة'
        : category === 'living_room'
        ? 'انتريه'
        : category === 'corner_sofa'
        ? 'ركنة'
        : '';

    const normalizedExplicit = normalizeArabicText(cleanExplicit);
    const hasPrefix = catShort && normalizedExplicit.includes(normalizeArabicText(catShort));
    const canonicalModel =
      catShort && !hasPrefix && !normalizedExplicit.includes('صالون')
        ? `${catShort} ${cleanExplicit}`
        : cleanExplicit;

    return {
      category,
      canonicalModel,
      buildType,
      subCategory: order.sub_category,
    };
  }

  const normalizedCode = normalizeArabicText(order.room_model_code);
  const normalizedSpecs = normalizeArabicText(order.general_specs);

  const catSpec = CANONICAL_MODELS_BY_CATEGORY.find((c) => c.category === category);
  if (catSpec) {
    // Prefer matching model name from room_model_code first, then general_specs
    for (const p of catSpec.patterns) {
      if (includesAny(normalizedCode, p.match)) {
        return { category, canonicalModel: p.label, buildType, subCategory: order.sub_category };
      }
    }
    for (const p of catSpec.patterns) {
      if (includesAny(normalizedSpecs, p.match)) {
        return { category, canonicalModel: p.label, buildType, subCategory: order.sub_category };
      }
    }
    return {
      category,
      canonicalModel: catSpec.fallbackLabel,
      buildType,
      subCategory: order.sub_category,
    };
  }

  return {
    category,
    canonicalModel: order.room_model_code?.trim() || 'موديل مخصص',
    buildType,
    subCategory: order.sub_category,
  };
}
