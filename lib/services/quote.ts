import { DEFAULT_EXCLUSIONS, type PricebookItem, type QuickEstimate } from "@/lib/types";
import { money } from "@/lib/utils";

const DEFAULT_TIER_RATE: Record<string, number> = {
  basic: 2_800_000,
  standard: 3_300_000,
  premium: 4_200_000
};

const PACKAGE_MULTIPLIER: Record<string, number> = {
  basic: 0.95,
  standard: 1,
  premium: 1.15
};

export function calculateQuickEstimate(input: {
  projectId: string;
  areaM2: number;
  packageTier: string;
  roomAddOns: string[];
  pricebookItems: PricebookItem[];
}): QuickEstimate {
  const tier = input.packageTier.toLowerCase();
  const tierItem = input.pricebookItems.find((item) => item.itemType === "tier_rate" && item.code === tier);
  const tierRate = tierItem?.priceValue ?? DEFAULT_TIER_RATE[tier] ?? DEFAULT_TIER_RATE.standard;

  const addOnMap = new Map(
    input.pricebookItems.filter((item) => item.itemType === "addon").map((item) => [item.code.toLowerCase(), item.priceValue])
  );

  const addOnTotal = input.roomAddOns.reduce((total, addon) => total + (addOnMap.get(addon.toLowerCase()) ?? 0), 0);
  const baseSubtotal = input.areaM2 * tierRate;
  const subtotal = money(baseSubtotal + addOnTotal);

  const multiplier = PACKAGE_MULTIPLIER[tier] ?? PACKAGE_MULTIPLIER.standard;
  const rangeMin = money(subtotal * (0.9 * multiplier));
  const rangeMax = money(subtotal * (1.1 * multiplier));

  return {
    projectId: input.projectId,
    areaM2: input.areaM2,
    packageTier: tier,
    roomAddOns: input.roomAddOns,
    subtotal,
    exclusions: DEFAULT_EXCLUSIONS,
    rangeMin,
    rangeMax,
    disclaimerVi:
      "Báo giá nhanh chỉ mang tính ước lượng theo diện tích và gói lựa chọn. Giá cuối cùng sẽ được chốt sau khi xác nhận vật liệu, kích thước, hiện trạng và hạng mục chi tiết."
  };
}
