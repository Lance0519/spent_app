import type { MLKitRecognitionResult } from '../utils/ReceiptParser';

export async function recognizeImageOnWeb(
  _imageUri: string,
  _onProgress?: (progress: number) => void
): Promise<MLKitRecognitionResult | null> {
  return null;
}
