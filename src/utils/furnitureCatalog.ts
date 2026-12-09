export type CatalogCategoryId =
  | 'master_bedroom' // غرفة نوم كبيرة (ماستر)
  | 'youth_bedroom'  // غرفة شبابي / أطفال
  | 'dining_room'    // غرفة سفرة وبوفيه
  | 'living_room'    // انتريه وصالون
  | 'corner_sofa'    // ركنة مودرن وزاوية
  | 'lazy_boy'       // كرسي ليزي بوي ريلاينر
  | 'shoe_cabinet'   // جزامة ومكتبات ومكملات
  | 'maintenance';   // تنجيد وصيانة وتعديلات

export type FurnitureCategory = 'all' | CatalogCategoryId | 'other';

export type OrderBuildType = 'ستاندر' | 'مخصوص' | 'تعديل وصيانة';

export const ORDER_BUILD_TYPES: OrderBuildType[] = ['ستاندر', 'مخصوص', 'تعديل وصيانة'];

export interface CatalogSubCategory {
  id: string;
  name: string;
  defaultDimensions?: string;
}

export interface CategoryCatalogConfig {
  codePrefix: string;
  subCategories: CatalogSubCategory[];
  models: string[];
  defaultDimensions: string;
  defaultWoodType: string;
}

export interface FurnitureCatalogConfig {
  version: number;
  categories: Record<CatalogCategoryId, CategoryCatalogConfig>;
}

