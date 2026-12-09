import React, { useMemo, useState } from 'react';
import { JobOrderPopulated } from '../types';
import { printElementById } from '../utils/printHelper';
import {
  FURNITURE_CATEGORIES,
  FurnitureCategory,
  getCategoryBadge,
  getCategoryCounts,
  inferOrderTaxonomy,
} from '../utils/furnitureClassifier';
import {
  Printer,
  Award,
  Sparkles,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

interface TopSellingModelsReportProps {
  orders: JobOrderPopulated[];
}

interface ModelStats {
  modelName: string;
  category: FurnitureCategory;
  categoryLabel: string;
  totalCount: number;
  standardCount: number;
  customCount: number;
  totalRevenue: number;
  inProgressCount: number;
  completedCount: number;
  deliveredCount: number;
  averagePrice: number;
  percentage: number;
}

export const TopSellingModelsReport: React.FC<TopSellingModelsReportProps> = ({ orders }) => {
  const { hasPerm } = useAuth();
  const [selectedCategory, setSelectedCategory] = useState<FurnitureCategory>('all');

  const categoryCounts = useMemo(() => getCategoryCounts(orders), [orders]);

  const filteredOrders = useMemo(() => {
    if (selectedCategory === 'all') return orders;
    return orders.filter((ord) => inferOrderTaxonomy(ord).category === selectedCategory);
  }, [orders, selectedCategory]);

  const modelStatsData = useMemo(() => {
    const statsMap: Record<
      string,
      {
        modelName: string;
        category: FurnitureCategory;
        categoryLabel: string;
        count: number;
        standardCount: number;
        customCount: number;
        revenue: number;
        inProgress: number;
        completed: number;
        delivered: number;
      }
    > = {};

    filteredOrders.forEach((ord) => {
      const taxonomy = inferOrderTaxonomy(ord);
      const badge = getCategoryBadge(taxonomy.category);
      const categoryLabel = badge?.shortName || 'أخرى';
      const key = `${taxonomy.category}::${taxonomy.canonicalModel}`;

      if (!statsMap[key]) {
        statsMap[key] = {
          modelName: taxonomy.canonicalModel,
          category: taxonomy.category,
          categoryLabel,
          count: 0,
          standardCount: 0,
          customCount: 0,
          revenue: 0,
          inProgress: 0,
          completed: 0,
          delivered: 0,
        };
      }

      statsMap[key].count += 1;
      if (taxonomy.buildType === 'ستاندر') {
        statsMap[key].standardCount += 1;
      } else {
        statsMap[key].customCount += 1;
      }
      statsMap[key].revenue += ord.total_price || 0;

      if (ord.status === 'قيد التشغيل' || ord.status === 'Draft') {
        statsMap[key].inProgress += 1;
      } else if (ord.status === 'تم التنفيذ') {
        statsMap[key].completed += 1;
      } else if (ord.status === 'تسليم') {
        statsMap[key].delivered += 1;
      }
    });

    const totalOrdersCount = filteredOrders.length || 1;

    const list: ModelStats[] = Object.values(statsMap).map((data) => ({
      modelName: data.modelName,
      category: data.category,
      categoryLabel: data.categoryLabel,
      totalCount: data.count,
      standardCount: data.standardCount,
      customCount: data.customCount,
      totalRevenue: data.revenue,
      inProgressCount: data.inProgress,
      completedCount: data.completed,
      deliveredCount: data.delivered,
      averagePrice: Math.round(data.revenue / (data.count || 1)),
      percentage: Number(((data.count / totalOrdersCount) * 100).toFixed(1)),
    }));

    list.sort((a, b) => b.totalCount - a.totalCount || b.totalRevenue - a.totalRevenue);

    return list;
  }, [filteredOrders]);

  const summary = useMemo(() => {
    let totalCount = 0;
    let totalRevenue = 0;
    modelStatsData.forEach((m) => {
      totalCount += m.totalCount;
      totalRevenue += m.totalRevenue;
    });
    return { totalCount, totalRevenue };
  }, [modelStatsData]);

  const activeCategoryLabel =
    selectedCategory === 'all'
      ? 'جميع التصنيفات'
      : FURNITURE_CATEGORIES.find((c) => c.id === selectedCategory)?.name || 'التصنيف المحدد';

  return (
    <div className="space-y-6">
      {/* HEADER & CONTROLS */}
      <div className="no-print bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-amber-500/10 dark:bg-amber-500/20 text-amber-700 dark:text-amber-400 flex items-center justify-center shrink-0 border border-amber-500/30">
              <Award className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-xl font-black text-slate-900 dark:text-slate-100 font-serif">
                تقرير أكثر الموديلات والغرف مبيعاً وطلباً
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                تحليل دقيق لكل موديل وتوحيد المسميات المتشابهة مع تفصيل التصنيف ونسبة التنفيذ المخصوص مقابل الستاندر.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => printElementById('printable-top-models-report', 'portrait')}
              className="flex items-center gap-2 px-5 py-2.5 bg-amber-500 hover:bg-amber-600 text-amber-950 font-black rounded-xl transition-all shadow-md cursor-pointer text-xs whitespace-nowrap shrink-0"
              title="طباعة التقرير التحليلي الرسمي"
            >
              <Printer className="w-4 h-4" />
              <span>طباعة تقرير الموديلات (A4)</span>
            </button>
          </div>
        </div>

        {/* Category Filter Tabs */}
        <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setSelectedCategory('all')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 border ${
              selectedCategory === 'all'
                ? 'bg-[#16253B] text-white border-[#16253B]'
                : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
            }`}
          >
            الكل ({orders.length})
          </button>
          {FURNITURE_CATEGORIES.map((cat) => {
            const count = categoryCounts[cat.id] || 0;
            const isActive = selectedCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(isActive ? 'all' : cat.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 border ${
                  isActive
                    ? 'bg-[#233B5D] text-white border-[#233B5D]'
                    : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                }`}
              >
                {cat.shortName} <span className="font-mono tabular-nums opacity-80">({count})</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* KPI SUMMARY CARDS */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex items-center justify-between gap-4">
          <div>
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400 block">
              إجمالي الموديلات المميزة
            </span>
            <span className="text-2xl font-black text-slate-900 dark:text-slate-100 font-mono tabular-nums">
              {modelStatsData.length}
            </span>
            <span className="text-xs font-bold text-slate-500 mr-1.5">موديل</span>
          </div>
          <span className="text-xs font-bold text-slate-500 dark:text-slate-400 truncate max-w-[140px]">
            {activeCategoryLabel}
          </span>
        </div>

        <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex items-center justify-between gap-4">
          <div>
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400 block">
              إجمالي أوامر الشغل بالنطاق
            </span>
            <span className="text-2xl font-black text-slate-900 dark:text-slate-100 font-mono tabular-nums">
              {summary.totalCount}
            </span>
            <span className="text-xs font-bold text-slate-500 mr-1.5">أمر</span>
          </div>
          <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400 font-mono tabular-nums">
            الأول: {modelStatsData[0]?.modelName || '—'}
          </span>
        </div>

        {hasPerm('finance:read') ? (
          <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex items-center justify-between gap-4">
            <div>
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400 block">
                إجمالي عوائد الموديلات
              </span>
              <span className="text-2xl font-black text-slate-900 dark:text-slate-100 font-mono tabular-nums">
                {summary.totalRevenue.toLocaleString('ar-EG')}
              </span>
              <span className="text-xs font-bold text-slate-500 mr-1.5">ج.م</span>
            </div>
          </div>
        ) : (
          <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 shadow-sm flex items-center gap-3 opacity-70">
            <ShieldCheck className="w-5 h-5 text-slate-400 shrink-0" />
            <div>
              <span className="text-xs font-bold text-slate-400 block">عوائد الموديلات</span>
              <span className="text-sm font-bold text-slate-400">مخصصة للإدارة والحسابات</span>
            </div>
          </div>
        )}
      </div>

      {/* PRINTABLE OFFICIAL REPORT SHEET */}
      <div
        id="printable-top-models-report"
        className="bg-white p-6 sm:p-8 border-2 border-slate-900 shadow-2xl text-slate-900 font-serif max-w-[210mm] mx-auto space-y-6"
        style={{ direction: 'rtl', backgroundColor: '#ffffff', color: '#000000' }}
      >
        {/* Header */}
        <div className="border-b-2 border-slate-900 pb-4 flex items-center justify-between gap-4">
          <div>
            <h3 className="text-xl sm:text-2xl font-black text-amber-950 tracking-wide">
              النجار فيرنتشر للأثاث
            </h3>
            <p className="text-xs font-bold text-slate-600 mt-0.5">
              تحليل الموديلات الأكثر مبيعاً · {activeCategoryLabel}
            </p>
          </div>

          <div className="text-left">
            <h4 className="text-lg sm:text-xl font-black text-slate-900">
              تقرير الموديلات والغرف الأكثر طلباً
            </h4>
            <p className="text-xs font-bold text-slate-700 font-mono mt-0.5 tabular-nums">
              تاريخ الإصدار: {new Date().toLocaleDateString('ar-EG')}
            </p>
          </div>
        </div>

        {/* Table */}
        <div className="space-y-4">
          <div className="overflow-x-auto rounded-lg border border-slate-900">
            <table className="w-full border-collapse border border-slate-900 text-xs min-w-[720px]">
              <thead>
                <tr className="bg-amber-300 text-black font-black">
                  <th className="border border-slate-900 p-2 text-center w-12">المركز</th>
                  <th className="border border-slate-900 p-2 text-right">اسم الموديل المعتمد</th>
                  <th className="border border-slate-900 p-2 text-right">التصنيف</th>
                  <th className="border border-slate-900 p-2 text-center">العدد</th>
                  <th className="border border-slate-900 p-2 text-center">ستاندر / مخصوص</th>
                  <th className="border border-slate-900 p-2 text-center">النسبة</th>
                  {hasPerm('finance:read') && (
                    <th className="border border-slate-900 p-2 text-right">إجمالي المبيعات</th>
                  )}
                  <th className="border border-slate-900 p-2 text-center">تشغيل / منجز</th>
                </tr>
              </thead>
              <tbody>
                {modelStatsData.length === 0 ? (
                  <tr>
                    <td
                      colSpan={hasPerm('finance:read') ? 8 : 7}
                      className="border border-slate-900 p-6 text-center text-slate-500 font-bold"
                    >
                      لا توجد أوامر شغل مسجلة ضمن هذا التصنيف حالياً.
                    </td>
                  </tr>
                ) : (
                  modelStatsData.map((item, idx) => (
                    <tr
                      key={`${item.category}-${item.modelName}`}
                      className="hover:bg-slate-50 font-bold transition-colors"
                    >
                      <td className="border border-slate-900 p-2 text-center font-mono bg-slate-100 tabular-nums">
                        #{idx + 1}
                      </td>
                      <td className="border border-slate-900 p-2 text-right text-slate-900 font-black">
                        {item.modelName}
                      </td>
                      <td className="border border-slate-900 p-2 text-right text-slate-600">
                        {item.categoryLabel}
                      </td>
                      <td className="border border-slate-900 p-2 text-center font-mono tabular-nums">
                        {item.totalCount}
                      </td>
                      <td className="border border-slate-900 p-2 text-center font-mono text-[11px] tabular-nums whitespace-nowrap">
                        <span className="text-slate-700">{item.standardCount} ستاندر</span>
                        <span className="mx-1 text-slate-400">/</span>
                        <span className="text-amber-800">{item.customCount} مخصوص</span>
                      </td>
                      <td className="border border-slate-900 p-2 text-center font-mono text-emerald-800 tabular-nums">
                        {item.percentage}%
                      </td>
                      {hasPerm('finance:read') && (
                        <td className="border border-slate-900 p-2 text-right font-mono tabular-nums">
                          {item.totalRevenue.toLocaleString('ar-EG')} ج.م
                        </td>
                      )}
                      <td className="border border-slate-900 p-2 text-center font-mono text-[11px] tabular-nums">
                        <span className="text-amber-700">{item.inProgressCount} تشغيل</span>
                        <span className="mx-1 text-slate-400">/</span>
                        <span className="text-emerald-700">
                          {item.completedCount + item.deliveredCount} منجز
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              <tfoot className="bg-slate-900 text-white font-black">
                <tr>
                  <td colSpan={3} className="border border-slate-900 p-3 text-left">
                    الإجمالي العام للموديلات:
                  </td>
                  <td className="border border-slate-900 p-3 text-center font-mono tabular-nums">
                    {summary.totalCount}
                  </td>
                  <td className="border border-slate-900 p-3 text-center font-mono text-[11px] tabular-nums">
                    —
                  </td>
                  <td className="border border-slate-900 p-3 text-center font-mono tabular-nums">
                    100%
                  </td>
                  {hasPerm('finance:read') && (
                    <td
                      colSpan={2}
                      className="border border-slate-900 p-3 text-right font-mono text-amber-300 tabular-nums"
                    >
                      {summary.totalRevenue.toLocaleString('ar-EG')} ج.م
                    </td>
                  )}
                  {!hasPerm('finance:read') && (
                    <td className="border border-slate-900 p-3 text-center opacity-40">***</td>
                  )}
                </tr>
              </tfoot>
            </table>
          </div>
        </div>

        {/* Recommendations / Insights for Management */}
        <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl space-y-2 text-xs font-semibold text-amber-950">
          <div className="flex items-center gap-2 font-black text-amber-900">
            <Sparkles className="w-4 h-4 text-amber-700" />
            <span>رؤية وتوصيات الإدارة التنفيذية بناءً على الأرقام:</span>
          </div>
          <p className="leading-relaxed">
            - الموديل الأكثر طلباً في نطاق ({activeCategoryLabel}) هو{' '}
            <strong className="text-amber-900">{modelStatsData[0]?.modelName || '—'}</strong> بعدد{' '}
            <strong className="font-mono tabular-nums">{modelStatsData[0]?.totalCount || 0}</strong>{' '}
            أمر شغل بنسبة إقبال{' '}
            <strong className="text-emerald-800 font-mono tabular-nums">
              {modelStatsData[0]?.percentage || 0}%
            </strong>
            . يُوصى بتجهيز شاسيهات وأخشاب وخامات الدهان الخاصة بهذا الطراز مسبقاً لتسريع خط الإنتاج.
          </p>
        </div>

        {/* Footer Signatures */}
        <div className="pt-8 border-t-2 border-slate-900 mt-6 grid grid-cols-3 gap-4 text-xs font-bold">
          <div className="space-y-4">
            <p className="text-slate-800">إعداد / مدير الإنتاج:</p>
            <p className="font-mono text-slate-500">............................................</p>
          </div>
          <div className="space-y-4 text-center">
            <p className="text-slate-800">اعتماد صاحب المصنع:</p>
            <p className="font-mono text-slate-500">............................................</p>
          </div>
          <div className="space-y-4 text-left pl-2">
            <p className="text-slate-800">تاريخ الاعتماد:</p>
            <p className="font-mono text-slate-500 tabular-nums">
              {new Date().toLocaleDateString('ar-EG')}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
