import test from 'node:test';
import assert from 'node:assert/strict';
import { bigramSimilarity, stitchOverlappingOcrResults } from '../utils/ReceiptStitcher.ts';
import { classifyReceiptLine, getClassifierInfo } from '../utils/ReceiptLineClassifier.ts';
import { RECEIPT_CLASSIFIER_MODEL } from '../utils/receiptClassifierModel.ts';

test('RECEIPT_CLASSIFIER_MODEL includes real CORD v2 & SROIE training metadata with >= 80% accuracy', () => {
  const info = getClassifierInfo();
  assert.ok(info.cordTrainReceipts > 0);
  assert.ok(info.sroieTrainReceipts > 0);
  assert.ok(RECEIPT_CLASSIFIER_MODEL.validationAccuracy >= 0.8);
  assert.ok(info.vocabSize >= 80);
});

test('classifyReceiptLine classifies items, totals, discounts, and unseen noise lines', () => {
  const itemRes = classifyReceiptLine('Organic Milk 1L 99.50 V', { yNorm: 0.4, isAfterTotal: false });
  assert.equal(itemRes.label, 'ITEM');
  assert.ok(itemRes.confidence >= 0.55);

  const totalRes = classifyReceiptLine('Grand Total ₱1,862.95', { yNorm: 0.72, isAfterTotal: false });
  assert.equal(totalRes.label, 'TOTAL');
  assert.ok(totalRes.confidence >= 0.7);

  const discRes = classifyReceiptLine('Senior Citizen Discount -42.50', { yNorm: 0.62, isAfterTotal: false });
  assert.equal(discRes.label, 'DISCOUNT');

  const unseenNoiseLines = [
    'POS Terminal #04 - Clerk Ana',
    'BIR Accreditation No. 123-456',
    'Customer Hotline 8888-1234',
    'Thank you come again',
  ];
  for (const noise of unseenNoiseLines) {
    const res = classifyReceiptLine(noise, { yNorm: 0.9, isAfterTotal: true });
    assert.equal(res.label, 'NOISE', `Expected NOISE for "${noise}", got ${res.label}`);
  }
});

test('stitchOverlappingOcrResults merges 3 tall-receipt strips and deduplicates overlap boundaries', () => {
  assert.ok(bigramSimilarity('Fresh Milk 1L 99.50', 'Fresh Milk 1L 99.50') === 1);

  const tile1 = {
    yOffset: 0,
    result: {
      text: 'SAMPLE MART\nFresh Milk 1L 99.50\nOrganic Eggs 12s 145.00',
      blocks: [
        {
          text: 'tile1',
          lines: [
            { text: 'SAMPLE MART', frame: { left: 10, top: 20, width: 200, height: 22 } },
            { text: 'Fresh Milk 1L 99.50', frame: { left: 10, top: 80, width: 280, height: 20 } },
            { text: 'Organic Eggs 12s 145.00', frame: { left: 10, top: 140, width: 280, height: 20 } },
          ],
        },
      ],
    },
  };

  const tile2 = {
    yOffset: 120,
    result: {
      text: 'Organic Eggs 12s 145.00\nBread Loaf 52.00',
      blocks: [
        {
          text: 'tile2',
          lines: [
            // Overlap duplicate at y = 120 + 22 = 142 (within tolerance of y = 140)
            { text: 'Organic Eggs 12s 145.0', frame: { left: 10, top: 22, width: 270, height: 20 } },
            { text: 'Bread Loaf 52.00', frame: { left: 10, top: 80, width: 240, height: 20 } },
          ],
        },
      ],
    },
  };

  const tile3 = {
    yOffset: 180,
    result: {
      text: 'Bread Loaf 52.00\nTotal 296.50',
      blocks: [
        {
          text: 'tile3',
          lines: [
            { text: 'Bread Loaf 52.00', frame: { left: 10, top: 20, width: 240, height: 20 } },
            { text: 'Total 296.50', frame: { left: 10, top: 90, width: 200, height: 22 } },
          ],
        },
      ],
    },
  };

  const stitched = stitchOverlappingOcrResults([tile1, tile2, tile3]);
  const lines = stitched.text.split('\n');
  assert.deepEqual(lines, [
    'SAMPLE MART',
    'Fresh Milk 1L 99.50',
    'Organic Eggs 12s 145.00',
    'Bread Loaf 52.00',
    'Total 296.50',
  ]);
});

test('classifyReceiptLine maintains >= 80% recall on typical supermarket line items', () => {
  const supermarketItems = [
    'Fresh Milk 1L 99.50',
    'Organic Brown Eggs 12s 145.00',
    'White Bread Loaf 65.00',
    'Chicken Breast 1kg 245.50',
    'Purefoods Corned Beef 150g 42.25',
  ];
  let itemHits = 0;
  for (const line of supermarketItems) {
    const res = classifyReceiptLine(line, { yNorm: 0.45, isAfterTotal: false });
    if (res.label === 'ITEM') itemHits++;
  }
  assert.ok(
    itemHits >= 4,
    `Expected >= 4/5 supermarket items classified as ITEM, got ${itemHits}/5`,
  );
});
