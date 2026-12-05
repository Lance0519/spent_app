import { classifyReceiptLine } from './ReceiptLineClassifier';

export interface BoundingFrame {
  top: number;
  left: number;
  width: number;
  height: number;
}

export interface MLKitTextElement {
  text: string;
  frame?: BoundingFrame;
}

export interface MLKitTextLine {
  text: string;
  frame?: BoundingFrame;
  elements?: MLKitTextElement[];
}

export interface MLKitTextBlock {
  text: string;
  frame?: BoundingFrame;
  lines: MLKitTextLine[];
}

export interface MLKitRecognitionResult {
  text: string;
  blocks: MLKitTextBlock[];
}

export interface ReceiptItem {
  id: string;
  description: string;
  price: number;
  rawLine?: string;
}

export interface ParsedReceipt {
  merchant: string;
  date: string | null;
  totalAmount: number;
  items: ReceiptItem[];
  rawText: string;
  formattedNotes: string;
  dueDate?: string | null;
  isUtilityBill?: boolean;
  categoryHint?: string | null;
  sourceEngine?: 'ocr-space' | 'ml-kit' | 'web-ocr' | 'demo';
  filteredLinesCount?: number;
}

// ---------------------------------------------------------------------------
// Utility Bill & Meralco OCR Validation Types
// ---------------------------------------------------------------------------

export interface ValidatedAmountResult {
  /** The final parsed monetary value in Pesos/currency units */
  amount: number;
  /** The raw numeric string extracted from OCR */
  rawString: string;
  /** Whether a decimal period was present in the extracted string */
  hasPeriod: boolean;
  /** Whether the missing period fallback (/ 100) was applied */
  wasAdjustedByFallback: boolean;
}

export interface MeralcoChargeCategoryDef {
  key: string;
  label: string;
  patterns: RegExp[];
}

export interface MeralcoChargeItem {
  key: string;
  label: string;
  amount: number;
  rawString: string;
  hasPeriod: boolean;
  wasAdjustedByFallback: boolean;
}

export interface ParsedMeralcoBill extends ParsedReceipt {
  isUtilityBill: true;
  accountNumber: string | null;
  dueDate: string | null;
  pleasePayTotal: number;
  pleasePayRawString: string;
  pleasePayHasPeriod: boolean;
  pleasePayWasAdjusted: boolean;
  charges: Record<string, MeralcoChargeItem>;
  chargesList: MeralcoChargeItem[];
  totalFromCharges: number;
  confidenceScore: number;
}

// ---------------------------------------------------------------------------
// Meralco & General Utility Charge Categories Definitions
// ---------------------------------------------------------------------------

export const MERALCO_CHARGE_CATEGORIES: MeralcoChargeCategoryDef[] = [
  {
    key: 'generation',
    label: 'Generation',
    patterns: [
      /\bgeneration(?:\s*charges?|\s*cost)?\b/i,
      /\bgen\s*charge\b/i,
    ],
  },
  {
    key: 'transmission',
    label: 'Transmission',
    patterns: [
      /\btransmission(?:\s*charges?|\s*cost|wheel(?:ing)?)?\b/i,
      /\btrans\s*charge\b/i,
    ],
  },
  {
    key: 'system_loss',
    label: 'System Loss',
    patterns: [
      /\bsystem\s*loss(?:\s*charges?|\s*cost)?\b/i,
      /\bsys\s*loss\b/i,
    ],
  },
  {
    key: 'distribution',
    label: 'Distribution (Meralco)',
    patterns: [
      /\bdistribution\s*\(meralco\)/i,
      /\bdistribution(?:\s*charges?|\s*cost)?\b/i,
      /\bsupply\s*charge\b/i,
      /\bmetering\s*charge\b/i,
      /\bdist\s*charge\b/i,
    ],
  },
  {
    key: 'senior_citizen',
    label: 'Senior Citizen',
    patterns: [
      /\bsenior\s*citizen(?:\s*subsidy|\s*discount)?\b/i,
    ],
  },
  {
    key: 'government_taxes',
    label: 'Government Taxes',
    patterns: [
      /\bgovernment\s*taxes?\b/i,
      /\bgovt\s*taxes?\b/i,
      /\blocal\s*franchise\s*tax\b/i,
      /\bvalue\s*added\s*tax\b/i,
      /\bvat\s*(?:charges?|components?)?\b/i,
    ],
  },
  {
    key: 'universal_charges',
    label: 'Universal Charges',
    patterns: [
      /\buniversal\s*charges?\b/i,
      /\bmissionary\s*electrification\b/i,
      /\benvironmental\s*charge\b/i,
      /\bstranded\s*(?:debts|contract\s*costs?)\b/i,
      /\buc\s*(?:me|sd|ec)?\b/i,
    ],
  },
  {
    key: 'fit_all',
    label: 'FIT-All (Renewable)',
    patterns: [
      /\bfit[\s-]*all(?:\s*\(?renewable\)?)?\b/i,
      /\bfeed[\s-]*in\s*tariff(?:\s*allowance)?\b/i,
    ],
  },
  {
    key: 'gea_all',
    label: 'GEA-All (Renewable)',
    patterns: [
      /\bgea[\s-]*all(?:\s*\(?renewable\)?)?\b/i,
      /\bgreen\s*energy\s*auction(?:\s*allowance)?\b/i,
    ],
  },
  {
    key: 'lifeline',
    label: 'Lifeline',
    patterns: [
      /\blifeline(?:\s*rate)?(?:\s*subsidy|\s*discount)?\b/i,
    ],
  },
  {
    key: 'other_charges',
    label: 'Other Charges',
    patterns: [
      /\bother\s*charges?\b/i,
      /\bapplied\s*credits?\b/i,
      /\benergy\s*bill\b/i,
      /\badjustments?\b/i,
    ],
  },
];

export const GENERAL_UTILITY_CHARGE_CATEGORIES: MeralcoChargeCategoryDef[] = [
  {
    key: 'basic_charge',
    label: 'Basic Charge',
    patterns: [/\bbasic\s*charge\b/i, /\bwater\s*charge\b/i, /\bbase\s*rate\b/i],
  },
  {
    key: 'environmental_charge',
    label: 'Environmental Charge',
    patterns: [/\benvironmental\s*charge\b/i, /\benv\s*charge\b/i],
  },
  {
    key: 'sewerage_charge',
    label: 'Sewerage Charge',
    patterns: [/\bsewerage\s*charge\b/i, /\bsanitation\s*charge\b/i],
  },
  {
    key: 'maintenance_service',
    label: 'Maintenance Service Charge',
    patterns: [/\bmaintenance\s*service\s*charge\b/i, /\bmsc\b/i],
  },
  {
    key: 'fcda',
    label: 'FCDA',
    patterns: [/\bfcda\b/i, /\bforeign\s*currency\s*differential\b/i],
  },
  {
    key: 'monthly_service_fee',
    label: 'Monthly Service Fee',
    patterns: [/\bmonthly\s*(?:service\s*)?(?:fee|charge|recurring)\b/i, /\bmsf\b/i],
  },
  {
    key: 'plan_charge',
    label: 'Plan Charge',
    patterns: [/\bplan\s*(?:charge|fee|subscription)\b/i, /\bbroadband\b/i, /\bfiber\b/i, /\bpostpaid\b/i],
  },
  {
    key: 'add_ons',
    label: 'Add-ons & Usage',
    patterns: [/\badd[\s-]*ons?\b/i, /\bdata\s*(?:usage|charge|boost)\b/i, /\broaming\b/i, /\bexcess\s*usage\b/i],
  },
  {
    key: 'installation_fee',
    label: 'Installation / Equipment Fee',
    patterns: [/\binstallation\s*fee\b/i, /\bmodem\b/i, /\bdevice\s*(?:fee|amortization)\b/i],
  },
  {
    key: 'late_payment_fee',
    label: 'Late Payment / Penalty',
    patterns: [/\blate\s*payment\b/i, /\bsurcharge\b/i, /\bpenalty\b/i],
  },
  {
    key: 'gov_taxes_vat',
    label: 'Government Taxes / VAT',
    patterns: [/\bgovernment\s*taxes?\b/i, /\bvalue\s*added\s*tax\b/i, /\b12%\s*vat\b/i, /\bvat\b/i],
  },
  {
    key: 'adjustments_credits',
    label: 'Adjustments / Credits',
    patterns: [/\badjustments?\b/i, /\bcredits?\b/i, /\brebates?\b/i, /\bdiscount\b/i],
  },
];

