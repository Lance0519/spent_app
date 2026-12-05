import { NativeModules, Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import TextRecognition from '@react-native-ml-kit/text-recognition';
import { FinanceService } from './FinanceService';
import { recognizeImageOnWeb } from './WebOcrEngine';
import { compressImageForFreeOcrApi } from './ReceiptImagePreprocessor';
import {
  MLKitRecognitionResult,
  MLKitTextLine,
  ParsedReceipt,
  parseReceipt,
} from '../utils/ReceiptParser';

const OCR_SPACE_ENDPOINT = 'https://api.ocr.space/parse/image';

export function resolveOcrSpaceApiKey(): string {
  const saved = FinanceService.getOcrSpaceApiKey();
  if (saved) return saved;
  const envKey = process.env.EXPO_PUBLIC_OCR_SPACE_API_KEY;
  return typeof envKey === 'string' ? envKey.trim() : '';
}

function ensureDataUrl(rawBase64OrUri: string, mimeType: string = 'image/jpeg'): string {
  if (rawBase64OrUri.startsWith('data:')) {
    return rawBase64OrUri;
  }
  return `data:${mimeType};base64,${rawBase64OrUri}`;
}

async function resolveDataUrlForApi(
  imageUri: string,
  providedBase64?: string | null,
  mimeType: string = 'image/jpeg'
): Promise<string> {
  if (Platform.OS === 'web') {
    const compressed = await compressImageForFreeOcrApi(imageUri);
    if (compressed.startsWith('data:')) {
      return compressed;
    }
  }
  if (providedBase64 && providedBase64.length > 0) {
    return ensureDataUrl(providedBase64, mimeType);
  }
  if (imageUri.startsWith('data:')) {
    return imageUri;
  }
  if (Platform.OS === 'web') {
    const response = await fetch(imageUri);
    const blob = await response.blob();
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Failed to encode image for online OCR'));
      reader.readAsDataURL(blob);
    });
  }
  const base64Data = await FileSystem.readAsStringAsync(imageUri, {
    encoding: FileSystem.EncodingType.Base64,
  });
  return ensureDataUrl(base64Data, mimeType);
}

function convertOcrSpaceOverlayToBlocks(parsedResult: any): MLKitRecognitionResult {
  const rawText = String(parsedResult?.ParsedText || '').trim();
  const overlayLines = parsedResult?.TextOverlay?.Lines;
  const lines: MLKitTextLine[] = [];

  if (Array.isArray(overlayLines)) {
    for (const ln of overlayLines) {
      const words = Array.isArray(ln?.Words) ? ln.Words : [];
      const lineText = (ln?.LineText || words.map((w: any) => w.WordText || '').join(' ')).trim();
      if (!lineText) continue;

      let left = Number.MAX_SAFE_INTEGER;
      let top = Number.MAX_SAFE_INTEGER;
      let right = 0;
      let bottom = 0;
      for (const w of words) {
        const wl = Number(w?.Left) || 0;
        const wt = Number(w?.Top) || 0;
        const ww = Number(w?.Width) || 0;
        const wh = Number(w?.Height) || 0;
        if (wl < left) left = wl;
        if (wt < top) top = wt;
        if (wl + ww > right) right = wl + ww;
        if (wt + wh > bottom) bottom = wt + wh;
      }

      lines.push({
        text: lineText,
        frame: words.length > 0
          ? {
              left: left === Number.MAX_SAFE_INTEGER ? 0 : left,
              top: top === Number.MAX_SAFE_INTEGER ? Number(ln?.MinTop) || 0 : top,
              width: Math.max(1, right - (left === Number.MAX_SAFE_INTEGER ? 0 : left)),
              height: Math.max(1, Number(ln?.MaxHeight) || bottom - top || 20),
            }
          : undefined,
      });
    }
  }

  return {
    text: rawText || lines.map(l => l.text).join('\n'),
    blocks: lines.length > 0 ? [{ text: rawText, lines }] : [],
  };
}

