import React, { useState, useMemo, useEffect } from 'react';
import { flushSync } from 'react-dom';
import { Customer, JobOrderPopulated, TruckManifest, TruckManifestItem } from '../types';
import { initialTruckManifests } from '../data/truckManifestData';
import { printElementById } from '../utils/printHelper';
import {
  buildManifestPageSlices,
  ManifestPageSlice,
  ManifestPrintPageMode,
} from '../utils/manifestPagination';
import { useFeedback } from '../contexts/FeedbackContext';
import {
  Truck,
  Plus,
  Trash2,
  Printer,
  Save,
  Check,
  User,
  Calendar,
  Sparkles,
  FileSpreadsheet,
  CheckCircle2,
  Copy,
  ChevronDown,
  ChevronUp,
  Search,
  ArrowUpDown,
  Edit2,
  FileDown,
  RotateCcw,
  PackageCheck,
  Sliders,
  AlertCircle,
  HelpCircle,
  Package,
  History,
} from 'lucide-react';

interface TruckManifestStudioProps {
  customers: Customer[];
  orders: JobOrderPopulated[];
  manifests?: TruckManifest[];
  initialManifestId?: string;
  onOpenLogisticsHistory?: () => void;
  onSaveManifestToDb?: (manifest: TruckManifest) => Promise<void>;
  onDeleteManifestFromDb?: (manifestId: string) => Promise<void>;
}