// ---------------------------------------------------------------------------
// OCR Centavo Validation & Fallback
// ---------------------------------------------------------------------------

export function repairOcrPriceToken(raw: string): string {
  if (!raw || typeof raw !== 'string') return '';
  let s = raw
    .replace(/[₱\$]|PHP|Php|php/gi, '')
    .replace(/\s*([.,])\s*/g, '$1')
    .trim();

  // Fix common thermal OCR digit confusions only when token already contains digits
  if (/\d/.test(s)) {
    s = s
      .replace(/(?<=\d)[Oo]|[Oo](?=\d)/g, '0')
      .replace(/(?<=[.,])[Oo]/g, '0')
      .replace(/[Oo](?=[.,]\d)/g, '0')
      .replace(/(?<=\d)[lI|]|[lI|](?=\d)/g, '1')
      .replace(/(?<=[.,])[lI|]/g, '1')
      .replace(/(?<=\d)[Ss]|[Ss](?=\d)/g, '5')
      .replace(/(?<=[.,])[Ss]/g, '5')
      .replace(/(?<=\d)B|B(?=\d)/g, '8');
  }

  // Convert trailing decimal comma (e.g. "123,50" or "1,862,95") to period
  s = s.replace(/(\d),(\d{2})$/, '$1.$2');
  return s;
}

export function validateAndParseCentavoAmount(raw: string): ValidatedAmountResult {
  if (!raw || typeof raw !== 'string') {
    return { amount: 0, rawString: '', hasPeriod: false, wasAdjustedByFallback: false };
  }

  const isNegative = raw.includes('-') || /\(\s*[\d.,OoIl|SsB]+\s*\)/.test(raw);
  const sanitized = repairOcrPriceToken(raw).replace(/\s+/g, '');

  const match = sanitized.match(/(?:\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?)/);
  if (!match) {
    return { amount: 0, rawString: raw, hasPeriod: false, wasAdjustedByFallback: false };
  }

  const extractedNumStr = match[0];
  const hasPeriod = extractedNumStr.includes('.');
  const digitsOnlyStr = extractedNumStr.replace(/,/g, '');
  const parsedValue = parseFloat(digitsOnlyStr);

  if (isNaN(parsedValue)) {
    return { amount: 0, rawString: extractedNumStr, hasPeriod, wasAdjustedByFallback: false };
  }

  if (parsedValue === 0) {
    return { amount: 0, rawString: extractedNumStr, hasPeriod: true, wasAdjustedByFallback: false };
  }

  if (!hasPeriod) {
    const signedVal = isNegative ? -parsedValue : parsedValue;
    const restoredAmount = Number((signedVal / 100).toFixed(2));
    return {
      amount: restoredAmount,
      rawString: extractedNumStr,
      hasPeriod: false,
      wasAdjustedByFallback: true,
    };
  }

  const signedAmount = isNegative ? -parsedValue : parsedValue;
  return {
    amount: Number(signedAmount.toFixed(2)),
    rawString: extractedNumStr,
    hasPeriod: true,
    wasAdjustedByFallback: false,
  };
}

export function parseAmountWithCentavoFallback(raw: string): number {
  return validateAndParseCentavoAmount(raw).amount;
}

export function parseCurrencyAmount(raw: string, allowNegative: boolean = false): number {
  if (!raw || typeof raw !== 'string') return 0;
  const isNegative = allowNegative && (/^-/.test(raw.trim()) || /\(\s*[\d.,OoIl|SsB]+\s*\)/.test(raw));
  const sanitized = repairOcrPriceToken(raw).replace(/\s+/g, '');
  const match = sanitized.match(/(?:\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)/);
  if (!match) return 0;
  const digits = match[0].replace(/,/g, '');
  const parsed = parseFloat(digits);
  if (isNaN(parsed) || parsed <= 0) return 0;
  const signed = isNegative ? -parsed : parsed;
  return Number(signed.toFixed(2));
}

export function isMultiplierLine(text: string): boolean {
  return /^\s*\d{1,3}\s*[xX@*]\s*[\d,.]+(?:\s+[\d,.]+)?(?:\s*[vVnNeEzZtTaAbB*]{1,2})?\s*$/.test(text.trim());
}

export function parseMultiplier(text: string): { qty: number; unitPrice: number; lineTotal?: number } | null {
  const match = text
    .trim()
    .match(/^(\d{1,3})\s*[xX@*]\s*(?:[₱\$]|PHP|Php)?\s*([\d,]+(?:\.\d{1,2})?)(?:\s+(?:[₱\$]|PHP|Php)?\s*([\d,]+(?:\.\d{1,2})?))?(?:\s*(?:NV|VAT|[VEZTAB*]))?$/i);
  if (!match) return null;
  const qty = parseInt(match[1], 10);
  const unitPrice = parseCurrencyAmount(match[2]);
  const lineTotal = match[3] ? parseCurrencyAmount(match[3]) : undefined;
  return qty > 0 ? { qty, unitPrice, lineTotal } : null;
}

