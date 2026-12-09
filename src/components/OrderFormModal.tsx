import React, { useState, useEffect, useMemo } from 'react';
import { CreateJobOrderPayload, OrderStatus, ProductionStage, AttachmentType, JobOrderPopulated } from '../types';
import { X, Save, Hammer, Ruler, Paintbrush, Scissors, Plus, Trash2, Upload, Edit3, Sparkles, Layers, RotateCcw } from 'lucide-react';
import { compressImage } from '../utils/imageCompressor';
import { useAuth } from '../contexts/AuthContext';
import { useFeedback } from '../contexts/FeedbackContext';
import { validateSalesCreatePayload, validateSalesUpdatePayload } from '../lib/permissions';
import { generateNextOrderNumber } from '../lib/orderNumberService';
import {
  buildRoomModelCode,
  CatalogCategoryId,
  FurnitureCatalogConfig,
  mergeCatalogConfig,
  ORDER_BUILD_TYPES,
  OrderBuildType,
} from '../utils/furnitureCatalog';
import {
  FURNITURE_CATEGORIES,
  inferOrderTaxonomy,
} from '../utils/furnitureClassifier';

interface OrderFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (payload: CreateJobOrderPayload, orderId?: string) => void;
  orderToEdit?: JobOrderPopulated | null;
  modelCatalog?: FurnitureCatalogConfig | null;
}