export const DEFAULT_FURNITURE_CATALOG: FurnitureCatalogConfig = {
  version: 1,
  categories: {
    master_bedroom: {
      codePrefix: 'BED-M',
      defaultDimensions: 'الدولاب: 260×220×65 سم | السرير: مرتبة 180×200 سم',
      defaultWoodType: 'خشب زان أحمر روماني + كاونتر كونتر بلي وود',
      subCategories: [
        {
          id: 'master_full',
          name: 'غرفة نوم كاملة (دولاب + سرير + 2 كمود + تسريحة)',
          defaultDimensions: 'الدولاب: 260×220×65 سم | السرير: 180×200 سم',
        },
        {
          id: 'master_dressing',
          name: 'دولاب / تقفيل دريسنج',
          defaultDimensions: 'الدولاب / الدريسنج: 280×240×60 سم',
        },
        {
          id: 'master_bed_komod',
          name: 'سرير ماستر منفرد + كمود',
          defaultDimensions: 'السرير: 180×200 سم + 2 كمود 55×45 سم',
        },
        {
          id: 'master_dresser_banquette',
          name: 'تسريحة / بانكيت تخزين',
          defaultDimensions: 'التسريحة: 140×80×45 سم | البانكيت: 140×45 سم',
        },
      ],
      models: [
        'روما',
        'فينيسيا',
        'ميلانو',
        'سيدار',
        'ماسة',
        'فيرجينيا',
        'نيو دريم',
        'مارفيل',
        'ليدو',
        'بنوكيو',
        'مدريد',
      ],
    },
    youth_bedroom: {
      codePrefix: 'BED-Y',
      defaultDimensions: 'الدولاب: 160×220×60 سم | السرير: 120×200 سم',
      defaultWoodType: 'خشب زان + أبلكاش سه وميلامين متين',
      subCategories: [
        {
          id: 'youth_120',
          name: 'غرفة شبابي (سرير 120 سم)',
          defaultDimensions: 'الدولاب: 160×220×60 سم | السرير: 120×200 سم',
        },
        {
          id: 'youth_140_150',
          name: 'غرفة شبابي (سرير 140 / 150 سم)',
          defaultDimensions: 'الدولاب: 180×220×60 سم | السرير: 140×200 سم',
        },
        {
          id: 'youth_twin',
          name: 'غرفة 2 سرير (120 سم × 2)',
          defaultDimensions: 'الدولاب: 200×220×60 سم | عدد 2 سرير 120×200 سم',
        },
        {
          id: 'youth_single_piece',
          name: 'سرير أو دولاب شبابي منفرد',
          defaultDimensions: 'سرير 120×200 سم أو دولاب 160×220 سم',
        },
      ],
      models: [
        'ليدو',
        'اكسات',
        'ريماس',
        'مكة',
        'لاتويا',
        'بنوكيو',
        'مدريد',
        'تاضروس',
        'ميرنا',
        'روجينا',
        'روما شبابي',
        'ميلانو شبابي',
      ],
    },
    dining_room: {
      codePrefix: 'DIN',
      defaultDimensions: 'الترابيزة: 200×100 سم | البوفيه: 200×48 سم',
      defaultWoodType: 'خشب زان أحمر روماني + قشرة أرو / جوز',
      subCategories: [
        {
          id: 'dining_full',
          name: 'سفرة كاملة (ترابيزة + كراسي + بوفيه + نيش)',
          defaultDimensions: 'ترابيزة 220×100 سم + 8 كراسي + بوفيه 200 سم + نيش',
        },
        {
          id: 'dining_no_nish',
          name: 'سفرة بدون نيش (ترابيزة + كراسي + بوفيه)',
          defaultDimensions: 'ترابيزة 200×100 سم + 6 كراسي + بوفيه 190 سم',
        },
        {
          id: 'dining_table_chairs',
          name: 'ترابيزة + كراسي فقط',
          defaultDimensions: 'ترابيزة 180×95×80 سم + 6 كراسي',
        },
        {
          id: 'dining_nish_buffet',
          name: 'نيش / بوفيه منفرد',
          defaultDimensions: 'نيش 120×210 سم أو بوفيه 200×48 سم',
        },
      ],
      models: [
        'فرجينيا',
        'مهراجا',
        'جلاكسي',
        'شجرة',
        'بيضاوي',
        'روشيه',
        'روما',
        'نيو بيلا',
      ],
    },
    living_room: {
      codePrefix: 'LIV',
      defaultDimensions: 'الكنبة الكبيرة: 220×90 سم | الصغيرة: 165×90 سم | 1 فوتيه',
      defaultWoodType: 'خشب زان أبيض وأحمر مجفف + اسفنج سوفت وكثافة عالية',
      subCategories: [
        {
          id: 'living_set',
          name: 'طقم انتريه كامل (كنبتين + فوتيه)',
          defaultDimensions: 'كنبة 220 سم + كنبة 165 سم + فوتيه + ترابيزة',
        },
        {
          id: 'living_salon',
          name: 'طقم صالون (كلاسيك / نيو كلاسيك)',
          defaultDimensions: 'كنبة 3 مقاعد + كنبة 2 مقعد + 2 فوتيه',
        },
        {
          id: 'living_sofa_mechanism',
          name: 'كنبة منفردة / كنبة بميكانيزم',
          defaultDimensions: 'كنبة 210×95 سم',
        },
        {
          id: 'living_fauteuil',
          name: 'فوتيه / كراسي إضافية',
          defaultDimensions: 'فوتيه 85×85 سم',
        },
      ],
      models: [
        'النجار',
        'مارسيليا',
        'مارفيل',
        'فينيسيا',
        'بابل',
        'لوجي',
        'كوين',
        'فاصوليا',
        'جولي (باندا)',
        'لاين',
        'ريلاكس',
        'مايوركا',
      ],
    },
    corner_sofa: {
      codePrefix: 'CRN',
      defaultDimensions: '300 × 200 × 90 سم',
      defaultWoodType: 'خشب زان مجفف + شاسيه مقوى + اسفنج 35 كثافة',
      subCategories: [
        {
          id: 'corner_l',
          name: 'ركنة حرف L (يمين / شمال)',
          defaultDimensions: '300 × 200 × 90 سم',
        },
        {
          id: 'corner_u',
          name: 'ركنة حرف U',
          defaultDimensions: '200 × 380 × 220 سم',
        },
        {
          id: 'corner_bed_storage',
          name: 'ركنة سرير + سحارة تخزين',
          defaultDimensions: '290 × 190 سم (سرير + سحارة)',
        },
        {
          id: 'corner_with_poufs',
          name: 'ركنة + فوتيه / ترابيزة بفات',
          defaultDimensions: '300 × 210 سم + فوتيه / بفات',
        },
      ],
      models: [
        'جاجوار',
        'أوميجا',
        'فينيسيا',
        'ريلاكس',
      ],
    },
    lazy_boy: {
      codePrefix: 'LZY',
      defaultDimensions: '95 × 95 × 105 سم',
      defaultWoodType: 'شاسيه معدني ريكلاينر مستورد + خشب زان',
      subCategories: [
        {
          id: 'lazy_manual',
          name: 'ليزي بوي مانيوال (يدوي)',
          defaultDimensions: '95 × 95 × 105 سم',
        },
        {
          id: 'lazy_electric',
          name: 'ليزي بوي كهرباء (موتور)',
          defaultDimensions: '98 × 98 × 108 سم',
        },
        {
          id: 'lazy_rocker',
          name: 'ليزي بوي هزاز ودوار 360°',
          defaultDimensions: '95 × 95 × 105 سم',
        },
        {
          id: 'lazy_pair',
          name: 'طقم 2 كرسي ليزي بوي',
          defaultDimensions: 'عدد 2 كرسي 95 × 95 × 105 سم',
        },
      ],
      models: [
        'ليزي بوي مانيوال',
        'ليزي بوي كهرباء',
        'ليزي بوي ستاندر',
      ],
    },
    shoe_cabinet: {
      codePrefix: 'ACC',
      defaultDimensions: '100 × 120 × 35 سم',
      defaultWoodType: 'خشب زان + كونتر قشرة أرو / MDF إسباني',
      subCategories: [
        {
          id: 'acc_shoe',
          name: 'جزامة (بمرايا / وحدة تخزين)',
          defaultDimensions: '100 × 120 × 35 سم',
        },
        {
          id: 'acc_tv_unit',
          name: 'مكتبة / ترابيزة تليفزيون',
          defaultDimensions: '200 × 45 × 50 سم',
        },
        {
          id: 'acc_center_table',
          name: 'ترابيزة وسط / سلم / مناظر',
          defaultDimensions: '120 × 70 × 45 سم',
        },
        {
          id: 'acc_console_coffee',
          name: 'كونسول / كوفي كورنر',
          defaultDimensions: '120 × 85 × 40 سم',
        },
        {
          id: 'acc_desk_mirror',
          name: 'مكتب / برواز مرايا / وحدات حائط',
          defaultDimensions: '120 × 60 × 75 سم',
        },
      ],
      models: [
        'منجاوي',
        'عش النحل',
        'كوفي كورنر',
        'ترابيزة تليفزيون',
        'ترابيزة وسط',
        'ترابيزة سلم',
        'كونسول',
        'جزامة بمرايا',
        'برواز مرايا',
      ],
    },
    maintenance: {
      codePrefix: 'MNT',
      defaultDimensions: 'حسب قطعة العميل المرسلة للورشة',
      defaultWoodType: 'صيانة وتجديد الهياكل القائمة',
      subCategories: [
        {
          id: 'mnt_reupholster',
          name: 'تغيير قماش وكسوة كاملة',
          defaultDimensions: 'تنجيد وتغيير قماش حسب المعاينة',
        },
        {
          id: 'mnt_paint_adjust',
          name: 'تعديل دهان / تغيير رخام / مقاسات',
          defaultDimensions: 'معالجة دهان أو تعديل مقاس بالورشة',
        },
        {
          id: 'mnt_mechanism',
          name: 'صيانة ميكانيزم / أخشاب / إكسسوار',
          defaultDimensions: 'فحص وإصلاح ميكانيزم ومفصلات',
        },
        {
          id: 'mnt_cushions',
          name: 'تنجيد بفات وخدديات إضافية',
          defaultDimensions: 'بفات وخدديات مطابقة للون الطلب',
        },
      ],
      models: [
        'تغيير قماش',
        'كسوة وتجديد',
        'تعديل دهان ومقاسات',
        'صيانة ميكانيزم',
      ],
    },
  },
};