export async function scanReceiptWithOcrSpace(
  imageUri: string,
  base64: string | null | undefined,
  mimeType: string,
  apiKey: string,
  currencySymbol: string = '₱'
): Promise<ParsedReceipt> {
  const dataUrl = await resolveDataUrlForApi(imageUri, base64, mimeType);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 25_000);

  try {
    const formData = new FormData();
    formData.append('base64Image', dataUrl);
    formData.append('language', 'eng');
    formData.append('OCREngine', '2');
    formData.append('isTable', 'true');
    formData.append('scale', 'true');
    formData.append('detectOrientation', 'true');
    formData.append('isOverlayRequired', 'true');

    const response = await fetch(OCR_SPACE_ENDPOINT, {
      method: 'POST',
      headers: {
        apikey: apiKey,
      },
      body: formData,
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error(`OCR.space request failed (${response.status})`);
    }

    const payload = await response.json();
    if (payload?.IsErroredOnProcessing) {
      const errMsg = Array.isArray(payload.ErrorMessage)
        ? payload.ErrorMessage.join('; ')
        : String(payload.ErrorMessage || 'OCR.space processing error');
      throw new Error(errMsg);
    }

    const firstResult = payload?.ParsedResults?.[0];
    const ocrResult = convertOcrSpaceOverlayToBlocks(firstResult);
    if (!ocrResult.text) {
      throw new Error('OCR.space returned no readable text.');
    }

    const parsed = parseReceipt(ocrResult, currencySymbol);
    return {
      ...parsed,
      sourceEngine: 'ocr-space',
    };
  } finally {
    clearTimeout(timeout);
  }
}

export interface HybridScanOptions {
  imageUri: string;
  base64?: string | null;
  mimeType?: string;
  currencySymbol?: string;
  preferOnline?: boolean;
  onStatus?: (msg: string) => void;
}

export async function scanReceiptHybrid(options: HybridScanOptions): Promise<ParsedReceipt> {
  const {
    imageUri,
    base64,
    mimeType = 'image/jpeg',
    currencySymbol = '₱',
    preferOnline = true,
    onStatus,
  } = options;

  const apiKey = resolveOcrSpaceApiKey();

  // Tier 1: Free Online OCR.space Engine 2 (table + receipt layout optimized)
  if (preferOnline && apiKey) {
    try {
      onStatus?.('Scanning receipt with free online OCR.space Engine 2...');
      const onlineParsed = await scanReceiptWithOcrSpace(
        imageUri,
        base64,
        mimeType,
        apiKey,
        currencySymbol
      );
      if (onlineParsed.items.length > 0 || onlineParsed.totalAmount > 0) {
        return onlineParsed;
      }
      onStatus?.('Online OCR found no items — falling back to local OCR...');
    } catch (err) {
      console.warn('Free online OCR.space failed, falling back to offline OCR:', err);
      onStatus?.('Online OCR unavailable — falling back to offline OCR...');
    }
  }

  // Tier 2: Free On-Device Offline ML Kit (Android/iOS)
  const isNativeOCRSupported = Platform.OS !== 'web' && Boolean(NativeModules.TextRecognition);
  if (isNativeOCRSupported) {
    onStatus?.('Reading receipt with on-device ML Kit...');
    const ocrResult = await TextRecognition.recognize(imageUri);
    if (!ocrResult || !ocrResult.text || !ocrResult.text.trim()) {
      throw new Error('No readable text detected. Please ensure the receipt is well-lit, flat, and in focus.');
    }
    onStatus?.('Filtering noise and extracting breakdown...');
    const parsed = parseReceipt(ocrResult, currencySymbol);
    return {
      ...parsed,
      sourceEngine: 'ml-kit',
    };
  }

  // Tier 3: Free Local Offline Web OCR (Bradley-Roth Adaptive Threshold + PSM 4 Tesseract.js + Strip Stitching)
  if (Platform.OS === 'web') {
    onStatus?.('Preprocessing receipt & running local OCR (0%)...');
    const webResult = await recognizeImageOnWeb(imageUri, (pct) => {
      onStatus?.(`Running local Web OCR (${pct}%)...`);
    });
    if (!webResult || !webResult.text || !webResult.text.trim()) {
      throw new Error(
        'No readable text detected in the uploaded image. Try a clearer photo or add a free OCR.space key in Settings.'
      );
    }
    onStatus?.('Filtering noise and extracting breakdown...');
    const parsed = parseReceipt(webResult, currencySymbol);
    return {
      ...parsed,
      sourceEngine: 'web-ocr',
    };
  }

  throw new Error(
    'No OCR engine available in Expo Go without an API key. Add a free OCR.space key in Scanner Settings for online scanning, or run a native build for offline ML Kit.'
  );
}
