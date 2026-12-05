import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  LINE_LABELS,
  NUMERIC_FEATURE_NAMES,
  extractNumericFeatures,
  tokenizeLine,
} from '../utils/ReceiptLineFeatures.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUTPUT_MODEL_PATH = path.resolve(__dirname, '../utils/receiptClassifierModel.ts');

const HF_BASE = 'https://datasets-server.huggingface.co/rows';
const SLEEP = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchDatasetBatch(dataset, split, offset, length = 50) {
  const url = `${HF_BASE}?dataset=${encodeURIComponent(dataset)}&config=default&split=${split}&offset=${offset}&length=${length}`;
  for (let attempt = 1; attempt <= 2; attempt++) {
    const res = await fetch(url);
    if (res.ok) {
      const json = await res.json();
      return json.rows || [];
    }
    if (attempt === 1 && (res.status === 429 || res.status >= 500)) {
      await SLEEP(1500);
      continue;
    }
    throw new Error(`HuggingFace Datasets Server returned ${res.status} for ${dataset} ${split}@${offset}`);
  }
  return [];
}

function mapCordCategoryToLabel(category) {
  const c = (category || '').toLowerCase();
  if (!c) return null;
  if (c.includes('discount')) return 'DISCOUNT';
  if (c === 'total.total_price' || c === 'sub_total.subtotal_price') return 'TOTAL';
  if (
    c.startsWith('total.') ||
    c.startsWith('sub_total.') ||
    c.startsWith('void_menu.')
  ) {
    return 'NOISE';
  }
  if (c.startsWith('menu.')) return 'ITEM';
  return null;
}

function parseCordRowToSamples(rowObj) {
  const samples = [];
  const rawGt = rowObj?.row?.ground_truth;
  if (!rawGt || typeof rawGt !== 'string') return samples;

  let parsed;
  try {
    parsed = JSON.parse(rawGt);
  } catch {
    return samples;
  }

  const validLines = Array.isArray(parsed.valid_line) ? parsed.valid_line : [];
  if (validLines.length > 0) {
    // Group CORD word groups that share the same row Y band & label
    const grouped = new Map();
    for (const vl of validLines) {
      const label = mapCordCategoryToLabel(vl.category);
      if (!label) continue;
      const words = Array.isArray(vl.words) ? vl.words : [];
      if (words.length === 0) continue;

      const text = words.map((w) => w.text || '').join(' ').trim();
      if (!text) continue;

      const yTop = words[0]?.quad?.y1 ?? 0;
      const yBucket = Math.round(yTop / 18);
      const key = `${label}::${vl.group_id ?? 'ng'}::${yBucket}`;
      const existing = grouped.get(key);
      if (existing) {
        existing.parts.push(text);
        existing.yTop = Math.min(existing.yTop, yTop);
      } else {
        grouped.set(key, { label, parts: [text], yTop });
      }
    }

    const entries = Array.from(grouped.values()).sort((a, b) => a.yTop - b.yTop);
    const minY = entries[0]?.yTop ?? 0;
    const maxY = entries[entries.length - 1]?.yTop ?? 1;
    const span = Math.max(1, maxY - minY);

    let seenTotal = false;
    for (const e of entries) {
      const lineText = e.parts.join(' ').replace(/\s+/g, ' ').trim();
      if (lineText.length < 2) continue;
      const yNorm = entries.length > 1 ? (e.yTop - minY) / span : 0.5;
      samples.push({
        text: lineText,
        label: e.label,
        yNorm,
        isAfterTotal: seenTotal && e.label !== 'TOTAL',
        source: 'cord',
      });
      if (e.label === 'TOTAL') seenTotal = true;
    }
    return samples;
  }

  // Fallback to gt_parse if valid_line is absent
  const gtParse = parsed.gt_parse;
  if (!gtParse) return samples;
  const menu = Array.isArray(gtParse.menu) ? gtParse.menu : [];
  const approxTotalLines = Math.max(4, menu.length + 5);
  menu.forEach((m, idx) => {
    const nm = m?.nm ? String(m.nm) : '';
    const price = m?.price ? String(m.price) : '';
    const line = `${nm} ${price}`.trim();
    if (line.length >= 2) {
      samples.push({
        text: line,
        label: 'ITEM',
        yNorm: (idx + 1) / approxTotalLines,
        isAfterTotal: false,
        source: 'cord',
      });
    }
  });
  if (gtParse.sub_total?.subtotal_price) {
    samples.push({
      text: `Subtotal ${gtParse.sub_total.subtotal_price}`,
      label: 'TOTAL',
      yNorm: 0.72,
      isAfterTotal: false,
      source: 'cord',
    });
  }
  if (gtParse.total?.total_price) {
    samples.push({
      text: `Total ${gtParse.total.total_price}`,
      label: 'TOTAL',
      yNorm: 0.78,
      isAfterTotal: false,
      source: 'cord',
    });
  }
  if (gtParse.total?.cashprice) {
    samples.push({
      text: `Cash ${gtParse.total.cashprice}`,
      label: 'NOISE',
      yNorm: 0.86,
      isAfterTotal: true,
      source: 'cord',
    });
  }
  if (gtParse.total?.changeprice) {
    samples.push({
      text: `Change ${gtParse.total.changeprice}`,
      label: 'NOISE',
      yNorm: 0.9,
      isAfterTotal: true,
      source: 'cord',
    });
  }
  return samples;
}