export function cloneDefaultCatalog(): FurnitureCatalogConfig {
  return JSON.parse(JSON.stringify(DEFAULT_FURNITURE_CATALOG)) as FurnitureCatalogConfig;
}

export function mergeCatalogConfig(
  saved?: Partial<FurnitureCatalogConfig> | null
): FurnitureCatalogConfig {
  const base = cloneDefaultCatalog();
  if (!saved || !saved.categories) return base;

  (Object.keys(base.categories) as CatalogCategoryId[]).forEach((catId) => {
    const incoming = saved.categories?.[catId];
    if (!incoming) return;
    base.categories[catId] = {
      codePrefix: incoming.codePrefix || base.categories[catId].codePrefix,
      defaultDimensions: incoming.defaultDimensions || base.categories[catId].defaultDimensions,
      defaultWoodType: incoming.defaultWoodType || base.categories[catId].defaultWoodType,
      subCategories:
        Array.isArray(incoming.subCategories) && incoming.subCategories.length > 0
          ? incoming.subCategories
          : base.categories[catId].subCategories,
      models:
        Array.isArray(incoming.models) && incoming.models.length > 0
          ? Array.from(new Set(incoming.models.map((m) => m.trim()).filter(Boolean)))
          : base.categories[catId].models,
    };
  });

  return base;
}