export function cleanItemDescription(desc: string): string {
  return desc
    .replace(/^[\s+*\-•vVtT]\s*/, '')
    .replace(/^[\d\s*xX.\-]+/, '')
    .replace(/[*\-=_#~]+$/, '')
    .trim();
}

// ---------------------------------------------------------------------------
// Strict Non-Item / Noise Filter Regular Expressions
// ---------------------------------------------------------------------------

const EXCLUDED_PATTERNS = [
  // Tax lines & percentages
  /\b(?:tax|vat|vatable|vat-exempt|non-vat|exempt|zero-rated|less\s*vat|ewt|withholding|12%|percentage)\b/i,
  // Barcodes, SKUs, card numbers, timestamps, and long number identifiers
  /\b(?:barcode|ean|sku|upc|item#|code#)\b/i,
  /\b\d{8,}\b/,
  /\b\d{4}[-\s]?\d{4}[-\s]?[xX*0-9]{4}[-\s]?[xX*0-9]{4}\b/,
  /^\d{1,2}:\d{2}(?::\d{2})?\s*(?:am|pm)?$/i,
  // BIR / POS registration & legal disclaimers
  /\b(?:tin|vat-reg|ptu|accr|accreditation|permit|date\s*issued|valid\s*until|bir|official\s*receipt|sales\s*invoice|acknowledgement|pos\s*provider)\b/i,
  /\b(?:this\s*serves\s*as|not\s*valid\s*for|valid\s*as\s*official)\b/i,
  /\b(?:sn|min|serial|si|or|ar)\s*[:#\d]/i,
  /\b(?:sn#|min#|si#|or#|ar#)\b/i,
  // Addresses, branches, and locations
  /\b(?:street|st\.|ave\.|avenue|blvd\.|boulevard|rd\.|road|brgy\.|barangay|city|metro\s*manila|ncr|philippines|bldg\.|building|mall|flr|floor|unit|drive|dr\.|poblacion|zone|dist\.?)\b/i,
  // Contact & Web
  /\b(?:tel|telephone|phone|fax|mobile|cel|contact|hotline)\b/i,
  /(?:www\.|\.com\b|\.ph\b)/i,
  // POS & transaction metadata
  /\b(?:cashier|terminal|pos|station|register|receipt\s*(?:no|#)?|invoice\s*(?:no|#)?|txn\s*(?:no|#)?|trans\s*(?:no|#)?|order\s*(?:no|#)?|queue|table|pax|guest|server|clerk|shift)\b/i,
  // Payment methods, tendering, and card slips
  /\b(?:cash\s*tendered|amount\s*tendered|change\s*due|change\b|tendered|paid\b|offline\s*bdo|bdo\s*credit|bpi|metrobank|gcash|maya|qrph|visa\s*(?:credit|debit)?|mastercard|debit\s*card|credit\s*card|card\s*(?:no|number)|batch|rrn|aid|arqc|tvr)\b/i,
  // Summary header & footer lines
  /\b(?:subtotal|sub-total|grand\s*total|amount\s*due|balance\s*due|please\s*pay|total\s*due|net\s*amount|total\s*qty|total\s*items|item\s*count|you\s*saved)\b/i,
  // Greeting, courtesy, and footer notes
  /\b(?:thank\s*you|please\s*come\s*again|visit\s*again|customer\s*copy|store\s*copy|merchant\s*copy|keep\s*this|powered\s*by|system\s*generated|reprint|duplicate)\b/i,
  // Footer metadata (Auth, Terminal, Items Purchased, Loyalty)
  /\b(?:issuer(?:\s*name|\s*id)?|auth(?:\s*code)?|trace\s*no|ref\s*no|approval\s*code|merchant\s*id|items?\s*purchased|member\s*id|member\s*name|loyalty|points\s*earned)\b/i,
  /\b(?:vatable\s*sales?|vat\s*amount|net\s*sales?)\b/i,
  // Utility bill non-charge metadata
  /\b(?:previous\s*reading|present\s*reading|current\s*reading|kwh|cu\.?\s*m|consumption|meter\s*no|rate\s*schedule|billing\s*period|statement\s*date|bill\s*date|due\s*date|account\s*(?:no|number)|service\s*id|previous\s*balance|payment\s*received|balance\s*forwarded|disconnection)\b/i,
  /^[*\-=_#~.]+$/,
  /^php$/i,
];

const DISCOUNT_LINE_REGEX = /\b(?:discount|promo|voucher|less|sc|pwd|subsidy|rebate|senior\s*citizen|lifeline)\b/i;

export function isNonItemLine(text: string): boolean {
  const trimmed = text.trim();
  if (trimmed.length < 2) return true;
  for (const pattern of EXCLUDED_PATTERNS) {
    if (pattern.test(trimmed)) {
      return true;
    }
  }
  return false;
}

export function extractPrice(text: string): number | null {
  const res = parseCurrencyAmount(text);
  return res > 0 ? res : null;
}

/**
 * Defense-in-depth post-filter applied to both AI Vision and local OCR item lists
 * to strip residual noise lines, zero/invalid prices, and normalize amounts.
 */
export function sanitizeAndFilterItems(items: ReceiptItem[]): { items: ReceiptItem[]; removedCount: number } {
  const kept: ReceiptItem[] = [];
  let removedCount = 0;

  for (let i = 0; i < (items || []).length; i++) {
    const rawItem = items[i];
    if (!rawItem || typeof rawItem.description !== 'string') {
      removedCount++;
      continue;
    }

    const cleanedDesc = rawItem.description.replace(/\s+/g, ' ').trim();
    const price = Number(Number(rawItem.price).toFixed(2));

    const isDiscount = DISCOUNT_LINE_REGEX.test(cleanedDesc);
    const hasAlpha = /[a-zA-Z]/.test(cleanedDesc);
    const mlRes = classifyReceiptLine(`${cleanedDesc} ${price.toFixed(2)}`, {
      yNorm: 0.5,
      isAfterTotal: false,
    });
    const isStrongMlNoise =
      !isDiscount &&
      mlRes.label === 'NOISE' &&
      mlRes.confidence >= 0.85;

    if (
      cleanedDesc.length < 2 ||
      !hasAlpha ||
      !Number.isFinite(price) ||
      price === 0 ||
      Math.abs(price) > 10_000_000 ||
      (!isDiscount && price < 0) ||
      (!isDiscount && isNonItemLine(cleanedDesc)) ||
      isStrongMlNoise
    ) {
      removedCount++;
      continue;
    }

    kept.push({
      id: rawItem.id || `item_${kept.length + 1}_${Date.now()}`,
      description: cleanedDesc,
      price,
      rawLine: rawItem.rawLine,
    });
  }

  return { items: kept, removedCount };
}

export function extractMerchant(blocks: MLKitTextBlock[], defaultFallback: string = 'Scanned Receipt'): string {
  const allLines: MLKitTextLine[] = [];
  for (const block of blocks) {
    if (block.lines) {
      allLines.push(...block.lines);
    }
  }

  allLines.sort((a, b) => {
    const topA = a.frame?.top ?? 99999;
    const topB = b.frame?.top ?? 99999;
    return topA - topB;
  });

  const brandKeywords = /\b(?:savemore|sm\s*(?:supermarket|hypermarket|markets?|store|bonus)?|puregold|robinsons|mercury\s*drug|watsons|landers|s&r|walmart|wal-mart|7-eleven|alfamart|target|costco|meralco|maynilad|manila\s*water|pldt|globe|smart|converge|starbucks|jollibee|mcdonald|kfc|chowking|mang\s*inasal)\b/i;
  for (let i = 0; i < Math.min(12, allLines.length); i++) {
    const text = allLines[i].text.trim();
    if (brandKeywords.test(text) && !isNonItemLine(text)) {
      return cleanItemDescription(text);
    }
  }

  for (const line of allLines) {
    const text = line.text.trim();
    if (text.length >= 3 && !isNonItemLine(text) && /[a-zA-Z]/.test(text)) {
      return cleanItemDescription(text);
    }
  }

  return defaultFallback;
}

export function extractDate(fullText: string): string | null {
  const isoMatch = fullText.match(/\b(20\d{2})[-/.](0[1-9]|1[0-2])[-/.](0[1-9]|[12]\d|3[01])\b/);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
  }

  const mdyMatch = fullText.match(/\b(0?[1-9]|1[0-2])[-/.](0?[1-9]|[12]\d|3[01])[-/.](20\d{2})\b/);
  if (mdyMatch) {
    const m = mdyMatch[1].padStart(2, '0');
    const d = mdyMatch[2].padStart(2, '0');
    const y = mdyMatch[3];
    return `${y}-${m}-${d}`;
  }

  const dmyMatch = fullText.match(/\b(0?[1-9]|[12]\d|3[01])[-/.](0?[1-9]|1[0-2])[-/.](20\d{2})\b/);
  if (dmyMatch) {
    const d = dmyMatch[1].padStart(2, '0');
    const m = dmyMatch[2].padStart(2, '0');
    const y = dmyMatch[3];
    return `${y}-${m}-${d}`;
  }

  const shortYearMatch = fullText.match(/\b(0?[1-9]|1[0-2])[-/.](0?[1-9]|[12]\d|3[01])[-/.](2\d)\b/);
  if (shortYearMatch) {
    const m = shortYearMatch[1].padStart(2, '0');
    const d = shortYearMatch[2].padStart(2, '0');
    const y = `20${shortYearMatch[3]}`;
    return `${y}-${m}-${d}`;
  }

  const monthMap: Record<string, string> = {
    jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06',
    jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12',
    january: '01', february: '02', march: '03', april: '04', june: '06',
    july: '07', august: '08', september: '09', october: '10', november: '11', december: '12',
  };

  const namedMonthMatch = fullText.match(/\b([a-zA-Z]{3,9})\s+(\d{1,2})[,\s]+(20\d{2})\b/i) ||
                          fullText.match(/\b(\d{1,2})\s+([a-zA-Z]{3,9})[,\s]+(20\d{2})\b/i);

  if (namedMonthMatch) {
    const isFirstAlpha = isNaN(parseInt(namedMonthMatch[1], 10));
    const monthStr = (isFirstAlpha ? namedMonthMatch[1] : namedMonthMatch[2]).toLowerCase();
    const dayStr = (isFirstAlpha ? namedMonthMatch[2] : namedMonthMatch[1]).padStart(2, '0');
    const yearStr = namedMonthMatch[3];

    const monthNum = monthMap[monthStr] || monthMap[monthStr.substring(0, 3)];
    if (monthNum) {
      return `${yearStr}-${monthNum}-${dayStr}`;
    }
  }

  return null;
}

export function extractTotalAmount(blocks: MLKitTextBlock[], rawText: string): number {
  const nonPayableTotalRegex = /\b(?:total\s*(?:items?|qty|quantity|pcs|pieces|count|units?|discount|savings?|tax|vat|points?|ref(?:erence)?)|vatable|vat-exempt|zero-rated)\b/i;
  const grandTotalRegex = /\b(?:grand\s*total|total\s*amount(?:\s*due)?|total\s*due|amount\s*due|please\s*pay(?:\s*on\s*or\s*before)?|balance\s*due|net\s*total|net\s*amount|total\s*sales)\b/i;
  const plainTotalRegex = /\btotal\b/i;
  const subtotalRegex = /\b(?:subtotal|sub-total)\b/i;
  const cashTenderedRegex = /\b(?:cash\s*tendered|amount\s*tendered)\b/i;
  const changeDueRegex = /\bchange(?:\s*due)?\b/i;
  const cardPaymentRegex = /\b(?:offline\s*bdo|bdo\s*credit|visa|mastercard|debit\s*card|gcash|maya|qrph)\b/i;

  const extractPricesFromText = (lineText: string): { value: number; hasDecimal: boolean }[] => {
    const cleaned = repairOcrPriceToken(lineText);
    const matches = cleaned.match(/(?:\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)/g);
    if (!matches) return [];
    const results: { value: number; hasDecimal: boolean }[] = [];
    for (const m of matches) {
      const val = parseCurrencyAmount(m);
      if (val > 0 && val < 1_000_000) {
        results.push({ value: val, hasDecimal: /\.\d{2}$/.test(m) });
      }
    }
    return results;
  };

  const isStandalonePriceLine = (lineText: string): boolean => {
    const cleaned = repairOcrPriceToken(lineText).replace(/\s*(?:NV|VAT|[VEZTAB*])$/i, '').trim();
    return /^(?:\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)$/.test(cleaned);
  };

  const allBlockLines: MLKitTextLine[] = [];
  for (const block of blocks) {
    if (block.lines) {
      allBlockLines.push(...block.lines);
    }
  }

  const rawLines = rawText.split('\n').map(l => l.trim()).filter(Boolean);
  const scanLines = rawLines.length > 0 ? rawLines : allBlockLines.map(l => l.text.trim()).filter(Boolean);

  interface TotalCandidate {
    value: number;
    hasDecimal: boolean;
    tier: 1 | 2 | 3;
    index: number;
  }

  const candidates: TotalCandidate[] = [];
  let cashTendered = 0;
  let changeDue = 0;
  let cardPayment = 0;

  for (let i = 0; i < scanLines.length; i++) {
    const line = scanLines[i];
    if (nonPayableTotalRegex.test(line)) continue;

    let tier: 1 | 2 | 3 | null = null;
    if (grandTotalRegex.test(line)) {
      tier = 1;
    } else if (subtotalRegex.test(line)) {
      tier = 3;
    } else if (plainTotalRegex.test(line)) {
      tier = 2;
    }

    if (tier !== null) {
      let prices = extractPricesFromText(line);
      // Next-line lookahead when OCR splits label ("TOTAL") and amount ("₱1,862.95") onto 2 lines
      if (prices.length === 0 && i + 1 < scanLines.length && isStandalonePriceLine(scanLines[i + 1])) {
        prices = extractPricesFromText(scanLines[i + 1]);
      }
      const decimalPrices = prices.filter(p => p.hasDecimal);
      const chosen = decimalPrices.length > 0 ? decimalPrices[decimalPrices.length - 1] : prices[prices.length - 1];
      if (chosen) {
        candidates.push({ value: chosen.value, hasDecimal: chosen.hasDecimal, tier, index: i });
      }
      continue;
    }

    if (cashTenderedRegex.test(line)) {
      const prices = extractPricesFromText(line);
      const p = prices.find(x => x.hasDecimal) || prices[prices.length - 1];
      if (p) cashTendered = p.value;
    } else if (changeDueRegex.test(line)) {
      const prices = extractPricesFromText(line);
      const p = prices.find(x => x.hasDecimal) || prices[prices.length - 1];
      if (p) changeDue = p.value;
    } else if (cardPaymentRegex.test(line)) {
      const prices = extractPricesFromText(line);
      const p = prices.find(x => x.hasDecimal) || prices[prices.length - 1];
      if (p) cardPayment = p.value;
    }
  }

  // Multi-column bounding-frame lookup if no priority 1/2 candidate found inline or on next line
  if (!candidates.some(c => c.tier <= 2) && allBlockLines.length > 0) {
    for (let i = 0; i < allBlockLines.length; i++) {
      const line = allBlockLines[i];
      if (nonPayableTotalRegex.test(line.text) || !line.frame) continue;
      let tier: 1 | 2 | 3 | null = null;
      if (grandTotalRegex.test(line.text)) tier = 1;
      else if (subtotalRegex.test(line.text)) tier = 3;
      else if (plainTotalRegex.test(line.text)) tier = 2;
      if (!tier) continue;

      const centerY = line.frame.top + line.frame.height / 2;
      const tol = Math.max(30, line.frame.height * 1.5);
      for (const other of allBlockLines) {
        if (!other.frame || other.frame.left < line.frame.left + 5) continue;
        const diff = Math.abs((other.frame.top + other.frame.height / 2) - centerY);
        if (diff <= tol) {
          const prices = extractPricesFromText(other.text);
          const chosen = prices.find(p => p.hasDecimal) || prices[prices.length - 1];
          if (chosen) {
            candidates.push({ value: chosen.value, hasDecimal: chosen.hasDecimal, tier, index: i });
          }
        }
      }
    }
  }

  for (const tier of [1, 2, 3] as const) {
    const tierMatches = candidates.filter(c => c.tier === tier);
    if (tierMatches.length === 0) continue;
    const decimalMatches = tierMatches.filter(c => c.hasDecimal);
    if (decimalMatches.length > 0) {
      return decimalMatches[decimalMatches.length - 1].value;
    }
    return tierMatches[tierMatches.length - 1].value;
  }

  if (cashTendered > 0) {
    if (changeDue > 0 && cashTendered >= changeDue) {
      return Number((cashTendered - changeDue).toFixed(2));
    }
    return cashTendered;
  }

  return cardPayment || 0;
}

interface PriceItemBox {
  text: string;
  price: number;
  frame: BoundingFrame;
  centerY: number;
}

interface DescItemBox {
  text: string;
  frame: BoundingFrame;
  centerY: number;
}

const SUMMARY_SECTION_REGEX = /\b(?:subtotal|sub-total|grand\s*total|total\b|amount\s*due|please\s*pay)\b/i;

export function extractLineItemsWithStats(
  blocks: MLKitTextBlock[],
  rawText?: string,
  currencySymbol: string = '₱'
): { items: ReceiptItem[]; filteredLinesCount: number } {
  const fullText = rawText || (blocks ? blocks.map(b => b.text).join('\n') : '');
  const rawLines = fullText.split('\n').map(l => l.trim()).filter(Boolean);

  let pendingMult: { qty: number; unitPrice: number; lineTotal?: number } | null = null;
  let pendingDesc: string | null = null;
  let filteredLinesCount = 0;
  let hasPassedTotal = false;
  const singleLineItems: ReceiptItem[] = [];

  for (let i = 0; i < rawLines.length; i++) {
    const line = rawLines[i];
    const yNorm = rawLines.length > 1 ? i / (rawLines.length - 1) : 0.5;

    // Only stop at summary/total section once we already parsed items OR passed the top header
    if (SUMMARY_SECTION_REGEX.test(line) && (singleLineItems.length > 0 || i >= Math.floor(rawLines.length * 0.35))) {
      hasPassedTotal = true;
      filteredLinesCount += rawLines.length - i;
      break;
    }

    // Check for quantity multiplier line (e.g. "2 X 61.75", "3 X 15.50 46.50 V")
    const mult = parseMultiplier(line);
    if (mult) {
      if (mult.lineTotal && mult.lineTotal > 0 && pendingDesc) {
        const cleanDesc = cleanItemDescription(pendingDesc);
        if (cleanDesc.length >= 2 && !isNonItemLine(cleanDesc)) {
          singleLineItems.push({
            id: `item_${singleLineItems.length + 1}_${Date.now()}`,
            description: `${cleanDesc} (${mult.qty}x @ ${currencySymbol}${mult.unitPrice.toFixed(2)})`,
            price: mult.lineTotal,
            rawLine: `${pendingDesc} | ${line}`,
          });
        }
        pendingDesc = null;
        pendingMult = null;
      } else {
        pendingMult = mult;
        pendingDesc = null;
      }
      continue;
    }

    // Support 2-line split item: pending description on previous line + standalone price on this line
    const repairedStandalone = repairOcrPriceToken(line).replace(/\s*(?:NV|VAT|[VEZTAB*])$/i, '').trim();
    if (pendingDesc && /^-?(?:\d{1,3}(?:,\d{3})*\.\d{2}|\d+\.\d{2})$/.test(repairedStandalone)) {
      const cleanDesc = cleanItemDescription(pendingDesc);
      const isDiscount = DISCOUNT_LINE_REGEX.test(cleanDesc);
      const splitPrice = parseCurrencyAmount(repairedStandalone, isDiscount);
      if (cleanDesc.length >= 2 && splitPrice !== 0 && (!isNonItemLine(cleanDesc) || isDiscount)) {
        singleLineItems.push({
          id: `item_${singleLineItems.length + 1}_${Date.now()}`,
          description: cleanDesc,
          price: splitPrice,
          rawLine: `${pendingDesc} | ${line}`,
        });
        pendingDesc = null;
        pendingMult = null;
        continue;
      }
    }

    // Match item description + price (allowing OCR digit typos only when decimals exist; integers must be pure digits)
    const itemMatch = line.match(
      /^(.+?)\s+(?:[₱\$]|PHP|Php)?\s*(-?(?:(?:\d{1,3}(?:,\d{3})+|\d[\dOoIl|SsB]*)[.,]\s*[\dOoIl|SsB]{1,2}|\d{1,3}(?:,\d{3})+|\d+)|\(\s*[\d.,OoIl|SsB]+\s*\))(?:\s*(?:NV|VAT|[VEZTAB*]))?$/i
    );

    const hasCleanItemPricePattern = Boolean(
      itemMatch && /[a-zA-Z]{2,}/.test(itemMatch[1]) && /\d+[.,]\s*[\dOoIl|SsB]{2}$/.test(itemMatch[2])
    );

    const nextLine = i + 1 < rawLines.length ? rawLines[i + 1] : '';
    const nextIsSplitPriceOrMult = Boolean(
      nextLine &&
      (parseMultiplier(nextLine)?.lineTotal ||
        /^-?(?:[₱\$]|PHP|Php)?\s*(?:\d{1,3}(?:,\d{3})+|\d+)[.,]\s*[\dOoIl|SsB]{2}(?:\s*(?:NV|VAT|[VEZTAB*]))?$/i.test(nextLine))
    );

    const mlClass = classifyReceiptLine(line, { yNorm, isAfterTotal: hasPassedTotal });
    const isMlTotalStop =
      mlClass.label === 'TOTAL' &&
      mlClass.confidence >= 0.80 &&
      yNorm >= 0.45 &&
      singleLineItems.length > 0;

    if (isMlTotalStop) {
      hasPassedTotal = true;
      filteredLinesCount += rawLines.length - i;
      break;
    }

    // Never silently drop a clearly priced product line above the total unless ML noise confidence >= 0.90
    const isMlNoise =
      mlClass.label === 'NOISE' &&
      ((!hasCleanItemPricePattern || yNorm > 0.72 || hasPassedTotal)
        ? mlClass.confidence >= 0.78
        : mlClass.confidence >= 0.90);

    if (isNonItemLine(line) || isMlNoise) {
      filteredLinesCount++;
      pendingMult = null;
      pendingDesc = null;
      continue;
    }

    if (itemMatch && (hasCleanItemPricePattern || !nextIsSplitPriceOrMult)) {
      let rawDesc = itemMatch[1];
      const isDiscount =
        DISCOUNT_LINE_REGEX.test(rawDesc) ||
        (mlClass.label === 'DISCOUNT' && mlClass.confidence >= 0.70);
      const price = parseCurrencyAmount(itemMatch[2], isDiscount);

      // Preserve leading quantity prefix (e.g. "2x Bottled Water" or "2 Bottled Water")
      let leadingQtySuffix = '';
      const qtyPrefixMatch = rawDesc.match(/^\s*(\d{1,3})\s*[xX*]?\s+([a-zA-Z].+)$/);
      if (qtyPrefixMatch && !pendingMult) {
        const q = parseInt(qtyPrefixMatch[1], 10);
        if (q >= 1 && q <= 999) {
          leadingQtySuffix = ` (${q}x)`;
          rawDesc = qtyPrefixMatch[2];
        }
      }

      const cleanDesc = cleanItemDescription(rawDesc);

      if (cleanDesc.length >= 2 && price !== 0 && (!isNonItemLine(cleanDesc) || isDiscount)) {
        let desc = `${cleanDesc}${leadingQtySuffix}`;
        if (pendingMult) {
          desc = `${cleanDesc} (${pendingMult.qty}x @ ${currencySymbol}${pendingMult.unitPrice.toFixed(2)})`;
        }
        singleLineItems.push({
          id: `item_${singleLineItems.length + 1}_${Date.now()}`,
          description: desc,
          price,
          rawLine: line,
        });
        pendingMult = null;
        pendingDesc = null;
        continue;
      }
    }

    // Track standalone description line in case the next line is `qty X unitPrice lineTotal`
    if (/[a-zA-Z]{2,}/.test(line) && !isNonItemLine(line)) {
      pendingDesc = line;
    } else {
      pendingDesc = null;
    }
    pendingMult = null;
  }

  if (singleLineItems.length >= 2) {
    const sanitized = sanitizeAndFilterItems(singleLineItems);
    return { items: sanitized.items, filteredLinesCount: filteredLinesCount + sanitized.removedCount };
  }

  // Strategy 2: Multi-column bounding frame alignment
  const allLines: MLKitTextLine[] = [];
  for (const b of blocks) {
    if (b.lines) allLines.push(...b.lines);
  }

  if (allLines.length === 0) {
    const sanitized = sanitizeAndFilterItems(singleLineItems);
    return { items: sanitized.items, filteredLinesCount: filteredLinesCount + sanitized.removedCount };
  }

  let totalBoundaryY = 999999;
  for (let i = 0; i < allLines.length; i++) {
    const line = allLines[i];
    if (SUMMARY_SECTION_REGEX.test(line.text) && line.frame && i >= Math.floor(allLines.length * 0.25)) {
      if (line.frame.top < totalBoundaryY) {
        totalBoundaryY = line.frame.top;
      }
    }
  }

  const descCandidates: DescItemBox[] = [];
  const priceCandidates: PriceItemBox[] = [];
  const multiplierLines: { text: string; centerY: number; frame: BoundingFrame; mult: { qty: number; unitPrice: number } | null }[] = [];
  let multiColFiltered = 0;

  for (const line of allLines) {
    const text = line.text.trim();
    if (!line.frame) continue;

    if (line.frame.top >= totalBoundaryY) {
      multiColFiltered++;
      continue;
    }

    if (isMultiplierLine(text)) {
      multiplierLines.push({
        text,
        centerY: line.frame.top + line.frame.height / 2,
        frame: line.frame,
        mult: parseMultiplier(text),
      });
      continue;
    }

    const cleanNum = text
      .replace(/^(?:[₱\$]|PHP|Php)\s*/gi, '')
      .replace(/\s*(?:NV|VAT|[VEZTAB*])$/i, '')
      .trim();
    if (/^\d{1,3}(?:,\d{3})*(?:\.\d{1,2})?$/.test(cleanNum)) {
      const pVal = parseCurrencyAmount(cleanNum);
      if (pVal > 0 && pVal < 500000) {
        priceCandidates.push({
          text: cleanNum,
          price: pVal,
          frame: line.frame,
          centerY: line.frame.top + line.frame.height / 2,
        });
      }
    } else if (/[a-zA-Z]/.test(text) && !isNonItemLine(text)) {
      descCandidates.push({
        text,
        frame: line.frame,
        centerY: line.frame.top + line.frame.height / 2,
      });
    } else if (isNonItemLine(text)) {
      multiColFiltered++;
    }
  }

  descCandidates.sort((a, b) => a.centerY - b.centerY);
  priceCandidates.sort((a, b) => a.centerY - b.centerY);
  multiplierLines.sort((a, b) => a.centerY - b.centerY);

  const multiColumnItems: ReceiptItem[] = [];
  const usedPriceIndices = new Set<number>();
  const usedMultIndices = new Set<number>();

  for (const desc of descCandidates) {
    let bestIdx = -1;
    let minDiff = 9999;
    const tolerance = Math.max(30, desc.frame.height * 1.6);

    for (let i = 0; i < priceCandidates.length; i++) {
      if (usedPriceIndices.has(i)) continue;
      const p = priceCandidates[i];
      if (p.frame.left < desc.frame.left + 5) continue;
      const diff = Math.abs(desc.centerY - p.centerY);
      if (diff <= tolerance && diff < minDiff) {
        minDiff = diff;
        bestIdx = i;
      }
    }

    if (bestIdx !== -1) {
      usedPriceIndices.add(bestIdx);
      const cleanDesc = cleanItemDescription(desc.text);

      let multInfo = '';
      for (let m = 0; m < multiplierLines.length; m++) {
        if (usedMultIndices.has(m)) continue;
        const mult = multiplierLines[m];
        if (mult.centerY < desc.centerY && (desc.centerY - mult.centerY) <= desc.frame.height * 2.5) {
          usedMultIndices.add(m);
          if (mult.mult) {
            multInfo = ` (${mult.mult.qty}x @ ${currencySymbol}${mult.mult.unitPrice.toFixed(2)})`;
          }
          break;
        }
      }

      if (cleanDesc.length >= 2 && !isNonItemLine(cleanDesc)) {
        multiColumnItems.push({
          id: `item_${multiColumnItems.length + 1}_${Date.now()}`,
          description: `${cleanDesc}${multInfo}`,
          price: priceCandidates[bestIdx].price,
          rawLine: `${desc.text} ${priceCandidates[bestIdx].price}`,
        });
      }
    }
  }

  if (multiColumnItems.length > singleLineItems.length) {
    const sanitized = sanitizeAndFilterItems(multiColumnItems);
    return { items: sanitized.items, filteredLinesCount: multiColFiltered + sanitized.removedCount };
  }
  const sanitized = sanitizeAndFilterItems(singleLineItems);
  return { items: sanitized.items, filteredLinesCount: filteredLinesCount + sanitized.removedCount };
}

export function extractLineItems(blocks: MLKitTextBlock[], rawText?: string): ReceiptItem[] {
  return extractLineItemsWithStats(blocks, rawText).items;
}

// ---------------------------------------------------------------------------
// Specialized Utility Bill / Meralco & Telecom/Water OCR Parsers
// ---------------------------------------------------------------------------

export function isMeralcoBill(rawText: string): boolean {
  const lower = rawText.toLowerCase();
  if (lower.includes('meralco') || lower.includes('manila electric')) {
    return true;
  }
  // Never misclassify explicitly named water/telecom bills as Meralco
  if (/\b(?:maynilad|manila\s*water|primewater|pldt|globe|smart|converge|sky)\b/i.test(lower)) {
    return false;
  }
  const electricSpecificKeys = new Set(['generation', 'transmission', 'system_loss', 'distribution', 'fit_all', 'gea_all']);
  const matchedCategories = MERALCO_CHARGE_CATEGORIES.filter(cat =>
    cat.patterns.some(p => p.test(lower))
  );
  const electricMatches = matchedCategories.filter(cat => electricSpecificKeys.has(cat.key));
  if (matchedCategories.length >= 3 && electricMatches.length >= 2) {
    return true;
  }
  const hasTotal = /please\s*pay|total\s*amount\s*due|amount\s*due/i.test(lower);
  return hasTotal && electricMatches.length >= 2;
}

export function isUtilityBillText(rawText: string): boolean {
  if (isMeralcoBill(rawText)) return true;
  const lower = rawText.toLowerCase();
  const hasProvider = /\b(?:maynilad|manila\s*water|primewater|pldt|globe\s*(?:telecom|at\s*home|postpaid)?|smart\s*(?:communications|postpaid)?|converge|sky\s*(?:cable|fiber))\b/i.test(lower);
  const utilitySpecificKeys = new Set([
    'basic_charge',
    'environmental_charge',
    'sewerage_charge',
    'maintenance_service',
    'fcda',
    'monthly_service_fee',
    'plan_charge',
    'add_ons',
    'installation_fee',
    'late_payment_fee',
  ]);
  const matchedSpecific = GENERAL_UTILITY_CHARGE_CATEGORIES.filter(
    cat => utilitySpecificKeys.has(cat.key) && cat.patterns.some(p => p.test(lower))
  );
  if (hasProvider && matchedSpecific.length >= 1) return true;
  const hasTotal = /please\s*pay|total\s*amount\s*due|amount\s*due/i.test(lower);
  return hasTotal && matchedSpecific.length >= 2;
}

function detectUtilityProvider(rawText: string): string {
  const lower = rawText.toLowerCase();
  if (lower.includes('meralco') || lower.includes('manila electric')) return 'MERALCO';
  if (lower.includes('maynilad')) return 'MAYNILAD';
  if (lower.includes('manila water')) return 'MANILA WATER';
  if (lower.includes('primewater')) return 'PRIMEWATER';
  if (lower.includes('pldt')) return 'PLDT';
  if (lower.includes('converge')) return 'CONVERGE';
  if (lower.includes('globe')) return 'GLOBE';
  if (lower.includes('smart')) return 'SMART';
  if (lower.includes('sky')) return 'SKY';
  return 'UTILITY BILL';
}

export function parseUtilityBill(
  input: MLKitRecognitionResult | string,
  currencySymbol: string = '₱',
  chargeDefs: MeralcoChargeCategoryDef[] = GENERAL_UTILITY_CHARGE_CATEGORIES
): ParsedMeralcoBill {
  const rawText = typeof input === 'string' ? input : input.text || '';
  const blocks = typeof input === 'string' ? [] : input.blocks || [];
  const lines = rawText.split('\n').map(l => l.trim()).filter(Boolean);
  const providerName = detectUtilityProvider(rawText);

  let accountNumber: string | null = null;
  const accMatch = rawText.match(/\b(?:account\s*(?:no|#|num)?[:\s]*)(\d{4}[-\s]?\d{4}[-\s]?\d{4}|\d{8,14})\b/i);
  if (accMatch) {
    accountNumber = accMatch[1].replace(/[-\s]/g, '');
  }

  let billDate: string | null = null;
  let dueDate: string | null = null;

  const billDateMatch = rawText.match(/(?:bill|statement)\s*date[:\s]*([a-zA-Z0-9\s,/-]+)/i);
  if (billDateMatch) {
    billDate = extractDate(billDateMatch[1]);
  }
  const dueDateMatch = rawText.match(/due\s*date[:\s]*([a-zA-Z0-9\s,/-]+)/i);
  if (dueDateMatch) {
    dueDate = extractDate(dueDateMatch[1]);
  }
  if (!billDate) billDate = extractDate(rawText);

  const pleasePayRegex = /\b(?:please\s*pay(?:\s*on\s*or\s*before)?|total\s*amount\s*due|total\s*current\s*amount|total\b|amount\s*due)\b/i;
  let pleasePayResult: ValidatedAmountResult = { amount: 0, rawString: '', hasPeriod: false, wasAdjustedByFallback: false };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (pleasePayRegex.test(line)) {
      const numMatches = line.match(/(?:-?\d{1,3}(?:,\d{3})+(?:\.\d+)?|-?\d+(?:\.\d+)?)/g);
      if (numMatches && numMatches.length > 0) {
        const valRes = validateAndParseCentavoAmount(numMatches[numMatches.length - 1]);
        if (valRes.amount > 0) {
          pleasePayResult = valRes;
          break;
        }
      }
    }
  }

  if (pleasePayResult.amount === 0 && blocks.length > 0) {
    const allBlockLines: MLKitTextLine[] = [];
    for (const b of blocks) {
      if (b.lines) allBlockLines.push(...b.lines);
    }
    for (const bLine of allBlockLines) {
      if (pleasePayRegex.test(bLine.text) && bLine.frame) {
        const centerY = bLine.frame.top + bLine.frame.height / 2;
        const tol = Math.max(30, bLine.frame.height * 1.5);
        for (const other of allBlockLines) {
          if (!other.frame) continue;
          if (other.frame.left < bLine.frame.left + 5) continue;
          const diff = Math.abs((other.frame.top + other.frame.height / 2) - centerY);
          if (diff <= tol) {
            const numMatch = other.text.match(/(?:-?\d{1,3}(?:,\d{3})+(?:\.\d+)?|-?\d+(?:\.\d+)?)/);
            if (numMatch) {
              const valRes = validateAndParseCentavoAmount(numMatch[0]);
              if (valRes.amount > 0) {
                pleasePayResult = valRes;
                break;
              }
            }
          }
        }
      }
      if (pleasePayResult.amount > 0) break;
    }
  }

  if (pleasePayResult.amount === 0) {
    for (let i = 0; i < lines.length; i++) {
      if (pleasePayRegex.test(lines[i]) && i + 1 < lines.length) {
        const nextLine = lines[i + 1].trim();
        if (/^(?:[₱\$\s]|PHP|Php)*\s*[\d,]+(?:\.\d+)?\s*$/i.test(nextLine)) {
          const res = validateAndParseCentavoAmount(nextLine);
          if (res.amount > 0) {
            pleasePayResult = res;
            break;
          }
        }
      }
    }
  }

  const charges: Record<string, MeralcoChargeItem> = {};
  const chargesList: MeralcoChargeItem[] = [];

  const lineMatchedItems: MeralcoChargeItem[] = [];
  for (const catDef of chargeDefs) {
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (!catDef.patterns.some(p => p.test(line))) continue;

      const numMatches = line.match(/(?:-?\d{1,3}(?:,\d{3})+(?:\.\d+)?|-?\d+(?:\.\d+)?)/g);
      if (numMatches && numMatches.length > 0) {
        const rawNum = numMatches[numMatches.length - 1];
        const valRes = validateAndParseCentavoAmount(rawNum);
        lineMatchedItems.push({
          key: catDef.key,
          label: catDef.label,
          amount: valRes.amount,
          rawString: valRes.rawString,
          hasPeriod: valRes.hasPeriod,
          wasAdjustedByFallback: valRes.wasAdjustedByFallback,
        });
        break;
      }
    }
  }

  if (lineMatchedItems.length >= 2) {
    for (const item of lineMatchedItems) {
      charges[item.key] = item;
      chargesList.push(item);
    }
  } else if (blocks.length > 0) {
    const allBlockLines: MLKitTextLine[] = [];
    for (const b of blocks) {
      if (b.lines) allBlockLines.push(...b.lines);
    }

    const usedPriceIndices = new Set<number>();
    for (const catDef of chargeDefs) {
      let bestCandidate: { idx: number; item: MeralcoChargeItem } | null = null;
      let minDiff = 9999;

      for (const bLine of allBlockLines) {
        if (!catDef.patterns.some(p => p.test(bLine.text))) continue;
        if (!bLine.frame) continue;
        const centerY = bLine.frame.top + bLine.frame.height / 2;

        for (let c = 0; c < allBlockLines.length; c++) {
          if (usedPriceIndices.has(c)) continue;
          const candidate = allBlockLines[c];
          if (!candidate.frame) continue;
          if (candidate.frame.left < bLine.frame.left + 5) continue;
          const diff = Math.abs((candidate.frame.top + candidate.frame.height / 2) - centerY);
          if (diff <= Math.max(25, bLine.frame.height * 1.5) && diff < minDiff) {
            const numMatch = candidate.text.match(/(?:-?\d{1,3}(?:,\d{3})+(?:\.\d+)?|-?\d+(?:\.\d+)?)/);
            if (numMatch) {
              const valRes = validateAndParseCentavoAmount(numMatch[0]);
              minDiff = diff;
              bestCandidate = {
                idx: c,
                item: {
                  key: catDef.key,
                  label: catDef.label,
                  amount: valRes.amount,
                  rawString: valRes.rawString,
                  hasPeriod: valRes.hasPeriod,
                  wasAdjustedByFallback: valRes.wasAdjustedByFallback,
                },
              };
            }
          }
        }
      }

      if (bestCandidate) {
        usedPriceIndices.add(bestCandidate.idx);
        charges[bestCandidate.item.key] = bestCandidate.item;
        chargesList.push(bestCandidate.item);
      }
    }
  }

  let totalFromCharges = Number(chargesList.reduce((sum, item) => sum + item.amount, 0).toFixed(2));

  if (pleasePayResult.amount > 0 && pleasePayResult.hasPeriod && totalFromCharges > 0 && chargesList.some(c => c.wasAdjustedByFallback)) {
    const candidateSum = Number(
      chargesList
        .reduce((sum, item) => sum + (item.wasAdjustedByFallback ? item.amount * 100 : item.amount), 0)
        .toFixed(2)
    );
    const currentDiff = Math.abs(pleasePayResult.amount - totalFromCharges);
    const candidateDiff = Math.abs(pleasePayResult.amount - candidateSum);
    if (candidateDiff < currentDiff * 0.25 && candidateDiff <= pleasePayResult.amount * 0.25) {
      for (const item of chargesList) {
        if (item.wasAdjustedByFallback) {
          item.amount = Number((item.amount * 100).toFixed(2));
          item.wasAdjustedByFallback = false;
        }
      }
      totalFromCharges = candidateSum;
    }
  }

  let confidenceScore = 0.5;
  if (pleasePayResult.amount > 0 && totalFromCharges > 0) {
    const diff = Math.abs(pleasePayResult.amount - totalFromCharges);
    if (diff < 1.0) {
      confidenceScore = 1.0;
    } else if (diff < 10.0) {
      confidenceScore = 0.85;
    }
  }

  const receiptItems: ReceiptItem[] = chargesList.map((item, idx) => {
    const isNeg = item.amount < 0;
    const formattedPrice = isNeg
      ? `-${currencySymbol}${Math.abs(item.amount).toFixed(2)}`
      : `${currencySymbol}${item.amount.toFixed(2)}`;
    return {
      id: `utility_${item.key}_${Date.now()}_${idx}`,
      description: item.label,
      price: item.amount,
      rawLine: `${item.label}: ${formattedPrice}${item.wasAdjustedByFallback ? ' (centavos restored)' : ''}`,
    };
  });

  const finalTotal = pleasePayResult.amount > 0 ? pleasePayResult.amount : totalFromCharges;

  const notesLines: string[] = [];
  notesLines.push(`=== UTILITY BILL: ${providerName} ===`);
  if (accountNumber) notesLines.push(`Account No: ${accountNumber}`);
  if (billDate) notesLines.push(`Bill Date: ${billDate}`);
  if (dueDate) notesLines.push(`Due Date: ${dueDate}`);
  notesLines.push('------------------------------');
  notesLines.push('BREAKDOWN OF CHARGES:');
  for (const c of chargesList) {
    const fallbackFlag = c.wasAdjustedByFallback ? ' [missing period fixed]' : '';
    const formattedVal = c.amount < 0
      ? `-${currencySymbol}${Math.abs(c.amount).toFixed(2)}`
      : `${currencySymbol}${c.amount.toFixed(2)}`;
    notesLines.push(`• ${c.label}: ${formattedVal}${fallbackFlag}`);
  }
  notesLines.push('------------------------------');
  notesLines.push(`Charges Subtotal: ${currencySymbol}${totalFromCharges.toFixed(2)}`);
  const pleasePayFallbackFlag = pleasePayResult.wasAdjustedByFallback ? ' [missing period fixed]' : '';
  notesLines.push(`PLEASE PAY: ${currencySymbol}${finalTotal.toFixed(2)}${pleasePayFallbackFlag}`);

  const filteredLinesCount = Math.max(0, lines.length - chargesList.length);

  return {
    merchant: providerName,
    date: dueDate || billDate || new Date().toISOString().split('T')[0],
    totalAmount: finalTotal,
    items: receiptItems,
    rawText,
    formattedNotes: notesLines.join('\n'),
    isUtilityBill: true,
    categoryHint: 'Bills & Utilities',
    accountNumber,
    dueDate,
    pleasePayTotal: finalTotal,
    pleasePayRawString: pleasePayResult.rawString,
    pleasePayHasPeriod: pleasePayResult.hasPeriod,
    pleasePayWasAdjusted: pleasePayResult.wasAdjustedByFallback,
    charges,
    chargesList,
    totalFromCharges,
    confidenceScore,
    filteredLinesCount,
  };
}

export function parseMeralcoBill(
  input: MLKitRecognitionResult | string,
  currencySymbol: string = '₱'
): ParsedMeralcoBill {
  return parseUtilityBill(input, currencySymbol, MERALCO_CHARGE_CATEGORIES);
}

// ---------------------------------------------------------------------------
// Formatted Notes & Master Receipt Parser
// ---------------------------------------------------------------------------

export function generateFormattedNotes(
  merchant: string,
  date: string | null,
  totalAmount: number,
  items: ReceiptItem[],
  currencySymbol: string = '₱'
): string {
  const lines: string[] = [];
  lines.push(`=== RECEIPT: ${merchant.toUpperCase()} ===`);
  if (date) {
    lines.push(`Date: ${date}`);
  }
  lines.push('------------------------------');

  let breakdownSum = 0;
  if (items.length > 0) {
    for (const item of items) {
      const formattedVal = item.price < 0
        ? `-${currencySymbol}${Math.abs(item.price).toFixed(2)}`
        : `${currencySymbol}${item.price.toFixed(2)}`;
      lines.push(`• ${item.description}: ${formattedVal}`);
      breakdownSum += item.price;
    }
    lines.push('------------------------------');
    lines.push(`Items Total: ${currencySymbol}${breakdownSum.toFixed(2)}`);
  }

  lines.push(`Grand Total: ${currencySymbol}${totalAmount.toFixed(2)}`);
  return lines.join('\n');
}

export function parseReceipt(ocrResult: MLKitRecognitionResult, currencySymbol: string = '₱'): ParsedReceipt {
  const blocks = ocrResult.blocks || [];
  const rawText = ocrResult.text || '';

  if (isMeralcoBill(rawText)) {
    return parseMeralcoBill(ocrResult, currencySymbol);
  }
  if (isUtilityBillText(rawText)) {
    return parseUtilityBill(ocrResult, currencySymbol, GENERAL_UTILITY_CHARGE_CATEGORIES);
  }

  const merchant = extractMerchant(blocks);
  const extractedDate = extractDate(rawText);
  const date = extractedDate || new Date().toISOString().split('T')[0];
  const totalAmount = extractTotalAmount(blocks, rawText);
  const { items, filteredLinesCount } = extractLineItemsWithStats(blocks, rawText, currencySymbol);

  const finalTotal = totalAmount > 0
    ? totalAmount
    : Number(items.reduce((sum, item) => sum + item.price, 0).toFixed(2));

  const formattedNotes = generateFormattedNotes(merchant, date, finalTotal, items, currencySymbol);

  return {
    merchant,
    date,
    totalAmount: finalTotal,
    items,
    rawText,
    formattedNotes,
    filteredLinesCount,
  };
}