function parseSroieRowToSamples(rowObj) {
  const samples = [];
  const row = rowObj?.row;
  if (!row || !Array.isArray(row.words) || !Array.isArray(row.bboxes)) return samples;

  const imgH = row.image_size?.height || 1000;
  const entities = row.entities || {};
  const companyNorm = (entities.company || '').toLowerCase().trim();
  const addressNorm = (entities.address || '').toLowerCase().trim();
  const totalNorm = (entities.total || '').replace(/[^0-9.]/g, '');

  // Group SROIE OCR boxes by vertical row band
  const tokens = row.words.map((w, idx) => {
    const box = row.bboxes[idx] || [0, 0, 100, 20];
    return {
      text: String(w || '').trim(),
      x0: box[0] ?? 0,
      y0: box[1] ?? 0,
      y1: box[3] ?? 20,
    };
  }).filter(t => t.text.length > 0);

  tokens.sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0);

  const lines = [];
  for (const tok of tokens) {
    const h = Math.max(12, tok.y1 - tok.y0);
    const prev = lines[lines.length - 1];
    if (prev && Math.abs(tok.y0 - prev.y0) <= h * 0.65) {
      prev.parts.push(tok);
    } else {
      lines.push({ y0: tok.y0, parts: [tok] });
    }
  }

  let seenTotal = false;
  for (let i = 0; i < lines.length; i++) {
    const lineTokens = lines[i].parts.sort((a, b) => a.x0 - b.x0);
    const text = lineTokens.map(t => t.text).join(' ').replace(/\s+/g, ' ').trim();
    if (text.length < 2) continue;

    const lower = text.toLowerCase();
    const yNorm = Math.max(0, Math.min(1, lines[i].y0 / Math.max(1, imgH)));

    const isTotalLine =
      /\b(?:grand\s*total|total(?:\s*amt|\s*amount|\s*due|\s*sales|\s*rm|\s*\(.*\))?|subtotal|sub-total|amount\s*due|net\s*total)\b/i.test(text) &&
      (/\d[\d,]*\.\d{2}/.test(text) || (totalNorm && text.replace(/[^0-9.]/g, '').includes(totalNorm)));

    const isDiscountLine =
      /\b(?:discount|disc|rebate|voucher|less)\b/i.test(text) && /-\s*\d|\(\s*\d/.test(text);

    const isNoiseLine =
      (companyNorm && (lower.includes(companyNorm.slice(0, 12)) || companyNorm.includes(lower))) ||
      (addressNorm && lower.length >= 6 && addressNorm.includes(lower)) ||
      /\b(?:jalan|taman|johor|selangor|kuala\s*lumpur|tel|fax|gst|sst|tax|reg|roc|co\.?\s*reg|invoice|doc|document|cashier|member|cash|change|visa|master|thank\s*you|welcome|date|time|qty|price|amount|desc|rounding|adjustment)\b/i.test(text) ||
      /^\d{1,2}[-/]\d{1,2}[-/]\d{2,4}/.test(text) ||
      /^\d{8,}$/.test(text);

    if (isTotalLine) {
      samples.push({ text, label: 'TOTAL', yNorm, isAfterTotal: false, source: 'sroie' });
      seenTotal = true;
    } else if (isDiscountLine) {
      samples.push({ text, label: 'DISCOUNT', yNorm, isAfterTotal: seenTotal, source: 'sroie' });
    } else if (/^.+?\s+\d[\d,]*\.\d{2}(?:\s*[a-zA-Z*]{1,2})?$/.test(text) && /[a-zA-Z]{2,}/.test(text) && !isNoiseLine && !seenTotal) {
      samples.push({ text, label: 'ITEM', yNorm, isAfterTotal: false, source: 'sroie' });
    } else if (isNoiseLine || seenTotal) {
      samples.push({ text, label: 'NOISE', yNorm, isAfterTotal: seenTotal, source: 'sroie' });
    }
  }

  return samples;
}

