import * as SQLite from 'expo-sqlite';
import { Platform } from 'react-native';
import { getCurrentMonthPrefix, getMonthPrefix, roundCurrency, toLocalDateString } from '../utils/dates';

let db: SQLite.SQLiteDatabase | null = null;
let isWebFallback = false;

export const setDBForTesting = (customDb: SQLite.SQLiteDatabase | null) => {
  db = customDb;
};

export type Category = {
  id: number;
  name: string;
  icon: string;
  color: string;
  type: string;
};

export const DEFAULT_BUILTIN_CATEGORIES: Omit<Category, 'id'>[] = [
  // Expense categories
  { name: 'Food', icon: 'coffee', color: '#f97316', type: 'expense' },
  { name: 'Groceries', icon: 'shopping-cart', color: '#ea580c', type: 'expense' },
  { name: 'Transport', icon: 'train', color: '#3b82f6', type: 'expense' },
  { name: 'Fuel', icon: 'fuel', color: '#0284c7', type: 'expense' },
  { name: 'Bills & Utilities', icon: 'zap', color: '#ef4444', type: 'expense' },
  { name: 'Housing & Rent', icon: 'home', color: '#8b5cf6', type: 'expense' },
  { name: 'Healthcare', icon: 'heart-pulse', color: '#e11d48', type: 'expense' },
  { name: 'Shopping', icon: 'package', color: '#ec4899', type: 'expense' },
  { name: 'Entertainment', icon: 'gamepad-2', color: '#a855f7', type: 'expense' },
  { name: 'Education', icon: 'graduation-cap', color: '#06b6d4', type: 'expense' },
  { name: 'Travel', icon: 'plane', color: '#0ea5e9', type: 'expense' },
  { name: 'Personal Care', icon: 'scissors', color: '#d946ef', type: 'expense' },
  { name: 'Fitness', icon: 'dumbbell', color: '#10b981', type: 'expense' },
  { name: 'Insurance', icon: 'shield', color: '#64748b', type: 'expense' },
  { name: 'Gifts & Donations', icon: 'gift', color: '#f43f5e', type: 'expense' },

  // Income categories
  { name: 'Salary', icon: 'wallet', color: '#10b981', type: 'income' },
  { name: 'Allowance', icon: 'gift', color: '#06b6d4', type: 'income' },
  { name: 'Freelance', icon: 'laptop', color: '#3b82f6', type: 'income' },
  { name: 'Bonus', icon: 'trending-up', color: '#8b5cf6', type: 'income' },
  { name: 'Business', icon: 'briefcase', color: '#6366f1', type: 'income' },
  { name: 'Investments', icon: 'trending-up', color: '#059669', type: 'income' },
  { name: 'Rental Income', icon: 'home', color: '#14b8a6', type: 'income' },
  { name: 'Other Income', icon: 'dollar-sign', color: '#84cc16', type: 'income' },

  // Loan categories
  { name: 'SPayLater', icon: 'shopping-cart', color: '#f97316', type: 'loan' },
  { name: 'GLoan / Maya', icon: 'smartphone', color: '#06b6d4', type: 'loan' },
  { name: 'Credit Card', icon: 'credit-card', color: '#ec4899', type: 'loan' },
  { name: 'Bank Loan', icon: 'landmark', color: '#3b82f6', type: 'loan' },
  { name: 'Personal Loan', icon: 'briefcase', color: '#8b5cf6', type: 'loan' },
  { name: 'Borrowed', icon: 'piggy-bank', color: '#eab308', type: 'loan' },
  { name: 'Lent', icon: 'dollar-sign', color: '#10b981', type: 'loan' },
  { name: 'Debt Repayment', icon: 'wallet', color: '#22c55e', type: 'loan' },
];

const createInitialMockState = () => ({
  categories: DEFAULT_BUILTIN_CATEGORIES.map((c, idx) => ({ id: idx + 1, ...c })) as Category[],
  accounts: [
    { id: 1, name: 'Cash', type: 'cash', balance: 0, currency: 'PHP' },
    { id: 2, name: 'Main Bank', type: 'bank', balance: 0, currency: 'PHP' },
    { id: 3, name: 'GCash', type: 'ewallet', balance: 0, currency: 'PHP' },
    { id: 4, name: 'SPayLater', type: 'credit', balance: 0, currency: 'PHP' },
  ],
  transactions: [] as any[],
  splitTransactions: [] as any[],
  budgets: [] as any[],
  goals: [] as any[],
  reminders: [] as any[],
  nextId: 1000,
  profile: {
    name: 'John Doe',
    email: 'john.doe@example.com',
    biometrics_enabled: 0,
    accent_color: 'emerald',
    currency: 'PHP',
    hide_balance_default: 0,
    theme_mode: 'system',
    daily_reminder_enabled: 0,
    gemini_api_key: '',
    ocr_space_api_key: '',
    is_logged_in: 1,
    has_completed_onboarding: 0,
    session_token: null as string | null,
    categories_seeded: 1,
  },
});

let mockDb = createInitialMockState();

export const resetMockDB = () => {
  mockDb = createInitialMockState();
};

export const getDB = (): SQLite.SQLiteDatabase => {
  if (db) {
    return db;
  }

  if (Platform.OS === 'web' || isWebFallback) {
    try {
      db = SQLite.openDatabaseSync('finance_manager.db');
      initDatabase(db);
      return db;
    } catch {
      console.warn('SQLite WASM failed to load on web (likely missing CORS headers). Falling back to mock DB.');
      isWebFallback = true;
      db = createMockDB() as unknown as SQLite.SQLiteDatabase;
      return db;
    }
  }

  db = SQLite.openDatabaseSync('finance_manager.db');
  initDatabase(db);
  return db;
};

