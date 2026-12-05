export const LINE_LABELS = ['ITEM', 'TOTAL', 'DISCOUNT', 'NOISE'] as const;
export type LineLabel = (typeof LINE_LABELS)[number];

export interface LineFeatureContext {
  yNorm: number;
  isAfterTotal: boolean;
}

export const NUMERIC_FEATURE_NAMES = [
  'bias',
  'yNorm',
  'yNormSq',
  'isTopHeader',
  'isBottomFooter',
  'isAfterTotal',
  'hasPriceAtEnd',
  'hasCurrencySymbol',
  'hasDecimalPrice',
  'hasNegativeOrParens',
  'hasMultiplier',
  'digitRatio',
  'alphaRatio',
  'upperRatio',
  'hasLongDigitSeq',
  'hasDateOrTime',
  'wordCountNorm',
  'charLenNorm',
] as const;

export function extractNumericFeatures(text: string, ctx: LineFeatureContext): number[] {
  const trimmed = (text || '').trim();
  const len = Math.max(1, trimmed.length);
  const yNorm = Math.max(0, Math.min(1, Number.isFinite(ctx.yNorm) ? ctx.yNorm : 0.5));

  let digits = 0;
  let alphas = 0;
  let uppers = 0;
  for (let i = 0; i < trimmed.length; i++) {
    const code = trimmed.charCodeAt(i);
    if (code >= 48 && code <= 57) digits++;
    else if (code >= 65 && code <= 90) {
      alphas++;
      uppers++;
    } else if (code >= 97 && code <= 122) {
      alphas++;
    }
  }

  const words = trimmed.split(/\s+/).filter(Boolean);
  const hasPriceAtEnd = /(?:[₱\$]|PHP|Php)?\s*-?(?:\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)(?:\s*(?:NV|VAT|[VEZTAB*]))?$/i.test(trimmed) ? 1 : 0;
  const hasCurrencySymbol = /[₱\$€£¥]|(?:^|\s)(?:PHP|Php|Rp|RM|USD)(?:\s|$)/.test(trimmed) ? 1 : 0;
  const hasDecimalPrice = /\b\d[\d,]*\.\d{2}\b/.test(trimmed) ? 1 : 0;
  const hasNegativeOrParens = /(?:^|\s)-\s*\d|\(\s*\d[\d,.]*\s*\)/.test(trimmed) ? 1 : 0;
  const hasMultiplier = /\b\d{1,3}\s*[xX@*]\s*\d[\d,.]*/.test(trimmed) ? 1 : 0;
  const hasLongDigitSeq = /\b\d{8,}\b|\b\d{4}[-\s]\d{4}[-\s]\d{4}/.test(trimmed) ? 1 : 0;
  const hasDateOrTime = /\b\d{1,4}[-/]\d{1,2}[-/]\d{1,4}\b|\b\d{1,2}:\d{2}(?::\d{2})?\s*(?:am|pm)?\b/i.test(trimmed) ? 1 : 0;

  return [
    1,
    yNorm,
    yNorm * yNorm,
    yNorm <= 0.2 ? 1 : 0,
    yNorm >= 0.72 ? 1 : 0,
    ctx.isAfterTotal ? 1 : 0,
    hasPriceAtEnd,
    hasCurrencySymbol,
    hasDecimalPrice,
    hasNegativeOrParens,
    hasMultiplier,
    digits / len,
    alphas / len,
    alphas > 0 ? uppers / alphas : 0,
    hasLongDigitSeq,
    hasDateOrTime,
    Math.min(1, words.length / 8),
    Math.min(1, len / 48),
  ];
}

export function tokenizeLine(text: string): string[] {
  const lower = (text || '').toLowerCase();
  const rawTokens = lower.match(/[a-z]{2,}[a-z0-9]*|[%₱#]/g) || [];
  const unique = new Set<string>();
  for (const t of rawTokens) {
    if (t.length <= 24) {
      unique.add(t);
    }
  }
  return Array.from(unique);
}