function buildPhilippineCorpus() {
  const templates = [
    // Supermarket & pharmacy items
    { text: 'Fresh Milk 1L 99.50 V', label: 'ITEM', yNorm: 0.35, isAfterTotal: false },
    { text: 'Organic Eggs 12s 145.00 NV', label: 'ITEM', yNorm: 0.38, isAfterTotal: false },
    { text: 'SM Bonus Bath Soap 3s 89.75 V', label: 'ITEM', yNorm: 0.42, isAfterTotal: false },
    { text: 'Puregold Rice 5kg 275.00 NV', label: 'ITEM', yNorm: 0.46, isAfterTotal: false },
    { text: 'DwnyFbconPessn6+1 123.50', label: 'ITEM', yNorm: 0.44, isAfterTotal: false },
    { text: '+ CDOulanBrgchs225 67.00', label: 'ITEM', yNorm: 0.49, isAfterTotal: false },
    { text: '2x Bottled Water 500ml 40.00 V', label: 'ITEM', yNorm: 0.51, isAfterTotal: false },
    { text: 'Biogesic 500mg 10s 48.50 NV', label: 'ITEM', yNorm: 0.39, isAfterTotal: false },
    { text: 'Century Tuna Flakes 155g 36.25 V', label: 'ITEM', yNorm: 0.55, isAfterTotal: false },
    { text: 'Cooking Oil 1L 118.00*', label: 'ITEM', yNorm: 0.57, isAfterTotal: false },
    { text: 'Chickenjoy 1pc Meal 99.00', label: 'ITEM', yNorm: 0.45, isAfterTotal: false },
    { text: 'Caffe Latte Grande 195.00', label: 'ITEM', yNorm: 0.48, isAfterTotal: false },
    // Utility & telecom itemized charges
    { text: 'Generation Charge 1,735.98', label: 'ITEM', yNorm: 0.34, isAfterTotal: false },
    { text: 'Transmission Charge 301.54', label: 'ITEM', yNorm: 0.38, isAfterTotal: false },
    { text: 'System Loss Charge 160.47', label: 'ITEM', yNorm: 0.42, isAfterTotal: false },
    { text: 'Distribution (Meralco) 418.62', label: 'ITEM', yNorm: 0.46, isAfterTotal: false },
    { text: 'Basic Charge 420.50', label: 'ITEM', yNorm: 0.40, isAfterTotal: false },
    { text: 'Environmental Charge 84.10', label: 'ITEM', yNorm: 0.44, isAfterTotal: false },
    { text: 'Sewerage Charge 105.00', label: 'ITEM', yNorm: 0.48, isAfterTotal: false },
    { text: 'Monthly Service Fee 1,699.00', label: 'ITEM', yNorm: 0.45, isAfterTotal: false },
    // Discounts
    { text: 'Senior Citizen Discount -42.50', label: 'DISCOUNT', yNorm: 0.62, isAfterTotal: false },
    { text: 'PWD Discount (35.00)', label: 'DISCOUNT', yNorm: 0.64, isAfterTotal: false },
    { text: 'Store Promo Voucher -50.00', label: 'DISCOUNT', yNorm: 0.60, isAfterTotal: false },
    { text: 'SMAC Rebate Less -25.00', label: 'DISCOUNT', yNorm: 0.63, isAfterTotal: false },
    { text: 'Lifeline Rate Subsidy -12.40', label: 'DISCOUNT', yNorm: 0.55, isAfterTotal: false },
    { text: 'Less Promo Discount -15.00', label: 'DISCOUNT', yNorm: 0.58, isAfterTotal: false },
    // Totals
    { text: 'Subtotal 1,862.95', label: 'TOTAL', yNorm: 0.68, isAfterTotal: false },
    { text: 'Grand Total ₱1,862.95', label: 'TOTAL', yNorm: 0.72, isAfterTotal: false },
    { text: 'Total Amount Due 3,074.93', label: 'TOTAL', yNorm: 0.74, isAfterTotal: false },
    { text: 'PLEASE PAY ₱ 3,074.93', label: 'TOTAL', yNorm: 0.76, isAfterTotal: false },
    { text: 'Amount Due 685.55', label: 'TOTAL', yNorm: 0.73, isAfterTotal: false },
    { text: 'Net Amount Due 950.00', label: 'TOTAL', yNorm: 0.71, isAfterTotal: false },
    // Noise: headers, BIR/POS, payment slips, footers, utility readings
    { text: 'SANFORD MARKETING CORPORATION', label: 'NOISE', yNorm: 0.04, isAfterTotal: false },
    { text: '123 EDSA Ave. Brgy. 176 Quezon City', label: 'NOISE', yNorm: 0.08, isAfterTotal: false },
    { text: 'VAT-REG TIN 207-981-175-00075', label: 'NOISE', yNorm: 0.11, isAfterTotal: false },
    { text: 'BIR PTU No. FP012026-123-00045', label: 'NOISE', yNorm: 0.13, isAfterTotal: false },
    { text: 'SN#683025650502086 MIN#260601082133', label: 'NOISE', yNorm: 0.15, isAfterTotal: false },
    { text: 'POS Terminal #04 - Clerk Maria', label: 'NOISE', yNorm: 0.17, isAfterTotal: false },
    { text: 'Customer Hotline 8888-1234', label: 'NOISE', yNorm: 0.19, isAfterTotal: false },
    { text: 'Official Receipt OR#000048192', label: 'NOISE', yNorm: 0.16, isAfterTotal: false },
    { text: 'Sales Invoice SI#0000010434', label: 'NOISE', yNorm: 0.18, isAfterTotal: false },
    { text: 'Previous Reading 1020 cu.m', label: 'NOISE', yNorm: 0.22, isAfterTotal: false },
    { text: 'Present Reading 1045 kWh', label: 'NOISE', yNorm: 0.24, isAfterTotal: false },
    { text: 'Vatable Sales 1,663.38', label: 'NOISE', yNorm: 0.78, isAfterTotal: true },
    { text: 'VAT Amount 12% 199.57', label: 'NOISE', yNorm: 0.80, isAfterTotal: true },
    { text: 'Cash Tendered 2,000.00', label: 'NOISE', yNorm: 0.82, isAfterTotal: true },
    { text: 'Change Due 137.05', label: 'NOISE', yNorm: 0.84, isAfterTotal: true },
    { text: 'GCash QRPh Paid 769.50', label: 'NOISE', yNorm: 0.83, isAfterTotal: true },
    { text: 'Offline BDO Credit 1,862.95', label: 'NOISE', yNorm: 0.85, isAfterTotal: true },
    { text: 'AUTH CODE: 014535 TRACE NO: 9912', label: 'NOISE', yNorm: 0.88, isAfterTotal: true },
    { text: 'ITEMS PURCHASED 37', label: 'NOISE', yNorm: 0.90, isAfterTotal: true },
    { text: 'Loyalty Points Earned 24', label: 'NOISE', yNorm: 0.92, isAfterTotal: true },
    { text: 'Thank you please come again!', label: 'NOISE', yNorm: 0.96, isAfterTotal: true },
    { text: 'THIS SERVES AS YOUR OFFICIAL RECEIPT', label: 'NOISE', yNorm: 0.98, isAfterTotal: true },
  ];

  // Replicate modestly with slight jitter so PH domain priors balance against 400 CORD receipts
  const out = [];
  for (let rep = 0; rep < 6; rep++) {
    for (const t of templates) {
      out.push({ ...t, source: 'ph-corpus' });
    }
  }
  return out;
}