export const OrderFormModal: React.FC<OrderFormModalProps> = ({
  isOpen,
  onClose,
  onSubmit,
  orderToEdit,
  modelCatalog,
}) => {
  const isEditMode = Boolean(orderToEdit);
  const { userProfile, hasPerm } = useAuth();
  const { showToast } = useFeedback();
  const isSales = userProfile?.role === 'sales';
  const isDraftForbiddenEdit = isEditMode && isSales && orderToEdit?.status !== 'Draft';

  const resolvedCatalog = useMemo(() => mergeCatalogConfig(modelCatalog), [modelCatalog]);

  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');

  const [orderNumber, setOrderNumber] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<CatalogCategoryId>('master_bedroom');
  const [subCategory, setSubCategory] = useState<string>(
    resolvedCatalog.categories.master_bedroom.subCategories[0]?.name || ''
  );
  const [selectedCatalogModel, setSelectedCatalogModel] = useState<string>(
    resolvedCatalog.categories.master_bedroom.models[0] || 'روما'
  );
  const [customModelName, setCustomModelName] = useState<string>('');
  const [buildType, setBuildType] = useState<OrderBuildType>('ستاندر');
  const [isManualCodeOverride, setIsManualCodeOverride] = useState<boolean>(false);
  const [isManualWorkshopSpecs, setIsManualWorkshopSpecs] = useState<boolean>(false);

  const [roomModelCode, setRoomModelCode] = useState('نوم روما ستاندر');
  const [contractDate, setContractDate] = useState(new Date().toISOString().split('T')[0]);
  const [deliveryDate, setDeliveryDate] = useState(
    new Date(Date.now() + 25 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]
  );
  const [generalSpecs, setGeneralSpecs] = useState('');
  const [status, setStatus] = useState<OrderStatus>('Draft');
  const [currentStage, setCurrentStage] = useState<ProductionStage>('لم يبدأ');
  const [totalPrice, setTotalPrice] = useState<number>(0);
  const [depositPaid, setDepositPaid] = useState<number>(0);

  const [dimensionsCm, setDimensionsCm] = useState('الدولاب: 260×220×65 سم | السرير: مرتبة 180×200 سم');
  const [woodType, setWoodType] = useState('خشب زان أحمر روماني + كاونتر كونتر بلي وود');
  const [paintDetails, setPaintDetails] = useState('دهان بولي يوريثان مط عالي الثبات على قشرة أرو');
  const [fabricSource, setFabricSource] = useState('وكالة النحاس للأقمشة - قطيفة فاخرة');
  const [colorCode, setColorCode] = useState('VELVET-NVY-904');
  const [batchNumber, setBatchNumber] = useState('');
  const [installationNotes, setInstallationNotes] = useState('تركيب دور 2، التأكد من استواء الأرضيات');

  const [attachmentsList, setAttachmentsList] = useState<
    Array<{ file_type: AttachmentType; file_url: string; title: string }>
  >([]);

  const currentCategoryConfig = resolvedCatalog.categories[selectedCategory];
  const effectiveModelName =
    selectedCatalogModel === '__custom__' ? customModelName.trim() : selectedCatalogModel;

  useEffect(() => {
    if (orderToEdit) {
      const inferred = inferOrderTaxonomy(orderToEdit);
      const editCategory: CatalogCategoryId =
        inferred.category !== 'all' && inferred.category !== 'other'
          ? inferred.category
          : 'master_bedroom';
      const catCfg = resolvedCatalog.categories[editCategory];
      const existingModelRaw =
        orderToEdit.model_name?.trim() ||
        inferred.canonicalModel
          .replace(/^(نوم|شبابي|سفرة|انتريه|ركنة)\s+/g, '')
          .trim();
      const matchedInCatalog = catCfg.models.find((m) => m === existingModelRaw);

      setSelectedCategory(editCategory);
      setSubCategory(orderToEdit.sub_category || catCfg.subCategories[0]?.name || '');
      if (matchedInCatalog) {
        setSelectedCatalogModel(matchedInCatalog);
        setCustomModelName('');
      } else {
        setSelectedCatalogModel('__custom__');
        setCustomModelName(existingModelRaw || orderToEdit.room_model_code);
      }
      setBuildType(orderToEdit.build_type || inferred.buildType);
      setIsManualCodeOverride(true);
      setIsManualWorkshopSpecs(true);

      setCustomerName(orderToEdit.customer?.name || '');
      setCustomerPhone(orderToEdit.customer?.phone || '');
      setCustomerAddress(orderToEdit.customer?.address || '');

      setOrderNumber(orderToEdit.order_number);
      setRoomModelCode(orderToEdit.room_model_code);
      setContractDate(orderToEdit.contract_date);
      setDeliveryDate(orderToEdit.delivery_date);
      setGeneralSpecs(orderToEdit.general_specs);
      setStatus(orderToEdit.status);
      setCurrentStage(orderToEdit.current_stage || 'لم يبدأ');
      setTotalPrice(orderToEdit.total_price);
      setDepositPaid(orderToEdit.deposit_paid);

      setDimensionsCm(orderToEdit.job_details?.dimensions_cm || '');
      setWoodType(orderToEdit.job_details?.wood_type || 'خشب زان أحمر روماني + أبلكاش سه');
      setPaintDetails(orderToEdit.job_details?.paint_details || '');
      setFabricSource(orderToEdit.job_details?.fabric_source || '');
      setColorCode(orderToEdit.job_details?.color_code || '');
      setBatchNumber(orderToEdit.job_details?.batch_number || '');
      setInstallationNotes(orderToEdit.job_details?.installation_notes || '');

      if (orderToEdit.attachments && orderToEdit.attachments.length > 0) {
        setAttachmentsList(
          orderToEdit.attachments.map((a) => ({
            file_type: a.file_type,
            file_url: a.file_url,
            title: a.title,
          }))
        );
      } else {
        setAttachmentsList([]);
      }
    } else {
      // New Order defaults: force Draft status
      const defaultCatCfg = resolvedCatalog.categories.master_bedroom;
      const defaultModel = defaultCatCfg.models[0] || 'روما';
      const defaultSub = defaultCatCfg.subCategories[0]?.name || '';
      setSelectedCategory('master_bedroom');
      setSubCategory(defaultSub);
      setSelectedCatalogModel(defaultModel);
      setCustomModelName('');
      setBuildType('ستاندر');
      setIsManualCodeOverride(false);
      setIsManualWorkshopSpecs(false);

      setStatus('Draft');
      setCustomerName('');
      setCustomerPhone('');
      setCustomerAddress('');
      generateNextOrderNumber().then((num) => setOrderNumber(num));
      setRoomModelCode(
        buildRoomModelCode({
          category: 'master_bedroom',
          modelName: defaultModel,
          buildType: 'ستاندر',
          subCategory: defaultSub,
        })
      );
      setContractDate(new Date().toISOString().split('T')[0]);
      setDeliveryDate(
        new Date(Date.now() + 25 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]
      );
      setGeneralSpecs('');
      setCurrentStage('لم يبدأ');
      setTotalPrice(isSales ? 0 : 150000);
      setDepositPaid(isSales ? 0 : 80000);
      setDimensionsCm(defaultCatCfg.defaultDimensions);
      setWoodType(defaultCatCfg.defaultWoodType);
      setPaintDetails('دهان بولي يوريثان مط عالي الثبات على قشرة أرو');
      setFabricSource('وكالة النحاس للأقمشة - قطيفة فاخرة');
      setColorCode('VELVET-NVY-904');
      setBatchNumber(`BATCH-2026-${Math.floor(100 + Math.random() * 900)}`);
      setInstallationNotes('تركيب دور 2، التأكد من استواء الأرضيات');
      setAttachmentsList([]);
    }
  }, [orderToEdit, isOpen, isSales, resolvedCatalog]);

  const syncGeneratedCode = (params: {
    category: CatalogCategoryId;
    model: string;
    build: OrderBuildType;
    sub: string;
    force?: boolean;
  }) => {
    if (isManualCodeOverride && !params.force) return;
    setRoomModelCode(
      buildRoomModelCode({
        category: params.category,
        modelName: params.model,
        buildType: params.build,
        subCategory: params.sub,
      })
    );
  };

  const handleCategoryChange = (nextCat: CatalogCategoryId) => {
    setSelectedCategory(nextCat);
    const cfg = resolvedCatalog.categories[nextCat];
    const nextSub = cfg.subCategories[0]?.name || '';
    const nextModel = cfg.models[0] || '';
    setSubCategory(nextSub);
    setSelectedCatalogModel(nextModel || '__custom__');
    setCustomModelName('');
    setIsManualCodeOverride(false);
    syncGeneratedCode({
      category: nextCat,
      model: nextModel,
      build: buildType,
      sub: nextSub,
      force: true,
    });
    if (!isEditMode && !isManualWorkshopSpecs) {
      setDimensionsCm(cfg.subCategories[0]?.defaultDimensions || cfg.defaultDimensions);
      setWoodType(cfg.defaultWoodType);
    }
  };

  const handleSubCategoryChange = (nextSubName: string) => {
    setSubCategory(nextSubName);
    const subObj = currentCategoryConfig.subCategories.find((s) => s.name === nextSubName);
    if (!isEditMode && !isManualWorkshopSpecs && subObj?.defaultDimensions) {
      setDimensionsCm(subObj.defaultDimensions);
    }
    syncGeneratedCode({
      category: selectedCategory,
      model: effectiveModelName,
      build: buildType,
      sub: nextSubName,
    });
  };

  const handleCatalogModelChange = (nextVal: string) => {
    setSelectedCatalogModel(nextVal);
    if (nextVal !== '__custom__') {
      setCustomModelName('');
      syncGeneratedCode({
        category: selectedCategory,
        model: nextVal,
        build: buildType,
        sub: subCategory,
      });
    } else if (!isManualCodeOverride) {
      syncGeneratedCode({
        category: selectedCategory,
        model: customModelName,
        build: buildType,
        sub: subCategory,
      });
    }
  };

  const handleBuildTypeChange = (nextBuild: OrderBuildType) => {
    setBuildType(nextBuild);
    syncGeneratedCode({
      category: selectedCategory,
      model: effectiveModelName,
      build: nextBuild,
      sub: subCategory,
    });
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>, fileType: AttachmentType) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    for (const file of Array.from(files)) {
      try {
        const compressedUrl = await compressImage(file, 1000, 1000, 0.75);
        setAttachmentsList((prev) => [
          ...prev,
          {
            file_type: fileType,
            file_url: compressedUrl,
            title: file.name.replace(/\.[^/.]+$/, ''),
          },
        ]);
      } catch (err) {
        console.error('Error uploading file attachment:', err);
      }
    }
  };

  const handleAddAttachment = () => {
    setAttachmentsList([
      ...attachmentsList,
      { file_type: '3d_render', file_url: '', title: 'رندر 3D أو مرفق جديد' },
    ]);
  };

  const handleRemoveAttachment = (idx: number) => {
    setAttachmentsList(attachmentsList.filter((_, i) => i !== idx));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (isDraftForbiddenEdit) {
      showToast('المبيعات يمكنها تعديل أوامر الشغل في حالة مسودة (Draft) فقط.', 'error');
      return;
    }

    if (!customerName || !orderNumber || !generalSpecs) {
      showToast('الرجاء إدخال اسم العميل، رقم الأمر والمواصفات العامة', 'error');
      return;
    }

    const resolvedModelName = effectiveModelName || undefined;

    if (isSales && !isEditMode) {
      const salesCheck = validateSalesCreatePayload({
        order_number: orderNumber,
        customer_id: orderToEdit?.customer_id || 'new_cust',
        room_model_code: roomModelCode,
        category: selectedCategory,
        sub_category: subCategory || undefined,
        model_name: resolvedModelName,
        build_type: buildType,
        contract_date: contractDate,
        delivery_date: deliveryDate,
        general_specs: generalSpecs,
      });
      if (!salesCheck.valid) {
        showToast('مخالفة لصلاحيات المبيعات: ' + salesCheck.error, 'error');
        return;
      }
    }

    if (isSales && isEditMode && orderToEdit) {
      const salesUpdateCheck = validateSalesUpdatePayload(orderToEdit, {
        room_model_code: roomModelCode,
        category: selectedCategory,
        sub_category: subCategory || undefined,
        model_name: resolvedModelName,
        build_type: buildType,
        general_specs: generalSpecs,
        delivery_date: deliveryDate,
      });
      if (!salesUpdateCheck.valid) {
        showToast('مخالفة لصلاحيات المبيعات: ' + salesUpdateCheck.error, 'error');
        return;
      }
    }

    const payload: CreateJobOrderPayload = {
      customer: {
        name: customerName,
        phone: customerPhone,
        address: customerAddress,
      },
      job_order: {
        order_number: orderNumber,
        room_model_code: roomModelCode,
        category: selectedCategory,
        sub_category: subCategory || undefined,
        model_name: resolvedModelName,
        build_type: buildType,
        contract_date: contractDate,
        delivery_date: deliveryDate,
        general_specs: generalSpecs,
        status: isSales ? 'Draft' : status,
        current_stage: isSales ? (orderToEdit?.current_stage || 'لم يبدأ') : currentStage,
        total_price: isSales ? (orderToEdit?.total_price || 0) : Number(totalPrice),
        deposit_paid: isSales ? (orderToEdit?.deposit_paid || 0) : Number(depositPaid),
      },
      job_details: {
        dimensions_cm: dimensionsCm,
        wood_type: woodType,
        paint_details: paintDetails,
        fabric_source: fabricSource,
        color_code: colorCode,
        batch_number: batchNumber,
        installation_notes: installationNotes,
      },
      attachments: attachmentsList.filter((a) => a.file_url.trim() !== ''),
    };

    onSubmit(payload, orderToEdit?.id);
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 overflow-hidden bg-slate-950/80 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="relative bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-2xl max-w-4xl w-full h-[96vh] sm:h-auto sm:max-h-[92vh] flex flex-col shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden transition-all duration-300">
        
        {/* Header - Executive Navy */}
        <div className="sticky top-0 z-20 bg-gradient-to-br from-[#16253B] via-[#233B5D] to-[#1E3352] text-white px-5 py-4 sm:px-8 sm:py-6 flex items-center justify-between border-b border-[#4B83B8]/30 shrink-0">
          <div className="flex items-center gap-4">
            <div className="p-3 rounded-2xl bg-[#4B83B8]/20 text-amber-300 border border-[#4B83B8]/40 shadow-inner">
              {isEditMode ? <Edit3 className="w-6 h-6 sm:w-7 sm:h-7" /> : <Hammer className="w-6 h-6 sm:w-7 sm:h-7" />}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 mb-0.5">
                <h2 className="text-lg sm:text-2xl font-black font-serif text-white leading-none">
                  {isEditMode ? 'تعديل أمر الشغل' : 'إنشاء أمر شغل جديد'}
                </h2>
                {isEditMode ? (
                  <span className="text-[10px] bg-[#C6A355] text-slate-950 font-black px-2 py-0.5 rounded-md font-mono shadow-sm shrink-0">
                    {orderToEdit?.order_number}
                  </span>
                ) : (
                  <span className="text-[10px] bg-emerald-500 text-white font-black px-2 py-0.5 rounded-md shadow-sm shrink-0">
                    أمر جديد
                  </span>
                )}
              </div>
              <p className="text-[10px] sm:text-xs text-blue-200/80 font-bold max-w-xs truncate">
                {isEditMode
                  ? 'تعديل المواصفات الفنية والمقاسات للهيكل والدهان'
                  : 'إدخال بيانات العميل والموديل برقم الـ Batch'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="p-2.5 rounded-xl bg-white/10 hover:bg-rose-600/30 text-blue-100 hover:text-white transition-all cursor-pointer group active:scale-90"
          >
            <X className="w-6 h-6 group-hover:rotate-90 transition-transform" />
          </button>
        </div>

        {/* Form Body - Scrollable */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto scrollbar-thin">
          <div className="p-5 sm:p-8 space-y-10 pb-24 sm:pb-8">
            
            {/* SECTION 1: CUSTOMER INFO */}
            <div className="space-y-5">
              <div className="flex items-center gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
                <div className="w-8 h-8 rounded-lg bg-amber-500/10 text-amber-600 flex items-center justify-center font-black text-sm">1</div>
                <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-slate-100 font-serif uppercase tracking-tight">
                  بيانات العميل وجهة الاتصال
                </h3>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div className="space-y-1.5">
                  <label className="text-[11px] font-black text-slate-500 dark:text-slate-400 uppercase px-1">اسم العميل الثلاثي *</label>
                  <input
                    type="text"
                    required
                    placeholder="مثال: د. حسام فاروق"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    className="w-full px-4 py-3 text-xs sm:text-sm font-bold rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-amber-500 focus:border-amber-500 outline-none transition-all shadow-inner"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-black text-slate-500 dark:text-slate-400 uppercase px-1">رقم الهاتف *</label>
                  <input
                    type="tel"
                    required
                    placeholder="01000000000"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    className="w-full px-4 py-3 text-xs sm:text-sm font-black rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 text-slate-900 dark:text-slate-100 font-mono focus:ring-2 focus:ring-amber-500 focus:border-amber-500 outline-none transition-all shadow-inner tabular-nums"
                  />
                </div>

                <div className="md:col-span-2 space-y-1.5">
                  <label className="text-[11px] font-black text-slate-500 dark:text-slate-400 uppercase px-1">عنوان التسليم والتركيب التفصيلي</label>
                  <input
                    type="text"
                    placeholder="مثال: القاهرة - التجمع الخامس - فيلا 22"
                    value={customerAddress}
                    onChange={(e) => setCustomerAddress(e.target.value)}
                    className="w-full px-4 py-3 text-xs sm:text-sm font-bold rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-amber-500 focus:border-amber-500 outline-none transition-all shadow-inner"
                  />
                </div>
              </div>
            </div>

            {/* SECTION 2: JOB ORDER MAIN DETAILS */}
            <div className="space-y-5">
              <div className="flex items-center gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
                <div className="w-8 h-8 rounded-lg bg-purple-500/10 text-purple-600 flex items-center justify-center font-black text-sm">2</div>
                <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-slate-100 font-serif uppercase tracking-tight">
                  بيانات أمر الشغل والتعاقد الرئيسي
                </h3>
              </div>

              {/* Structured 3-Level Taxonomy & Model Catalog Picker */}
              <div className="p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/30 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-black text-slate-800 dark:text-slate-100">
                    <Layers className="w-4 h-4 text-[#C6A355]" />
                    <span>التصنيف والكتالوج القياسي للموديل</span>
                  </div>
                  <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-200/80 dark:bg-slate-900 border border-slate-300/70 dark:border-slate-700">
                    {ORDER_BUILD_TYPES.map((bt) => (
                      <button
                        key={bt}
                        type="button"
                        onClick={() => handleBuildTypeChange(bt)}
                        className={`px-3 py-1 rounded-lg text-[11px] font-black cursor-pointer whitespace-nowrap shrink-0 ${
                          buildType === bt
                            ? 'bg-[#16253B] text-white shadow-xs'
                            : 'bg-white/80 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-700'
                        }`}
                      >
                        {bt}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="space-y-1.5">
                    <label htmlFor="order-category-select" className="block text-[11px] font-black text-slate-500 dark:text-slate-400 px-1">
                      1. التصنيف الرئيسي *
                    </label>
                    <select
                      id="order-category-select"
                      value={selectedCategory}
                      onChange={(e) => handleCategoryChange(e.target.value as CatalogCategoryId)}
                      className="w-full px-3.5 py-2.5 text-xs font-bold rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 cursor-pointer focus:ring-2 focus:ring-amber-500 outline-none"
                    >
                      {FURNITURE_CATEGORIES.map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {cat.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="order-subcategory-select" className="block text-[11px] font-black text-slate-500 dark:text-slate-400 px-1">
                      2. النوع / التكوين الفرعي
                    </label>
                    <select
                      id="order-subcategory-select"
                      value={subCategory}
                      onChange={(e) => handleSubCategoryChange(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-xs font-bold rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 cursor-pointer focus:ring-2 focus:ring-amber-500 outline-none"
                    >
                      {currentCategoryConfig.subCategories.map((sub) => (
                        <option key={sub.id} value={sub.name}>
                          {sub.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="order-model-select" className="block text-[11px] font-black text-slate-500 dark:text-slate-400 px-1">
                      3. الموديل القياسي
                    </label>
                    <select
                      id="order-model-select"
                      value={selectedCatalogModel}
                      onChange={(e) => handleCatalogModelChange(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-xs font-bold rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 cursor-pointer focus:ring-2 focus:ring-amber-500 outline-none"
                    >
                      {currentCategoryConfig.models.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                      <option value="__custom__">موديل مخصص / كتابة يدوية...</option>
                    </select>
                  </div>
                </div>

                {selectedCatalogModel === '__custom__' && (
                  <div className="space-y-1.5">
                    <label htmlFor="order-custom-model-input" className="block text-[11px] font-black text-slate-500 dark:text-slate-400 px-1">
                      اسم الموديل المخصص
                    </label>
                    <input
                      id="order-custom-model-input"
                      type="text"
                      placeholder="اكتب اسم الموديل المخصص (مثال: تاج محل أو نموذج من صورة العميل)..."
                      value={customModelName}
                      onChange={(e) => {
                        const val = e.target.value;
                        setCustomModelName(val);
                        syncGeneratedCode({
                          category: selectedCategory,
                          model: val,
                          build: buildType,
                          sub: subCategory,
                        });
                      }}
                      className="w-full px-3.5 py-2.5 text-xs font-bold rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-amber-500 outline-none"
                    />
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-5">
                <div className="space-y-1.5">
                  <label className="text-[11px] font-black text-slate-500 dark:text-slate-400 uppercase px-1">رقم الأمر *</label>
                  <input
                    type="text"
                    required
                    value={orderNumber}
                    onChange={(e) => setOrderNumber(e.target.value)}
                    className="w-full px-4 py-3 text-xs sm:text-sm font-black rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 text-slate-900 dark:text-slate-100 font-mono focus:ring-2 focus:ring-amber-500 focus:border-amber-500 outline-none transition-all shadow-inner"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 px-1">
                    <label htmlFor="order-room-model-code" className="text-[11px] font-black text-slate-500 dark:text-slate-400 uppercase">
                      كود / مسمى الموديل *
                    </label>
                    {isManualCodeOverride && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsManualCodeOverride(false);
                          syncGeneratedCode({
                            category: selectedCategory,
                            model: effectiveModelName,
                            build: buildType,
                            sub: subCategory,
                            force: true,
                          });
                        }}
                        className="inline-flex items-center gap-1 text-[10px] font-bold text-[#233B5D] dark:text-[#8CB4D9] hover:underline cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>مزامنة من الكتالوج</span>
                      </button>
                    )}
                  </div>
                  <input
                    id="order-room-model-code"
                    type="text"
                    required
                    placeholder="نوم روما ستاندر"
                    value={roomModelCode}
                    onChange={(e) => {
                      setIsManualCodeOverride(true);
                      setRoomModelCode(e.target.value);
                    }}
                    className="w-full px-4 py-3 text-xs sm:text-sm font-black rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 text-slate-900 dark:text-slate-100 font-mono focus:ring-2 focus:ring-amber-500 focus:border-amber-500 outline-none transition-all shadow-inner"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-black text-slate-500 dark:text-slate-400 uppercase px-1">
                    حالة الطلب {isSales && <span className="text-amber-600 font-bold">(مسودة إجبارية للمبيعات)</span>}
                  </label>
                  <select
                    value={status}
                    disabled={isSales}
                    onChange={(e) => setStatus(e.target.value as OrderStatus)}
                    className="w-full px-4 py-3 text-xs sm:text-sm font-black rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 text-slate-900 dark:text-slate-100 cursor-pointer focus:ring-2 focus:ring-amber-500 outline-none appearance-none disabled:opacity-60 disabled:cursor-not-allowed"
                  >
                    <option value="Draft">مسودة (Draft)</option>
                    <option value="قيد التشغيل">قيد التشغيل</option>
                    <option value="تم التنفيذ">تم التنفيذ</option>
                    <option value="تسليم">تسليم</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-black text-slate-500 dark:text-slate-400 uppercase px-1">
                    مرحلة الورشة {isSales && <span className="text-amber-600 font-bold">(تحدد بالورشة)</span>}
                  </label>
                  <select
                    value={currentStage}
                    disabled={isSales}
                    onChange={(e) => setCurrentStage(e.target.value as ProductionStage)}
                    className="w-full px-4 py-3 text-xs sm:text-sm font-black rounded-xl border border-purple-200 dark:border-purple-900/50 bg-purple-50 dark:bg-purple-950/20 text-purple-950 dark:text-purple-200 cursor-pointer focus:ring-2 focus:ring-purple-500 outline-none appearance-none disabled:opacity-60 disabled:cursor-not-allowed"
                  >
                    <option value="لم يبدأ">لم يبدأ</option>
                    <option value="نجارة عفش">نجارة عفش</option>
                    <option value="نجارة انتريهات">نجارة انتريهات</option>
                    <option value="خدمة وتجهيز">خدمة وتجهيز</option>
                    <option value="كابينة أستر">كابينة أستر</option>
                    <option value="كابينة دوكو">كابينة دوكو</option>
                    <option value="تنجيد">تنجيد</option>
                    <option value="تشطيب وتغليف">تشطيب وتغليف</option>
                    <option value="جاهز للتسليم">جاهز للتسليم</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-black text-slate-500 dark:text-slate-400 uppercase px-1">تاريخ التعاقد</label>
                  <input
                    type="date"
                    disabled={isSales && isEditMode}
                    value={contractDate}
                    onChange={(e) => setContractDate(e.target.value)}
                    className="w-full px-4 py-3 text-xs sm:text-sm font-black rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 text-slate-900 dark:text-slate-100 font-mono focus:ring-2 focus:ring-amber-500 outline-none disabled:opacity-60 disabled:cursor-not-allowed"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-black text-slate-500 dark:text-slate-400 uppercase px-1">تاريخ التسليم</label>
                  <input
                    type="date"
                    value={deliveryDate}
                    onChange={(e) => setDeliveryDate(e.target.value)}
                    className="w-full px-4 py-3 text-xs sm:text-sm font-black rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 text-slate-900 dark:text-slate-100 font-mono focus:ring-2 focus:ring-amber-500 outline-none"
                  />
                </div>

                {hasPerm('finance:read') && (
                  <>
                    <div className="space-y-1.5">
                      <label className="text-[11px] font-black text-slate-500 dark:text-slate-400 uppercase px-1">
                        إجمالي المبلغ (ج.م) {isSales && <span className="text-amber-600 font-bold">(إدارة الحسابات)</span>}
                      </label>
                      <input
                        type="number"
                        disabled={!hasPerm('finance:update')}
                        value={totalPrice}
                        onChange={(e) => setTotalPrice(Number(e.target.value))}
                        className="w-full px-4 py-3 text-xs sm:text-sm font-black rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 text-slate-900 dark:text-slate-100 font-mono focus:ring-2 focus:ring-amber-500 outline-none tabular-nums disabled:opacity-60 disabled:cursor-not-allowed"
                      />
                    </div>
                    
                    <div className="space-y-1.5">
                      <label className="text-[11px] font-black text-slate-500 dark:text-slate-400 uppercase px-1">
                        العربون المدفوع (ج.م) {isSales && <span className="text-amber-600 font-bold">(إدارة الحسابات)</span>}
                      </label>
                      <input
                        type="number"
                        disabled={!hasPerm('finance:update')}
                        value={depositPaid}
                        onChange={(e) => setDepositPaid(Number(e.target.value))}
                        className="w-full px-4 py-3 text-xs sm:text-sm font-black rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 text-slate-900 dark:text-slate-100 font-mono focus:ring-2 focus:ring-amber-500 outline-none tabular-nums disabled:opacity-60 disabled:cursor-not-allowed"
                      />
                    </div>
                  </>
                )}
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-black text-slate-500 dark:text-slate-400 uppercase px-1">المواصفات العامة للطلب *</label>
                <textarea
                  required
                  rows={3}
                  placeholder="مثال: غرفة نوم رئيسية مودرن تحتوي على دولاب 6 ضلفة وسرير كابوتونيه..."
                  value={generalSpecs}
                  onChange={(e) => setGeneralSpecs(e.target.value)}
                  className="w-full px-4 py-3 text-xs sm:text-sm font-bold rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-amber-500 focus:border-amber-500 outline-none transition-all shadow-inner leading-relaxed"
                />
              </div>
            </div>

            {/* SECTION 3: WORKSHOP & TECHNICAL DETAILS */}
            <div className="space-y-5 bg-slate-50/50 dark:bg-slate-800/20 p-5 sm:p-6 rounded-3xl border border-slate-100 dark:border-slate-800/50">
              <div className="flex items-center gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
                <div className="w-8 h-8 rounded-lg bg-amber-600/10 text-amber-700 flex items-center justify-center font-black text-sm">3</div>
                <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-slate-100 font-serif uppercase tracking-tight">
                  تفاصيل الورش والتشغيل الفنية
                </h3>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-1.5">
                  <label className="text-[11px] font-black text-slate-500 dark:text-slate-400 mb-1 px-1 flex items-center gap-2">
                    <Ruler className="w-3.5 h-3.5 text-amber-600" />
                    <span>المقاسات والتصميم الهيكلي</span>
                  </label>
                  <input
                    type="text"
                    placeholder="مثال: 240 × 220 × 65 سم"
                    value={dimensionsCm}
                    onChange={(e) => {
                      setIsManualWorkshopSpecs(true);
                      setDimensionsCm(e.target.value);
                    }}
                    className="w-full px-4 py-3 text-xs sm:text-sm font-black rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono focus:ring-2 focus:ring-amber-500 outline-none shadow-sm"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-black text-slate-500 dark:text-slate-400 mb-1 px-1 uppercase tracking-tighter">نوع الخشب</label>
                  <input
                    type="text"
                    placeholder="مثال: خشب زان أحمر روماني"
                    value={woodType}
                    onChange={(e) => {
                      setIsManualWorkshopSpecs(true);
                      setWoodType(e.target.value);
                    }}
                    className="w-full px-4 py-3 text-xs sm:text-sm font-bold rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-amber-500 outline-none shadow-sm"
                  />
                </div>

                <div className="md:col-span-2 space-y-1.5">
                  <label className="text-[11px] font-black text-slate-500 dark:text-slate-400 mb-1 px-1 flex items-center gap-2 uppercase tracking-tighter">
                    <Paintbrush className="w-3.5 h-3.5 text-amber-600" />
                    <span>تفاصيل الدهان واللمعة</span>
                  </label>
                  <input
                    type="text"
                    placeholder="مثال: دهان أستر بني جوز طبيعي بولي يوريثان مط"
                    value={paintDetails}
                    onChange={(e) => setPaintDetails(e.target.value)}
                    className="w-full px-4 py-3 text-xs sm:text-sm font-bold rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-amber-500 outline-none shadow-sm"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-black text-slate-500 dark:text-slate-400 mb-1 px-1 flex items-center gap-2 uppercase tracking-tighter">
                    <Scissors className="w-3.5 h-3.5 text-amber-600" />
                    <span>مصدر القماش والنوع</span>
                  </label>
                  <input
                    type="text"
                    placeholder="مثال: النحاس للأقمشة / وارد العميل"
                    value={fabricSource}
                    onChange={(e) => setFabricSource(e.target.value)}
                    className="w-full px-4 py-3 text-xs sm:text-sm font-bold rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-amber-500 outline-none shadow-sm"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-black text-slate-500 dark:text-slate-400 mb-1 px-1 uppercase tracking-tighter">كود اللون</label>
                  <input
                    type="text"
                    placeholder="مثال: VELVET-NVY-904"
                    value={colorCode}
                    onChange={(e) => setColorCode(e.target.value)}
                    className="w-full px-4 py-3 text-xs sm:text-sm font-black rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono focus:ring-2 focus:ring-amber-500 outline-none shadow-sm"
                  />
                </div>

                <div className="md:col-span-2 p-4 rounded-2xl bg-amber-100 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/40">
                  <label className="block text-[11px] font-black text-amber-900 dark:text-amber-400 mb-2 px-1 uppercase tracking-[0.05em] flex items-center gap-2">
                    <Sparkles className="w-4 h-4" />
                    <span>رقم الـ Batch (Batch Number) لضمان تجانس الألوان *</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="مثال: BATCH-2026-24-0BB73"
                    value={batchNumber}
                    onChange={(e) => setBatchNumber(e.target.value)}
                    className="w-full px-4 py-3.5 text-sm sm:text-base font-black rounded-xl border border-amber-300 dark:border-amber-900/50 bg-white dark:bg-slate-900 text-slate-950 dark:text-amber-100 font-mono focus:ring-4 focus:ring-amber-500/20 outline-none shadow-md"
                  />
                  <p className="text-[9px] sm:text-[10px] text-amber-800 dark:text-amber-500/70 mt-2 font-bold px-1">
                    * هذا الرقم ضروري لمطابقة القماش في حالة إضافة قطع أخرى للأوردر مستقبلاً.
                  </p>
                </div>

                <div className="md:col-span-2 space-y-1.5">
                  <label className="text-[11px] font-black text-slate-500 dark:text-slate-400 mb-1 px-1 uppercase tracking-tighter">ملاحظات التركيب والتحميل</label>
                  <input
                    type="text"
                    placeholder="مثال: تثبيت قواعد ستانلس، موقع التركيب دور 3 بدون أسانسير"
                    value={installationNotes}
                    onChange={(e) => setInstallationNotes(e.target.value)}
                    className="w-full px-4 py-3 text-xs sm:text-sm font-bold rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-amber-500 outline-none shadow-sm"
                  />
                </div>
              </div>
            </div>

            {/* SECTION 4: ATTACHMENTS */}
            <div className="space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-emerald-500/10 text-emerald-600 flex items-center justify-center font-black text-sm">4</div>
                  <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-slate-100 font-serif uppercase tracking-tight">
                    المرفقات الفنية وكروت العينات
                  </h3>
                </div>
                
                <div className="flex items-center gap-3">
                  <label className="flex items-center gap-2 px-4 py-2 text-[10px] sm:text-xs font-black text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-xl cursor-pointer transition-all shadow-md active:scale-95">
                    <Upload className="w-4 h-4" />
                    <span>رفع صور / رسم</span>
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      className="hidden"
                      onChange={(e) => handleFileUpload(e, 'drawing')}
                    />
                  </label>

                  <button
                    type="button"
                    onClick={handleAddAttachment}
                    className="flex items-center gap-1.5 text-[10px] sm:text-xs font-black text-amber-800 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/20 px-3 py-2 rounded-lg transition-colors cursor-pointer border border-transparent hover:border-amber-200"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>إضافة رابط</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3">
                {attachmentsList.map((att, idx) => (
                  <div key={idx} className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 p-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 group transition-all hover:border-amber-300 dark:hover:border-amber-900">
                    <select
                      value={att.file_type}
                      onChange={(e) => {
                        const updated = [...attachmentsList];
                        updated[idx].file_type = e.target.value as AttachmentType;
                        setAttachmentsList(updated);
                      }}
                      className="text-[10px] font-black bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 cursor-pointer outline-none focus:ring-2 focus:ring-amber-500 shrink-0"
                    >
                      <option value="drawing">رسم CAD</option>
                      <option value="fabric_sample">عينة قماش</option>
                      <option value="3d_render">رندر 3D</option>
                      <option value="other">مرفق آخر</option>
                    </select>

                    <div className="flex-1 relative group/input">
                      <input
                        type="text"
                        placeholder="رابط الصورة المباشر أو مسار الملف المرفوع"
                        value={att.file_url}
                        onChange={(e) => {
                          const updated = [...attachmentsList];
                          updated[idx].file_url = e.target.value;
                          setAttachmentsList(updated);
                        }}
                        className="w-full px-4 py-2 text-[10px] sm:text-xs font-bold rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono outline-none focus:ring-2 focus:ring-amber-500 shadow-sm"
                      />
                      {att.file_url && (
                        <div className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg overflow-hidden border border-slate-200 shadow-sm no-print">
                          <img src={att.file_url} className="w-full h-full object-cover" alt="preview" />
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => handleRemoveAttachment(idx)}
                      className="p-2 text-rose-500 hover:bg-rose-100 dark:hover:bg-rose-950/40 rounded-xl transition-all cursor-pointer flex items-center justify-center shrink-0"
                      title="حذف المرفق"
                    >
                      <Trash2 className="w-5 h-5" />
                    </button>
                  </div>
                ))}

                {attachmentsList.length === 0 && (
                  <div className="py-10 text-center border-2 border-dashed border-slate-200 dark:border-slate-800 rounded-3xl">
                    <p className="text-xs font-bold text-slate-400">لا توجد مرفقات حالياً. قم برفع الرسم التنفيذي لضمان دقة التصنيع.</p>
                  </div>
                )}
              </div>
            </div>

          </div>

          {/* Modal Actions - Sticky Bottom for Mobile */}
          <div className="sticky bottom-0 z-30 bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border-t border-slate-200 dark:border-slate-800 p-4 sm:p-6 flex items-center justify-end gap-4 shadow-[0_-10px_20px_-10px_rgba(0,0,0,0.1)]">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 sm:flex-none px-6 py-3 rounded-2xl text-xs font-black text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all cursor-pointer active:scale-95"
            >
              إلغاء
            </button>

            <button
              type="submit"
              className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-10 py-3 rounded-2xl text-xs sm:text-sm font-black text-slate-950 bg-amber-400 hover:bg-amber-300 shadow-xl shadow-amber-900/20 transition-all cursor-pointer active:scale-95 whitespace-nowrap border-b-4 border-amber-600"
            >
              <Save className="w-5 h-5" />
              <span>{isEditMode ? 'حفظ التعديلات الفنية' : 'اعتماد أمر الشغل'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
