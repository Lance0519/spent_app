import { RECEIPT_CLASSIFIER_MODEL } from './receiptClassifierModel';
import {
  LINE_LABELS,
  type LineFeatureContext,
  type LineLabel,
  extractNumericFeatures,
  tokenizeLine,
} from './ReceiptLineFeatures';

const VOCAB_INDEX = new Map<string, number>(
  RECEIPT_CLASSIFIER_MODEL.vocab.map((tok, idx) => [tok, idx])
);

export interface LineClassificationResult {
  label: LineLabel;
  confidence: number;
  scores: Record<LineLabel, number>;
}

export function classifyReceiptLine(text: string, ctx: LineFeatureContext): LineClassificationResult {
  const numFeats = extractNumericFeatures(text, ctx);
  const tokens = tokenizeLine(text);
  const numFeatCount = RECEIPT_CLASSIFIER_MODEL.numericFeatureCount;
  const numClasses = LINE_LABELS.length;

  const logits = new Array<number>(numClasses);
  for (let c = 0; c < numClasses; c++) {
    let z = RECEIPT_CLASSIFIER_MODEL.biases[c] || 0;
    const w = RECEIPT_CLASSIFIER_MODEL.weights[c];
    for (let f = 0; f < numFeatCount && f < numFeats.length; f++) {
      z += (w[f] || 0) * numFeats[f];
    }
    for (let t = 0; t < tokens.length; t++) {
      const vIdx = VOCAB_INDEX.get(tokens[t]);
      if (vIdx !== undefined) {
        z += w[numFeatCount + vIdx] || 0;
      }
    }
    logits[c] = z;
  }

  let maxLogit = -Infinity;
  for (let c = 0; c < numClasses; c++) {
    if (logits[c] > maxLogit) maxLogit = logits[c];
  }

  const exps = new Array<number>(numClasses);
  let sumExp = 0;
  for (let c = 0; c < numClasses; c++) {
    const v = Math.exp(logits[c] - maxLogit);
    exps[c] = v;
    sumExp += v;
  }

  const scores = {} as Record<LineLabel, number>;
  let bestIdx = 0;
  for (let c = 0; c < numClasses; c++) {
    const prob = exps[c] / (sumExp || 1);
    scores[LINE_LABELS[c]] = prob;
    if (prob > exps[bestIdx] / (sumExp || 1)) {
      bestIdx = c;
    }
  }

  const bestLabel = LINE_LABELS[bestIdx];
  return {
    label: bestLabel,
    confidence: scores[bestLabel],
    scores,
  };
}

export function getClassifierInfo() {
  return {
    version: RECEIPT_CLASSIFIER_MODEL.version,
    trainedAt: RECEIPT_CLASSIFIER_MODEL.trainedAt,
    cordTrainReceipts: RECEIPT_CLASSIFIER_MODEL.cordTrainReceipts,
    cordValReceipts: RECEIPT_CLASSIFIER_MODEL.cordValReceipts,
    sroieTrainReceipts: RECEIPT_CLASSIFIER_MODEL.sroieTrainReceipts,
    sroieValReceipts: RECEIPT_CLASSIFIER_MODEL.sroieValReceipts,
    validationAccuracy: RECEIPT_CLASSIFIER_MODEL.validationAccuracy,
    macroF1: RECEIPT_CLASSIFIER_MODEL.macroF1,
    vocabSize: RECEIPT_CLASSIFIER_MODEL.vocab.length,
  };
}
