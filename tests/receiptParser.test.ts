import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseReceipt,
  validateAndParseCentavoAmount,
  repairOcrPriceToken,
  extractTotalAmount,
  extractLineItems,
  isMeralcoBill,
  isUtilityBillText,
  parseMultiplier,
  sanitizeAndFilterItems,
} from '../utils/ReceiptParser.ts';

test('validateAndParseCentavoAmount restores missing decimal periods and preserves valid periods', () => {
  const missingPeriod = validateAndParseCentavoAmount('307493');
  assert.equal(missingPeriod.amount, 3074.93);
  assert.equal(missingPeriod.hasPeriod, false);
  assert.equal(missingPeriod.wasAdjustedByFallback, true);

  const withPeriod = validateAndParseCentavoAmount('₱ 3,542.50');
  assert.equal(withPeriod.amount, 3542.5);
  assert.equal(withPeriod.hasPeriod, true);
  assert.equal(withPeriod.wasAdjustedByFallback, false);

  const negative = validateAndParseCentavoAmount('(0.10)');
  assert.equal(negative.amount, -0.1);
});

test('parseReceipt detects Meralco bill and reconciles charges with Please Pay', () => {
  const sampleMeralco = `MERALCO
MANILA ELECTRIC COMPANY
Account No: 1234-5678-9012
Bill Date: 2026-08-15
Due Date: 2026-09-02
Generation 173598
Transmission 30154
System Loss 16047
Distribution (Meralco) 41862
Senior Citizen 2
Government Taxes 31577
Universal Charges 6657
FIT-All (Renewable) 4163
GEA-All (Renewable) 768
Lifeline 207
Other Charges 2458
PLEASE PAY ₱ 307493`;

  assert.equal(isMeralcoBill(sampleMeralco), true);
  const parsed = parseReceipt({ text: sampleMeralco, blocks: [] }, '₱');
  assert.equal(parsed.merchant, 'MERALCO');
  assert.equal(parsed.date, '2026-09-02');
  assert.equal(parsed.totalAmount, 3074.93);
  assert.ok(parsed.items.length >= 10);
});

test('parseMeralcoBill reconciliation guard prevents 100x shrinkage when total has period and charges are whole integers', () => {
  const wholePesoBill = `MERALCO
Bill Date: 2026-08-15
Due Date: 2026-09-02
Generation 1700
Transmission 300
System Loss 150
Distribution (Meralco) 450
Government Taxes 300
PLEASE PAY ₱ 2,900.00`;

  const parsed = parseReceipt({ text: wholePesoBill, blocks: [] }, '₱');
  assert.equal(parsed.totalAmount, 2900);
  const sum = parsed.items.reduce((acc, i) => acc + i.price, 0);
  assert.equal(sum, 2900);
});

test('parseReceipt parses multi-item grocery receipts with multiplier lines', () => {
  const groceryText = `SAMPLE MART
2026-09-10
2 X 61.75
Fabric Conditioner 123.50
Fresh Milk 1L 100.00
Subtotal 223.50
Total 223.50`;

  assert.equal(parseMultiplier('2 X 61.75')?.qty, 2);
  const parsed = parseReceipt({
    text: groceryText,
    blocks: [
      {
        text: 'SAMPLE MART',
        lines: [{ text: 'SAMPLE MART', frame: { top: 10, left: 10, width: 120, height: 20 } }],
      },
    ],
  }, '₱');
  assert.equal(parsed.merchant, 'SAMPLE MART');
  assert.equal(parsed.date, '2026-09-10');
  assert.equal(parsed.totalAmount, 223.5);
  assert.equal(parsed.items.length, 2);
  assert.match(parsed.items[0].description, /2x @ ₱61\.75/);
});

