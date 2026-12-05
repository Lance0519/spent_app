import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  resetMockDB,
  setDBForTesting,
  createMockDB,
  getAccounts,
  addAccount,
  deleteAccount,
  transferFunds,
  addTransaction,
  updateTransaction,
  deleteTransaction,
  addCategory,
  updateCategory,
  getCategories,
  saveBudget,
  getBudgets,
  addGoal,
  getGoals,
  contributeToGoal,
  exportTransactionsCSV,
  exportBackupJSON,
  importBackupJSON,
  getMonthlySummary,
  getMonthlyCategoryExpenses,
  getUserProfile,
  updateThemeMode,
  updateDailyReminderEnabled,
  getGeminiApiKey,
  updateGeminiApiKey,
  getOcrSpaceApiKey,
  updateOcrSpaceApiKey,
  getLearnedCategoryForMerchant,
} from '../db/database.ts';
import { FinanceService } from '../services/FinanceService.ts';
import { toLocalDateString } from '../utils/dates.ts';

beforeEach(() => {
  resetMockDB();
  setDBForTesting(createMockDB() as any);
});

test('transferFunds creates transfer, updates both account balances, and supports update + delete rollback', () => {
  const [cash, bank] = getAccounts();
  addTransaction('Paycheck', 1000, 'income', 'Salary', toLocalDateString(), cash.id);
  transferFunds(cash.id, bank.id, 400, 'Deposit to bank');

  let accounts = getAccounts();
  assert.equal(accounts.find(a => a.id === cash.id)?.balance, 600);
  assert.equal(accounts.find(a => a.id === bank.id)?.balance, 400);

  const backup = JSON.parse(exportBackupJSON());
  const transferTx = backup.data.transactions.find((t: any) => t.type === 'transfer');
  assert.ok(transferTx);

  // Reject changing transfer type
  assert.throws(() => {
    updateTransaction(transferTx.id, 'Bad Edit', -400, 'expense', 'Food', toLocalDateString(), cash.id);
  }, /Transfer transactions cannot change type/);

  // Update transfer amount from 400 -> 250
  updateTransaction(transferTx.id, 'Deposit to bank', -250, 'transfer', 'Transfer', toLocalDateString(), cash.id);
  accounts = getAccounts();
  assert.equal(accounts.find(a => a.id === cash.id)?.balance, 750);
  assert.equal(accounts.find(a => a.id === bank.id)?.balance, 250);

  // Delete transfer rolls back both accounts
  deleteTransaction(transferTx.id);
  accounts = getAccounts();
  assert.equal(accounts.find(a => a.id === cash.id)?.balance, 1000);
  assert.equal(accounts.find(a => a.id === bank.id)?.balance, 0);
});

test('contributeToGoal links goal_id and deleteTransaction rolls back goal progress and account balance', () => {
  const [cash] = getAccounts();
  addTransaction('Bonus', 2000, 'income', 'Bonus', toLocalDateString(), cash.id);
  addGoal('Emergency Fund', 5000, '#10b981', 'wallet');
  const [goal] = getGoals();

  contributeToGoal(goal.id, cash.id, 500);
  assert.equal(getAccounts().find(a => a.id === cash.id)?.balance, 1500);
  assert.equal(getGoals()[0].current_amount, 500);

  const backup = JSON.parse(exportBackupJSON());
  const goalTx = backup.data.transactions.find((t: any) => t.goal_id === goal.id);
  assert.ok(goalTx);

  deleteTransaction(goalTx.id);
  assert.equal(getAccounts().find(a => a.id === cash.id)?.balance, 2000);
  assert.equal(getGoals()[0].current_amount, 0);
});

test('deleteAccount guards against linked transactions and supports reassignment', () => {
  addAccount('Temp Wallet', 'ewallet', 100, 'PHP');
  const accounts = getAccounts();
  const cash = accounts[0];
  const temp = accounts.find(a => a.name === 'Temp Wallet')!;

  addTransaction('Coffee', -50, 'expense', 'Food', toLocalDateString(), temp.id);

  assert.throws(() => deleteAccount(temp.id), /linked transactions/);

  deleteAccount(temp.id, cash.id);
  assert.equal(getAccounts().some(a => a.id === temp.id), false);
});

test('updateCategory cascades rename to transactions and budgets', () => {
  const [cash] = getAccounts();
  addCategory('OldSnack', 'coffee', '#f97316', 'expense');
  const cat = getCategories().find(c => c.name === 'OldSnack')!;
  saveBudget('OldSnack', 1000, 'monthly');
  addTransaction('Chips', -50, 'expense', 'OldSnack', toLocalDateString(), cash.id);

  updateCategory(cat.id, 'Snacks', 'coffee', '#f97316', 'expense');
  assert.equal(getBudgets()[0].category, 'Snacks');

  const backup = JSON.parse(exportBackupJSON());
  assert.equal(backup.data.transactions[0].category, 'Snacks');
});