export const TruckManifestStudio: React.FC<TruckManifestStudioProps> = ({
  customers,
  orders,
  manifests,
  initialManifestId,
  onOpenLogisticsHistory,
  onSaveManifestToDb,
  onDeleteManifestFromDb,
}) => {
  const { showToast } = useFeedback();
  // All manifests list
  const [manifestsList, setManifestsList] = useState<TruckManifest[]>(() => manifests || initialTruckManifests);

  // Sync manifests from props
  useEffect(() => {
    if (manifests && manifests.length > 0) {
      setManifestsList(manifests);
    }
  }, [manifests]);

  // Active Selected Manifest
  const [selectedManifestId, setSelectedManifestId] = useState<string>(
    () => initialManifestId || manifests?.[0]?.id || initialTruckManifests[0].id
  );

  useEffect(() => {
    if (initialManifestId && manifestsList.some((m) => m.id === initialManifestId)) {
      setSelectedManifestId(initialManifestId);
    }
  }, [initialManifestId, manifestsList]);

  const activeManifest = useMemo(() => {
    return manifestsList.find((m) => m.id === selectedManifestId) || manifestsList[0] || initialTruckManifests[0];
  }, [manifestsList, selectedManifestId]);

  // Form State for active manifest
  const [truckNumber, setTruckNumber] = useState<string>(activeManifest.truckNumber || '');
  const [driverName, setDriverName] = useState<string>(activeManifest.driverName || '');
  const [tripDate, setTripDate] = useState<string>(activeManifest.tripDate || '');
  const [tripDay, setTripDay] = useState<string>(activeManifest.tripDay || '');
  const [items, setItems] = useState<TruckManifestItem[]>(activeManifest.items || []);

  const [savedSuccess, setSavedSuccess] = useState(false);
  const [copiedSuccess, setCopiedSuccess] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);

  // Editing single item modal / inline state
  const [editingItemId, setEditingItemId] = useState<string | null>(null);

  // Drivers list requested by management
  const defaultDriversList = [
    'احمد هيوس',
    'ايمن ميمي',
    'ابراهيم عزيزة',
    'احمد شعيب',
    'عصام رمضان',
    'عصام',
  ];

  // Days of the week list from Saturday to Friday
  const weekDaysList = [
    'السبت',
    'الأحد',
    'الإثنين',
    'الثلاثاء',
    'الأربعاء',
    'الخميس',
    'الجمعة',
  ];

  // Quick Preset Common Notes list for 1-click selection
  const commonNotesPresets = [
    'الدهان كماهو بالمعرض',
    'الدهان استر بني محروق مع بولي يوريثان',
    'الدهان دوكو مط عالي الجودة',
    'قماش وتنجيد كما هو بالعرض',
    'تغليف وشحن خاص مسافر للمحافظات',
    'شحن وتغذية المعرض الرئيسي',
    'تسليم فوري ومراجعة كاملة بالورشة',
  ];

  // Helper to ensure each item has a guaranteed unique ID
  const ensureUniqueItemIds = (rawItems: TruckManifestItem[]): TruckManifestItem[] => {
    const seenIds = new Set<string>();
    return (rawItems || []).map((it, idx) => {
      let uniqueId = it.id;
      if (!uniqueId || seenIds.has(uniqueId)) {
        uniqueId = `item-${Date.now()}-${idx}-${Math.random().toString(36).substring(2, 9)}`;
      }
      seenIds.add(uniqueId);
      return { ...it, id: uniqueId };
    });
  };

  // Keep form in sync when changing selected manifest or external update
  useEffect(() => {
    if (activeManifest) {
      setTruckNumber(activeManifest.truckNumber || '');
      setDriverName(activeManifest.driverName || '');
      setTripDate(activeManifest.tripDate || '');
      setTripDay(activeManifest.tripDay || '');
      setItems(ensureUniqueItemIds(activeManifest.items || []));
      setDeleteConfirmOpen(false);
      setEditingItemId(null);
    }
  }, [activeManifest?.id, activeManifest?.updatedAt]);

  const persistManifestSnapshot = async (nextManifest: TruckManifest) => {
    setManifestsList((prev) => {
      const exists = prev.some((m) => m.id === nextManifest.id);
      return exists
        ? prev.map((m) => (m.id === nextManifest.id ? nextManifest : m))
        : [nextManifest, ...prev];
    });
    if (onSaveManifestToDb) {
      try {
        await onSaveManifestToDb(nextManifest);
        setSavedSuccess(true);
        setTimeout(() => setSavedSuccess(false), 2500);
      } catch (err) {
        console.error('Manifest auto-persist error:', err);
        showToast('تعذر حفظ التعديل في بيان الحمولة بقاعدة البيانات.', 'error');
      }
    }
  };

  // New Item Input State
  const [newItemCustomer, setNewItemCustomer] = useState<string>('');
  const [newItemName, setNewItemName] = useState<string>('');
  const [newItemQty, setNewItemQty] = useState<number>(1);
  const [newItemDetails, setNewItemDetails] = useState<string>('');
  const [newItemNotes, setNewItemNotes] = useState<string>('الدهان كماهو بالمعرض');
  const [newItemSalesperson, setNewItemSalesperson] = useState<string>('م/ بشير النجار');
  const [newItemType, setNewItemType] = useState<'delivery' | 'showroom' | 'accessories' | 'return'>('delivery');
  const [newItemReturnReason, setNewItemReturnReason] = useState<string>('صيانة دهان وتعديل');

  // Search filter for manifest list
  const [manifestSearchTerm, setManifestSearchTerm] = useState<string>('');

  // Search filter & dropdown open state for customer picker in Manifest
  const [customerSearchTerm, setCustomerSearchTerm] = useState<string>('');
  const [customerDropdownOpen, setCustomerDropdownOpen] = useState<boolean>(false);

  // Handle Quick Customer / Order Populate
  const handleSelectCustomerForNewItem = (custName: string) => {
    setNewItemCustomer(custName);
    // Find customer orders to pre-fill item name & specs
    const custOrd = orders.find((o) => o.customer?.name?.trim() === custName.trim());
    if (custOrd) {
      setNewItemName(custOrd.room_model_code || custOrd.general_specs);
      setNewItemDetails(custOrd.general_specs);
      if (custOrd.job_details?.paint_details) {
        setNewItemNotes(custOrd.job_details.paint_details);
      }
      if (
        custOrd.general_specs?.includes('مروان') ||
        custOrd.order_number?.includes('MAZEN') ||
        custName.includes('مازن')
      ) {
        setNewItemSalesperson('م/ مروان هلال');
      } else if (custOrd.general_specs?.includes('بشير')) {
        setNewItemSalesperson('م/ بشير النجار');
      } else {
        setNewItemSalesperson('م/ محمد عبد الله');
      }
    }
  };

  // Add Item to Manifest
  const handleAddItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newItemCustomer.trim() || !newItemName.trim()) return;

    let computedNotes = newItemNotes.trim() || 'الدهان كماهو بالمعرض';
    let defaultSpecs = '-';

    if (newItemType === 'return') {
      computedNotes = `[ 🔁 مرتجع للورشة ] ${newItemReturnReason ? `- السبب: ${newItemReturnReason.trim()}` : ''}`;
      defaultSpecs = 'استلام مرتجع من العميل للصيانة';
    } else if (newItemType === 'showroom') {
      computedNotes = `[ 🏢 عروض المعرض ] ${newItemNotes.trim() || 'بضاعة وتغذية صالة المعرض'}`;
      defaultSpecs = 'عروض وقواطع تجهيز المعرض الرئيسي';
    } else if (newItemType === 'accessories') {
      computedNotes = `[ 🧩 نواقص وتكميلي ] ${newItemNotes.trim() || 'استكمال أجزاء ومشتملات متبقية'}`;
      defaultSpecs = 'نواقص واكسسوارات تسليم تكميلية';
    }

    const newItem: TruckManifestItem = {
      id: `item-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`,
      customerName: newItemCustomer.trim(),
      qty: Number(newItemQty) || 1,
      itemName: newItemName.trim(),
      specsDetails: newItemDetails.trim() || defaultSpecs,
      notes: computedNotes,
      salesperson: newItemSalesperson.trim() || 'إدارة الورشة',
      itemType: newItemType,
      returnReason: newItemType === 'return' ? newItemReturnReason.trim() : undefined,
    };

    const nextItems = [...items, newItem];
    setItems(nextItems);

    // Reset inputs
    setNewItemName('');
    setNewItemDetails('');

    void persistManifestSnapshot({
      id: activeManifest.id,
      tripDate,
      tripDay,
      truckNumber,
      driverName,
      items: nextItems,
      updatedAt: new Date().toISOString(),
    });
  };

  // Remove Item
  const handleRemoveItem = (itemId: string) => {
    const nextItems = items.filter((it) => it.id !== itemId);
    setItems(nextItems);
    void persistManifestSnapshot({
      id: activeManifest.id,
      tripDate,
      tripDay,
      truckNumber,
      driverName,
      items: nextItems,
      updatedAt: new Date().toISOString(),
    });
  };

  // Move item up / down for ordering in truck
  const handleMoveItem = (index: number, direction: 'up' | 'down') => {
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= items.length) return;
    const newItems = [...items];
    const temp = newItems[index];
    newItems[index] = newItems[targetIndex];
    newItems[targetIndex] = temp;
    setItems(newItems);
    void persistManifestSnapshot({
      id: activeManifest.id,
      tripDate,
      tripDay,
      truckNumber,
      driverName,
      items: newItems,
      updatedAt: new Date().toISOString(),
    });
  };

  // Item field change inside active manifest
  const handleItemFieldChange = (id: string, field: keyof TruckManifestItem, val: any) => {
    const nextItems = items.map((it) => (it.id === id ? { ...it, [field]: val } : it));
    setItems(nextItems);
    void persistManifestSnapshot({
      id: activeManifest.id,
      tripDate,
      tripDay,
      truckNumber,
      driverName,
      items: nextItems,
      updatedAt: new Date().toISOString(),
    });
  };

  // Duplicate an item
  const handleDuplicateItem = (item: TruckManifestItem) => {
    const duplicated: TruckManifestItem = {
      ...item,
      id: `item-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`,
    };
    const nextItems = [...items, duplicated];
    setItems(nextItems);
    void persistManifestSnapshot({
      id: activeManifest.id,
      tripDate,
      tripDay,
      truckNumber,
      driverName,
      items: nextItems,
      updatedAt: new Date().toISOString(),
    });
  };

  // Create Brand New Empty Trip Manifest
  const handleCreateNewTrip = () => {
    const d = new Date();
    const days = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
    const todayDayName = days[d.getDay()];
    const todayStr = `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}`;
    const nowIso = new Date().toISOString();

    const newManifest: TruckManifest = {
      id: `manifest-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      tripDate: todayStr,
      tripDay: todayDayName,
      truckNumber: `${Math.floor(1000 + Math.random() * 9000)}`,
      driverName: 'عصام',
      items: [
        {
          id: `item-${Date.now()}-1-${Math.random().toString(36).substring(2, 9)}`,
          customerName: 'المعرض',
          qty: 1,
          itemName: 'بضاعة المعرض الرئيسية',
          specsDetails: 'مواصفات المعرض القياسية',
          notes: 'الدهان كماهو بالمعرض',
          salesperson: 'إدارة الورشة',
        },
      ],
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    setSelectedManifestId(newManifest.id);
    void persistManifestSnapshot(newManifest);
  };

  // Duplicate Active Manifest to a new trip
  const handleDuplicateManifest = () => {
    const d = new Date();
    const todayStr = `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}`;
    const nowIso = new Date().toISOString();

    const duplicated: TruckManifest = {
      ...activeManifest,
      id: `manifest-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      tripDate: todayStr,
      items: activeManifest.items.map((it, idx) => ({
        ...it,
        id: `item-${Date.now()}-${idx}-${Math.random().toString(36).substring(2, 9)}`,
      })),
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    setSelectedManifestId(duplicated.id);
    void persistManifestSnapshot(duplicated);
  };

  // Save Active Manifest
  const handleSaveManifest = async () => {
    const updatedManifest: TruckManifest = {
      id: activeManifest.id,
      tripDate,
      tripDay,
      truckNumber,
      driverName,
      items,
      updatedAt: new Date().toISOString(),
    };

    await persistManifestSnapshot(updatedManifest);
  };

  // Delete Manifest
  const handleDeleteManifest = async () => {
    if (manifestsList.length <= 1) {
      showToast('لا يمكن حذف البيان الأخير، يجب وجود بيان واحد على الأقل.', 'warning');
      return;
    }

    const currentId = activeManifest.id;
    const remaining = manifestsList.filter((m) => m.id !== currentId);
    setManifestsList(remaining);
    setSelectedManifestId(remaining[0].id);

    if (onDeleteManifestFromDb) {
      await onDeleteManifestFromDb(currentId);
    }

    setDeleteConfirmOpen(false);
  };

  // Print Handlers (1-page compact OR 2-page large legible A4)
  const [printPageMode, setPrintPageMode] = useState<ManifestPrintPageMode>('1page');

  const handlePrintManifest = (
    orientation: 'portrait' | 'landscape' = 'portrait',
    overrideMode?: ManifestPrintPageMode
  ) => {
    if (overrideMode && overrideMode !== printPageMode) {
      flushSync(() => {
        setPrintPageMode(overrideMode);
      });
    }
    const modeUsed = overrideMode || printPageMode;
    printElementById('printable-truck-manifest', orientation, {
      title: `حمولة العربية (${truckNumber || 'بدون رقم'}) - ${tripDate} - ${
        modeUsed === '2pages' ? 'صفحتين بخط كبير' : 'صفحة واحدة'
      }`,
    });
  };

  // Copy manifest text summary to clipboard (e.g. for WhatsApp to driver / factory manager)
  const handleCopySummaryToClipboard = () => {
    let text = `📋 *حمولة العربية - مصنع النجار فيرنتشر*\n`;
    text += `📅 التاريخ: ${tripDate} (${tripDay})\n`;
    text += `🚚 رقم العربية: ${truckNumber} | السواق: ${driverName}\n`;
    text += `📦 إجمالي الأصناف: ${items.length} قطعة\n`;
    text += `------------------------------------\n`;

    groupedCustomerRows.forEach((group, idx) => {
      text += `*${idx + 1}. العميل: ${group.customerName}* (إشراف: ${group.salesperson})\n`;
      group.itemsList.forEach((it) => {
        const retBadge = it.itemType === 'return' || it.notes.includes('مرتجع') ? ' [🔁 مرتجع]' : '';
        text += `  • (${it.qty}) ${it.itemName}${retBadge} - ${it.specsDetails} [${it.notes}]\n`;
      });
      text += `\n`;
    });

    navigator.clipboard.writeText(text);
    setCopiedSuccess(true);
    setTimeout(() => setCopiedSuccess(false), 3000);
  };

  // Group items by customer for merged table rendering matching the uploaded image
  const groupedCustomerRows = useMemo(() => {
    const groups: Array<{
      customerName: string;
      salesperson: string;
      itemsList: TruckManifestItem[];
    }> = [];

    const map = new Map<string, TruckManifestItem[]>();
    items.forEach((it) => {
      const key = it.customerName.trim();
      if (!map.has(key)) {
        map.set(key, []);
      }
      map.get(key)!.push(it);
    });

    map.forEach((itemList, custName) => {
      groups.push({
        customerName: custName,
        salesperson: itemList[0]?.salesperson || 'إدارة الورشة',
        itemsList: itemList,
      });
    });

    return groups;
  }, [items]);

  // Manifest statistics
  const manifestStats = useMemo(() => {
    const totalQty = items.reduce((sum, it) => sum + (it.qty || 1), 0);
    const returnCount = items.filter((it) => it.itemType === 'return' || it.notes.includes('مرتجع')).length;
    const deliveryCount = items.length - returnCount;
    const uniqueCustomers = new Set(items.map((it) => it.customerName.trim())).size;
    return { totalQty, returnCount, deliveryCount, uniqueCustomers };
  }, [items]);

  // Filtered manifests list for search
  const filteredManifests = useMemo(() => {
    if (!manifestSearchTerm.trim()) return manifestsList;
    const term = manifestSearchTerm.toLowerCase().trim();
    return manifestsList.filter(
      (m) =>
        m.tripDate.toLowerCase().includes(term) ||
        m.truckNumber.toLowerCase().includes(term) ||
        m.driverName.toLowerCase().includes(term) ||
        m.items.some((it) => it.customerName.toLowerCase().includes(term) || it.itemName.toLowerCase().includes(term))
    );
  }, [manifestsList, manifestSearchTerm]);

  // Filtered customers for searchable dropdown (includes 'المعرض' by default)
  const filteredCustomers = useMemo(() => {
    const term = customerSearchTerm.toLowerCase().trim();
    if (!term) return customers;
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(term) ||
        (c.phone && c.phone.includes(term)) ||
        (c.address && c.address.toLowerCase().includes(term))
    );
  }, [customers, customerSearchTerm]);

  // Total characters count across all items in manifest
  const totalTextChars = useMemo(() => {
    return items.reduce((acc, it) => {
      return (
        acc +
        (it.customerName?.length || 0) +
        (it.itemName?.length || 0) +
        (it.specsDetails?.length || 0) +
        (it.notes?.length || 0)
      );
    }, 0);
  }, [items]);

  // Density override state: 'auto' | 'spacious' | 'comfortable' | 'balanced' | 'compact' | 'micro'
  const [densityOverride, setDensityOverride] = useState<
    'auto' | 'spacious' | 'comfortable' | 'balanced' | 'compact' | 'micro'
  >('auto');

  // Automatic density detection:
  // - If few items & short text -> 'spacious' (Enlarges font & row height to fully fill the page)
  // - If 5 to 8 items -> 'comfortable'
  // - If 9 to 13 items -> 'balanced'
  // - If 14 to 17 items -> 'compact'
  // - If 18+ items or extreme text -> 'micro'
  const autoDetectedDensity = useMemo<'spacious' | 'comfortable' | 'balanced' | 'compact' | 'micro'>(() => {
    const count = items.length;
    if (count <= 4 && totalTextChars < 340) return 'spacious';
    if (count <= 8 && totalTextChars < 750) return 'comfortable';
    if (count <= 13 && totalTextChars < 1300) return 'balanced';
    if (count <= 17 && totalTextChars < 1850) return 'compact';
    return 'micro';
  }, [items.length, totalTextChars]);

  const activeDensity = densityOverride === 'auto' ? autoDetectedDensity : densityOverride;

  // Build 1-page or 2-page customer-preserving slices
  const manifestPageSlices = useMemo(
    () => buildManifestPageSlices(groupedCustomerRows, printPageMode),
    [groupedCustomerRows, printPageMode]
  );

  // In 2-page mode, compute an extra-legible large density per sheet based on half-load size & text length
  const effectiveTwoPageDensity = useMemo<'spacious' | 'comfortable' | 'balanced'>(() => {
    if (densityOverride === 'spacious' || densityOverride === 'comfortable' || densityOverride === 'balanced') {
      return densityOverride;
    }
    const maxItemsOnSheet = Math.max(
      1,
      ...manifestPageSlices.map((s) => s.itemsCount)
    );
    const maxCharsOnSheet = Math.max(
      0,
      ...manifestPageSlices.map((s) =>
        s.groups.reduce(
          (gAcc, g) =>
            gAcc +
            g.itemsList.reduce(
              (iAcc, it) =>
                iAcc +
                (it.customerName?.length || 0) +
                (it.itemName?.length || 0) +
                (it.specsDetails?.length || 0) +
                (it.notes?.length || 0),
              0
            ),
          0
        )
      )
    );
    if (maxItemsOnSheet <= 7 && maxCharsOnSheet < 650) return 'spacious';
    if (maxItemsOnSheet <= 12 && maxCharsOnSheet < 1150) return 'comfortable';
    return 'balanced';
  }, [densityOverride, manifestPageSlices]);

  // Helper returning Tailwind typography tokens for a given density level
  const getDensityTokens = (density: 'spacious' | 'comfortable' | 'balanced' | 'compact' | 'micro') => {
    switch (density) {
      case 'spacious':
        return {
          containerPadding: 'p-6 sm:p-8',
          headerPad: 'p-2 sm:p-2.5',
          headerText: 'text-sm sm:text-base',
          brandLogoText: 'text-2xl font-black',
          brandTitleText: 'text-2xl sm:text-3xl font-extrabold',
          metaRowText: 'text-sm sm:text-base font-bold',
          tableTh: 'p-3 sm:p-3.5 text-base font-black',
          tableTd: 'p-3 sm:p-4 text-sm sm:text-base leading-relaxed',
          custName: 'text-base sm:text-lg font-black',
          spacingY: 'space-y-4',
          footerPad: 'pt-4 mt-6 text-sm',
          minRowHeight: 'min-h-[55px]',
        };
      case 'comfortable':
        return {
          containerPadding: 'p-4 sm:p-6',
          headerPad: 'p-1.5 sm:p-2',
          headerText: 'text-xs sm:text-sm',
          brandLogoText: 'text-xl font-black',
          brandTitleText: 'text-xl sm:text-2xl font-extrabold',
          metaRowText: 'text-xs sm:text-sm font-bold',
          tableTh: 'p-2 sm:p-2.5 text-sm font-black',
          tableTd: 'p-2 sm:p-2.5 text-xs sm:text-sm leading-normal',
          custName: 'text-sm sm:text-base font-black',
          spacingY: 'space-y-3',
          footerPad: 'pt-3 mt-4 text-xs sm:text-sm',
          minRowHeight: 'min-h-[42px]',
        };
      case 'balanced':
        return {
          containerPadding: 'p-3 sm:p-4',
          headerPad: 'p-1 sm:p-1.5',
          headerText: 'text-[11px] sm:text-xs',
          brandLogoText: 'text-base font-black',
          brandTitleText: 'text-lg font-extrabold',
          metaRowText: 'text-[11px] sm:text-xs font-bold',
          tableTh: 'p-1.5 text-xs font-black',
          tableTd: 'p-1.5 text-[11px] sm:text-xs leading-snug',
          custName: 'text-xs font-black',
          spacingY: 'space-y-2',
          footerPad: 'pt-2 mt-2.5 text-xs',
          minRowHeight: 'min-h-[32px]',
        };
      case 'compact':
        return {
          containerPadding: 'p-2 sm:p-3',
          headerPad: 'p-0.5 sm:p-1',
          headerText: 'text-[10px] sm:text-[10.5px]',
          brandLogoText: 'text-sm font-black',
          brandTitleText: 'text-base font-extrabold',
          metaRowText: 'text-[10px] sm:text-[10.5px] font-bold',
          tableTh: 'p-1 text-[10px] font-black',
          tableTd: 'p-1 text-[9.5px] sm:text-[10px] leading-tight',
          custName: 'text-[10px] font-black',
          spacingY: 'space-y-1.5',
          footerPad: 'pt-1.5 mt-1.5 text-[10px]',
          minRowHeight: 'min-h-[26px]',
        };
      case 'micro':
      default:
        return {
          containerPadding: 'p-1.5 sm:p-2',
          headerPad: 'p-0.5',
          headerText: 'text-[9px] sm:text-[9.5px]',
          brandLogoText: 'text-xs font-black',
          brandTitleText: 'text-sm font-extrabold',
          metaRowText: 'text-[9px] sm:text-[9.5px]',
          tableTh: 'p-0.5 text-[9px] font-black',
          tableTd: 'p-0.5 text-[8.5px] sm:text-[9px] leading-tight',
          custName: 'text-[9px] font-black',
          spacingY: 'space-y-1',
          footerPad: 'pt-1 mt-1 text-[9px]',
          minRowHeight: 'min-h-[22px]',
        };
    }
  };

  // Screen and print layout density mapping
  const manifestDensity = useMemo(
    () => getDensityTokens(printPageMode === '2pages' ? effectiveTwoPageDensity : activeDensity),
    [printPageMode, effectiveTwoPageDensity, activeDensity]
  );

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* TOP HEADER & ACTION BANNER */}
      {/* TOP HEADER & ACTION BANNER */}
      <div className="no-print bg-gradient-to-r from-[#16253B] via-[#233B5D] to-[#1E3352] text-white p-5 sm:p-8 rounded-3xl border border-[#4B83B8]/30 shadow-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-6 relative overflow-hidden">
        {/* Subtle ambient glow */}
        <div className="absolute -left-20 -top-20 w-80 h-80 rounded-full bg-[#4B83B8]/15 blur-3xl pointer-events-none" />
        <div className="absolute -right-20 -bottom-20 w-80 h-80 rounded-full bg-amber-500/10 blur-3xl pointer-events-none" />

        <div className="relative z-10 flex items-center gap-4 w-full md:w-auto">
          <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-[#4B83B8]/20 text-amber-300 flex items-center justify-center shrink-0 border border-[#4B83B8]/40 shadow-inner">
            <Truck className="w-6 h-6 sm:w-7 sm:h-7 stroke-[2.2]" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-blue-200 text-xs font-bold tracking-wide">
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
              <span className="truncate">إدارة وتجهيز شيتات التحميل والرحلات</span>
            </div>
            <h2 className="text-xl sm:text-2xl md:text-3xl font-black text-white font-serif tracking-tight mt-1">
              بيـان وسـجل حمـولـة السـيارة (حمولة العربية)
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 mt-1 max-w-xl leading-relaxed">
              إدارة احترافية لحمولة عربيات نقل الأثاث، تدعم الإضافة السريعة للأوردرات، التعديل المباشر، والمرتجعات، مع طباعة A4 دقيقة بملء الصفحة تلقائياً!
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full md:w-auto pt-3 md:pt-0 border-t md:border-t-0 border-amber-800/60 shrink-0">
          {onOpenLogisticsHistory && (
            <button
              type="button"
              onClick={onOpenLogisticsHistory}
              className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-sky-100 bg-white/10 border border-white/20 hover:bg-white/20 active:scale-95 transition-all cursor-pointer"
              title="فتح سجل وبحث جميع الحمولات والإقرارات منذ بداية النظام"
            >
              <History className="w-3.5 h-3.5 text-amber-300" />
              <span>السجل الشامل</span>
            </button>
          )}

          <button
            onClick={handleCreateNewTrip}
            className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-amber-200 bg-amber-950/80 border border-amber-800 hover:bg-amber-900 active:scale-95 transition-all cursor-pointer"
            title="إنشاء كشف حمولة جديد لرحلة جديدة"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>بيان جديد</span>
          </button>

          <button
            onClick={handleDuplicateManifest}
            className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-amber-200 bg-slate-800/80 border border-slate-700 hover:bg-slate-700 active:scale-95 transition-all cursor-pointer"
            title="نسخ هذا البيان كقالب لرحلة أخرى"
          >
            <Copy className="w-3.5 h-3.5" />
            <span>نسخ كقالب</span>
          </button>

          <button
            onClick={handleSaveManifest}
            className="w-full sm:w-auto flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold text-amber-950 bg-amber-400 hover:bg-amber-300 active:scale-95 shadow-sm transition-all cursor-pointer"
            title="حفظ التغييرات في قاعدة البيانات سحابياً"
          >
            {savedSuccess ? <Check className="w-3.5 h-3.5 text-emerald-950" /> : <Save className="w-3.5 h-3.5" />}
            <span>{savedSuccess ? 'تم الحفظ!' : 'حفظ التعديلات'}</span>
          </button>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <button
              onClick={handleCopySummaryToClipboard}
              className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-emerald-300 bg-emerald-950/80 border border-emerald-800 hover:bg-emerald-900 active:scale-95 transition-all cursor-pointer"
              title="نسخ ملخص الحمولة نصياً لإرساله للسائق أو للمصنع عبر واتساب"
            >
              {copiedSuccess ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedSuccess ? 'تم النسخ!' : 'نسخ لواتساب'}</span>
            </button>

            <button
              onClick={() => handlePrintManifest('portrait', '1page')}
              className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-black text-white bg-amber-700 hover:bg-amber-600 active:scale-95 shadow-md transition-all cursor-pointer"
              title="طباعة بيان الحمولة كاملاً في صفحة A4 واحدة"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>طباعة (صفحة 1)</span>
            </button>

            <button
              onClick={() => handlePrintManifest('portrait', '2pages')}
              className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-black text-slate-950 bg-[#fff200] hover:bg-yellow-300 active:scale-95 shadow-md transition-all cursor-pointer border border-amber-500"
              title="طباعة بيان الحمولة على صفحتين A4 بخط كبير وواضح مع توضيح (صفحة 1 من 2) و(صفحة 2 من 2)"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>طباعة صفحتين (خط كبير)</span>
            </button>
          </div>
        </div>
      </div>

      {/* QUICK STATS SUMMARY STRIP */}
      <div className="no-print grid grid-cols-2 sm:grid-cols-4 gap-3 text-slate-800 dark:text-slate-200">
        <div className="bg-white dark:bg-slate-900 p-3.5 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs hover:shadow-md hover:border-amber-400/80 dark:hover:border-amber-600/60 card-motion flex items-center gap-3 group">
          <div className="w-10 h-10 rounded-xl bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-400 flex items-center justify-center shrink-0 shadow-inner transition-transform duration-200 group-hover:scale-105">
            <Package className="w-5 h-5" />
          </div>
          <div>
            <div className="text-[10px] text-slate-500 dark:text-slate-400 font-bold">إجمالي قطع الحمولة</div>
            <div className="text-base font-black font-mono text-amber-900 dark:text-amber-300 tabular-nums">
              {manifestStats.totalQty} قطعة <span className="text-xs font-sans text-slate-500 font-normal">({items.length} صنف)</span>
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-3.5 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs hover:shadow-md hover:border-blue-400/80 dark:hover:border-blue-600/60 card-motion flex items-center gap-3 group">
          <div className="w-10 h-10 rounded-xl bg-blue-100 dark:bg-blue-950 text-blue-800 dark:text-blue-400 flex items-center justify-center shrink-0 shadow-inner transition-transform duration-200 group-hover:scale-105">
            <User className="w-5 h-5" />
          </div>
          <div>
            <div className="text-[10px] text-slate-500 dark:text-slate-400 font-bold">عدد العملاء / المحطات</div>
            <div className="text-base font-black font-mono text-blue-900 dark:text-blue-300 tabular-nums">
              {manifestStats.uniqueCustomers} جهات تسليم
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-3.5 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs hover:shadow-md hover:border-emerald-400/80 dark:hover:border-emerald-600/60 card-motion flex items-center gap-3 group">
          <div className="w-10 h-10 rounded-xl bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-400 flex items-center justify-center shrink-0 shadow-inner transition-transform duration-200 group-hover:scale-105">
            <PackageCheck className="w-5 h-5" />
          </div>
          <div>
            <div className="text-[10px] text-slate-500 dark:text-slate-400 font-bold">تسليمات جديدة</div>
            <div className="text-base font-black font-mono text-emerald-900 dark:text-emerald-300 tabular-nums">
              {manifestStats.deliveryCount} أوردر
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-3.5 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs hover:shadow-md hover:border-rose-400/80 dark:hover:border-rose-600/60 card-motion flex items-center gap-3 group">
          <div className="w-10 h-10 rounded-xl bg-rose-100 dark:bg-rose-950 text-rose-800 dark:text-rose-400 flex items-center justify-center shrink-0 shadow-inner transition-transform duration-200 group-hover:scale-105">
            <RotateCcw className="w-5 h-5" />
          </div>
          <div>
            <div className="text-[10px] text-slate-500 dark:text-slate-400 font-bold">مرتجعات للورشة</div>
            <div className="text-base font-black font-mono text-rose-900 dark:text-rose-300 tabular-nums">
              {manifestStats.returnCount} صنف مرتجع
            </div>
          </div>
        </div>
      </div>

      {/* MANIFEST SELECTOR & METADATA EDITOR BAR */}
      <div className="no-print bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xs space-y-4">
        {/* Row 1: Search and Select Trip */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2 shrink-0">
            <FileSpreadsheet className="w-4 h-4 text-amber-700 dark:text-amber-400" />
            <label className="text-xs font-black text-slate-800 dark:text-slate-200">
              بيان الحمولة النشط:
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <div className="relative flex-1 min-w-[140px] sm:min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-2.5" />
              <input
                type="text"
                placeholder="بحث..."
                value={manifestSearchTerm}
                onChange={(e) => setManifestSearchTerm(e.target.value)}
                className="w-full pr-8 pl-3 py-1.5 text-xs font-bold rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:ring-1 focus:ring-amber-500 outline-none"
              />
            </div>

            <select
              value={selectedManifestId}
              onChange={(e) => setSelectedManifestId(e.target.value)}
              className="px-3 py-1.5 text-xs font-bold rounded-xl border border-amber-300 dark:border-slate-700 bg-amber-50/50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 cursor-pointer flex-1 sm:flex-none sm:min-w-[260px] outline-none"
            >
              {filteredManifests.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.tripDate} - {m.driverName} ({m.items.length} صنف)
                </option>
              ))}
            </select>

            {/* Delete manifest button */}
            {deleteConfirmOpen ? (
              <div className="flex items-center gap-1.5 bg-rose-50 dark:bg-rose-950/60 p-1 rounded-xl border border-rose-300 dark:border-rose-800">
                <span className="text-[10px] font-bold text-rose-700 dark:text-rose-300">متأكد؟</span>
                <button
                  type="button"
                  onClick={handleDeleteManifest}
                  className="px-2 py-0.5 rounded text-[10px] font-black bg-rose-600 text-white hover:bg-rose-700 active:scale-90 transition-transform cursor-pointer"
                >
                  حذف
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteConfirmOpen(false)}
                  className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 cursor-pointer"
                >
                  إلغاء
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setDeleteConfirmOpen(true)}
                className="p-1.5 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer active:scale-90"
                title="حذف هذا البيان بالكامل"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Row 2: Editable Metadata Fields (Truck #, Driver, Date, Day) */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
              رقم السيارة / العربية:
            </label>
            <input
              type="text"
              value={truckNumber}
              onChange={(e) => setTruckNumber(e.target.value)}
              className="w-full px-3 py-2 font-mono font-bold rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              placeholder="مثال: 1697"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="font-bold text-slate-700 dark:text-slate-300">
                اسم السائق (السواق):
              </label>
              {driverName && !defaultDriversList.includes(driverName) && (
                <span className="text-[10px] text-amber-600 dark:text-amber-400 font-bold">(سائق مخصص)</span>
              )}
            </div>
            <div className="space-y-1.5">
              <select
                value={defaultDriversList.includes(driverName) ? driverName : '__custom__'}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === '__custom__') {
                    // Keep current custom or clear
                  } else {
                    setDriverName(val);
                  }
                }}
                className="w-full px-3 py-2 font-bold rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 cursor-pointer shadow-2xs"
              >
                <option value="">-- اختر السائق من القائمة --</option>
                {defaultDriversList.map((driver) => (
                  <option key={driver} value={driver}>
                    🚚 {driver}
                  </option>
                ))}
                <option value="__custom__">✏️ اسم سائق آخر (كتابة يدوية)...</option>
              </select>

              {/* In case user wants to type or edit manually */}
              {(!defaultDriversList.includes(driverName) || driverName === '') && (
                <input
                  type="text"
                  value={driverName}
                  onChange={(e) => setDriverName(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs font-bold rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50/50 dark:bg-slate-850 text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
                  placeholder="اكتب اسم السائق هنا..."
                />
              )}
            </div>
          </div>

          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
              تاريخ الرحلة (YYYY/MM/DD):
            </label>
            <input
              type="text"
              value={tripDate}
              onChange={(e) => setTripDate(e.target.value)}
              className="w-full px-3 py-2 font-mono font-bold rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              placeholder="مثال: 2026/03/04"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
              اليوم:
            </label>
            <select
              value={tripDay}
              onChange={(e) => setTripDay(e.target.value)}
              className="w-full px-3 py-2 font-bold rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 cursor-pointer shadow-2xs"
            >
              <option value="">-- اختر اليوم --</option>
              {weekDaysList.map((day) => (
                <option key={day} value={day}>
                  📅 {day}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Row 3: Add Cargo Item Form & Smart Customer Order Picker */}
        <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-4">
          {/* Smart Customer Order Quick Picker Bar */}
          <div className="bg-amber-50/80 dark:bg-slate-800/80 p-3.5 rounded-xl border border-amber-200/80 dark:border-slate-700 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <User className="w-4 h-4 text-amber-800 dark:text-amber-400" />
                <span className="text-xs font-black text-amber-950 dark:text-amber-200">
                  مستورد أوردرات العملاء الذكي (اختيار العميل وأوردراته بنقرة واحدة):
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* Searchable Professional Customer Combobox Dropdown */}
                <div className="relative min-w-[260px] sm:min-w-[320px]">
                  <div
                    onClick={() => setCustomerDropdownOpen((prev) => !prev)}
                    className="w-full flex items-center justify-between px-3 py-2 text-xs font-bold rounded-xl border border-amber-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 cursor-pointer shadow-2xs hover:border-amber-500 transition-all"
                  >
                    <div className="flex items-center gap-2 truncate">
                      <User className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400 shrink-0" />
                      <span className="truncate">
                        {newItemCustomer ? `👤 ${newItemCustomer}` : '-- اختر أو ابحث عن العميل --'}
                      </span>
                    </div>
                    <ChevronDown className={`w-3.5 h-3.5 text-slate-400 transition-transform ${customerDropdownOpen ? 'rotate-180 text-amber-600' : ''}`} />
                  </div>

                  {/* Dropdown Menu Modal with live filter search */}
                  {customerDropdownOpen && (
                    <div className="absolute top-full mt-1.5 right-0 w-full z-50 bg-white dark:bg-slate-900 rounded-xl border-2 border-amber-400 dark:border-amber-600 shadow-2xl p-2 space-y-2">
                      {/* Search Input Box */}
                      <div className="relative">
                        <Search className="w-3.5 h-3.5 text-amber-600 absolute right-2.5 top-2.5" />
                        <input
                          type="text"
                          autoFocus
                          placeholder="ابحث باسم العميل أو رقم التليفون..."
                          value={customerSearchTerm}
                          onChange={(e) => setCustomerSearchTerm(e.target.value)}
                          className="w-full pr-8 pl-3 py-1.5 text-xs font-bold rounded-lg border border-amber-200 dark:border-slate-700 bg-amber-50/50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-amber-500"
                          onClick={(e) => e.stopPropagation()}
                        />
                      </div>

                      {/* Filtered Customer Options List */}
                      <div className="max-h-56 overflow-y-auto space-y-1 divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                        {/* Option 1: المعرض */}
                        {(!customerSearchTerm || 'المعرض'.includes(customerSearchTerm)) && (
                          <div
                            onClick={() => {
                              handleSelectCustomerForNewItem('المعرض');
                              setCustomerDropdownOpen(false);
                              setCustomerSearchTerm('');
                            }}
                            className="p-2 rounded-lg hover:bg-amber-100 dark:hover:bg-amber-950/60 cursor-pointer flex items-center justify-between font-bold text-amber-950 dark:text-amber-200 transition-colors"
                          >
                            <span className="flex items-center gap-1.5">
                              🏬 <span>المعرض (بضاعة وتغذية المعرض)</span>
                            </span>
                            <span className="text-[10px] bg-amber-200 dark:bg-amber-900 px-1.5 py-0.5 rounded font-black">
                              رئيسي
                            </span>
                          </div>
                        )}

                        {filteredCustomers.length === 0 && customerSearchTerm && (
                          <div className="p-3 text-center text-xs text-slate-500 font-semibold">
                            لم يتم العثور على عميل باسم "{customerSearchTerm}"
                            <div className="mt-1">
                              <button
                                type="button"
                                onClick={() => {
                                  handleSelectCustomerForNewItem(customerSearchTerm);
                                  setCustomerDropdownOpen(false);
                                  setCustomerSearchTerm('');
                                }}
                                className="text-[11px] font-bold text-amber-800 dark:text-amber-400 underline cursor-pointer"
                              >
                                استخدام "{customerSearchTerm}" كعميل جديد
                              </button>
                            </div>
                          </div>
                        )}

                        {filteredCustomers.map((c) => (
                          <div
                            key={c.id}
                            onClick={() => {
                              handleSelectCustomerForNewItem(c.name);
                              setCustomerDropdownOpen(false);
                              setCustomerSearchTerm('');
                            }}
                            className={`p-2 rounded-lg hover:bg-amber-50 dark:hover:bg-slate-800 cursor-pointer flex items-center justify-between transition-colors ${
                              newItemCustomer === c.name ? 'bg-amber-100/70 dark:bg-amber-950/50 font-black text-amber-950 dark:text-amber-300' : 'text-slate-800 dark:text-slate-200'
                            }`}
                          >
                            <div className="truncate">
                              <div className="font-bold flex items-center gap-1.5">
                                <span>👤</span>
                                <span>{c.name}</span>
                              </div>
                              {c.address && (
                                <div className="text-[10px] text-slate-500 truncate max-w-[200px]">
                                  {c.address}
                                </div>
                              )}
                            </div>
                            <span className="text-[10px] font-mono font-bold text-slate-500 bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded">
                              {c.phone || 'بدون هاتف'}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {newItemCustomer && (
                  <button
                    type="button"
                    onClick={() => {
                      const custOrds = orders.filter((o) => o.customer?.name?.trim() === newItemCustomer.trim());
                      if (custOrds.length === 0) {
                        setItems((prev) => [
                          ...prev,
                          {
                            id: `item-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`,
                            customerName: newItemCustomer.trim(),
                            qty: 1,
                            itemName: 'أوردر عميل جديد',
                            specsDetails: 'تفاصيل ومواصفات الأوردر',
                            notes: 'الدهان كماهو بالمعرض',
                            salesperson: 'م/ بشير النجار',
                          },
                        ]);
                        return;
                      }

                      const newItemsToAdd: TruckManifestItem[] = custOrds.map((ord, idx) => ({
                        id: `item-${Date.now()}-${idx}-${Math.random().toString(36).substring(2, 9)}`,
                        customerName: newItemCustomer.trim(),
                        qty: 1,
                        itemName: ord.room_model_code || ord.order_number || 'منتج خشبي',
                        specsDetails: ord.general_specs || 'مواصفات خاصة',
                        notes: ord.job_details?.paint_details || 'الدهان كماهو بالمعرض',
                        salesperson:
                          ord.general_specs?.includes('مروان') ||
                          ord.order_number?.includes('MAZEN') ||
                          newItemCustomer.includes('مازن')
                            ? 'م/ مروان هلال'
                            : ord.general_specs?.includes('بشير')
                            ? 'م/ بشير النجار'
                            : 'م/ محمد عبد الله',
                      }));

                      setItems((prev) => [...prev, ...newItemsToAdd]);
                    }}
                    className="px-3 py-1.5 text-xs font-black text-amber-950 bg-amber-400 hover:bg-amber-300 rounded-xl transition-all shadow-2xs cursor-pointer flex items-center gap-1.5 shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>إضافة كل أوردرات {newItemCustomer} للحمولة</span>
                  </button>
                )}
              </div>
            </div>

            {/* List of customer's active orders if selected */}
            {newItemCustomer && (
              <div className="pt-2 border-t border-amber-200/60 dark:border-slate-700/60">
                {(() => {
                  const custOrds = orders.filter((o) => o.customer?.name?.trim() === newItemCustomer.trim());
                  if (custOrds.length === 0) {
                    return (
                      <p className="text-[11px] font-semibold text-amber-800/80 dark:text-amber-400">
                        لا تتوفر أوامر شغل مسجلة سابقاً لهذا العميل. يمكنك كتابة الأصناف والتفاصيل مباشرة في النموذج أدناه.
                      </p>
                    );
                  }
                  return (
                    <div className="space-y-1.5">
                      <div className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                        أوامر شغل المسجلة لـ ({newItemCustomer}): اضغط على أي أوردر لإضافته مباشرة للحمولة
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {custOrds.map((ord) => (
                          <button
                            key={ord.id}
                            type="button"
                            onClick={() => {
                              const singleItem: TruckManifestItem = {
                                id: `item-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`,
                                customerName: newItemCustomer.trim(),
                                qty: 1,
                                itemName: ord.room_model_code || ord.order_number || 'منتج جديد',
                                specsDetails: ord.general_specs || 'بدون تفاصيل',
                                notes: ord.job_details?.paint_details || 'الدهان كماهو بالمعرض',
                                salesperson:
                                  ord.general_specs?.includes('مروان') ||
                                  ord.order_number?.includes('MAZEN') ||
                                  newItemCustomer.includes('مازن')
                                    ? 'م/ مروان هلال'
                                    : ord.general_specs?.includes('بشير')
                                    ? 'م/ بشير النجار'
                                    : 'م/ محمد عبد الله',
                              };
                              setItems((prev) => [...prev, singleItem]);
                            }}
                            className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-bold bg-white dark:bg-slate-900 border border-amber-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 hover:border-amber-500 hover:bg-amber-100/50 cursor-pointer shadow-2xs transition-all"
                          >
                            <span className="text-amber-700 dark:text-amber-400 font-mono">#{ord.order_number}</span>
                            <span>{ord.room_model_code || 'أوردر'}</span>
                            <span className="text-[10px] text-slate-500 font-normal">({ord.status})</span>
                            <Plus className="w-3.5 h-3.5 text-amber-600" />
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })()}
              </div>
            )}
          </div>

          <form onSubmit={handleAddItem} className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="flex flex-col gap-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Plus className="w-4 h-4 text-amber-800 dark:text-amber-400" />
                  <span className="text-xs font-black text-slate-800 dark:text-slate-200">
                    تصنيف البضائع والمنقولات بالسيارة:
                  </span>
                </div>

                {/* 4 Cargo Operation Types */}
                <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl border border-slate-200 dark:border-slate-700 flex-wrap">
                  <button
                    type="button"
                    onClick={() => {
                      setNewItemType('delivery');
                    }}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      newItemType === 'delivery'
                        ? 'bg-amber-900 text-amber-100 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                    }`}
                  >
                    📦 تسليم عميل
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setNewItemType('showroom');
                      setNewItemCustomer('المعرض الرئيسي');
                      setNewItemSalesperson('م/ بشير النجار');
                    }}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      newItemType === 'showroom'
                        ? 'bg-amber-600 text-white shadow-xs font-extrabold'
                        : 'text-amber-800 dark:text-amber-400 hover:bg-amber-50'
                    }`}
                  >
                    🏢 عروض المعرض
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setNewItemType('accessories');
                    }}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      newItemType === 'accessories'
                        ? 'bg-purple-800 text-white shadow-xs font-extrabold'
                        : 'text-purple-800 dark:text-purple-300 hover:bg-purple-50'
                    }`}
                  >
                    🧩 نواقص وتكميلي
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setNewItemType('return');
                    }}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      newItemType === 'return'
                        ? 'bg-rose-700 text-white shadow-xs font-extrabold'
                        : 'text-rose-700 dark:text-rose-400 hover:bg-rose-50'
                    }`}
                  >
                    🔁 مرتجع للورشة
                  </button>
                </div>
              </div>

              {/* Quick Presets Bar for Showroom Items & Accessories */}
              <div className="p-2.5 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700 flex flex-wrap items-center gap-2 text-xs">
                <span className="font-bold text-slate-500 text-[11px] shrink-0">اختصارات سريعة بنقرة واحدة:</span>

                {/* Showroom Presets */}
                <button
                  type="button"
                  onClick={() => {
                    setNewItemType('showroom');
                    setNewItemCustomer('المعرض الرئيسي');
                    setNewItemName('غرفة نوم رئيسية للعرض بالمعرض');
                    setNewItemQty(1);
                    setNewItemDetails('دولاب 6 ضلفة + سرير كابوتونيه + 2 كمود + تسريحة');
                    setNewItemNotes('تغذية وقواطع عرض المعرض الرئيسي');
                  }}
                  className="px-2 py-1 rounded-lg text-[11px] font-bold bg-amber-100 hover:bg-amber-200 text-amber-950 dark:bg-amber-950 dark:text-amber-200 border border-amber-300 dark:border-amber-800 cursor-pointer"
                >
                  🏢 + عرض غرفة نوم بالمعرض
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setNewItemType('showroom');
                    setNewItemCustomer('المعرض الرئيسي');
                    setNewItemName('طقم انتريه صالة المعرض');
                    setNewItemQty(1);
                    setNewItemDetails('2 كنبة مخصوص + 1 فوتيه للبيع والعرض');
                    setNewItemNotes('الدهان والتنجيد كما هو بكتالوج العرض');
                  }}
                  className="px-2 py-1 rounded-lg text-[11px] font-bold bg-amber-100 hover:bg-amber-200 text-amber-950 dark:bg-amber-950 dark:text-amber-200 border border-amber-300 dark:border-amber-800 cursor-pointer"
                >
                  🏢 + طقم انتريه بالمعرض
                </button>

                {/* Missing Accessories Presets */}
                <button
                  type="button"
                  onClick={() => {
                    setNewItemType('accessories');
                    setNewItemName('نواقص دولاب وسرير (أرجُل ومقابض ومفصلات)');
                    setNewItemQty(1);
                    setNewItemDetails('مقابض ألومنيوم + أرجُل ستانلس + مفصلات هيدروليك');
                    setNewItemNotes('استكمال وتسليم نواقص الأوردر بالعميل/المعرض');
                  }}
                  className="px-2 py-1 rounded-lg text-[11px] font-bold bg-purple-100 hover:bg-purple-200 text-purple-950 dark:bg-purple-950 dark:text-purple-200 border border-purple-300 dark:border-purple-800 cursor-pointer"
                >
                  🧩 + نواقص أرجُل ومقابض ومفصلات
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setNewItemType('accessories');
                    setNewItemName('نواقص تنجيد وخداديات');
                    setNewItemQty(4);
                    setNewItemDetails('خداديات فراري C02 ووسائد تنجيد إضافية');
                    setNewItemNotes('تكميل تنجيد أوردر العميل');
                  }}
                  className="px-2 py-1 rounded-lg text-[11px] font-bold bg-purple-100 hover:bg-purple-200 text-purple-950 dark:bg-purple-950 dark:text-purple-200 border border-purple-300 dark:border-purple-800 cursor-pointer"
                >
                  🧩 + نواقص خداديات ووسائد
                </button>
              </div>

              {/* Quick Customer Select Pills */}
              {customers.length > 0 && (
                <div className="flex items-center gap-1 overflow-x-auto scrollbar-none max-w-md">
                  <span className="text-[10px] text-slate-400 font-bold shrink-0">اختيار سريع:</span>
                  <button
                    type="button"
                    onClick={() => handleSelectCustomerForNewItem('المعرض')}
                    className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-900 hover:bg-amber-200 shrink-0 cursor-pointer"
                  >
                    + المعرض
                  </button>
                  {customers.slice(0, 7).map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => handleSelectCustomerForNewItem(c.name)}
                      className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 dark:bg-slate-800 hover:bg-amber-100 text-slate-700 dark:text-slate-300 shrink-0 cursor-pointer"
                    >
                      {c.name.split(' ')[0]}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 text-xs">
              <div className="sm:col-span-3">
                <input
                  type="text"
                  required
                  placeholder="اسم العميل (أو المعرض)"
                  value={newItemCustomer}
                  onChange={(e) => setNewItemCustomer(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-bold"
                />
              </div>

              <div className="sm:col-span-3">
                <input
                  type="text"
                  required
                  placeholder="اسم المنتج (مثال: مكتبة، ركنة، انتريه...)"
                  value={newItemName}
                  onChange={(e) => setNewItemName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-bold"
                />
              </div>

              {newItemType === 'delivery' ? (
                <div className="sm:col-span-3">
                  <input
                    type="text"
                    placeholder="البيان والتفاصيل (المواصفات)"
                    value={newItemDetails}
                    onChange={(e) => setNewItemDetails(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  />
                </div>
              ) : (
                <div className="sm:col-span-3">
                  <input
                    type="text"
                    placeholder="سبب المرتجع (مثال: صيانة دهان، تعديل مقاس...)"
                    value={newItemReturnReason}
                    onChange={(e) => setNewItemReturnReason(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50/50 dark:bg-rose-950/30 text-rose-950 dark:text-rose-200 font-bold"
                  />
                </div>
              )}

              <div className="sm:col-span-2">
                <input
                  type="text"
                  placeholder="اسم السيلز"
                  value={newItemSalesperson}
                  onChange={(e) => setNewItemSalesperson(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-bold"
                />
              </div>

              <div className="sm:col-span-1">
                <button
                  type="submit"
                  className={`w-full h-full py-2 text-white font-bold rounded-xl flex items-center justify-center cursor-pointer shadow-xs transition-colors ${
                    newItemType === 'return' ? 'bg-rose-700 hover:bg-rose-800' : 'bg-amber-800 hover:bg-amber-900'
                  }`}
                >
                  {newItemType === 'return' ? '+ مرتجع' : '+ إضافة'}
                </button>
              </div>
            </div>

            {/* Common Notes Presets Chips */}
            <div className="flex items-center gap-1.5 flex-wrap pt-1 text-[11px]">
              <span className="text-slate-500 dark:text-slate-400 font-bold">ملاحظات جاهزة:</span>
              {commonNotesPresets.map((note) => (
                <button
                  key={note}
                  type="button"
                  onClick={() => setNewItemNotes(note)}
                  className={`px-2 py-0.5 rounded-lg border text-[10px] font-semibold transition-all cursor-pointer ${
                    newItemNotes === note
                      ? 'bg-amber-200 border-amber-400 text-amber-950 font-bold'
                      : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-amber-50'
                  }`}
                >
                  {note}
                </button>
              ))}
            </div>
          </form>

          {/* Active Items Interactive Table / Manager */}
          {items.length > 0 && (
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-1">
                <span className="text-xs font-black text-slate-800 dark:text-slate-200 flex items-center gap-2">
                  <Sliders className="w-3.5 h-3.5 text-amber-600" />
                  إدارة أصناف الحمولة ({items.length} صنف) - تعديل مباشر:
                </span>
                <span className="text-[10px] text-slate-500 font-bold bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-full">
                  💡 اسحب الجدول لليسار لمشاهدة كافة الأعمدة
                </span>
              </div>

              <div className="relative group/table">
                <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700 max-h-96 overflow-y-auto scrollbar-thin shadow-inner bg-slate-50/30 dark:bg-slate-900/30">
                  <table className="w-full text-right text-xs border-collapse min-w-[900px]">
                    <thead className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-black sticky top-0 z-10 border-b border-slate-200 dark:border-slate-700">
                      <tr>
                        <th className="p-3 text-center w-14">ترتيب</th>
                        <th className="p-3 w-36">العميل</th>
                        <th className="p-3 w-16 text-center">العدد</th>
                        <th className="p-3 w-48">اسم الصنف</th>
                        <th className="p-3">البيان والمواصفات</th>
                        <th className="p-3 w-52">الملاحظات</th>
                        <th className="p-3 w-32">السيلز</th>
                        <th className="p-3 text-center w-28 sticky left-0 bg-slate-100 dark:bg-slate-800 shadow-[-4px_0_8px_rgba(0,0,0,0.05)]">إجراءات</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800 font-medium">
                      {items.map((it, idx) => {
                        const isRet = it.itemType === 'return' || it.notes.includes('مرتجع');
                        return (
                          <tr
                            key={`manager-item-${it.id}-${idx}`}
                            className={`hover:bg-slate-50 dark:hover:bg-slate-800/60 group/row transition-colors ${
                              isRet ? 'bg-rose-50/50 dark:bg-rose-950/20' : ''
                            }`}
                          >
                            <td className="p-2 text-center">
                              <div className="flex flex-col items-center gap-0.5">
                                <button
                                  type="button"
                                  disabled={idx === 0}
                                  onClick={() => handleMoveItem(idx, 'up')}
                                  className="p-1 text-slate-400 hover:text-amber-700 disabled:opacity-20 cursor-pointer active:scale-90 transition-transform"
                                  title="تحريك لأعلى"
                                >
                                  <ChevronUp className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  disabled={idx === items.length - 1}
                                  onClick={() => handleMoveItem(idx, 'down')}
                                  className="p-1 text-slate-400 hover:text-amber-700 disabled:opacity-20 cursor-pointer active:scale-90 transition-transform"
                                  title="تحريك لأسفل"
                                >
                                  <ChevronDown className="w-4 h-4" />
                                </button>
                              </div>
                            </td>

                            <td className="p-2 font-bold">
                              <input
                                type="text"
                                value={it.customerName}
                                onChange={(e) => handleItemFieldChange(it.id, 'customerName', e.target.value)}
                                className="w-full px-2 py-1.5 rounded-lg bg-transparent border border-transparent hover:border-slate-300 focus:border-amber-500 focus:bg-white dark:focus:bg-slate-900 transition-all outline-none"
                              />
                            </td>

                            <td className="p-2 text-center">
                              <input
                                type="number"
                                min={1}
                                value={it.qty}
                                onChange={(e) => handleItemFieldChange(it.id, 'qty', Number(e.target.value) || 1)}
                                className="w-full px-1 py-1.5 text-center font-mono font-bold rounded-lg bg-transparent border border-transparent hover:border-slate-300 focus:border-amber-500 focus:bg-white dark:focus:bg-slate-900 tabular-nums outline-none"
                              />
                            </td>

                            <td className="p-2 font-extrabold text-blue-950 dark:text-blue-300">
                              <div className="flex items-center gap-2">
                                {it.itemType === 'showroom' || it.notes.includes('عروض') ? (
                                  <span className="bg-amber-500 text-amber-950 px-1.5 py-0.5 rounded text-[9px] font-black shrink-0 shadow-sm">
                                    🏢 عروض
                                  </span>
                                ) : it.itemType === 'accessories' || it.notes.includes('نواقص') ? (
                                  <span className="bg-purple-600 text-white px-1.5 py-0.5 rounded text-[9px] font-black shrink-0 shadow-sm">
                                    🧩 نواقص
                                  </span>
                                ) : (it.itemType === 'return' || it.notes.includes('مرتجع')) ? (
                                  <span className="bg-rose-600 text-white px-1.5 py-0.5 rounded text-[9px] font-black shrink-0 shadow-sm">
                                    🔁 مرتجع
                                  </span>
                                ) : null}
                                <input
                                  type="text"
                                  value={it.itemName}
                                  onChange={(e) => handleItemFieldChange(it.id, 'itemName', e.target.value)}
                                  className="w-full px-2 py-1.5 rounded-lg bg-transparent border border-transparent hover:border-slate-300 focus:border-amber-500 focus:bg-white dark:focus:bg-slate-900 transition-all outline-none"
                                />
                              </div>
                            </td>

                            <td className="p-2 text-slate-600 dark:text-slate-300">
                              <input
                                type="text"
                                value={it.specsDetails}
                                onChange={(e) => handleItemFieldChange(it.id, 'specsDetails', e.target.value)}
                                className="w-full px-2 py-1.5 rounded-lg bg-transparent border border-transparent hover:border-slate-300 focus:border-amber-500 focus:bg-white dark:focus:bg-slate-900 transition-all outline-none"
                              />
                            </td>

                            <td className="p-2">
                              <input
                                type="text"
                                value={it.notes}
                                onChange={(e) => handleItemFieldChange(it.id, 'notes', e.target.value)}
                                className={`w-full px-2 py-1.5 rounded-lg bg-transparent border border-transparent hover:border-slate-300 focus:border-amber-500 focus:bg-white dark:focus:bg-slate-900 font-semibold transition-all outline-none ${
                                  isRet ? 'text-rose-700 dark:text-rose-400 font-bold' : ''
                                }`}
                              />
                            </td>

                            <td className="p-2 font-semibold text-slate-700 dark:text-slate-300">
                              <input
                                type="text"
                                value={it.salesperson}
                                onChange={(e) => handleItemFieldChange(it.id, 'salesperson', e.target.value)}
                                className="w-full px-2 py-1.5 rounded-lg bg-transparent border border-transparent hover:border-slate-300 focus:border-amber-500 focus:bg-white dark:focus:bg-slate-900 transition-all outline-none"
                              />
                            </td>

                            <td className="p-2 text-center sticky left-0 bg-white dark:bg-slate-900 group-hover/row:bg-slate-50 dark:group-hover/row:bg-slate-800/60 shadow-[-4px_0_8px_rgba(0,0,0,0.05)] transition-colors">
                              <div className="flex items-center justify-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleDuplicateItem(it)}
                                  className="p-2 text-slate-400 hover:text-amber-700 hover:bg-amber-50 dark:hover:bg-amber-950/40 rounded-lg transition-all cursor-pointer active:scale-90"
                                  title="تكرار هذا الصنف"
                                >
                                  <Copy className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleRemoveItem(it.id)}
                                  className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition-all cursor-pointer active:scale-90"
                                  title="حذف هذا الصنف من البيان"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* PRINTABLE HIGH-FIDELITY TRUCK MANIFEST SHEET - 1-PAGE OR 2-PAGE LARGE A4 */}
      <div className="space-y-3">
        {/* Helper info bar & page mode + density switcher above preview */}
        <div className="no-print bg-gradient-to-r from-emerald-50 via-teal-50 to-amber-50 dark:from-slate-900 dark:via-slate-800 dark:to-slate-900 border border-emerald-300 dark:border-emerald-800/60 rounded-2xl p-3.5 shadow-sm space-y-3">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2.5">
              <span className="w-3 h-3 rounded-full bg-emerald-500 shrink-0 shadow-xs" />
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-black text-emerald-950 dark:text-emerald-200 text-sm">
                    وضع الطباعة والمعاينة (صفحة واحدة أو صفحتين بخط كبير):
                  </span>
                  <span className="px-2 py-0.5 rounded-md text-[11px] font-black bg-emerald-200/80 dark:bg-emerald-900/60 text-emerald-950 dark:text-emerald-200 border border-emerald-300 dark:border-emerald-700">
                    {printPageMode === '2pages' && manifestPageSlices.length === 2
                      ? '📑 وضع الصفحتين — خط كبير واضح (صفحة 1 من 2 + صفحة 2 من 2)'
                      : activeDensity === 'spacious'
                      ? '🔍 صفحة واحدة — ملء مكبر (خط كبير وواضح)'
                      : activeDensity === 'comfortable'
                      ? '📄 صفحة واحدة — مريح متوازن'
                      : activeDensity === 'balanced'
                      ? '⚖️ صفحة واحدة — قياسي مطابق للمصنع'
                      : activeDensity === 'compact'
                      ? '📐 صفحة واحدة — مضغوط ذكي'
                      : '⚡ صفحة واحدة — كثافة قصوى'}
                  </span>
                </div>
                <p className="font-semibold text-slate-600 dark:text-slate-300 mt-0.5">
                  {printPageMode === '2pages' && manifestPageSlices.length === 2
                    ? 'تم توزيع العملاء والأصناف بذكاء على ورقتي A4 منفصلتين بخط كبير وواضح، مع تكرار ترويسة السيارة والسائق وعناوين الأعمدة وأرقام الصفحات (1 من 2 / 2 من 2) وإجمالي موحد في النهاية.'
                    : items.length >= 9
                    ? 'تنبيه خبير: الحمولة تحتوي على أصناف كثيرة؛ يُنصح بالتبديل إلى «صفحتين بخط كبير» لقراءة أوضح للسائق وأمين المخزن.'
                    : 'حجم الخطوط والهوامش مضبوط تلقائياً لملء ورقة A4 واحدة بدون فراغات زائدة.'}{' '}
                  <span className="text-amber-800 dark:text-amber-400 font-mono font-bold">
                    ({items.length} صنف | {groupedCustomerRows.length} عملاء | {totalTextChars} حرف)
                  </span>
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => handlePrintManifest('portrait')}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-black text-amber-950 bg-amber-400 hover:bg-amber-300 shadow-md transition-all cursor-pointer"
                title="طباعة البيان بالوضع المختار حالياً"
              >
                <Printer className="w-4 h-4" />
                <span>
                  {printPageMode === '2pages' && manifestPageSlices.length === 2
                    ? 'طباعة الصفحتين (A4)'
                    : 'طباعة البيان (A4)'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => handlePrintManifest('landscape')}
                className="flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-bold text-slate-800 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                title="طباعة بنمط أفقي عريض"
              >
                <span>أفقي</span>
              </button>
            </div>
          </div>

          {/* Page Count Selector Row (1 Page vs 2 Pages Large Font) */}
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-emerald-200/60 dark:border-slate-700/60 text-xs">
            <span className="text-[11px] font-black text-slate-700 dark:text-slate-300 shrink-0">
              عدد ورقات الطباعة:
            </span>

            <button
              type="button"
              onClick={() => setPrintPageMode('1page')}
              className={`px-3 py-1.5 rounded-lg text-xs font-black transition-all cursor-pointer ${
                printPageMode === '1page'
                  ? 'bg-[#16253B] text-white shadow-xs'
                  : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700 hover:bg-slate-100'
              }`}
            >
              📄 ورقة واحدة (A4 مضغوط)
            </button>

            <button
              type="button"
              onClick={() => setPrintPageMode('2pages')}
              className={`px-3 py-1.5 rounded-lg text-xs font-black transition-all cursor-pointer flex items-center gap-1.5 ${
                printPageMode === '2pages'
                  ? 'bg-amber-600 text-white shadow-xs ring-2 ring-amber-300'
                  : 'bg-white dark:bg-slate-800 text-amber-900 dark:text-amber-300 border border-amber-400 dark:border-amber-700 hover:bg-amber-50'
              }`}
            >
              <span>📑 صفحتين بخط كبير وواضح (1 من 2 / 2 من 2)</span>
              {items.length >= 9 && printPageMode !== '2pages' && (
                <span className="px-1.5 py-0.5 rounded text-[10px] bg-amber-200 text-amber-950 font-black">
                  موصى به
                </span>
              )}
            </button>
          </div>

          {/* Density Mode Selector */}
          {printPageMode === '1page' && (
            <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-emerald-200/60 dark:border-slate-700/60 text-xs">
              <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 shrink-0">
                التحكم اليدوي بحجم الخط وملء الصفحة:
              </span>

              <button
                type="button"
                onClick={() => setDensityOverride('auto')}
                className={`px-2.5 py-1 rounded-lg text-xs font-black transition-all cursor-pointer ${
                  densityOverride === 'auto'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700 hover:bg-emerald-50'
                }`}
              >
                🤖 تأقلم تلقائي ذكي {densityOverride === 'auto' && `(${activeDensity})`}
              </button>

              <button
                type="button"
                onClick={() => setDensityOverride('spacious')}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  densityOverride === 'spacious'
                    ? 'bg-amber-600 text-white font-black shadow-xs'
                    : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700 hover:bg-amber-50'
                }`}
              >
                🔍 تكبير وملء الصفحة (كتابة قليلة)
              </button>

              <button
                type="button"
                onClick={() => setDensityOverride('comfortable')}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  densityOverride === 'comfortable'
                    ? 'bg-amber-600 text-white font-black shadow-xs'
                    : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700 hover:bg-amber-50'
                }`}
              >
                📄 خط مريح متسع
              </button>

              <button
                type="button"
                onClick={() => setDensityOverride('balanced')}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  densityOverride === 'balanced'
                    ? 'bg-amber-600 text-white font-black shadow-xs'
                    : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700 hover:bg-amber-50'
                }`}
              >
                ⚖️ عادي قياسي
              </button>

              <button
                type="button"
                onClick={() => setDensityOverride('compact')}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  densityOverride === 'compact'
                    ? 'bg-amber-600 text-white font-black shadow-xs'
                    : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700 hover:bg-amber-50'
                }`}
              >
                📐 مضغوط (كتابة كثيرة)
              </button>

              <button
                type="button"
                onClick={() => setDensityOverride('micro')}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  densityOverride === 'micro'
                    ? 'bg-amber-600 text-white font-black shadow-xs'
                    : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700 hover:bg-amber-50'
                }`}
              >
                ⚡ أقصى كثافة
              </button>
            </div>
          )}
        </div>

        {/* PRINTABLE CONTAINER */}
        <div className="flex justify-center p-2 sm:p-4 bg-slate-100 dark:bg-slate-950 overflow-x-auto print:block print:p-0 print:bg-white print:overflow-visible">
          {(() => {
            const isTwoPageLayout = manifestPageSlices.length === 2;

            const renderSheet = (slice: ManifestPageSlice, index: number) => {
              const isMulti = slice.totalPages === 2;
              const sheetTitleBadge = isMulti
                ? slice.pageNumber === 1
                  ? 'بيان حمولة العربية (شيت التحميل) — صفحة ( 1 من 2 )'
                  : 'استكمال بيان حمولة العربية (تابع شيت التحميل) — صفحة ( 2 من 2 )'
                : null;
              const yellowCellLabel = isMulti
                ? slice.pageNumber === 1
                  ? 'حمولة العربية (1 / 2)'
                  : 'تابع حمولة العربية (2 / 2)'
                : 'حمولة العربية';

              return (
                <React.Fragment key={`manifest-sheet-${slice.pageNumber}`}>
                  {index > 0 && (
                    <div className="no-print flex items-center justify-center gap-3 my-4">
                      <div className="h-px flex-1 bg-amber-400/70" />
                      <span className="px-4 py-1 rounded-lg bg-[#16253B] text-[#fff200] text-xs font-black shadow-sm">
                        ✂️ فاصل الصفحة — بداية الورقة الثانية (صفحة 2 من 2 من نفس الحمولة)
                      </span>
                      <div className="h-px flex-1 bg-amber-400/70" />
                    </div>
                  )}

                  <div
                    className={`manifest-a4-sheet ${
                      isMulti ? 'manifest-large-font' : ''
                    } bg-white text-black density-${
                      isMulti ? effectiveTwoPageDensity : activeDensity
                    } ${manifestDensity.containerPadding} rounded-none border-2 sm:border-3 border-slate-950 shadow-2xl max-w-[210mm] w-full font-serif text-slate-950 relative flex flex-col justify-between mx-auto md:min-h-[272mm] print:min-h-0 print:block print:shadow-none`}
                    style={{
                      color: '#000000',
                      backgroundColor: '#ffffff',
                      boxSizing: 'border-box',
                    }}
                  >
                    {/* DOCUMENT BODY */}
                    <div className={`manifest-content-wrapper flex-1 flex flex-col print:block ${manifestDensity.spacingY}`}>
                      {/* HIGH-CONTRAST 2-PAGE CONTINUITY BANNER */}
                      {isMulti && sheetTitleBadge && (
                        <div className="manifest-page-badge bg-[#16253B] text-[#fff200] border-2 border-slate-950 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm font-black shrink-0 mb-2">
                          <span>{sheetTitleBadge}</span>
                          <span className="text-white font-bold">
                            سيارة رقم: <span className="font-mono text-[#fff200]">{truckNumber || '-'}</span> | السواق:{' '}
                            <span className="text-[#fff200]">{driverName || '-'}</span> | {tripDate}
                          </span>
                        </div>
                      )}

                      {/* 1. MANIFEST BRAND HEADER TABLE GRID */}
                      <div className="manifest-header-block border-2 border-slate-950 rounded-none overflow-hidden print:overflow-visible shrink-0 mb-2">
                        <div
                          className={`grid grid-cols-12 text-center font-bold border-b-2 border-slate-950 bg-white ${manifestDensity.headerText}`}
                        >
                          <div
                            className={`col-span-3 ${manifestDensity.headerPad} border-l-2 border-slate-950 flex items-center justify-center font-black ${manifestDensity.brandLogoText} font-serif`}
                          >
                            A
                          </div>
                          <div
                            className={`col-span-6 ${manifestDensity.headerPad} border-l-2 border-slate-950 flex items-center justify-center font-extrabold ${manifestDensity.brandTitleText} font-serif`}
                          >
                            Alnajar
                          </div>
                          <div
                            className={`col-span-3 ${manifestDensity.headerPad} flex items-center justify-center font-black ${manifestDensity.brandTitleText} font-serif text-amber-900`}
                          >
                            النجار فيرنتشر
                          </div>
                        </div>

                        {/* Trip Header Metadata Grid */}
                        <div className={`grid grid-cols-12 text-center font-bold bg-white ${manifestDensity.metaRowText}`}>
                          <div
                            className={`col-span-3 border-l-2 border-slate-950 ${manifestDensity.headerPad} flex justify-between items-center px-2`}
                          >
                            <span className="font-extrabold">التاريخ /</span>
                            <span className="font-mono font-black dir-ltr">{tripDate}</span>
                          </div>

                          <div
                            className={`col-span-3 border-l-2 border-slate-950 ${manifestDensity.headerPad} flex items-center justify-center font-black bg-[#fff200] text-black`}
                          >
                            {yellowCellLabel}
                          </div>

                          <div
                            className={`col-span-3 border-l-2 border-slate-950 ${manifestDensity.headerPad} flex items-center justify-center font-black`}
                          >
                            {tripDay}
                          </div>

                          <div className={`col-span-3 ${manifestDensity.headerPad} flex justify-between items-center px-2`}>
                            <span className="font-extrabold">اليوم :</span>
                            <span className="font-bold">{tripDay}</span>
                          </div>
                        </div>

                        <div
                          className={`grid grid-cols-12 text-center font-bold border-t-2 border-slate-950 bg-white ${manifestDensity.metaRowText}`}
                        >
                          <div
                            className={`col-span-3 border-l-2 border-slate-950 ${manifestDensity.headerPad} flex justify-between items-center px-2`}
                          >
                            <span className="font-extrabold">اسم السواق :</span>
                            <span className="font-black text-blue-950">{driverName}</span>
                          </div>

                          <div
                            className={`col-span-3 border-l-2 border-slate-950 ${manifestDensity.headerPad} flex items-center justify-center font-black font-mono`}
                          >
                            {truckNumber}
                          </div>

                          <div className={`col-span-6 ${manifestDensity.headerPad} flex justify-between items-center px-3`}>
                            <span className="font-extrabold">رقم العربية :</span>
                            <span className="font-mono font-black">{truckNumber}</span>
                          </div>
                        </div>
                      </div>

                      {/* 2. CARGO MANIFEST TABLE */}
                      <div className="manifest-table-wrapper flex-1 flex flex-col print:block border-2 border-slate-950 rounded-none overflow-hidden print:overflow-visible">
                        <table className="w-full text-center border-collapse flex-1 h-full print:h-auto print:flex-none">
                          <thead>
                            <tr className="bg-[#fff200] text-black font-black border-b-2 border-slate-950">
                              <th className={`${manifestDensity.tableTh} border-l-2 border-slate-950 w-2/12`}>اسم العميل</th>
                              <th className={`${manifestDensity.tableTh} border-l-2 border-slate-950 w-[5%]`}>م</th>
                              <th className={`${manifestDensity.tableTh} border-l-2 border-slate-950 w-3/12`}>الاسم</th>
                              <th className={`${manifestDensity.tableTh} border-l-2 border-slate-950 w-3/12`}>البيان</th>
                              <th className={`${manifestDensity.tableTh} border-l-2 border-slate-950 w-2/12`}>ملاحظات</th>
                              <th className={`${manifestDensity.tableTh} w-2/12`}>اسم السيلز</th>
                            </tr>
                          </thead>

                          <tbody className="divide-y-2 divide-slate-950 font-bold h-full print:h-auto">
                            {slice.groups.map((group, groupIdx) => {
                              const isExhibition = group.customerName.trim() === 'المعرض';

                              return (
                                <React.Fragment key={`sheet-${slice.pageNumber}-group-${groupIdx}-${group.customerName}`}>
                                  {group.itemsList.map((item, itemIdx) => {
                                    const isFirstRowOfGroup = itemIdx === 0;

                                    return (
                                      <tr
                                        key={`manifest-item-p${slice.pageNumber}-${item.id}-${itemIdx}`}
                                        className={`border-b border-slate-950 ${manifestDensity.minRowHeight} ${
                                          isExhibition ? 'bg-amber-100/90 font-extrabold' : 'bg-white hover:bg-slate-50'
                                        }`}
                                        style={{ pageBreakInside: 'avoid', breakInside: 'avoid' }}
                                      >
                                        {isFirstRowOfGroup && (
                                          <td
                                            rowSpan={group.itemsList.length}
                                            className={`${manifestDensity.tableTd} ${manifestDensity.custName} border-l-2 border-slate-950 align-middle ${
                                              isExhibition ? 'bg-[#fff200] text-black font-black' : 'bg-[#ffffcc]'
                                            }`}
                                          >
                                            <div>{group.customerName}</div>
                                            {group.isContinuationChunk && (
                                              <div className="text-[11px] font-black text-amber-900 mt-1 border-t border-amber-700/40 pt-0.5">
                                                (تابع من صفحة 1)
                                              </div>
                                            )}
                                          </td>
                                        )}

                                        <td
                                          className={`${manifestDensity.tableTd} border-l-2 border-slate-950 font-mono font-bold align-middle`}
                                        >
                                          {item.qty}
                                        </td>

                                        <td
                                          className={`${manifestDensity.tableTd} border-l-2 border-slate-950 text-right pr-2 font-extrabold align-middle text-blue-950`}
                                        >
                                          {item.itemType === 'showroom' || item.notes.includes('عروض') ? (
                                            <span className="inline-block bg-amber-200 text-amber-950 px-1 py-0.2 rounded text-[10px] font-black me-1 border border-amber-400">
                                              🏢 عروض المعرض
                                            </span>
                                          ) : item.itemType === 'accessories' || item.notes.includes('نواقص') ? (
                                            <span className="inline-block bg-purple-200 text-purple-950 px-1 py-0.2 rounded text-[10px] font-black me-1 border border-purple-400">
                                              🧩 نواقص وتكميلي
                                            </span>
                                          ) : item.itemType === 'return' || item.notes.includes('مرتجع') ? (
                                            <span className="inline-block bg-rose-200 text-rose-950 px-1 py-0.2 rounded text-[10px] font-black me-1 border border-rose-400">
                                              🔁 مرتجع
                                            </span>
                                          ) : null}
                                          {item.itemName}
                                        </td>

                                        <td
                                          className={`${manifestDensity.tableTd} border-l-2 border-slate-950 text-right pr-2 font-semibold leading-snug align-middle`}
                                        >
                                          {item.specsDetails || '-'}
                                        </td>

                                        <td
                                          className={`${manifestDensity.tableTd} border-l-2 border-slate-950 text-center font-bold align-middle ${
                                            item.itemType === 'return' || item.notes.includes('مرتجع')
                                              ? 'bg-rose-100 text-rose-950 font-black'
                                              : ''
                                          }`}
                                        >
                                          {item.notes}
                                        </td>

                                        {isFirstRowOfGroup && (
                                          <td
                                            rowSpan={group.itemsList.length}
                                            className={`${manifestDensity.tableTd} font-bold align-middle bg-amber-50/50`}
                                          >
                                            {group.salesperson}
                                          </td>
                                        )}
                                      </tr>
                                    );
                                  })}
                                </React.Fragment>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    {/* CONTINUATION / GRAND TOTAL BAR + SIGN-OFF FOOTER */}
                    <div
                      className={`manifest-footer border-t-2 border-slate-950 mt-auto flex flex-col gap-2 font-bold text-slate-900 ${manifestDensity.footerPad}`}
                      style={{ pageBreakInside: 'avoid', breakInside: 'avoid' }}
                    >
                      {isMulti && slice.pageNumber === 1 && (
                        <div className="bg-[#fff200] text-black border border-slate-950 px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm font-black">
                          <span>
                            ◀ يُستكمل باقي حمولة السيارة ({truckNumber}) في الصفحة التالية (صفحة 2 من 2)
                          </span>
                          <span>
                            محتوى صفحة 1: {slice.itemsCount} صنف ({slice.piecesCount} قطعة) — {slice.customersCount} جهة
                          </span>
                        </div>
                      )}

                      {isMulti && slice.pageNumber === 2 && (
                        <div className="bg-[#fff200] text-black border border-slate-950 px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm font-black">
                          <span>
                            ✅ إجمالي حمولة العربية الكلي (صفحة 1 + صفحة 2): {manifestStats.totalQty} قطعة ({items.length} صنف لـ {groupedCustomerRows.length} جهات تسليم)
                          </span>
                          <span>
                            محتوى صفحة 2: {slice.itemsCount} صنف ({slice.piecesCount} قطعة)
                          </span>
                        </div>
                      )}

                      <div className="flex items-center justify-between gap-4">
                        <div>
                          توقيع أمين المخزن / المصنع : ...................................
                        </div>
                        <div>
                          {isMulti && slice.pageNumber === 1
                            ? 'اعتماد ومراجعة صفحة (1 / 2) : ........................'
                            : isMulti && slice.pageNumber === 2
                            ? `توقيع السواق بالاستلام الكامل (صفحة 1 و 2) : `
                            : 'توقيع السواق الاستلام : '}
                          {(!isMulti || slice.pageNumber === 2) && (
                            <span className="font-extrabold text-slate-950">{driverName}</span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                </React.Fragment>
              );
            };

            if (!isTwoPageLayout) {
              const singleSlice = manifestPageSlices[0];
              const isExhibitionSingle = false;
              void isExhibitionSingle;
              return (
                <div
                  id="printable-truck-manifest"
                  className={`bg-white text-black density-${activeDensity} ${manifestDensity.containerPadding} rounded-none border-2 sm:border-3 border-slate-950 shadow-2xl max-w-[210mm] w-full font-serif text-slate-950 relative flex flex-col justify-between my-auto md:min-h-[272mm] print:min-h-0 print:block print:shadow-none`}
                  style={{
                    color: '#000000',
                    backgroundColor: '#ffffff',
                    boxSizing: 'border-box',
                  }}
                >
                  {/* DOCUMENT BODY */}
                  <div className={`manifest-content-wrapper flex-1 flex flex-col print:block ${manifestDensity.spacingY}`}>
                    {/* 1. MANIFEST BRAND HEADER TABLE GRID */}
                    <div className="manifest-header-block border-2 border-slate-950 rounded-none overflow-hidden print:overflow-visible shrink-0 mb-2">
                      <div
                        className={`grid grid-cols-12 text-center font-bold border-b-2 border-slate-950 bg-white ${manifestDensity.headerText}`}
                      >
                        <div
                          className={`col-span-3 ${manifestDensity.headerPad} border-l-2 border-slate-950 flex items-center justify-center font-black ${manifestDensity.brandLogoText} font-serif`}
                        >
                          A
                        </div>
                        <div
                          className={`col-span-6 ${manifestDensity.headerPad} border-l-2 border-slate-950 flex items-center justify-center font-extrabold ${manifestDensity.brandTitleText} font-serif`}
                        >
                          Alnajar
                        </div>
                        <div
                          className={`col-span-3 ${manifestDensity.headerPad} flex items-center justify-center font-black ${manifestDensity.brandTitleText} font-serif text-amber-900`}
                        >
                          النجار فيرنتشر
                        </div>
                      </div>

                      <div className={`grid grid-cols-12 text-center font-bold bg-white ${manifestDensity.metaRowText}`}>
                        <div
                          className={`col-span-3 border-l-2 border-slate-950 ${manifestDensity.headerPad} flex justify-between items-center px-2`}
                        >
                          <span className="font-extrabold">التاريخ /</span>
                          <span className="font-mono font-black dir-ltr">{tripDate}</span>
                        </div>

                        <div
                          className={`col-span-3 border-l-2 border-slate-950 ${manifestDensity.headerPad} flex items-center justify-center font-black bg-[#fff200] text-black`}
                        >
                          حمولة العربية
                        </div>

                        <div
                          className={`col-span-3 border-l-2 border-slate-950 ${manifestDensity.headerPad} flex items-center justify-center font-black`}
                        >
                          {tripDay}
                        </div>

                        <div className={`col-span-3 ${manifestDensity.headerPad} flex justify-between items-center px-2`}>
                          <span className="font-extrabold">اليوم :</span>
                          <span className="font-bold">{tripDay}</span>
                        </div>
                      </div>

                      <div
                        className={`grid grid-cols-12 text-center font-bold border-t-2 border-slate-950 bg-white ${manifestDensity.metaRowText}`}
                      >
                        <div
                          className={`col-span-3 border-l-2 border-slate-950 ${manifestDensity.headerPad} flex justify-between items-center px-2`}
                        >
                          <span className="font-extrabold">اسم السواق :</span>
                          <span className="font-black text-blue-950">{driverName}</span>
                        </div>

                        <div
                          className={`col-span-3 border-l-2 border-slate-950 ${manifestDensity.headerPad} flex items-center justify-center font-black font-mono`}
                        >
                          {truckNumber}
                        </div>

                        <div className={`col-span-6 ${manifestDensity.headerPad} flex justify-between items-center px-3`}>
                          <span className="font-extrabold">رقم العربية :</span>
                          <span className="font-mono font-black">{truckNumber}</span>
                        </div>
                      </div>
                    </div>

                    {/* 2. CARGO MANIFEST TABLE */}
                    <div className="manifest-table-wrapper flex-1 flex flex-col print:block border-2 border-slate-950 rounded-none overflow-hidden print:overflow-visible">
                      <table className="w-full text-center border-collapse flex-1 h-full print:h-auto print:flex-none">
                        <thead>
                          <tr className="bg-[#fff200] text-black font-black border-b-2 border-slate-950">
                            <th className={`${manifestDensity.tableTh} border-l-2 border-slate-950 w-2/12`}>اسم العميل</th>
                            <th className={`${manifestDensity.tableTh} border-l-2 border-slate-950 w-[5%]`}>م</th>
                            <th className={`${manifestDensity.tableTh} border-l-2 border-slate-950 w-3/12`}>الاسم</th>
                            <th className={`${manifestDensity.tableTh} border-l-2 border-slate-950 w-3/12`}>البيان</th>
                            <th className={`${manifestDensity.tableTh} border-l-2 border-slate-950 w-2/12`}>ملاحظات</th>
                            <th className={`${manifestDensity.tableTh} w-2/12`}>اسم السيلز</th>
                          </tr>
                        </thead>

                        <tbody className="divide-y-2 divide-slate-950 font-bold h-full print:h-auto">
                          {singleSlice.groups.map((group, groupIdx) => {
                            const isExhibition = group.customerName.trim() === 'المعرض';

                            return (
                              <React.Fragment key={`group-${groupIdx}-${group.customerName}`}>
                                {group.itemsList.map((item, itemIdx) => {
                                  const isFirstRowOfGroup = itemIdx === 0;

                                  return (
                                    <tr
                                      key={`manifest-item-${item.id}-${itemIdx}`}
                                      className={`border-b border-slate-950 ${manifestDensity.minRowHeight} ${
                                        isExhibition ? 'bg-amber-100/90 font-extrabold' : 'bg-white hover:bg-slate-50'
                                      }`}
                                      style={{ pageBreakInside: 'avoid', breakInside: 'avoid' }}
                                    >
                                      {isFirstRowOfGroup && (
                                        <td
                                          rowSpan={group.itemsList.length}
                                          className={`${manifestDensity.tableTd} ${manifestDensity.custName} border-l-2 border-slate-950 align-middle ${
                                            isExhibition ? 'bg-[#fff200] text-black font-black' : 'bg-[#ffffcc]'
                                          }`}
                                        >
                                          {group.customerName}
                                        </td>
                                      )}

                                      <td
                                        className={`${manifestDensity.tableTd} border-l-2 border-slate-950 font-mono font-bold align-middle`}
                                      >
                                        {item.qty}
                                      </td>

                                      <td
                                        className={`${manifestDensity.tableTd} border-l-2 border-slate-950 text-right pr-2 font-extrabold align-middle text-blue-950`}
                                      >
                                        {item.itemType === 'showroom' || item.notes.includes('عروض') ? (
                                          <span className="inline-block bg-amber-200 text-amber-950 px-1 py-0.2 rounded text-[9px] font-black me-1 border border-amber-400">
                                            🏢 عروض المعرض
                                          </span>
                                        ) : item.itemType === 'accessories' || item.notes.includes('نواقص') ? (
                                          <span className="inline-block bg-purple-200 text-purple-950 px-1 py-0.2 rounded text-[9px] font-black me-1 border border-purple-400">
                                            🧩 نواقص وتكميلي
                                          </span>
                                        ) : item.itemType === 'return' || item.notes.includes('مرتجع') ? (
                                          <span className="inline-block bg-rose-200 text-rose-950 px-1 py-0.2 rounded text-[9px] font-black me-1 border border-rose-400">
                                            🔁 مرتجع
                                          </span>
                                        ) : null}
                                        {item.itemName}
                                      </td>

                                      <td
                                        className={`${manifestDensity.tableTd} border-l-2 border-slate-950 text-right pr-2 font-semibold leading-snug align-middle`}
                                      >
                                        {item.specsDetails || '-'}
                                      </td>

                                      <td
                                        className={`${manifestDensity.tableTd} border-l-2 border-slate-950 text-center font-bold align-middle ${
                                          item.itemType === 'return' || item.notes.includes('مرتجع')
                                            ? 'bg-rose-100 text-rose-950 font-black'
                                            : ''
                                        }`}
                                      >
                                        {item.notes}
                                      </td>

                                      {isFirstRowOfGroup && (
                                        <td
                                          rowSpan={group.itemsList.length}
                                          className={`${manifestDensity.tableTd} font-bold align-middle bg-amber-50/50`}
                                        >
                                          {group.salesperson}
                                        </td>
                                      )}
                                    </tr>
                                  );
                                })}
                              </React.Fragment>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* FOOTER SIGN-OFF */}
                  <div
                    className={`manifest-footer border-t border-slate-400 mt-auto flex items-center justify-between font-bold text-slate-800 ${manifestDensity.footerPad}`}
                    style={{ pageBreakInside: 'avoid', breakInside: 'avoid' }}
                  >
                    <div>توقيع أمين المخزن / المصنع : ...................................</div>
                    <div>
                      توقيع السواق الاستلام : <span className="font-extrabold text-slate-950">{driverName}</span>
                    </div>
                  </div>
                </div>
              );
            }

            return (
              <div
                id="printable-truck-manifest"
                className="manifest-two-page-container w-full max-w-[210mm] flex flex-col gap-6 print:block print:gap-0"
              >
                {manifestPageSlices.map((slice, idx) => renderSheet(slice, idx))}
              </div>
            );
          })()}
        </div>
      </div>
    </div>
  );
};