test('parseReceipt handles trailing VAT flags, 2-line supermarket multipliers, discounts, and filters BIR/POS noise', () => {
  const longSupermarketReceipt = `SM SUPERMARKET
123 EDSA Ave. Brgy. 10 Quezon City
VAT-REG TIN 000-123-456-00000
MIN#26060108213341569 SN#6830256505
Total Amount Due 0.00
Fresh Milk 1L 99.50 V
Organic Eggs 12s
3 X 15.50 46.50 V
Bread Loaf 52.00 NV
Store Promo Discount -10.00
Vatable Sales 167.86
VAT Amount 20.14
Subtotal 188.00
Grand Total 188.00
Cash Tendered 200.00
Change Due 12.00
Loyalty Points Earned 18
Thank you for shopping!`;

  const parsed = parseReceipt({
    text: longSupermarketReceipt,
    blocks: [{ text: 'SM SUPERMARKET', lines: [{ text: 'SM SUPERMARKET', frame: { top: 5, left: 5, width: 140, height: 20 } }] }],
  }, '₱');

  assert.equal(parsed.merchant, 'SM SUPERMARKET');
  assert.equal(parsed.totalAmount, 188);
  assert.equal(parsed.items.length, 4);
  assert.equal(parsed.items[0].description, 'Fresh Milk 1L');
  assert.equal(parsed.items[0].price, 99.5);
  assert.equal(parsed.items[1].description, 'Organic Eggs 12s (3x @ ₱15.50)');
  assert.equal(parsed.items[1].price, 46.5);
  assert.equal(parsed.items[2].description, 'Bread Loaf');
  assert.equal(parsed.items[2].price, 52);
  assert.equal(parsed.items[3].description, 'Store Promo Discount');
  assert.equal(parsed.items[3].price, -10);
  assert.ok((parsed.filteredLinesCount ?? 0) >= 8);
});

test('parseReceipt detects non-Meralco utility/telecom bills (Maynilad, PLDT)', () => {
  const waterBill = `MAYNILAD WATER SERVICES
Account No: 1122-3344-5566
Statement Date: 2026-09-01
Due Date: 2026-09-20
Previous Reading 1020 cu.m
Present Reading 1045 cu.m
Basic Charge 420.50
Environmental Charge 84.10
Sewerage Charge 105.00
Maintenance Service Charge 2.50
Government Taxes / VAT 73.45
Total Amount Due 685.55`;

  assert.equal(isUtilityBillText(waterBill), true);
  const parsed = parseReceipt({ text: waterBill, blocks: [] }, '₱');
  assert.equal(parsed.merchant, 'MAYNILAD');
  assert.equal(parsed.isUtilityBill, true);
  assert.equal(parsed.categoryHint, 'Bills & Utilities');
  assert.equal(parsed.dueDate, '2026-09-20');
  assert.equal(parsed.totalAmount, 685.55);
  assert.ok(parsed.items.some(i => i.description === 'Basic Charge' && i.price === 420.5));
  assert.ok(parsed.items.every(i => !/reading|account no/i.test(i.description)));
});

test('sanitizeAndFilterItems removes noise items and keeps legitimate negative discounts', () => {
  const { items, removedCount } = sanitizeAndFilterItems([
    { id: '1', description: 'VAT-REG TIN 000-000-000', price: 100 },
    { id: '2', description: 'Cash Tendered', price: 500 },
    { id: '3', description: 'Chicken Breast 1kg', price: 245.5 },
    { id: '4', description: 'Senior Citizen Discount', price: -24.55 },
    { id: '5', description: 'Invalid Negative', price: -50 },
  ]);
  assert.equal(removedCount, 3);
  assert.equal(items.length, 2);
  assert.equal(items[0].description, 'Chicken Breast 1kg');
  assert.equal(items[1].price, -24.55);
});

test('repairOcrPriceToken repairs common thermal OCR price typos', () => {
  assert.equal(repairOcrPriceToken('123,50'), '123.50');
  assert.equal(repairOcrPriceToken('123. 50'), '123.50');
  assert.equal(repairOcrPriceToken('99.5O'), '99.50');
  assert.equal(repairOcrPriceToken('1S0.00'), '150.00');
});

test('extractTotalAmount handles split-line totals, non-payable exclusions, and cash-minus-change fallback', () => {
  const splitTotalText = `ROBINSONS SUPERMARKET
Fresh Milk 1L 99.50
TOTAL
₱1,862.95
VATABLE SALES 1663.35`;
  assert.equal(extractTotalAmount([], splitTotalText), 1862.95);

  const nonPayableText = `GROCERY MART
Total Items: 37
TOTAL REF 991234
Grand Total 450.25
VAT Amount 48.24`;
  assert.equal(extractTotalAmount([], nonPayableText), 450.25);

  const cashMinusChangeText = `LOCAL STORE
Rice 5kg 320.00
Cooking Oil 199.50
Beverage Pack 250.00
Cash Tendered 1,000.00
Change Due 230.50`;
  assert.equal(extractTotalAmount([], cashMinusChangeText), 769.5);
});

test('extractLineItems joins 2-line split item descriptions with next-line prices', () => {
  const splitItemText = `MERCHANT MART
Fresh Milk 1L
₱99.50
Organic Eggs 12s 145.00
Total 244.50`;
  const items = extractLineItems([], splitItemText);
  assert.ok(items.some(i => i.description === 'Fresh Milk 1L' && i.price === 99.5));
  assert.ok(items.some(i => i.description === 'Organic Eggs 12s' && i.price === 145));
});