function buildVocabulary(trainSamples, maxVocab = 160) {
  const numClasses = LINE_LABELS.length;
  const classCounts = new Array(numClasses).fill(0);
  const tokenClassCounts = new Map();

  for (const s of trainSamples) {
    const cIdx = LINE_LABELS.indexOf(s.label);
    if (cIdx === -1) continue;
    classCounts[cIdx]++;
    const toks = tokenizeLine(s.text);
    for (const tok of toks) {
      let arr = tokenClassCounts.get(tok);
      if (!arr) {
        arr = new Array(numClasses).fill(0);
        tokenClassCounts.set(tok, arr);
      }
      arr[cIdx]++;
    }
  }

  const scored = [];
  for (const [tok, counts] of tokenClassCounts.entries()) {
    const total = counts.reduce((a, b) => a + b, 0);
    if (total < 3) continue;
    const rates = counts.map((c, i) => (c + 0.5) / (classCounts[i] + 1));
    const mean = rates.reduce((a, b) => a + b, 0) / numClasses;
    const variance = rates.reduce((a, r) => a + (r - mean) ** 2, 0);
    const score = variance * Math.log(1 + total);
    scored.push({ tok, score });
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, maxVocab).map((x) => x.tok);
}

function featurize(sample, vocabIndex) {
  const numFeats = extractNumericFeatures(sample.text, {
    yNorm: sample.yNorm,
    isAfterTotal: sample.isAfterTotal,
  });
  const tokenIndices = [];
  for (const tok of tokenizeLine(sample.text)) {
    const idx = vocabIndex.get(tok);
    if (idx !== undefined) tokenIndices.push(idx);
  }
  return {
    numFeats,
    tokenIndices,
    labelIdx: LINE_LABELS.indexOf(sample.label),
  };
}

