import {
  CatalogCategoryId,
  DEFAULT_FURNITURE_CATALOG,
  FurnitureCatalogConfig,
  mergeCatalogConfig,
} from './furnitureCatalog';
import {
  CategoryCostTemplate,
  DEFAULT_CATEGORY_COST_TEMPLATES,
  DEFAULT_FACTORY_OVERHEAD_CONFIG,
  FactoryMonthlyOverheadConfig,
  mergeCategoryCostTemplates,
  mergeFactoryOverheadConfig,
} from './costingEngine';

export interface FactorySettings {
  factoryName: string;
  factorySubtitle: string;
  defaultBranch: string;
  branchesList: string[];
  orderNumberPrefix: string;
  receiptNumberPrefix: string;
  enableUrgentAlerts: boolean;
  defaultTaxRate: number;
  modelCatalog?: FurnitureCatalogConfig;
  costTemplates?: Record<CatalogCategoryId, CategoryCostTemplate>;
  monthlyOverhead?: FactoryMonthlyOverheadConfig;
}

export const DEFAULT_FACTORY_SETTINGS: FactorySettings = {
  factoryName: 'النجار فيرنتشر',
  factorySubtitle: 'El-Naggar Furniture Factory & Design',
  defaultBranch: '84 جوزيف تيتو - النزهة الجديدة',
  branchesList: [
    '84 جوزيف تيتو - النزهة الجديدة',
    '29 مكرم عبيد - مدينة نصر',
    '51 نبيل الوقاد - أرض الجولف',
    'طريق بورسعيد - دمياط',
    'تسليم مباشر بموقع العميل',
  ],
  orderNumberPrefix: 'JO-2026-',
  receiptNumberPrefix: 'DR-2026-',
  enableUrgentAlerts: true,
  defaultTaxRate: 0,
  modelCatalog: DEFAULT_FURNITURE_CATALOG,
  costTemplates: DEFAULT_CATEGORY_COST_TEMPLATES,
  monthlyOverhead: DEFAULT_FACTORY_OVERHEAD_CONFIG,
};

export function mergeFactorySettings(
  saved?: Partial<FactorySettings> | null
): FactorySettings {
  if (!saved) {
    return {
      ...DEFAULT_FACTORY_SETTINGS,
      modelCatalog: mergeCatalogConfig(),
      costTemplates: mergeCategoryCostTemplates(),
      monthlyOverhead: mergeFactoryOverheadConfig(),
    };
  }
  return {
    ...DEFAULT_FACTORY_SETTINGS,
    ...saved,
    modelCatalog: mergeCatalogConfig(saved.modelCatalog),
    costTemplates: mergeCategoryCostTemplates(saved.costTemplates),
    monthlyOverhead: mergeFactoryOverheadConfig(saved.monthlyOverhead),
  };
}

export function getStoredFactorySettings(): FactorySettings {
  if (typeof window === 'undefined') {
    return {
      ...DEFAULT_FACTORY_SETTINGS,
      modelCatalog: mergeCatalogConfig(),
      costTemplates: mergeCategoryCostTemplates(),
      monthlyOverhead: mergeFactoryOverheadConfig(),
    };
  }
  try {
    const raw = localStorage.getItem('elnaggar_factory_settings');
    if (!raw) {
      return {
        ...DEFAULT_FACTORY_SETTINGS,
        modelCatalog: mergeCatalogConfig(),
        costTemplates: mergeCategoryCostTemplates(),
        monthlyOverhead: mergeFactoryOverheadConfig(),
      };
    }
    return mergeFactorySettings(JSON.parse(raw));
  } catch {
    return {
      ...DEFAULT_FACTORY_SETTINGS,
      modelCatalog: mergeCatalogConfig(),
      costTemplates: mergeCategoryCostTemplates(),
      monthlyOverhead: mergeFactoryOverheadConfig(),
    };
  }
}

export function saveStoredFactorySettings(settings: FactorySettings): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem('elnaggar_factory_settings', JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}
