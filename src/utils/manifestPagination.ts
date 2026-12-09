import { TruckManifestItem } from '../types';

export interface ManifestCustomerGroup {
  customerName: string;
  salesperson: string;
  itemsList: TruckManifestItem[];
  isContinuationChunk?: boolean;
}

export interface ManifestPageSlice {
  pageNumber: 1 | 2;
  totalPages: 1 | 2;
  groups: ManifestCustomerGroup[];
  itemsCount: number;
  piecesCount: number;
  customersCount: number;
}

export type ManifestPrintPageMode = '1page' | '2pages';

export function computeManifestItemWeight(item: TruckManifestItem): number {
  const chars =
    (item.customerName?.length || 0) +
    (item.itemName?.length || 0) +
    (item.specsDetails?.length || 0) +
    (item.notes?.length || 0);
  // Base row weight + proportional wrapping weight
  return 100 + Math.ceil(chars * 0.9);
}

export function computeManifestGroupWeight(group: ManifestCustomerGroup): number {
  return group.itemsList.reduce((sum, it) => sum + computeManifestItemWeight(it), 0);
}

function summarizeSlice(
  pageNumber: 1 | 2,
  totalPages: 1 | 2,
  groups: ManifestCustomerGroup[]
): ManifestPageSlice {
  let itemsCount = 0;
  let piecesCount = 0;
  const distinctCustomers = new Set<string>();

  for (const grp of groups) {
    distinctCustomers.add(grp.customerName.trim());
    for (const item of grp.itemsList) {
      itemsCount += 1;
      piecesCount += Number(item.qty) || 1;
    }
  }

  return {
    pageNumber,
    totalPages,
    groups,
    itemsCount,
    piecesCount,
    customersCount: distinctCustomers.size,
  };
}

/**
 * Splits grouped customer cargo rows into 1 or 2 balanced A4 pages.
 * - Preserves customer rowSpan blocks intact whenever there are >= 2 customer groups.
 * - When there is only 1 customer group with >= 2 items, cleanly splits its items into
 *   Page 1 and Page 2 (marking Page 2 as a continuation chunk of the same customer).
 * - If total items <= 1, returns 1 page so no empty trailing page is printed.
 */
export function buildManifestPageSlices(
  groups: ManifestCustomerGroup[],
  pageMode: ManifestPrintPageMode
): ManifestPageSlice[] {
  const totalItems = groups.reduce((sum, g) => sum + g.itemsList.length, 0);

  if (pageMode === '1page' || totalItems <= 1) {
    return [summarizeSlice(1, 1, groups)];
  }

  // Single large customer group with >= 2 items: split items cleanly near half weight
  if (groups.length === 1) {
    const onlyGroup = groups[0];
    const itemWeights = onlyGroup.itemsList.map(computeManifestItemWeight);
    const totalWeight = itemWeights.reduce((a, b) => a + b, 0);
    const targetHalf = totalWeight / 2;

    let bestSplitIdx = 1;
    let bestDiff = Infinity;
    let running = 0;

    for (let i = 0; i < onlyGroup.itemsList.length - 1; i++) {
      running += itemWeights[i];
      const diff = Math.abs(targetHalf - running);
      if (diff < bestDiff) {
        bestDiff = diff;
        bestSplitIdx = i + 1;
      }
    }

    const page1Group: ManifestCustomerGroup = {
      ...onlyGroup,
      itemsList: onlyGroup.itemsList.slice(0, bestSplitIdx),
      isContinuationChunk: false,
    };
    const page2Group: ManifestCustomerGroup = {
      ...onlyGroup,
      itemsList: onlyGroup.itemsList.slice(bestSplitIdx),
      isContinuationChunk: true,
    };

    return [
      summarizeSlice(1, 2, [page1Group]),
      summarizeSlice(2, 2, [page2Group]),
    ];
  }

  // Multiple customer groups: choose the group boundary closest to 50% weight
  const groupWeights = groups.map(computeManifestGroupWeight);
  const totalWeight = groupWeights.reduce((a, b) => a + b, 0);
  const targetHalf = totalWeight / 2;

  let bestSplitIdx = 1;
  let bestDiff = Infinity;
  let running = 0;

  for (let i = 0; i < groups.length - 1; i++) {
    running += groupWeights[i];
    const diff = Math.abs(targetHalf - running);
    if (diff < bestDiff) {
      bestDiff = diff;
      bestSplitIdx = i + 1;
    }
  }

  const page1Groups = groups.slice(0, bestSplitIdx);
  const page2Groups = groups.slice(bestSplitIdx);

  return [
    summarizeSlice(1, 2, page1Groups),
    summarizeSlice(2, 2, page2Groups),
  ];
}
