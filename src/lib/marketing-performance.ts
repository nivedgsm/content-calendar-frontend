export type UploadedMarketingImage = { imageUrl: string; imagePublicId: string };

type MarketingImage = Omit<UploadedMarketingImage, 'imagePublicId'> & {
  id: string;
  imagePublicId: string | null;
};

export type MarketingActivity = {
  id: string;
  clientId: string;
  creativeName: string;
  platform: string;
  uploadedAt: string;
  spendRupees: string | number;
  fixedDailySpendRupees?: string | number | null;
  location: string | null;
  showDailySpendToClient: boolean;
  totalImpressions: number | null;
  totalReach: number | null;
  totalResult: string | null;
  costPerResult: string | number | null;
  takenDownAt: string | null;
  imageUrl: string | null;
  imagePublicId: string | null;
  images?: MarketingImage[];
  notes: string | null;
  client?: { id: string; name: string; color: string };
};

export const adSpendGstNotice = '*Please note that the ad spend mentioned is exclusive of GST. An additional 18% GST will be applicable on the advertising spend';

export function marketingImageUrls(item: MarketingActivity) {
  return [...new Set([
    ...(item.imageUrl ? [item.imageUrl] : []),
    ...(item.images ?? []).map(image => image.imageUrl),
  ])];
}

export function marketingImageThumbnail(url: string | undefined): string | undefined {
  if (!url) return undefined;
  let asset: URL;
  try { asset = new URL(url); }
  catch { return undefined; }
  if (asset.origin !== 'https://res.cloudinary.com') return undefined;

  const original = /^\/(\w[\w-]*)\/image\/upload\/(v\d+\/.+)$/.exec(asset.pathname);
  if (!original) return undefined;

  const [, cloudName, assetPath] = original;
  asset.pathname = '/' + cloudName + '/image/upload/c_limit,h_112,w_112/f_jpg,pg_1,q_auto/' + assetPath;
  return asset.href;
}

export const marketingCurrency = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 });
const count = new Intl.NumberFormat('en-IN');

const dayIndex = (date: Date) => Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000;

export function marketingPeriodSpend(item: MarketingActivity, from: Date, until: Date, now: Date) {
  const start = new Date(item.uploadedAt);
  const end = item.takenDownAt ? new Date(item.takenDownAt) : now;
  if (end < start || !Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime())) return 0;

  const firstDay = dayIndex(start);
  const lastDay = dayIndex(end);
  const overlapDays = Math.max(0, Math.min(lastDay + 1, dayIndex(until)) - Math.max(firstDay, dayIndex(from)));
  return Number(item.spendRupees) * overlapDays / (lastDay - firstDay + 1);
}

export function campaignDays(uploadedAt: string, takenDownAt: string | null, now: Date) {
  const start = new Date(uploadedAt);
  const end = takenDownAt ? new Date(takenDownAt) : now;
  if (end < start || !Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime())) return 0;
  return dayIndex(end) - dayIndex(start) + 1;
}

export function dailySpend(item: MarketingActivity, now: Date) {
  if (item.fixedDailySpendRupees != null) return marketingCurrency.format(Number(item.fixedDailySpendRupees));

  const spend = item.spendRupees;
  const days = campaignDays(item.uploadedAt, item.takenDownAt, now);
  return spend === '' || days === 0 ? '\u2014' : marketingCurrency.format(Number(spend) / days);
}

export function canSeeDailySpend(item: MarketingActivity, canManage: boolean) {
  return canManage || item.showDailySpendToClient !== false;
}

export function formatMarketingMetrics(item: MarketingActivity, now: Date, canManage = false) {
  const metrics = [
    ['Total impressions', item.totalImpressions == null ? '—' : count.format(item.totalImpressions)],
    ['Total reach', item.totalReach == null ? '—' : count.format(item.totalReach)],
    ['Total result', item.totalResult || '—'],
    ['Location', item.location || '\u2014'],
    ['Cost per result', item.costPerResult == null ? '—' : marketingCurrency.format(Number(item.costPerResult))],
  ];
  if (canSeeDailySpend(item, canManage)) {
    metrics.unshift(['Daily spend', dailySpend(item, now)]);
  }
  return metrics;
}

export function marketingReportCsv(items: MarketingActivity[], now: Date, canManage: boolean, periodSpend?: (item: MarketingActivity) => number) {
  const rows = [
    ['Client', 'Creative', 'Platform', 'Location', 'Uploaded at', 'Taken down at', periodSpend ? 'Estimated period spend (INR)' : 'Total spend (INR)',
      'Daily spend', 'Total impressions', 'Total reach', 'Total result', 'Cost per result (INR)'],
    ...items.map(item => [
      item.client?.name, item.creativeName, item.platform, item.location, item.uploadedAt, item.takenDownAt,
      periodSpend ? periodSpend(item).toFixed(2) : item.spendRupees, canSeeDailySpend(item, canManage)
        ? dailySpend(item, now) : '',
      item.totalImpressions, item.totalReach, item.totalResult, item.costPerResult,
    ]),
  ];
  return rows.map(row => row.map(value => {
    const text = String(value ?? '');
    const safe = /^(?:[\t\r\n]|\s*[=+@-])/.test(text) ? "'" + text : text;
    return '"' + safe.replaceAll('"', '""') + '"';
  }).join(',')).join('\r\n');
}