const CATEGORY_SHORT_PREFIX: Record<CatalogCategoryId, string> = {
  master_bedroom: 'نوم',
  youth_bedroom: 'شبابي',
  dining_room: 'سفرة',
  living_room: 'انتريه',
  corner_sofa: 'ركنة',
  lazy_boy: '',
  shoe_cabinet: '',
  maintenance: '',
};

/**
 * Generates a standardized Arabic workshop room_model_code from structured taxonomy fields.
 */
export function buildRoomModelCode(params: {
  category: CatalogCategoryId;
  modelName: string;
  buildType?: OrderBuildType;
  subCategory?: string;
}): string {
  const cleanModel = params.modelName.trim();
  const prefix = CATEGORY_SHORT_PREFIX[params.category];
  let base = cleanModel;

  if (!base) {
    base = params.subCategory?.trim() || prefix || 'موديل مصنع';
  } else if (prefix) {
    // Avoid duplicating prefix if user typed "نوم روما" or "ليزي بوي"
    const normalizedBase = base.replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه');
    const normalizedPrefix = prefix.replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه');
    const hasCategoryWord =
      normalizedBase.includes(normalizedPrefix) ||
      (params.category === 'living_room' && normalizedBase.includes('صالون')) ||
      (params.category === 'master_bedroom' &&
        (normalizedBase.includes('دريسنج') ||
          normalizedBase.includes('دولاب') ||
          normalizedBase.includes('سرير') ||
          normalizedBase.includes('كمود') ||
          normalizedBase.includes('تسريح'))) ||
      (params.category === 'dining_room' &&
        (normalizedBase.includes('نيش') || normalizedBase.includes('بوفيه')));

    if (!hasCategoryWord) {
      base = `${prefix} ${cleanModel}`;
    }
  }

  if (params.buildType === 'مخصوص' && !base.includes('مخصوص')) {
    return `${base} مخصوص`.trim();
  }
  if (params.buildType === 'ستاندر' && !base.includes('ستاندر') && !base.includes('استندر')) {
    return `${base} ستاندر`.trim();
  }
  return base.trim();
}
