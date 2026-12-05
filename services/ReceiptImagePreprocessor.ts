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

export async function preprocessReceiptForOcr(imageUri: string): Promise<PreprocessResult> {
  return {
    tiles: [{ dataUrl: imageUri, yOffset: 0, width: 0, height: 0 }],
    wasTiled: false,
  };
}

export async function compressImageForFreeOcrApi(imageUri: string): Promise<string> {
  return imageUri;
}
