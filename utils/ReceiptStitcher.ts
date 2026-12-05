import type { MLKitRecognitionResult, MLKitTextBlock, MLKitTextLine } from './ReceiptParser';

export interface OcrTileResult {
  yOffset: number;
  result: MLKitRecognitionResult;
}

function normalizeForSimilarity(text: string): string {
  return text.toLowerCase().replace(/\s+/g, ' ').trim();
}

export function bigramSimilarity(a: string, b: string): number {
  const s1 = normalizeForSimilarity(a);
  const s2 = normalizeForSimilarity(b);
  if (!s1 || !s2) return 0;
  if (s1 === s2) return 1;
  if (s1.length < 2 || s2.length < 2) return s1 === s2 ? 1 : 0;

  const bigrams1 = new Map<string, number>();
  for (let i = 0; i < s1.length - 1; i++) {
    const bg = s1.slice(i, i + 2);
    bigrams1.set(bg, (bigrams1.get(bg) || 0) + 1);
  }

  let matches = 0;
  for (let i = 0; i < s2.length - 1; i++) {
    const bg = s2.slice(i, i + 2);
    const count = bigrams1.get(bg) || 0;
    if (count > 0) {
      matches++;
      bigrams1.set(bg, count - 1);
    }
  }

  return (2 * matches) / (s1.length - 1 + (s2.length - 1));
}

interface PositionedLine {
  line: MLKitTextLine;
  tileIndex: number;
  lineOrder: number;
}

export function stitchOverlappingOcrResults(tiles: OcrTileResult[]): MLKitRecognitionResult {
  if (!tiles || tiles.length === 0) {
    return { text: '', blocks: [] };
  }

  const allLines: PositionedLine[] = [];
  const adjustedBlocks: MLKitTextBlock[] = [];
  let seq = 0;

  for (let tIdx = 0; tIdx < tiles.length; tIdx++) {
    const tile = tiles[tIdx];
    const yOff = tile.yOffset || 0;
    const blocks = tile.result?.blocks || [];

    if (blocks.length > 0) {
      for (const blk of blocks) {
        const shiftedLines: MLKitTextLine[] = (blk.lines || []).map((ln) => {
          const shifted: MLKitTextLine = {
            ...ln,
            frame: ln.frame
              ? {
                  ...ln.frame,
                  top: ln.frame.top + yOff,
                }
              : undefined,
          };
          allLines.push({ line: shifted, tileIndex: tIdx, lineOrder: seq++ });
          return shifted;
        });

        adjustedBlocks.push({
          ...blk,
          frame: blk.frame
            ? {
                ...blk.frame,
                top: blk.frame.top + yOff,
              }
            : undefined,
          lines: shiftedLines,
        });
      }
    } else if (tile.result?.text) {
      const rawLines = tile.result.text.split('\n').map(l => l.trim()).filter(Boolean);
      for (let i = 0; i < rawLines.length; i++) {
        const ln: MLKitTextLine = {
          text: rawLines[i],
          frame: { left: 0, top: yOff + i * 24, width: 1000, height: 20 },
        };
        allLines.push({ line: ln, tileIndex: tIdx, lineOrder: seq++ });
      }
    }
  }

  // Sort by vertical position ascending, preserving sequence when top is equal or missing
  allLines.sort((a, b) => {
    const topA = a.line.frame?.top ?? Number.MAX_SAFE_INTEGER;
    const topB = b.line.frame?.top ?? Number.MAX_SAFE_INTEGER;
    if (topA !== topB) return topA - topB;
    return a.lineOrder - b.lineOrder;
  });

  // Deduplicate overlapping lines captured in adjacent strip boundaries
  const deduped: PositionedLine[] = [];
  for (const item of allLines) {
    const textNorm = normalizeForSimilarity(item.line.text);
    if (!textNorm) continue;

    let duplicateIdx = -1;
    for (let j = deduped.length - 1; j >= 0 && j >= deduped.length - 8; j--) {
      const prev = deduped[j];
      if (prev.tileIndex === item.tileIndex) continue;

      const prevTop = prev.line.frame?.top;
      const currTop = item.line.frame?.top;
      const avgHeight = ((prev.line.frame?.height ?? 20) + (item.line.frame?.height ?? 20)) / 2;
      const yTol = Math.max(30, avgHeight * 1.5);

      if (prevTop !== undefined && currTop !== undefined && Math.abs(currTop - prevTop) > yTol) {
        continue;
      }

      const prevNorm = normalizeForSimilarity(prev.line.text);
      const isContained =
        (prevNorm.length >= 4 && textNorm.includes(prevNorm)) ||
        (textNorm.length >= 4 && prevNorm.includes(textNorm));
      const sim = bigramSimilarity(prevNorm, textNorm);

      if (sim >= 0.76 || isContained) {
        duplicateIdx = j;
        break;
      }
    }

    if (duplicateIdx !== -1) {
      if (item.line.text.trim().length > deduped[duplicateIdx].line.text.trim().length) {
        deduped[duplicateIdx] = item;
      }
    } else {
      deduped.push(item);
    }
  }

  const finalLines = deduped.map(d => d.line);
  const text = finalLines.map(l => l.text.trim()).filter(Boolean).join('\n');

  const finalBlocks: MLKitTextBlock[] =
    adjustedBlocks.length > 0 && tiles.length === 1
      ? adjustedBlocks
      : [
          {
            text,
            lines: finalLines,
          },
        ];

  return { text, blocks: finalBlocks };
}