export const createMockDB = () => {
  const nextSeqId = () => ++mockDb.nextId;

  const mock = {
    withTransactionSync: (fn: () => void) => {
      fn();
    },
    execSync: (query: string = '') => {
      if (query.includes('DELETE FROM split_transactions')) {
        mockDb.splitTransactions = [];
      }
      if (query.includes('DELETE FROM transactions')) {
        mockDb.transactions = [];
      }
      if (query.includes('DELETE FROM budgets')) {
        mockDb.budgets = [];
      }
      if (query.includes('DELETE FROM goals')) {
        mockDb.goals = [];
      }
      if (query.includes('DELETE FROM reminders')) {
        mockDb.reminders = [];
      }
      if (query.includes('UPDATE accounts SET balance = 0')) {
        mockDb.accounts.forEach(a => { a.balance = 0; });
      }
    },
    runSync: (query: string, params: any[] = []) => {
      const normalized = query.replace(/\s+/g, ' ').trim();

      if (normalized.startsWith('INSERT INTO transactions')) {
        const id = nextSeqId();
        let tx: any;
        if (normalized.includes('to_account_id') && normalized.includes('goal_id')) {
          tx = {
            id: params[0] ?? id,
            account_id: params[1],
            to_account_id: params[2] ?? null,
            goal_id: params[3] ?? null,
            title: params[4],
            amount: params[5],
            type: params[6],
            date: params[7],
            category: params[8],
            due_date: params[9] ?? null,
            notes: params[10] ?? null,
          };
        } else if (normalized.includes('to_account_id')) {
          tx = {
            id,
            title: params[0],
            amount: params[1],
            type: params[2],
            date: params[3],
            category: params[4],
            account_id: params[5] || 1,
            to_account_id: params[6] ?? null,
            due_date: null,
            notes: null,
            goal_id: null,
          };
        } else if (normalized.includes('goal_id')) {
          tx = {
            id,
            title: params[0],
            amount: params[1],
            type: params[2],
            date: params[3],
            category: params[4],
            account_id: params[5] || 1,
            to_account_id: null,
            goal_id: params[6] ?? null,
            due_date: null,
            notes: null,
          };
        } else {
          tx = {
            id,
            title: params[0],
            amount: params[1],
            type: params[2],
            date: params[3],
            category: params[4],
            account_id: params[5] || 1,
            to_account_id: null,
            goal_id: null,
            due_date: params[6] || null,
            notes: params[7] || null,
          };
        }
        mockDb.transactions.unshift(tx);
        return { lastInsertRowId: tx.id, changes: 1 };
      }

      if (normalized.startsWith('UPDATE transactions SET account_id = ? WHERE account_id = ?')) {
        mockDb.transactions.forEach(t => {
          if (t.account_id === params[1]) t.account_id = params[0];
        });
        return { changes: 1 };
      }

      if (normalized.startsWith('UPDATE transactions SET to_account_id = ? WHERE to_account_id = ?')) {
        mockDb.transactions.forEach(t => {
          if (t.to_account_id === params[1]) t.to_account_id = params[0];
        });
        return { changes: 1 };
      }

      if (normalized.startsWith('UPDATE transactions SET category = ? WHERE category = ?')) {
        mockDb.transactions.forEach(t => {
          if (t.category === params[1]) t.category = params[0];
        });
        return { changes: 1 };
      }

      if (normalized.startsWith('UPDATE transactions')) {
        const id = params[params.length - 1];
        const tx = mockDb.transactions.find(t => t.id === id);
        if (tx) {
          tx.title = params[0];
          tx.amount = params[1];
          tx.type = params[2];
          tx.category = params[3];
          tx.date = params[4];
          tx.account_id = params[5] || tx.account_id;
          tx.due_date = params[6] || null;
          tx.notes = params[7] ?? tx.notes;
        }
        return { changes: tx ? 1 : 0 };
      }

      if (normalized === 'DELETE FROM transactions') {
        mockDb.transactions = [];
        return { changes: 1 };
      }

      if (normalized.startsWith('DELETE FROM transactions WHERE id = ?')) {
        mockDb.transactions = mockDb.transactions.filter(t => t.id !== params[0]);
        return { changes: 1 };
      }

      if (normalized.startsWith('INSERT INTO split_transactions')) {
        const id = nextSeqId();
        if (params.length === 4) {
          mockDb.splitTransactions.push({
            id: params[0] ?? id,
            transaction_id: params[1],
            category: params[2],
            amount: params[3],
          });
        } else {
          mockDb.splitTransactions.push({
            id,
            transaction_id: params[0],
            amount: params[1],
            category: params[2],
          });
        }
        return { lastInsertRowId: id, changes: 1 };
      }

      if (normalized === 'DELETE FROM split_transactions') {
        mockDb.splitTransactions = [];
        return { changes: 1 };
      }

      if (normalized.startsWith('DELETE FROM split_transactions WHERE transaction_id = ?')) {
        mockDb.splitTransactions = mockDb.splitTransactions.filter(s => s.transaction_id !== params[0]);
        return { changes: 1 };
      }

      if (normalized.startsWith('UPDATE accounts SET name')) {
        const id = params[4];
        const acc = mockDb.accounts.find(a => a.id === id);
        if (acc) {
          acc.name = params[0];
          acc.type = params[1];
          acc.balance = roundCurrency(params[2]);
          acc.currency = params[3];
        }
        return { changes: acc ? 1 : 0 };
      }

      if (normalized.startsWith('UPDATE accounts SET balance')) {
        const acc = mockDb.accounts.find(a => a.id === params[1]);
        if (acc) {
          if (normalized.includes('balance - ?')) {
            acc.balance = roundCurrency(acc.balance - params[0]);
          } else {
            acc.balance = roundCurrency(acc.balance + params[0]);
          }
        }
        return { changes: acc ? 1 : 0 };
      }

      if (normalized.startsWith('INSERT INTO accounts')) {
        const id = nextSeqId();
        if (params.length === 5) {
          mockDb.accounts.push({
            id: params[0] ?? id,
            name: params[1],
            type: params[2],
            balance: roundCurrency(params[3] || 0),
            currency: params[4] || 'PHP',
          });
        } else {
          mockDb.accounts.push({
            id,
            name: params[0],
            type: params[1],
            balance: roundCurrency(params[2] || 0),
            currency: params[3] || 'PHP',
          });
        }
        return { lastInsertRowId: id, changes: 1 };
      }

      if (normalized === 'DELETE FROM accounts') {
        mockDb.accounts = [];
        return { changes: 1 };
      }

      if (normalized.startsWith('DELETE FROM accounts WHERE id = ?')) {
        mockDb.accounts = mockDb.accounts.filter(a => a.id !== params[0]);
        return { changes: 1 };
      }

      if (normalized.startsWith('INSERT INTO categories')) {
        const id = nextSeqId();
        if (params.length === 5) {
          mockDb.categories.push({ id: params[0] ?? id, name: params[1], icon: params[2], color: params[3], type: params[4] });
        } else {
          mockDb.categories.push({ id, name: params[0], icon: params[1], color: params[2], type: params[3] });
        }
        return { lastInsertRowId: id, changes: 1 };
      }

      if (normalized.startsWith('UPDATE categories')) {
        const cat = mockDb.categories.find(c => c.id === params[4]);
        if (cat) { cat.name = params[0]; cat.icon = params[1]; cat.color = params[2]; cat.type = params[3]; }
        return { changes: cat ? 1 : 0 };
      }

      if (normalized === 'DELETE FROM categories') {
        mockDb.categories = [];
        return { changes: 1 };
      }

      if (normalized.startsWith('DELETE FROM categories WHERE id = ?')) {
        mockDb.categories = mockDb.categories.filter(c => c.id !== params[0]);
        return { changes: 1 };
      }

      if (normalized.startsWith('INSERT INTO budgets')) {
        const id = nextSeqId();
        if (params.length === 4) {
          mockDb.budgets.push({ id: params[0] ?? id, category: params[1], amount: params[2], period: params[3] || 'monthly' });
        } else {
          const existing = mockDb.budgets.find(b => b.category === params[0]);
          if (existing) {
            existing.amount = params[1];
            existing.period = params[2] || 'monthly';
          } else {
            mockDb.budgets.push({ id, category: params[0], amount: params[1], period: params[2] || 'monthly' });
          }
        }
        return { lastInsertRowId: id, changes: 1 };
      }

      if (normalized.startsWith('UPDATE budgets SET category = ? WHERE category = ?')) {
        mockDb.budgets.forEach(b => {
          if (b.category === params[1]) b.category = params[0];
        });
        return { changes: 1 };
      }

      if (normalized.startsWith('UPDATE budgets')) {
        const id = params[params.length - 1];
        const b = mockDb.budgets.find(item => item.id === id);
        if (b) {
          if (mockDb.budgets.some(other => other.category === params[0] && other.id !== id)) {
            throw new Error('UNIQUE constraint failed: budgets.category');
          }
          b.category = params[0];
          b.amount = params[1];
          b.period = params[2] || 'monthly';
        }
        return { changes: b ? 1 : 0 };
      }

      if (normalized === 'DELETE FROM budgets') {
        mockDb.budgets = [];
        return { changes: 1 };
      }

      if (normalized.startsWith('DELETE FROM budgets WHERE id = ?')) {
        mockDb.budgets = mockDb.budgets.filter(b => b.id !== params[0]);
        return { changes: 1 };
      }

      if (normalized.startsWith('INSERT INTO goals')) {
        const id = nextSeqId();
        if (params.length === 7) {
          mockDb.goals.push({
            id: params[0] ?? id,
            title: params[1],
            target_amount: params[2],
            current_amount: params[3] || 0,
            color: params[4],
            icon: params[5],
            deadline: params[6] || null,
          });
        } else {
          mockDb.goals.push({
            id,
            title: params[0],
            target_amount: params[1],
            current_amount: 0,
            color: params[2],
            icon: params[3],
            deadline: params[4] || null,
          });
        }
        return { lastInsertRowId: id, changes: 1 };
      }

      if (normalized.startsWith('UPDATE goals SET current_amount')) {
        const g = mockDb.goals.find(item => item.id === params[1]);
        if (g) {
          if (normalized.includes('current_amount - ?')) {
            g.current_amount = Math.max(0, roundCurrency(g.current_amount - params[0]));
          } else {
            g.current_amount = roundCurrency(g.current_amount + params[0]);
          }
        }
        return { changes: g ? 1 : 0 };
      }

      if (normalized.startsWith('UPDATE goals SET title')) {
        const g = mockDb.goals.find(item => item.id === params[5]);
        if (g) {
          g.title = params[0];
          g.target_amount = params[1];
          if (params[2]) g.color = params[2];
          if (params[3]) g.icon = params[3];
          g.deadline = params[4] || null;
        }
        return { changes: g ? 1 : 0 };
      }

      if (normalized === 'DELETE FROM goals') {
        mockDb.goals = [];
        return { changes: 1 };
      }

      if (normalized.startsWith('DELETE FROM goals WHERE id = ?')) {
        mockDb.goals = mockDb.goals.filter(g => g.id !== params[0]);
        return { changes: 1 };
      }

      if (normalized.startsWith('UPDATE user_profile SET accent_color')) {
        mockDb.profile.accent_color = params[0];
        return { changes: 1 };
      }
      if (normalized.startsWith('UPDATE user_profile SET theme_mode')) {
        mockDb.profile.theme_mode = params[0];
        return { changes: 1 };
      }
      if (normalized.startsWith('UPDATE user_profile SET daily_reminder_enabled')) {
        mockDb.profile.daily_reminder_enabled = params[0];
        return { changes: 1 };
      }
      if (normalized.startsWith('UPDATE user_profile SET gemini_api_key')) {
        mockDb.profile.gemini_api_key = params[0] || '';
        return { changes: 1 };
      }
      if (normalized.startsWith('UPDATE user_profile SET ocr_space_api_key')) {
        mockDb.profile.ocr_space_api_key = params[0] || '';
        return { changes: 1 };
      }
      if (normalized.startsWith('UPDATE user_profile SET biometrics_enabled')) {
        mockDb.profile.biometrics_enabled = params[0];
        return { changes: 1 };
      }
      if (normalized.startsWith('UPDATE user_profile SET is_logged_in = 1')) {
        mockDb.profile.is_logged_in = 1;
        mockDb.profile.has_completed_onboarding = 1;
        mockDb.profile.session_token = params[0] ?? null;
        return { changes: 1 };
      }
      if (normalized.startsWith('UPDATE user_profile SET is_logged_in = 0')) {
        mockDb.profile.is_logged_in = 0;
        mockDb.profile.session_token = null;
        return { changes: 1 };
      }
      if (normalized.startsWith('UPDATE user_profile SET has_completed_onboarding')) {
        mockDb.profile.has_completed_onboarding = 1;
        return { changes: 1 };
      }
      if (normalized.includes('INSERT INTO user_profile') || normalized.includes('INSERT OR REPLACE INTO user_profile') || normalized.includes('UPDATE user_profile')) {
        mockDb.profile.name = params[0];
        mockDb.profile.email = params[1];
        if (params[2] !== undefined) mockDb.profile.biometrics_enabled = params[2];
        if (params[3] !== undefined) mockDb.profile.accent_color = params[3];
        if (params[4] !== undefined) mockDb.profile.currency = params[4];
        if (params[5] !== undefined) mockDb.profile.hide_balance_default = params[5];
        if (params[6] !== undefined) mockDb.profile.theme_mode = params[6];
        if (params[7] !== undefined) mockDb.profile.daily_reminder_enabled = params[7];
        return { changes: 1 };
      }

      if (normalized.startsWith('INSERT INTO reminders')) {
        const id = nextSeqId();
        if (params.length === 4) {
          mockDb.reminders.push({ id: params[0] ?? id, title: params[1], due_date: params[2] || null, is_completed: params[3] || 0 });
        } else {
          mockDb.reminders.push({ id, title: params[0], due_date: params[1] || null, is_completed: 0 });
        }
        return { lastInsertRowId: id, changes: 1 };
      }

      if (normalized.startsWith('UPDATE reminders SET is_completed')) {
        const r = mockDb.reminders.find(rem => rem.id === params[1]);
        if (r) r.is_completed = params[0];
        return { changes: r ? 1 : 0 };
      }

      if (normalized.startsWith('UPDATE reminders SET title')) {
        const r = mockDb.reminders.find(rem => rem.id === params[2]);
        if (r) { r.title = params[0]; r.due_date = params[1] || null; }
        return { changes: r ? 1 : 0 };
      }

      if (normalized === 'DELETE FROM reminders') {
        mockDb.reminders = [];
        return { changes: 1 };
      }

      if (normalized.startsWith('DELETE FROM reminders WHERE id = ?')) {
        mockDb.reminders = mockDb.reminders.filter(rem => rem.id !== params[0]);
        return { changes: 1 };
      }

      return { changes: 0 };
    },
    getFirstSync: (query: string, params: any[] = []) => {
      const normalized = query.replace(/\s+/g, ' ').trim();

      if (normalized.includes('FROM user_profile')) {
        return { ...mockDb.profile };
      }
      if (normalized.includes('SELECT category, COUNT(*) as cnt FROM transactions')) {
        const titleLower = (params[0] || '').toLowerCase();
        const counts = new Map<string, number>();
        for (const t of mockDb.transactions) {
          if (t.type === 'expense' && (t.title || '').toLowerCase() === titleLower && t.category) {
            counts.set(t.category, (counts.get(t.category) || 0) + 1);
          }
        }
        let bestCat: string | null = null;
        let bestCnt = 0;
        for (const [cat, cnt] of counts.entries()) {
          if (cnt > bestCnt) {
            bestCnt = cnt;
            bestCat = cat;
          }
        }
        return bestCat ? { category: bestCat, cnt: bestCnt } : null;
      }
      if (normalized.includes('SUM(balance)')) {
        return { balance: roundCurrency(mockDb.accounts.reduce((sum, a) => sum + a.balance, 0)) };
      }
      if (normalized.includes('COUNT(*)')) {
        if (normalized.includes('WHERE account_id = ? OR to_account_id = ?')) {
          const id = params[0];
          return { count: mockDb.transactions.filter(t => t.account_id === id || t.to_account_id === id).length };
        }
        if (normalized.includes('accounts')) return { count: mockDb.accounts.length };
        if (normalized.includes('transactions')) return { count: mockDb.transactions.length };
        if (normalized.includes('categories')) return { count: mockDb.categories.length };
        if (normalized.includes('user_profile')) return { count: 1 };
      }
      if (normalized.includes('FROM transactions WHERE id = ?')) {
        const found = mockDb.transactions.find(t => t.id === params[0]);
        return found ? { ...found } : null;
      }
      if (normalized.includes('SELECT name FROM categories WHERE id = ?')) {
        const found = mockDb.categories.find(c => c.id === params[0]);
        return found ? { ...found } : null;
      }
      if (normalized.includes('SELECT id FROM budgets WHERE category = ?')) {
        const found = mockDb.budgets.find(b => b.category === params[0]);
        return found ? { ...found } : null;
      }
      if (normalized.includes('SELECT amount FROM budgets WHERE category = ?')) {
        const found = mockDb.budgets.find(b => b.category === params[0]);
        return found ? { ...found } : null;
      }
      if (normalized.includes('SELECT id, title FROM goals WHERE id = ?')) {
        const found = mockDb.goals.find(g => g.id === params[0]);
        return found ? { ...found } : null;
      }
      if (normalized.includes('FROM accounts WHERE id = ?')) {
        const found = mockDb.accounts.find(a => a.id === params[0]);
        return found ? { ...found } : null;
      }
      if (normalized.includes('SELECT id FROM accounts WHERE LOWER(name) = LOWER(?)')) {
        const found = mockDb.accounts.find(a => a.name.toLowerCase() === (params[0] || '').toLowerCase());
        return found ? { ...found } : null;
      }
      if (normalized.includes('SELECT id FROM categories WHERE LOWER(name) = LOWER(?)')) {
        const found = mockDb.categories.find(c =>
          c.name.toLowerCase() === (params[0] || '').toLowerCase() &&
          (params.length < 2 || !params[1] || c.type === params[1])
        );
        return found ? { ...found } : null;
      }
      return null;
    },
    getAllSync: (query: string, params: any[] = []) => {
      const normalized = query.replace(/\s+/g, ' ').trim();

      if (normalized.includes('FROM split_transactions')) {
        if (normalized.includes('WHERE transaction_id = ?')) {
          return mockDb.splitTransactions.filter(s => s.transaction_id === params[0]);
        }
        return [...mockDb.splitTransactions];
      }
      if (normalized.includes('FROM transactions')) {
        if (normalized.includes('LEFT JOIN accounts')) {
          return mockDb.transactions.map(t => {
            const acc = mockDb.accounts.find(a => a.id === t.account_id);
            return { ...t, account_name: acc?.name || 'Cash' };
          });
        }
        if (normalized.includes("WHERE type IN ('income', 'expense')")) {
          const rows = mockDb.transactions.filter(t => t.type === 'income' || t.type === 'expense');
          return normalized.includes('date >= ? AND date <= ?')
            ? rows.filter(t => t.date >= params[0] && t.date <= params[1])
            : rows;
        }
        if (normalized.includes("WHERE type = 'expense'")) {
          const rows = mockDb.transactions.filter(t => t.type === 'expense');
          return normalized.includes('date >= ? AND date <= ?')
            ? rows.filter(t => t.date >= params[0] && t.date <= params[1])
            : rows;
        }
        if (normalized.includes("type != 'transfer'")) {
          return mockDb.transactions.filter(t => t.type !== 'transfer');
        }
        if (normalized.includes('WHERE 1=1')) {
          let pIdx = 0;
          let rows = [...mockDb.transactions];
          if (normalized.includes('AND type = ?')) {
            const targetType = params[pIdx++];
            rows = rows.filter(t => t.type === targetType);
          }
          if (normalized.includes('AND category = ?')) {
            const targetCat = params[pIdx++];
            rows = rows.filter(t => t.category === targetCat);
          }
          if (normalized.includes('LOWER(title) LIKE LOWER(?)')) {
            const needle = String(params[pIdx++] || '').replace(/%/g, '').toLowerCase();
            pIdx++; // consume second category LIKE param
            rows = rows.filter(
              t =>
                (t.title || '').toLowerCase().includes(needle) ||
                (t.category || '').toLowerCase().includes(needle)
            );
          }
          rows.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
          const limit = normalized.includes('LIMIT ?') ? Number(params[pIdx++]) : undefined;
          const offset = normalized.includes('OFFSET ?') ? Number(params[pIdx++]) : 0;
          if (limit !== undefined && Number.isFinite(limit)) {
            return rows.slice(Math.max(0, offset), Math.max(0, offset) + Math.max(0, limit));
          }
          return rows;
        }
        if (normalized.includes('category = ?')) {
          return mockDb.transactions.filter(t => t.category === params[0]);
        }
        return [...mockDb.transactions];
      }
      if (normalized.includes('FROM categories')) {
        return [...mockDb.categories];
      }
      if (normalized.includes('FROM accounts')) {
        return [...mockDb.accounts];
      }
      if (normalized.includes('FROM budgets')) {
        return [...mockDb.budgets];
      }
      if (normalized.includes('FROM goals')) {
        return [...mockDb.goals];
      }
      if (normalized.includes('FROM reminders')) {
        return [...mockDb.reminders];
      }
      if (normalized.includes('FROM user_profile')) {
        return [{ ...mockDb.profile }];
      }
      return [];
    },
  };

  return mock;
};

