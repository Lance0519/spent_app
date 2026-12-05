import { createWorker, PSM } from 'tesseract.js';
import type { MLKitRecognitionResult, MLKitTextBlock, MLKitTextLine } from '../utils/ReceiptParser';
import { preprocessReceiptForOcr } from './ReceiptImagePreprocessor';
import { OcrTileResult, stitchOverlappingOcrResults } from '../utils/ReceiptStitcher';

export async function recognizeImageOnWeb(
  imageUri: string,
  onProgress?: (progress: number) => void
): Promise<MLKitRecognitionResult | null> {
  const { tiles } = await preprocessReceiptForOcr(imageUri);
  const totalTiles = Math.max(1, tiles.length);
  let activeTileIndex = 0;

  const worker = await createWorker('eng', 1, {
    logger: (msg) => {
      if (msg.status === 'recognizing text' && typeof msg.progress === 'number') {
        const overall = ((activeTileIndex + msg.progress) / totalTiles) * 100;
        onProgress?.(Math.min(100, Math.round(overall)));
      }
    },
  });

  try {
    await worker.setParameters({
      tessedit_pageseg_mode: PSM.SINGLE_COLUMN,
      preserve_interword_spaces: '1',
    });

    const tileResults: OcrTileResult[] = [];

    for (let i = 0; i < tiles.length; i++) {
      activeTileIndex = i;
      const tile = tiles[i];
      const result = await worker.recognize(tile.dataUrl, undefined, { text: true, blocks: true });
      const data = result?.data;
      const rawText = data?.text || '';

      const blocks: MLKitTextBlock[] = (data?.blocks || []).map((blk) => {
        const lines: MLKitTextLine[] = [];
        for (const para of blk.paragraphs || []) {
          for (const ln of para.lines || []) {
            const text = (ln.text || '').trim();
            if (!text) continue;
            const b = ln.bbox;
            lines.push({
              text,
              frame: b
                ? {
                    left: b.x0,
                    top: b.y0,
                    width: Math.max(1, b.x1 - b.x0),
                    height: Math.max(1, b.y1 - b.y0),
                  }
                : undefined,
            });
          }
        }
        return {
          text: (blk.text || '').trim(),
          frame: blk.bbox
            ? {
                left: blk.bbox.x0,
                top: blk.bbox.y0,
                width: Math.max(1, blk.bbox.x1 - blk.bbox.x0),
                height: Math.max(1, blk.bbox.y1 - blk.bbox.y0),
              }
            : undefined,
          lines,
        };
      });

      tileResults.push({
        yOffset: tile.yOffset,
        result: { text: rawText, blocks },
      });
    }

    onProgress?.(100);
    return stitchOverlappingOcrResults(tileResults);
  } finally {
    try {
      await worker.terminate();
    } catch {}
  }
}