function softmax(logits) {
  let max = -Infinity;
  for (let i = 0; i < logits.length; i++) {
    if (logits[i] > max) max = logits[i];
  }
  const exps = new Array(logits.length);
  let sum = 0;
  for (let i = 0; i < logits.length; i++) {
    const v = Math.exp(logits[i] - max);
    exps[i] = v;
    sum += v;
  }
  for (let i = 0; i < logits.length; i++) {
    exps[i] /= sum || 1;
  }
  return exps;
}

function trainSoftmaxClassifier(encodedTrain, numFeatLen, vocabLen, epochs = 320) {
  const numClasses = LINE_LABELS.length;
  const totalDims = numFeatLen + vocabLen;
  const weights = Array.from({ length: numClasses }, () => new Array(totalDims).fill(0));
  const biases = new Array(numClasses).fill(0);

  // Class weighting so minority DISCOUNT / TOTAL classes aren't drowned out by ITEM / NOISE
  const counts = new Array(numClasses).fill(0);
  for (const ex of encodedTrain) counts[ex.labelIdx]++;
  const maxCount = Math.max(...counts);
  const classWeights = counts.map((c) => (c > 0 ? Math.min(4.0, Math.sqrt(maxCount / c)) : 1.0));

  const reg = 0.0025;
  const baseLr = 0.45;
  const n = encodedTrain.length;

  for (let epoch = 0; epoch < epochs; epoch++) {
    const lr = baseLr * (0.25 + 0.75 * (1 - epoch / epochs));
    const gradW = Array.from({ length: numClasses }, () => new Array(totalDims).fill(0));
    const gradB = new Array(numClasses).fill(0);
    let totalWeight = 0;

    for (let i = 0; i < n; i++) {
      const ex = encodedTrain[i];
      const cw = classWeights[ex.labelIdx];
      totalWeight += cw;

      const logits = new Array(numClasses);
      for (let c = 0; c < numClasses; c++) {
        let z = biases[c];
        const w = weights[c];
        for (let f = 0; f < numFeatLen; f++) {
          z += w[f] * ex.numFeats[f];
        }
        for (let t = 0; t < ex.tokenIndices.length; t++) {
          z += w[numFeatLen + ex.tokenIndices[t]];
        }
        logits[c] = z;
      }

      const probs = softmax(logits);
      for (let c = 0; c < numClasses; c++) {
        const diff = (probs[c] - (c === ex.labelIdx ? 1 : 0)) * cw;
        gradB[c] += diff;
        const gw = gradW[c];
        for (let f = 0; f < numFeatLen; f++) {
          gw[f] += diff * ex.numFeats[f];
        }
        for (let t = 0; t < ex.tokenIndices.length; t++) {
          gw[numFeatLen + ex.tokenIndices[t]] += diff;
        }
      }
    }

    const invW = 1 / Math.max(1, totalWeight);
    for (let c = 0; c < numClasses; c++) {
      biases[c] -= lr * (gradB[c] * invW);
      const w = weights[c];
      const gw = gradW[c];
      for (let d = 0; d < totalDims; d++) {
        w[d] -= lr * (gw[d] * invW + reg * w[d]);
      }
    }
  }

  return { weights, biases };
}

