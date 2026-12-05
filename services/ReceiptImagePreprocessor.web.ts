export interface PreprocessedTile {
  dataUrl: string;
  yOffset: number;
  width: number;
  height: number;
}

export interface PreprocessResult {
  tiles: PreprocessedTile[];
  wasTiled: boolean;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load receipt image for preprocessing'));
    img.src = src;
  });
}

/**
 * Fast integral-image Bradley-Roth local adaptive thresholding.
 * Handles shadowed/wrinkled thermal receipts far better than global contrast.
 */
function applyBradleyAdaptiveThreshold(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  windowSize: number = 31,
  t: number = 0.11
): void {
  const imgData = ctx.getImageData(0, 0, width, height);
  const data = imgData.data;
  const total = width * height;
  const gray = new Uint8Array(total);

  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    gray[p] = Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
  }

  // Build 2D prefix-sum integral table (Uint32Array halves RAM vs Float64Array; max <= 1600*4800*255 < 4.29B)
  const integral = new Uint32Array(total);
  for (let y = 0; y < height; y++) {
    let rowSum = 0;
    const rowOffset = y * width;
    for (let x = 0; x < width; x++) {
      rowSum += gray[rowOffset + x];
      integral[rowOffset + x] = y === 0 ? rowSum : integral[(y - 1) * width + x] + rowSum;
    }
  }

  const half = Math.floor(windowSize / 2);
  const thresholdFactor = 1 - t;

  for (let y = 0; y < height; y++) {
    const y1 = Math.max(0, y - half);
    const y2 = Math.min(height - 1, y + half);
    const rowOffset = y * width;

    for (let x = 0; x < width; x++) {
      const x1 = Math.max(0, x - half);
      const x2 = Math.min(width - 1, x + half);
      const count = (x2 - x1 + 1) * (y2 - y1 + 1);

      let sum = integral[y2 * width + x2];
      if (y1 > 0) sum -= integral[(y1 - 1) * width + x2];
      if (x1 > 0) sum -= integral[y2 * width + (x1 - 1)];
      if (y1 > 0 && x1 > 0) sum += integral[(y1 - 1) * width + (x1 - 1)];

      const idx = rowOffset + x;
      const out = gray[idx] * count < sum * thresholdFactor ? 0 : 255;
      const pIdx = idx * 4;
      data[pIdx] = out;
      data[pIdx + 1] = out;
      data[pIdx + 2] = out;
    }
  }

  ctx.putImageData(imgData, 0, 0);
}

export async function preprocessReceiptForOcr(imageUri: string): Promise<PreprocessResult> {
  if (typeof document === 'undefined') {
    return {
      tiles: [{ dataUrl: imageUri, yOffset: 0, width: 0, height: 0 }],
      wasTiled: false,
    };
  }

  const img = await loadImage(imageUri);
  const origW = img.naturalWidth || img.width;
  const origH = img.naturalHeight || img.height;

  if (!origW || !origH) {
    return {
      tiles: [{ dataUrl: imageUri, yOffset: 0, width: 0, height: 0 }],
      wasTiled: false,
    };
  }

  // Normalize width (1200–1600px) and cap height at 4800px to avoid OOM on ultra-tall mobile images
  let targetW = origW;
  if (origW < 1200) {
    targetW = 1200;
  } else if (origW > 1600) {
    targetW = 1600;
  }
  let targetH = Math.max(1, Math.round(origH * (targetW / origW)));
  if (targetH > 4800) {
    const heightScale = 4800 / targetH;
    targetH = 4800;
    targetW = Math.max(600, Math.round(targetW * heightScale));
  }

  const fullCanvas = document.createElement('canvas');
  fullCanvas.width = targetW;
  fullCanvas.height = targetH;
  const fullCtx = fullCanvas.getContext('2d', { willReadFrequently: true });
  if (!fullCtx) {
    return {
      tiles: [{ dataUrl: imageUri, yOffset: 0, width: origW, height: origH }],
      wasTiled: false,
    };
  }

  fullCtx.drawImage(img, 0, 0, targetW, targetH);
  applyBradleyAdaptiveThreshold(fullCtx, targetW, targetH, 31, 0.11);

  // Tall receipts/bills: slice into overlapping vertical strips so OCR keeps crisp character scale
  if (targetH / targetW <= 1.75) {
    const dataUrl = fullCanvas.toDataURL('image/png');
    fullCanvas.width = 0;
    fullCanvas.height = 0;
    return {
      tiles: [{ dataUrl, yOffset: 0, width: targetW, height: targetH }],
      wasTiled: false,
    };
  }

  const maxTiles = 6;
  const minTileHeight = Math.round(targetW * 1.35);
  const overlapRatio = 0.16;
  const tileHeight = Math.max(minTileHeight, Math.ceil(targetH / (maxTiles - (maxTiles - 1) * overlapRatio)));
  const overlap = Math.round(tileHeight * overlapRatio);
  const step = Math.max(100, tileHeight - overlap);

  const tiles: PreprocessedTile[] = [];
  for (let y = 0; y < targetH && tiles.length < maxTiles; y += step) {
    const remaining = targetH - y;
    const h = Math.min(tileHeight, remaining);
    const tileCanvas = document.createElement('canvas');
    tileCanvas.width = targetW;
    tileCanvas.height = h;
    const tileCtx = tileCanvas.getContext('2d');
    if (tileCtx) {
      tileCtx.drawImage(fullCanvas, 0, y, targetW, h, 0, 0, targetW, h);
      tiles.push({
        dataUrl: tileCanvas.toDataURL('image/png'),
        yOffset: y,
        width: targetW,
        height: h,
      });
    }
    tileCanvas.width = 0;
    tileCanvas.height = 0;
    if (y + h >= targetH) break;
  }

  fullCanvas.width = 0;
  fullCanvas.height = 0;

  return {
    tiles,
    wasTiled: tiles.length > 1,
  };
}

/**
 * Resizes/compresses an image on Web to <= 1200px wide JPEG (quality 0.78)
 * so uploads stay well under OCR.space's 1 MB free-tier limit.
 */
export async function compressImageForFreeOcrApi(imageUri: string): Promise<string> {
  if (typeof document === 'undefined') return imageUri;
  const img = await loadImage(imageUri);
  const origW = img.naturalWidth || img.width;
  const origH = img.naturalHeight || img.height;
  if (!origW || !origH) return imageUri;

  const targetW = Math.min(1200, origW);
  const scale = targetW / origW;
  const targetH = Math.max(1, Math.round(origH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    canvas.width = 0;
    canvas.height = 0;
    return imageUri;
  }
  ctx.drawImage(img, 0, 0, targetW, targetH);
  const dataUrl = canvas.toDataURL('image/jpeg', 0.78);
  canvas.width = 0;
  canvas.height = 0;
  return dataUrl;
}