const runInTransaction = (database: SQLite.SQLiteDatabase, fn: () => void) => {
  if ('withTransactionSync' in database && typeof (database as any).withTransactionSync === 'function') {
    (database as any).withTransactionSync(fn);
  } else {
    fn();
  }
};

const initDatabase = (database: SQLite.SQLiteDatabase) => {
  if (isWebFallback) return;
  database.execSync(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    PRAGMA synchronous = NORMAL;
    PRAGMA cache_size = -2000;
    PRAGMA mmap_size = 0;

    CREATE TABLE IF NOT EXISTS accounts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      type TEXT NOT NULL,
      balance REAL DEFAULT 0,
      currency TEXT DEFAULT 'PHP'
    );

    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      icon TEXT NOT NULL,
      color TEXT NOT NULL,
      type TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      amount REAL NOT NULL,
      type TEXT NOT NULL,
      date TEXT NOT NULL,
      category TEXT,
      account_id INTEGER NOT NULL,
      to_account_id INTEGER,
      goal_id INTEGER,
      due_date TEXT,
      notes TEXT,
      FOREIGN KEY (account_id) REFERENCES accounts(id),
      FOREIGN KEY (to_account_id) REFERENCES accounts(id)
    );

    CREATE TABLE IF NOT EXISTS split_transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      transaction_id INTEGER NOT NULL,
      amount REAL NOT NULL,
      category TEXT NOT NULL,
      FOREIGN KEY (transaction_id) REFERENCES transactions(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS budgets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      category TEXT NOT NULL UNIQUE,
      amount REAL NOT NULL,
      period TEXT NOT NULL DEFAULT 'monthly'
    );

    CREATE TABLE IF NOT EXISTS goals (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      target_amount REAL NOT NULL,
      current_amount REAL NOT NULL DEFAULT 0,
      color TEXT NOT NULL,
      icon TEXT NOT NULL,
      deadline TEXT
    );

    CREATE TABLE IF NOT EXISTS reminders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      due_date TEXT,
      is_completed INTEGER DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS user_profile (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      biometrics_enabled INTEGER DEFAULT 0,
      accent_color TEXT DEFAULT 'emerald',
      currency TEXT DEFAULT 'PHP',
      hide_balance_default INTEGER DEFAULT 0,
      theme_mode TEXT DEFAULT 'system',
      daily_reminder_enabled INTEGER DEFAULT 0,
      gemini_api_key TEXT DEFAULT '',
      ocr_space_api_key TEXT DEFAULT ''
    );

    CREATE INDEX IF NOT EXISTS idx_transactions_date ON transactions(date DESC);
    CREATE INDEX IF NOT EXISTS idx_transactions_type_date ON transactions(type, date DESC);
    CREATE INDEX IF NOT EXISTS idx_transactions_category ON transactions(category);
    CREATE INDEX IF NOT EXISTS idx_split_tx_id ON split_transactions(transaction_id);
  `);

  const safeAlterColumns = [
    'ALTER TABLE user_profile ADD COLUMN biometrics_enabled INTEGER DEFAULT 0',
    "ALTER TABLE user_profile ADD COLUMN accent_color TEXT DEFAULT 'emerald'",
    "ALTER TABLE user_profile ADD COLUMN currency TEXT DEFAULT 'PHP'",
    'ALTER TABLE user_profile ADD COLUMN hide_balance_default INTEGER DEFAULT 0',
    "ALTER TABLE user_profile ADD COLUMN theme_mode TEXT DEFAULT 'system'",
    'ALTER TABLE user_profile ADD COLUMN daily_reminder_enabled INTEGER DEFAULT 0',
    "ALTER TABLE user_profile ADD COLUMN gemini_api_key TEXT DEFAULT ''",
    "ALTER TABLE user_profile ADD COLUMN ocr_space_api_key TEXT DEFAULT ''",
    'ALTER TABLE transactions ADD COLUMN due_date TEXT',
    'ALTER TABLE transactions ADD COLUMN notes TEXT',
    'ALTER TABLE transactions ADD COLUMN goal_id INTEGER',
    'ALTER TABLE user_profile ADD COLUMN is_logged_in INTEGER DEFAULT 1',
    'ALTER TABLE user_profile ADD COLUMN has_completed_onboarding INTEGER DEFAULT 0',
    'ALTER TABLE user_profile ADD COLUMN session_token TEXT',
    'ALTER TABLE user_profile ADD COLUMN categories_seeded INTEGER DEFAULT 0',
  ];

  for (const stmt of safeAlterColumns) {
    try {
      database.runSync(stmt);
    } catch {}
  }

  const userCount = database.getFirstSync<{ count: number }>('SELECT COUNT(*) as count FROM user_profile');
  if (userCount && userCount.count === 0) {
    database.runSync(
      `INSERT INTO user_profile (id, name, email, biometrics_enabled, accent_color, currency, hide_balance_default, theme_mode, daily_reminder_enabled, is_logged_in, has_completed_onboarding) VALUES (1, ?, ?, 0, 'emerald', 'PHP', 0, 'system', 0, 1, 0)`,
      ['John Doe', 'john.doe@example.com']
    );
  }

  // Auto-migrate existing users on app update: if records exist, preserve onboarding state
  try {
    const txCount = database.getFirstSync<{ count: number }>('SELECT COUNT(*) as count FROM transactions');
    if (txCount && txCount.count > 0) {
      database.runSync('UPDATE user_profile SET has_completed_onboarding = 1, is_logged_in = 1 WHERE id = 1');
    }
  } catch {}

  const ensureAccount = (name: string, type: string) => {
    try {
      const exists = database.getFirstSync<{ id: number }>('SELECT id FROM accounts WHERE LOWER(name) = LOWER(?)', [name]);
      if (!exists) {
        database.runSync('INSERT INTO accounts (name, type, balance, currency) VALUES (?, ?, 0, "PHP")', [name, type]);
      }
    } catch {}
  };
  ensureAccount('Cash', 'cash');
  ensureAccount('Main Bank', 'bank');
  ensureAccount('GCash', 'ewallet');
  ensureAccount('SPayLater', 'credit');

  const prof = database.getFirstSync<{ categories_seeded?: number }>('SELECT categories_seeded FROM user_profile WHERE id = 1');
  const catCount = database.getFirstSync<{ count: number }>('SELECT COUNT(*) as count FROM categories');
  const alreadySeeded = prof && prof.categories_seeded === 1;
  const isEmpty = !catCount || catCount.count === 0;

  if (!alreadySeeded || isEmpty) {
    seedDefaultCategories(database);
    try {
      database.runSync('UPDATE user_profile SET categories_seeded = 1 WHERE id = 1');
    } catch {}
  }
};

export type Account = {
  id: number;
  name: string;
  type: string;
  balance: number;
  currency: string;
};

export const getAccounts = (): Account[] => {
  const database = getDB();
  return database.getAllSync('SELECT * FROM accounts ORDER BY id ASC');
};

export const addAccount = (name: string, type: string, initialBalance: number = 0, currency: string = 'PHP') => {
  const database = getDB();
  database.runSync(
    'INSERT INTO accounts (name, type, balance, currency) VALUES (?, ?, ?, ?)',
    [name, type, roundCurrency(initialBalance), currency]
  );
};

export const updateAccount = (id: number, name: string, type: string, balance: number, currency: string = 'PHP') => {
  const database = getDB();
  database.runSync(
    'UPDATE accounts SET name = ?, type = ?, balance = ?, currency = ? WHERE id = ?',
    [name, type, roundCurrency(balance), currency, id]
  );
};

export const deleteAccount = (id: number, reassignToAccountId?: number) => {
  const database = getDB();
  const linked = database.getFirstSync<{ count: number }>(
    'SELECT COUNT(*) as count FROM transactions WHERE account_id = ? OR to_account_id = ?',
    [id, id]
  );

  if ((linked?.count ?? 0) > 0) {
    if (!reassignToAccountId || reassignToAccountId === id) {
      throw new Error('Account has linked transactions. Select another account to reassign them before deleting.');
    }
    const targetExists = database.getFirstSync<{ id: number }>(
      'SELECT id FROM accounts WHERE id = ?',
      [reassignToAccountId]
    );
    if (!targetExists) {
      throw new Error('Reassignment account not found.');
    }

    runInTransaction(database, () => {
      database.runSync('UPDATE transactions SET account_id = ? WHERE account_id = ?', [reassignToAccountId, id]);
      database.runSync('UPDATE transactions SET to_account_id = ? WHERE to_account_id = ?', [reassignToAccountId, id]);
      database.runSync('DELETE FROM accounts WHERE id = ?', [id]);
    });
    return;
  }

  database.runSync('DELETE FROM accounts WHERE id = ?', [id]);
};

export const transferFunds = (
  fromAccountId: number,
  toAccountId: number,
  amount: number,
  notes?: string,
  date?: string
) => {
  const cleanAmount = roundCurrency(Math.abs(amount));
  if (cleanAmount <= 0) {
    throw new Error('Transfer amount must be greater than 0.');
  }
  if (fromAccountId === toAccountId) {
    throw new Error('Source and destination accounts must be different.');
  }

  const database = getDB();
  const transferDate = date || toLocalDateString();
  const title = notes && notes.trim() ? `Transfer: ${notes.trim()}` : 'Account Transfer';

  runInTransaction(database, () => {
    database.runSync('UPDATE accounts SET balance = ROUND(balance - ?, 2) WHERE id = ?', [cleanAmount, fromAccountId]);
    database.runSync('UPDATE accounts SET balance = ROUND(balance + ?, 2) WHERE id = ?', [cleanAmount, toAccountId]);
    database.runSync(
      'INSERT INTO transactions (title, amount, type, date, category, account_id, to_account_id) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [title, -cleanAmount, 'transfer', transferDate, 'Transfer', fromAccountId, toAccountId]
    );
  });
};

export const sanitizeCSVCell = (value: unknown): string => {
  const raw = value === null || value === undefined ? '' : String(value);
  const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${neutralized.replace(/"/g, '""')}"`;
};