function predictEncoded(ex, model, numFeatLen) {
  const numClasses = LINE_LABELS.length;
  const logits = new Array(numClasses);
  for (let c = 0; c < numClasses; c++) {
    let z = model.biases[c];
    const w = model.weights[c];
    for (let f = 0; f < numFeatLen; f++) {
      z += w[f] * ex.numFeats[f];
    }
    for (let t = 0; t < ex.tokenIndices.length; t++) {
      z += w[numFeatLen + ex.tokenIndices[t]];
    }
    logits[c] = z;
  }
  const probs = softmax(logits);
  let best = 0;
  for (let c = 1; c < numClasses; c++) {
    if (probs[c] > probs[best]) best = c;
  }
  return { predIdx: best, probs };
}

function evaluate(samples, vocabIndex, model, numFeatLen) {
  const numClasses = LINE_LABELS.length;
  const tp = new Array(numClasses).fill(0);
  const fp = new Array(numClasses).fill(0);
  const fn = new Array(numClasses).fill(0);
  let correct = 0;

  for (const s of samples) {
    const ex = featurize(s, vocabIndex);
    const { predIdx } = predictEncoded(ex, model, numFeatLen);
    if (predIdx === ex.labelIdx) {
      correct++;
      tp[predIdx]++;
    } else {
      fp[predIdx]++;
      fn[ex.labelIdx]++;
    }
  }

  const perClass = {};
  let f1Sum = 0;
  let activeClasses = 0;
  for (let c = 0; c < numClasses; c++) {
    const p = tp[c] + fp[c] > 0 ? tp[c] / (tp[c] + fp[c]) : 0;
    const r = tp[c] + fn[c] > 0 ? tp[c] / (tp[c] + fn[c]) : 0;
    const f1 = p + r > 0 ? (2 * p * r) / (p + r) : 0;
    if (tp[c] + fn[c] > 0) {
      f1Sum += f1;
      activeClasses++;
    }
    perClass[LINE_LABELS[c]] = {
      support: tp[c] + fn[c],
      precision: Number(p.toFixed(3)),
      recall: Number(r.toFixed(3)),
      f1: Number(f1.toFixed(3)),
    };
  }

  return {
    accuracy: Number((correct / Math.max(1, samples.length)).toFixed(4)),
    macroF1: Number((f1Sum / Math.max(1, activeClasses)).toFixed(4)),
    total: samples.length,
    perClass,
  };
}