test('exportTransactionsCSV neutralizes spreadsheet formula injection', () => {
  const [cash] = getAccounts();
  addTransaction('=cmd|" /C calc"!A0', -25, 'expense', '+Hacked', toLocalDateString(), cash.id);
  const csv = exportTransactionsCSV();
  assert.match(csv, /"'=cmd/);
  assert.match(csv, /"'\+Hacked"/);
});

test('importBackupJSON validates payload, preserves notes and profile settings, and rejects malformed data', () => {
  const [cash] = getAccounts();
  addTransaction('Receipt Lunch', -120, 'expense', 'Food', toLocalDateString(), cash.id, null, '=== RECEIPT: CAFE ===');
  updateThemeMode('dark');
  updateDailyReminderEnabled(true);

  const json = exportBackupJSON();
  assert.throws(() => importBackupJSON('{bad'), /Malformed JSON/);
  assert.throws(() => importBackupJSON(JSON.stringify({ data: { accounts: 'not-array' } })), /Invalid accounts array/);

  importBackupJSON(json);
  const restored = JSON.parse(exportBackupJSON());
  assert.equal(restored.data.transactions[0].notes, '=== RECEIPT: CAFE ===');
  assert.equal(getUserProfile().theme_mode, 'dark');
  assert.equal(getUserProfile().daily_reminder_enabled, 1);
});

test('getMonthlySummary excludes loans and transfers from income and expense totals', () => {
  const [cash, bank] = getAccounts();
  const today = toLocalDateString();
  addTransaction('Salary', 5000, 'income', 'Salary', today, cash.id);
  addTransaction('Groceries', -1200, 'expense', 'Groceries', today, cash.id);
  addTransaction('Borrowed Cash', 3000, 'loan', 'Borrowed', today, cash.id);
  transferFunds(cash.id, bank.id, 1000, 'Move');

  const summary = getMonthlySummary(today);
  assert.equal(summary.totalIncome, 5000);
  assert.equal(summary.totalExpense, 1200);
  assert.equal(summary.netSavings, 3800);
});

test('exportBackupJSON strips gemini_api_key while local storage preserves it', () => {
  updateGeminiApiKey('AIzaTestSecretKey123');
  assert.equal(getGeminiApiKey(), 'AIzaTestSecretKey123');

  const backup = JSON.parse(exportBackupJSON());
  assert.equal(backup.data.userProfile[0].gemini_api_key, undefined);
  assert.equal(JSON.stringify(backup).includes('AIzaTestSecretKey123'), false);
});

test('getLearnedCategoryForMerchant returns the most frequent saved expense category for a merchant', () => {
  const [cash] = getAccounts();
  const today = toLocalDateString();
  addTransaction('Starbucks', -195, 'expense', 'Food', today, cash.id);
  addTransaction('Starbucks', -185, 'expense', 'Food', today, cash.id);
  addTransaction('Starbucks', -350, 'expense', 'Shopping', today, cash.id);

  assert.equal(getLearnedCategoryForMerchant('starbucks'), 'Food');
  assert.equal(getLearnedCategoryForMerchant('Unknown Place'), null);
});

test('exportBackupJSON strips ocr_space_api_key while local storage preserves it', () => {
  updateOcrSpaceApiKey('K8123456789TestFree');
  assert.equal(getOcrSpaceApiKey(), 'K8123456789TestFree');

  const backup = JSON.parse(exportBackupJSON());
  assert.equal(backup.data.userProfile[0].ocr_space_api_key, undefined);
  assert.equal(JSON.stringify(backup).includes('K8123456789TestFree'), false);
});

test('getMonthlyCategoryExpenses aggregates only target-month expense rows by category', () => {
  const [cash, bank] = getAccounts();
  const targetMonth = '2026-10-15';
  addTransaction('Lunch', -250.5, 'expense', 'Food', '2026-10-05', cash.id);
  addTransaction('Dinner', -149.5, 'expense', 'Food', '2026-10-12', cash.id);
  addTransaction('Meralco', -1800, 'expense', 'Bills & Utilities', '2026-10-20', cash.id);
  addTransaction('Other Month Coffee', -195, 'expense', 'Food', '2026-09-29', cash.id);
  addTransaction('Salary', 25000, 'income', 'Salary', '2026-10-01', cash.id);
  addTransaction('Loan', 3000, 'loan', 'Borrowed', '2026-10-10', cash.id);
  transferFunds(cash.id, bank.id, 1000, 'Transfer', '2026-10-11');

  const totals = getMonthlyCategoryExpenses(targetMonth);
  assert.equal(totals['Food'], 400);
  assert.equal(totals['Bills & Utilities'], 1800);
  assert.equal(totals['Salary'], undefined);
  assert.equal(totals['Borrowed'], undefined);
  assert.equal(totals['Transfer'], undefined);
});

test('FinanceService.getTransactions supports limit and offset pagination without overlap', () => {
  const [cash] = getAccounts();
  for (let i = 1; i <= 5; i++) {
    addTransaction(`Item ${i}`, -i * 10, 'expense', 'Food', `2026-11-0${i}`, cash.id);
  }

  const page1 = FinanceService.getTransactions({ limit: 2, offset: 0 });
  const page2 = FinanceService.getTransactions({ limit: 2, offset: 2 });
  const page3 = FinanceService.getTransactions({ limit: 2, offset: 4 });

  assert.equal(page1.length, 2);
  assert.equal(page2.length, 2);
  assert.equal(page3.length, 1);

  const titles = [...page1, ...page2, ...page3].map(t => t.title);
  assert.deepEqual(titles, ['Item 5', 'Item 4', 'Item 3', 'Item 2', 'Item 1']);
});