export const exportTransactionsCSV = (): string => {
  const database = getDB();
  const txs = database.getAllSync<any>(`
    SELECT t.id, t.date, t.title, t.type, t.category, t.amount, a.name as account_name, t.due_date
    FROM transactions t
    LEFT JOIN accounts a ON t.account_id = a.id
    ORDER BY t.date DESC
  `);

  const headers = ['ID', 'Date', 'Title', 'Type', 'Category', 'Account', 'Amount', 'Due Date'];
  const rows = (txs || []).map((t: any) => [
    t.id,
    sanitizeCSVCell(t.date || ''),
    sanitizeCSVCell(t.title || ''),
    sanitizeCSVCell(t.type || ''),
    sanitizeCSVCell(t.category || ''),
    sanitizeCSVCell(t.account_name || 'Cash'),
    roundCurrency(Number(t.amount) || 0),
    sanitizeCSVCell(t.due_date || ''),
  ]);

  return [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
};

// --- USER PROFILE API ---
export type UserProfile = {
  name: string;
  email: string;
  biometrics_enabled: number;
  accent_color: string;
  currency: string;
  hide_balance_default: number;
  theme_mode: string;
  daily_reminder_enabled: number;
};

export const getUserProfile = (): UserProfile => {
  const database = getDB();
  try {
    const row = database.getFirstSync<{
      name: string;
      email: string;
      biometrics_enabled: number;
      accent_color?: string;
      currency?: string;
      hide_balance_default?: number;
      theme_mode?: string;
      daily_reminder_enabled?: number;
    }>(
      'SELECT name, email, biometrics_enabled, accent_color, currency, hide_balance_default, theme_mode, daily_reminder_enabled FROM user_profile WHERE id = 1'
    );
    return {
      name: row?.name || 'John Doe',
      email: row?.email || 'john.doe@example.com',
      biometrics_enabled: row?.biometrics_enabled ?? 0,
      accent_color: row?.accent_color || 'emerald',
      currency: row?.currency || 'PHP',
      hide_balance_default: row?.hide_balance_default ?? 0,
      theme_mode: row?.theme_mode || 'system',
      daily_reminder_enabled: row?.daily_reminder_enabled ?? 0,
    };
  } catch {
    return {
      name: 'John Doe',
      email: 'john.doe@example.com',
      biometrics_enabled: 0,
      accent_color: 'emerald',
      currency: 'PHP',
      hide_balance_default: 0,
      theme_mode: 'system',
      daily_reminder_enabled: 0,
    };
  }
};

export const updateUserProfile = (
  name?: string,
  email?: string,
  currency?: string,
  hide_balance_default?: number,
  accent_color?: string
) => {
  try {
    const database = getDB();
    const current = getUserProfile();
    const newName = name !== undefined && name !== null ? name : (current?.name || 'John Doe');
    const newEmail = email !== undefined && email !== null ? email : (current?.email || 'john.doe@example.com');
    const newCurrency = currency !== undefined && currency !== null ? currency : (current?.currency || 'PHP');
    const newHide = hide_balance_default !== undefined && hide_balance_default !== null
      ? (typeof hide_balance_default === 'boolean' ? (hide_balance_default ? 1 : 0) : Number(hide_balance_default))
      : (current?.hide_balance_default ?? 0);
    const newAccent = accent_color !== undefined && accent_color !== null ? accent_color : (current?.accent_color || 'emerald');
    const bioEnabled = typeof current?.biometrics_enabled === 'boolean'
      ? (current.biometrics_enabled ? 1 : 0)
      : (current?.biometrics_enabled ?? 0);

    const res = database.runSync(
      `UPDATE user_profile
       SET name = ?, email = ?, biometrics_enabled = ?, accent_color = ?, currency = ?, hide_balance_default = ?
       WHERE id = 1`,
      [newName, newEmail, bioEnabled, newAccent, newCurrency, newHide]
    );

    if ((res as any)?.changes === 0) {
      database.runSync(
        `INSERT INTO user_profile (id, name, email, biometrics_enabled, accent_color, currency, hide_balance_default, theme_mode, daily_reminder_enabled)
         VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [newName, newEmail, bioEnabled, newAccent, newCurrency, newHide, current.theme_mode || 'system', current.daily_reminder_enabled ?? 0]
      );
    }
  } catch (err) {
    console.error('Error updating user profile in DB:', err);
  }
};

export const updateBiometricsEnabled = (enabled: boolean) => {
  try {
    const database = getDB();
    const val = enabled ? 1 : 0;
    const res = database.runSync('UPDATE user_profile SET biometrics_enabled = ? WHERE id = 1', [val]);
    if ((res as any)?.changes === 0) {
      const current = getUserProfile();
      database.runSync(
        'INSERT INTO user_profile (id, name, email, biometrics_enabled, accent_color, currency, hide_balance_default, theme_mode, daily_reminder_enabled) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?)',
        [
          current?.name || 'John Doe',
          current?.email || 'john.doe@example.com',
          val,
          current?.accent_color || 'emerald',
          current?.currency || 'PHP',
          current?.hide_balance_default ?? 0,
          current?.theme_mode || 'system',
          current?.daily_reminder_enabled ?? 0,
        ]
      );
    }
  } catch (err) {
    console.error('Error updating biometrics in DB:', err);
  }
};

export const updateThemeMode = (mode: 'light' | 'dark' | 'system'): void => {
  try {
    const database = getDB();
    database.runSync('UPDATE user_profile SET theme_mode = ? WHERE id = 1', [mode]);
  } catch (e) {
    console.warn('Failed to update theme mode in db:', e);
  }
};

export const updateDailyReminderEnabled = (enabled: boolean): void => {
  try {
    const database = getDB();
    database.runSync('UPDATE user_profile SET daily_reminder_enabled = ? WHERE id = 1', [enabled ? 1 : 0]);
  } catch (e) {
    console.warn('Failed to update daily reminder setting in db:', e);
  }
};

export const getGeminiApiKey = (): string => {
  try {
    const database = getDB();
    const row = database.getFirstSync<{ gemini_api_key?: string }>(
      'SELECT gemini_api_key FROM user_profile WHERE id = 1'
    );
    return (row?.gemini_api_key || '').trim();
  } catch {
    return '';
  }
};

export const updateGeminiApiKey = (apiKey: string): void => {
  try {
    const database = getDB();
    database.runSync('UPDATE user_profile SET gemini_api_key = ? WHERE id = 1', [(apiKey || '').trim()]);
  } catch (e) {
    console.warn('Failed to update Gemini API key in db:', e);
  }
};

export const getOcrSpaceApiKey = (): string => {
  try {
    const database = getDB();
    const row = database.getFirstSync<{ ocr_space_api_key?: string }>(
      'SELECT ocr_space_api_key FROM user_profile WHERE id = 1'
    );
    return (row?.ocr_space_api_key || '').trim();
  } catch {
    return '';
  }
};

export const updateOcrSpaceApiKey = (apiKey: string): void => {
  try {
    const database = getDB();
    database.runSync('UPDATE user_profile SET ocr_space_api_key = ? WHERE id = 1', [(apiKey || '').trim()]);
  } catch (e) {
    console.warn('Failed to update OCR.space API key in db:', e);
  }
};

export const getAccentColorFromDB = (): string => {
  try {
    const p = getUserProfile();
    return p.accent_color || 'emerald';
  } catch {
    return 'emerald';
  }
};

export const setAccentColorInDB = (key: string): void => {
  try {
    const database = getDB();
    database.runSync('UPDATE user_profile SET accent_color = ? WHERE id = 1', [key]);
  } catch (e) {
    console.warn('Failed to update accent color in db:', e);
  }
};

// Categories CRUD API
export const seedDefaultCategories = (targetDb?: SQLite.SQLiteDatabase): number => {
  if (!targetDb && (Platform.OS === 'web' || isWebFallback)) {
    let added = 0;
    for (const cat of DEFAULT_BUILTIN_CATEGORIES) {
      const exists = mockDb.categories.find(
        c => c.name.toLowerCase() === cat.name.toLowerCase() && c.type === cat.type
      );
      if (!exists) {
        mockDb.categories.push({ id: ++mockDb.nextId, ...cat });
        added++;
      }
    }
    return added;
  }

  const activeDb = targetDb || getDB();
  let addedCount = 0;
  for (const cat of DEFAULT_BUILTIN_CATEGORIES) {
    try {
      const exists = activeDb.getFirstSync<{ id: number }>(
        'SELECT id FROM categories WHERE LOWER(name) = LOWER(?) AND type = ?',
        [cat.name, cat.type]
      );
      if (!exists) {
        activeDb.runSync(
          'INSERT INTO categories (name, icon, color, type) VALUES (?, ?, ?, ?)',
          [cat.name, cat.icon, cat.color, cat.type]
        );
        addedCount++;
      }
    } catch (e) {
      console.warn('Failed to insert default category:', cat.name, e);
    }
  }
  return addedCount;
};

export const getCategories = (): Category[] => {
  const database = getDB();
  return database.getAllSync('SELECT * FROM categories ORDER BY name ASC');
};

export const addCategory = (name: string, icon: string, color: string, type: string) => {
  const database = getDB();
  database.runSync('INSERT INTO categories (name, icon, color, type) VALUES (?, ?, ?, ?)', [name, icon, color, type]);
};

export const updateCategory = (id: number, name: string, icon: string, color: string, type: string) => {
  const database = getDB();
  const existing = database.getFirstSync<{ name: string }>('SELECT name FROM categories WHERE id = ?', [id]);

  runInTransaction(database, () => {
    database.runSync('UPDATE categories SET name = ?, icon = ?, color = ?, type = ? WHERE id = ?', [name, icon, color, type, id]);
    if (existing && existing.name !== name) {
      database.runSync('UPDATE transactions SET category = ? WHERE category = ?', [name, existing.name]);
      const conflictBudget = database.getFirstSync<{ id: number }>('SELECT id FROM budgets WHERE category = ?', [name]);
      if (!conflictBudget) {
        database.runSync('UPDATE budgets SET category = ? WHERE category = ?', [name, existing.name]);
      }
    }
  });
};

export const deleteCategory = (id: number) => {
  const database = getDB();
  database.runSync('DELETE FROM categories WHERE id = ?', [id]);
};

// --- TRANSACTIONS CRUD ---
export const addTransaction = (
  title: string,
  amount: number,
  type: string,
  category: string,
  date: string,
  accountId: number,
  dueDate?: string | null,
  notes?: string | null,
  splitItems?: { description: string; price: number }[]
) => {
  const database = getDB();
  const roundedAmount = roundCurrency(amount);
  const normalizedDate = date || toLocalDateString();

  runInTransaction(database, () => {
    const res = database.runSync(
      'INSERT INTO transactions (title, amount, type, date, category, account_id, due_date, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      [title, roundedAmount, type, normalizedDate, category, accountId, dueDate || null, notes || null]
    );
    database.runSync(
      'UPDATE accounts SET balance = ROUND(balance + ?, 2) WHERE id = ?',
      [roundedAmount, accountId]
    );

    if (splitItems && splitItems.length > 0 && res.lastInsertRowId) {
      for (const item of splitItems) {
        database.runSync(
          'INSERT INTO split_transactions (transaction_id, amount, category) VALUES (?, ?, ?)',
          [res.lastInsertRowId, roundCurrency(item.price), item.description]
        );
      }
    }
  });
};

export const deleteTransaction = (id: number) => {
  const database = getDB();
  const tx = database.getFirstSync<{
    amount: number;
    account_id: number;
    to_account_id?: number | null;
    goal_id?: number | null;
    type: string;
  }>(
    'SELECT amount, account_id, to_account_id, goal_id, type FROM transactions WHERE id = ?',
    [id]
  );

  if (!tx) return;

  runInTransaction(database, () => {
    if (tx.type === 'transfer') {
      const transferAmt = roundCurrency(Math.abs(tx.amount));
      database.runSync('UPDATE accounts SET balance = ROUND(balance + ?, 2) WHERE id = ?', [transferAmt, tx.account_id]);
      if (tx.to_account_id) {
        database.runSync('UPDATE accounts SET balance = ROUND(balance - ?, 2) WHERE id = ?', [transferAmt, tx.to_account_id]);
      }
      if (tx.goal_id) {
        database.runSync(
          'UPDATE goals SET current_amount = MAX(0, ROUND(current_amount - ?, 2)) WHERE id = ?',
          [transferAmt, tx.goal_id]
        );
      }
    } else {
      database.runSync('UPDATE accounts SET balance = ROUND(balance - ?, 2) WHERE id = ?', [roundCurrency(tx.amount), tx.account_id]);
    }
    database.runSync('DELETE FROM split_transactions WHERE transaction_id = ?', [id]);
    database.runSync('DELETE FROM transactions WHERE id = ?', [id]);
  });
};

export const updateTransaction = (
  id: number,
  title: string,
  amount: number,
  type: string,
  category: string,
  date: string,
  account_id?: number,
  due_date?: string | null,
  notes?: string | null,
  splitItems?: { description: string; price: number }[]
) => {
  const database = getDB();
  const oldTx = database.getFirstSync<{
    amount: number;
    account_id: number;
    to_account_id?: number | null;
    goal_id?: number | null;
    type: string;
  }>(
    'SELECT amount, account_id, to_account_id, goal_id, type FROM transactions WHERE id = ?',
    [id]
  );

  if (!oldTx) return;

  if (oldTx.type === 'transfer') {
    if (type !== 'transfer') {
      throw new Error('Transfer transactions cannot change type. Delete and recreate instead.');
    }
    const oldAmt = roundCurrency(Math.abs(oldTx.amount));
    const newAmt = roundCurrency(Math.abs(amount));
    const sourceAccId = oldTx.account_id;

    runInTransaction(database, () => {
      // Reverse old transfer effects
      database.runSync('UPDATE accounts SET balance = ROUND(balance + ?, 2) WHERE id = ?', [oldAmt, sourceAccId]);
      if (oldTx.to_account_id) {
        database.runSync('UPDATE accounts SET balance = ROUND(balance - ?, 2) WHERE id = ?', [oldAmt, oldTx.to_account_id]);
      }
      if (oldTx.goal_id) {
        database.runSync(
          'UPDATE goals SET current_amount = MAX(0, ROUND(current_amount - ?, 2)) WHERE id = ?',
          [oldAmt, oldTx.goal_id]
        );
      }

      // Apply new transfer effects
      database.runSync('UPDATE accounts SET balance = ROUND(balance - ?, 2) WHERE id = ?', [newAmt, sourceAccId]);
      if (oldTx.to_account_id) {
        database.runSync('UPDATE accounts SET balance = ROUND(balance + ?, 2) WHERE id = ?', [newAmt, oldTx.to_account_id]);
      }
      if (oldTx.goal_id) {
        database.runSync('UPDATE goals SET current_amount = ROUND(current_amount + ?, 2) WHERE id = ?', [newAmt, oldTx.goal_id]);
      }

      database.runSync(
        'UPDATE transactions SET title = ?, amount = ?, type = ?, category = ?, date = ?, account_id = ?, due_date = ?, notes = ? WHERE id = ?',
        [title, -newAmt, 'transfer', category || 'Transfer', date, sourceAccId, null, notes || null, id]
      );
    });
    return;
  }

  const targetAccountId = account_id || oldTx.account_id;
  let signedAmount = roundCurrency(amount);
  if (type === 'expense') {
    signedAmount = -Math.abs(signedAmount);
  } else if (type === 'income') {
    signedAmount = Math.abs(signedAmount);
  }

  runInTransaction(database, () => {
    database.runSync('UPDATE accounts SET balance = ROUND(balance - ?, 2) WHERE id = ?', [roundCurrency(oldTx.amount), oldTx.account_id]);
    database.runSync('UPDATE accounts SET balance = ROUND(balance + ?, 2) WHERE id = ?', [signedAmount, targetAccountId]);
    database.runSync(
      'UPDATE transactions SET title = ?, amount = ?, type = ?, category = ?, date = ?, account_id = ?, due_date = ?, notes = ? WHERE id = ?',
      [title, signedAmount, type, category, date, targetAccountId, due_date || null, notes || null, id]
    );

    if (splitItems) {
      database.runSync('DELETE FROM split_transactions WHERE transaction_id = ?', [id]);
      for (const item of splitItems) {
        database.runSync(
          'INSERT INTO split_transactions (transaction_id, amount, category) VALUES (?, ?, ?)',
          [id, roundCurrency(item.price), item.description]
        );
      }
    }
  });
};

export const getSplitTransactions = (transactionId: number) => {
  const database = getDB();
  return database.getAllSync<{ id: number; transaction_id: number; amount: number; category: string }>(
    'SELECT * FROM split_transactions WHERE transaction_id = ?',
    [transactionId]
  );
};

// --- REMINDERS API ---
export type Reminder = {
  id: number;
  title: string;
  due_date: string | null;
  is_completed: number;
};

export const getReminders = (): Reminder[] => {
  const database = getDB();
  return database.getAllSync('SELECT * FROM reminders ORDER BY is_completed ASC, due_date ASC');
};

export const addReminder = (title: string, due_date: string | null) => {
  const database = getDB();
  database.runSync('INSERT INTO reminders (title, due_date) VALUES (?, ?)', [title, due_date]);
};

export const updateReminder = (id: number, title: string, due_date: string | null) => {
  const database = getDB();
  database.runSync('UPDATE reminders SET title = ?, due_date = ? WHERE id = ?', [title, due_date, id]);
};

export const toggleReminder = (id: number, is_completed: number) => {
  const database = getDB();
  database.runSync('UPDATE reminders SET is_completed = ? WHERE id = ?', [is_completed, id]);
};

export const deleteReminder = (id: number) => {
  const database = getDB();
  database.runSync('DELETE FROM reminders WHERE id = ?', [id]);
};

// --- BUDGETS API ---
export type Budget = {
  id: number;
  category: string;
  amount: number;
  period: string;
};

export const getBudgets = (): Budget[] => {
  const database = getDB();
  return database.getAllSync('SELECT * FROM budgets ORDER BY id ASC');
};

export const saveBudget = (category: string, amount: number, period: string = 'monthly'): void => {
  const database = getDB();
  database.runSync(
    'INSERT INTO budgets (category, amount, period) VALUES (?, ?, ?) ON CONFLICT(category) DO UPDATE SET amount=excluded.amount, period=excluded.period',
    [category, roundCurrency(amount), period]
  );
};

export const updateBudget = (id: number, category: string, amount: number, period: string = 'monthly'): void => {
  const database = getDB();
  database.runSync(
    'UPDATE budgets SET category = ?, amount = ?, period = ? WHERE id = ?',
    [category, roundCurrency(amount), period, id]
  );
};

export const deleteBudget = (id: number): void => {
  const database = getDB();
  database.runSync('DELETE FROM budgets WHERE id = ?', [id]);
};

// --- GOALS API ---
export type Goal = {
  id: number;
  title: string;
  target_amount: number;
  current_amount: number;
  color: string;
  icon: string;
  deadline?: string;
};

export const getGoals = (): Goal[] => {
  const database = getDB();
  return database.getAllSync('SELECT * FROM goals ORDER BY id ASC');
};

export const addGoal = (title: string, target_amount: number, color: string, icon: string, deadline?: string): void => {
  const database = getDB();
  database.runSync(
    'INSERT INTO goals (title, target_amount, color, icon, deadline) VALUES (?, ?, ?, ?, ?)',
    [title, roundCurrency(target_amount), color, icon, deadline || null]
  );
};

export const updateGoal = (id: number, title: string, target_amount: number, color?: string, icon?: string, deadline?: string): void => {
  const database = getDB();
  database.runSync(
    'UPDATE goals SET title = ?, target_amount = ?, color = COALESCE(?, color), icon = COALESCE(?, icon), deadline = ? WHERE id = ?',
    [title, roundCurrency(target_amount), color || null, icon || null, deadline || null, id]
  );
};

export const deleteGoal = (id: number): void => {
  const database = getDB();
  database.runSync('DELETE FROM goals WHERE id = ?', [id]);
};

export const addToGoal = (id: number, amount: number): void => {
  const database = getDB();
  database.runSync('UPDATE goals SET current_amount = ROUND(current_amount + ?, 2) WHERE id = ?', [roundCurrency(amount), id]);
};

export const contributeToGoal = (goalId: number, accountId: number, amount: number): void => {
  const cleanAmount = roundCurrency(amount);
  if (cleanAmount <= 0) {
    throw new Error('Deposit amount must be greater than 0.');
  }

  const database = getDB();
  const goal = database.getFirstSync<{ id: number; title: string }>('SELECT id, title FROM goals WHERE id = ?', [goalId]);
  const acc = database.getFirstSync<{ id: number; name: string }>('SELECT id, name FROM accounts WHERE id = ?', [accountId]);

  if (!goal) throw new Error('Goal not found');
  if (!acc) throw new Error('Source account not found');

  const today = toLocalDateString();
  runInTransaction(database, () => {
    database.runSync('UPDATE accounts SET balance = ROUND(balance - ?, 2) WHERE id = ?', [cleanAmount, accountId]);
    database.runSync('UPDATE goals SET current_amount = ROUND(current_amount + ?, 2) WHERE id = ?', [cleanAmount, goalId]);
    database.runSync(
      'INSERT INTO transactions (title, amount, type, date, category, account_id, goal_id) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [`Savings: ${goal.title}`, -cleanAmount, 'transfer', today, 'Savings Goal', accountId, goalId]
    );
  });
};

export const exportBackupJSON = (): string => {
  const database = getDB();

  const safeGet = (query: string) => {
    try { return database.getAllSync(query); }
    catch { return []; }
  };

  const backup = {
    version: 2,
    timestamp: new Date().toISOString(),
    data: {
      accounts: safeGet('SELECT * FROM accounts'),
      categories: safeGet('SELECT * FROM categories'),
      transactions: safeGet('SELECT * FROM transactions'),
      splitTransactions: safeGet('SELECT * FROM split_transactions'),
      budgets: safeGet('SELECT * FROM budgets'),
      goals: safeGet('SELECT * FROM goals'),
      reminders: safeGet('SELECT * FROM reminders'),
      userProfile: safeGet('SELECT * FROM user_profile').map((row: any) => {
        const { gemini_api_key: _g, ocr_space_api_key: _o, ...safeProfile } = row || {};
        return safeProfile;
      }),
    },
  };
  return JSON.stringify(backup, null, 2);
};

export const importBackupJSON = (jsonString: string): void => {
  let backup: any;
  try {
    backup = JSON.parse(jsonString);
  } catch {
    throw new Error('Malformed JSON backup file');
  }

  if (!backup || !backup.data || typeof backup.data !== 'object') {
    throw new Error("Invalid backup format: missing root 'data' object");
  }

  const {
    accounts,
    categories,
    transactions,
    splitTransactions,
    budgets,
    goals,
    reminders,
    userProfile,
  } = backup.data;

  const optionalArrays: [string, unknown][] = [
    ['accounts', accounts],
    ['categories', categories],
    ['transactions', transactions],
    ['splitTransactions', splitTransactions],
    ['budgets', budgets],
    ['goals', goals],
    ['reminders', reminders],
    ['userProfile', userProfile],
  ];

  for (const [key, val] of optionalArrays) {
    if (val !== undefined && !Array.isArray(val)) {
      throw new Error(`Invalid ${key} array in backup`);
    }
  }

  if (Array.isArray(accounts)) {
    for (const acc of accounts) {
      if (!acc || typeof acc.name !== 'string' || typeof acc.type !== 'string') {
        throw new Error('Invalid account record in backup');
      }
    }
  }
  if (Array.isArray(transactions)) {
    for (const tx of transactions) {
      if (!tx || typeof tx.title !== 'string' || typeof tx.type !== 'string' || typeof tx.date !== 'string') {
        throw new Error('Invalid transaction record in backup');
      }
    }
  }

  const database = getDB();

  const restoreOperation = () => {
    database.runSync('DELETE FROM split_transactions');
    database.runSync('DELETE FROM transactions');
    database.runSync('DELETE FROM categories');
    database.runSync('DELETE FROM accounts');
    database.runSync('DELETE FROM budgets');
    database.runSync('DELETE FROM goals');
    database.runSync('DELETE FROM reminders');

    if (accounts && accounts.length > 0) {
      accounts.forEach((acc: any) => {
        database.runSync(
          'INSERT INTO accounts (id, name, type, balance, currency) VALUES (?, ?, ?, ?, ?)',
          [acc.id, acc.name, acc.type, roundCurrency(Number(acc.balance) || 0), acc.currency || 'PHP']
        );
      });
    } else {
      database.runSync(
        'INSERT INTO accounts (id, name, type, balance, currency) VALUES (1, ?, ?, 0, ?)',
        ['Cash', 'cash', 'PHP']
      );
    }

    if (categories) {
      categories.forEach((cat: any) => {
        database.runSync(
          'INSERT INTO categories (id, name, icon, color, type) VALUES (?, ?, ?, ?, ?)',
          [cat.id, cat.name, cat.icon || 'tag', cat.color || '#64748b', cat.type || 'expense']
        );
      });
    }

    if (transactions) {
      transactions.forEach((tx: any) => {
        const accId = tx.account_id || tx.accountId || 1;
        const toAccId = tx.to_account_id || tx.toAccountId || null;
        const goalId = tx.goal_id || tx.goalId || null;
        database.runSync(
          'INSERT INTO transactions (id, account_id, to_account_id, goal_id, title, amount, type, date, category, due_date, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
          [
            tx.id,
            accId,
            toAccId,
            goalId,
            tx.title,
            roundCurrency(Number(tx.amount) || 0),
            tx.type,
            tx.date,
            tx.category || null,
            tx.due_date || null,
            tx.notes || null,
          ]
        );
      });
    }

    if (splitTransactions) {
      splitTransactions.forEach((stx: any) => {
        const tId = stx.transaction_id || stx.transactionId;
        if (!tId) return;
        database.runSync(
          'INSERT INTO split_transactions (id, transaction_id, category, amount) VALUES (?, ?, ?, ?)',
          [stx.id, tId, stx.category, roundCurrency(Number(stx.amount) || 0)]
        );
      });
    }

    if (budgets) {
      budgets.forEach((b: any) => {
        database.runSync(
          'INSERT INTO budgets (id, category, amount, period) VALUES (?, ?, ?, ?)',
          [b.id, b.category, roundCurrency(Number(b.amount) || 0), b.period || 'monthly']
        );
      });
    }

    if (goals) {
      goals.forEach((g: any) => {
        database.runSync(
          'INSERT INTO goals (id, title, target_amount, current_amount, color, icon, deadline) VALUES (?, ?, ?, ?, ?, ?, ?)',
          [g.id, g.title, roundCurrency(Number(g.target_amount) || 0), roundCurrency(Number(g.current_amount) || 0), g.color || '#3b82f6', g.icon || 'wallet', g.deadline || null]
        );
      });
    }

    if (reminders) {
      reminders.forEach((r: any) => {
        database.runSync(
          'INSERT INTO reminders (id, title, due_date, is_completed) VALUES (?, ?, ?, ?)',
          [r.id, r.title, r.due_date || null, r.is_completed ? 1 : 0]
        );
      });
    }

    if (userProfile && userProfile.length > 0) {
      const p = userProfile[0];
      const res = database.runSync(
        `UPDATE user_profile
         SET name = ?, email = ?, biometrics_enabled = ?, accent_color = ?, currency = ?, hide_balance_default = ?, theme_mode = ?, daily_reminder_enabled = ?, is_logged_in = 1, has_completed_onboarding = 1, categories_seeded = 1
         WHERE id = 1`,
        [
          p.name || 'User',
          p.email || '',
          p.biometrics_enabled ? 1 : 0,
          p.accent_color || 'emerald',
          p.currency || 'PHP',
          p.hide_balance_default ? 1 : 0,
          p.theme_mode || 'system',
          p.daily_reminder_enabled ? 1 : 0,
        ]
      );
      if ((res as any)?.changes === 0) {
        database.runSync(
          `INSERT INTO user_profile (id, name, email, biometrics_enabled, accent_color, currency, hide_balance_default, theme_mode, daily_reminder_enabled, is_logged_in, has_completed_onboarding, categories_seeded)
           VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, 1, 1, 1)`,
          [
            p.name || 'User',
            p.email || '',
            p.biometrics_enabled ? 1 : 0,
            p.accent_color || 'emerald',
            p.currency || 'PHP',
            p.hide_balance_default ? 1 : 0,
            p.theme_mode || 'system',
            p.daily_reminder_enabled ? 1 : 0,
          ]
        );
      }
    }
  };

  // SQLite ignores PRAGMA foreign_keys changes inside an active transaction
  database.execSync('PRAGMA foreign_keys = OFF;');
  try {
    runInTransaction(database, restoreOperation);
  } finally {
    database.execSync('PRAGMA foreign_keys = ON;');
  }
};

// --- SESSION & ONBOARDING HELPERS ---
export const getSessionStatus = (): { isLoggedIn: boolean; hasCompletedOnboarding: boolean; sessionToken: string | null } => {
  try {
    const database = getDB();
    const row = database.getFirstSync<{ is_logged_in?: number; has_completed_onboarding?: number; session_token?: string }>(
      'SELECT is_logged_in, has_completed_onboarding, session_token FROM user_profile WHERE id = 1'
    );
    let hasTransactions = false;
    try {
      const txCount = database.getFirstSync<{ count: number }>('SELECT COUNT(*) as count FROM transactions');
      hasTransactions = (txCount?.count ?? 0) > 0;
    } catch {}

    const completed = (row?.has_completed_onboarding ?? 0) === 1 || hasTransactions;

    return {
      isLoggedIn: (row?.is_logged_in ?? 1) === 1,
      hasCompletedOnboarding: completed,
      sessionToken: row?.session_token || null,
    };
  } catch {
    return { isLoggedIn: true, hasCompletedOnboarding: true, sessionToken: null };
  }
};

export const startUserSession = (token?: string): void => {
  try {
    const database = getDB();
    const sToken = token || `session_${Date.now()}`;
    database.runSync('UPDATE user_profile SET is_logged_in = 1, has_completed_onboarding = 1, session_token = ? WHERE id = 1', [sToken]);
  } catch (e) {
    console.warn('Failed to start session:', e);
  }
};

export const terminateUserSession = (): void => {
  try {
    const database = getDB();
    database.runSync('UPDATE user_profile SET is_logged_in = 0, session_token = NULL WHERE id = 1');
  } catch (e) {
    console.warn('Failed to terminate session:', e);
  }
};

export const completeOnboarding = (): void => {
  try {
    const database = getDB();
    database.runSync('UPDATE user_profile SET has_completed_onboarding = 1 WHERE id = 1');
  } catch {}
};

const getMonthQueryBounds = (monthPrefix: string): { startBound: string; endBound: string } => {
  const [yStr, mStr] = monthPrefix.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  if (!Number.isFinite(y) || !Number.isFinite(m) || m < 1 || m > 12) {
    return { startBound: `${monthPrefix}-01`, endBound: `${monthPrefix}-31` };
  }
  const startBound = toLocalDateString(new Date(y, m - 1, 0));
  const endBound = toLocalDateString(new Date(y, m, 2));
  return { startBound, endBound };
};

// --- MONTHLY METRICS (EXCLUDES LOANS & TRANSFERS, TIMEZONE-SAFE) ---
export type MonthlySummary = {
  totalIncome: number;
  totalExpense: number;
  netSavings: number;
};

export const getMonthlySummary = (targetMonthIso?: string): MonthlySummary => {
  const database = getDB();
  const targetPrefix = targetMonthIso
    ? getMonthPrefix(targetMonthIso)
    : getCurrentMonthPrefix();
  const { startBound, endBound } = getMonthQueryBounds(targetPrefix);

  const rows = database.getAllSync<{ type: string; amount: number; date: string }>(
    "SELECT type, amount, date FROM transactions WHERE type IN ('income', 'expense') AND date >= ? AND date <= ?",
    [startBound, endBound]
  );

  let totalIncome = 0;
  let totalExpense = 0;

  for (const row of rows || []) {
    if (getMonthPrefix(row.date) !== targetPrefix) continue;
    const amt = Math.abs(Number(row.amount) || 0);
    if (row.type === 'income') {
      totalIncome = roundCurrency(totalIncome + amt);
    } else if (row.type === 'expense') {
      totalExpense = roundCurrency(totalExpense + amt);
    }
  }

  return {
    totalIncome,
    totalExpense,
    netSavings: roundCurrency(totalIncome - totalExpense),
  };
};

export const getMonthlyCategoryExpenses = (targetMonthIso?: string): Record<string, number> => {
  const database = getDB();
  const targetPrefix = targetMonthIso
    ? getMonthPrefix(targetMonthIso)
    : getCurrentMonthPrefix();
  const { startBound, endBound } = getMonthQueryBounds(targetPrefix);

  const rows = database.getAllSync<{ category: string; amount: number; date: string }>(
    "SELECT category, amount, date FROM transactions WHERE type = 'expense' AND date >= ? AND date <= ?",
    [startBound, endBound]
  );

  const totals: Record<string, number> = {};
  for (const row of rows || []) {
    if (!row.category || getMonthPrefix(row.date) !== targetPrefix) continue;
    totals[row.category] = roundCurrency((totals[row.category] || 0) + Math.abs(Number(row.amount) || 0));
  }
  return totals;
};

export const getLearnedCategoryForMerchant = (merchant: string): string | null => {
  const clean = (merchant || '').trim();
  if (!clean) return null;
  try {
    const database = getDB();
    const row = database.getFirstSync<{ category: string; cnt: number }>(
      "SELECT category, COUNT(*) as cnt FROM transactions WHERE type = 'expense' AND LOWER(title) = LOWER(?) AND category IS NOT NULL AND category != '' GROUP BY category ORDER BY cnt DESC LIMIT 1",
      [clean]
    );
    return row?.category || null;
  } catch {
    return null;
  }
};

export const seedMockDataIfNeeded = () => {
  // Purposefully leaving this empty to prevent pre-built balances and transactions
  // from appearing when the user wipes data or starts fresh.
};