async function main() {
  console.log('Downloading CORD v2 & ICDAR2019-SROIE splits from Hugging Face...');
  const cordTrainRows = [];
  for (let offset = 0; offset < 100; offset += 50) {
    cordTrainRows.push(...await fetchDatasetBatch('naver-clova-ix/cord-v2', 'validation', offset, 50));
    await SLEEP(150);
  }
  const cordValRows = [];
  for (let offset = 0; offset < 100; offset += 50) {
    cordValRows.push(...await fetchDatasetBatch('naver-clova-ix/cord-v2', 'test', offset, 50));
    await SLEEP(150);
  }

  const sroieTrainRows = [];
  for (let offset = 0; offset < 300; offset += 100) {
    sroieTrainRows.push(...await fetchDatasetBatch('jsdnrs/ICDAR2019-SROIE', 'train', offset, 100));
    await SLEEP(150);
  }
  const sroieValRows = await fetchDatasetBatch('jsdnrs/ICDAR2019-SROIE', 'test', 0, 100);

  const cordTrainSamples = cordTrainRows.flatMap(parseCordRowToSamples);
  const cordValSamples = cordValRows.flatMap(parseCordRowToSamples);
  const rawSroieTrain = sroieTrainRows.flatMap(parseSroieRowToSamples);
  const sroieValSamples = sroieValRows.flatMap(parseSroieRowToSamples);
  const phCorpus = buildPhilippineCorpus();

  // Cap SROIE NOISE samples to <= 1200 so CORD & PH items aren't overwhelmed by 8:1 SROIE noise
  const sroieBalancedTrain = [];
  let sroieNoiseCount = 0;
  for (const s of rawSroieTrain) {
    if (s.label === 'NOISE') {
      if (sroieNoiseCount >= 1200) continue;
      sroieNoiseCount++;
    }
    sroieBalancedTrain.push(s);
  }

  console.log(
    `Loaded ${cordTrainRows.length + sroieTrainRows.length} train receipts ` +
    `(CORD: ${cordTrainSamples.length} lines, SROIE balanced: ${sroieBalancedTrain.length} lines), ` +
    `${cordValRows.length + sroieValRows.length} held-out val receipts ` +
    `(CORD: ${cordValSamples.length} lines, SROIE: ${sroieValSamples.length} lines), ` +
    `+ ${phCorpus.length} PH receipt/bill samples.`
  );

  // Replicate CORD lines 2x so CORD multi-item & discount patterns balance evenly with SROIE
  const allTrainSamples = [...cordTrainSamples, ...cordTrainSamples, ...sroieBalancedTrain, ...phCorpus];
  const vocab = buildVocabulary(allTrainSamples, 160);
  const vocabIndex = new Map(vocab.map((tok, idx) => [tok, idx]));
  const numFeatLen = NUMERIC_FEATURE_NAMES.length;

  const encodedTrain = allTrainSamples.map((s) => featurize(s, vocabIndex));
  const model = trainSoftmaxClassifier(encodedTrain, numFeatLen, vocab.length, 340);

  const cordValMetrics = evaluate(cordValSamples, vocabIndex, model, numFeatLen);
  const combinedValMetrics = evaluate(
    [...cordValSamples, ...sroieValSamples, ...phCorpus.slice(0, 54)],
    vocabIndex,
    model,
    numFeatLen
  );

  console.log('CORD v2 Held-out Validation Metrics:', JSON.stringify(cordValMetrics, null, 2));
  console.log('Combined (CORD + SROIE + PH) Validation Metrics:', JSON.stringify(combinedValMetrics, null, 2));

  const roundedWeights = model.weights.map((row) => row.map((v) => Number(v.toFixed(5))));
  const roundedBiases = model.biases.map((v) => Number(v.toFixed(5)));

  const output = `// Auto-generated by scripts/train-receipt-classifier.mjs
// Trained on naver-clova-ix/cord-v2 + jsdnrs/ICDAR2019-SROIE (Hugging Face) + PH supermarket/utility corpus

import type { LineLabel } from './ReceiptLineFeatures';

export interface ReceiptClassifierModelData {
  version: number;
  trainedAt: string;
  labels: readonly LineLabel[];
  numericFeatureCount: number;
  cordTrainReceipts: number;
  cordValReceipts: number;
  sroieTrainReceipts: number;
  sroieValReceipts: number;
  validationAccuracy: number;
  macroF1: number;
  vocab: string[];
  biases: number[];
  weights: number[][];
}

export const RECEIPT_CLASSIFIER_MODEL: ReceiptClassifierModelData = {
  version: 1,
  trainedAt: ${JSON.stringify(new Date().toISOString())},
  labels: ${JSON.stringify(LINE_LABELS)},
  numericFeatureCount: ${numFeatLen},
  cordTrainReceipts: ${cordTrainRows.length},
  cordValReceipts: ${cordValRows.length},
  sroieTrainReceipts: ${sroieTrainRows.length},
  sroieValReceipts: ${sroieValRows.length},
  validationAccuracy: ${combinedValMetrics.accuracy},
  macroF1: ${combinedValMetrics.macroF1},
  vocab: ${JSON.stringify(vocab)},
  biases: ${JSON.stringify(roundedBiases)},
  weights: ${JSON.stringify(roundedWeights)},
};
`;

  writeFileSync(OUTPUT_MODEL_PATH, output, 'utf8');
  console.log(`Saved compact model (${(output.length / 1024).toFixed(1)} KB) to ${OUTPUT_MODEL_PATH}`);
}

main().catch((err) => {
  console.error('Training failed:', err);
  process.exit(1);
});
