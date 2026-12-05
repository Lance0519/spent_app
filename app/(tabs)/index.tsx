import React, { useRef, useState, useCallback, useMemo } from 'react';
import { View, Text, TouchableOpacity, Alert, Platform, ScrollView } from 'react-native';
import { 
  Plus, Eye, EyeOff, Target, PieChart, Download, List, Clock, Tag, Receipt, Camera 
} from 'lucide-react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useRouter } from 'expo-router';
import tw, { useAppColorScheme } from 'twrnc';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import * as Clipboard from 'expo-clipboard';
import { FinanceService, Category, Account } from '../../services/FinanceService';
import { IconMap } from '../../utils/Icons';
import { useTheme } from '../../context/ThemeContext';
import { TransactionBottomSheet, TransactionBottomSheetRef, TransactionData } from '../../components/TransactionBottomSheet';
import { formatRelativeDateLabel } from '../../utils/dates';

export default function Dashboard() {
  const router = useRouter();
  const bottomSheetRef = useRef<TransactionBottomSheetRef>(null);
  const [colorScheme] = useAppColorScheme(tw);
  const isDark = colorScheme === 'dark';
  const { accentColor, palette, textPrimary, textSecondary, textMuted, formatCurrency } = useTheme();

  // App Data State
  const [transactions, setTransactions] = useState<TransactionData[]>([]);
  const [balance, setBalance] = useState(0);
  const [categories, setCategories] = useState<Category[]>([]);
  const [showBalance, setShowBalance] = useState(true);
  const [totalMonthlyExpenses, setTotalMonthlyExpenses] = useState(0);
  const [totalMonthlyIncome, setTotalMonthlyIncome] = useState(0);

  const categoryMap = useMemo(() => new Map(categories.map(c => [c.name, c])), [categories]);
  const currentMonthLabel = useMemo(
    () => new Date().toLocaleString(undefined, { month: 'long', year: 'numeric' }),
    []
  );
  const netMonthly = totalMonthlyIncome - totalMonthlyExpenses;
  const spendingRatio =
    totalMonthlyIncome > 0
      ? Math.min(100, Math.max(0, (totalMonthlyExpenses / totalMonthlyIncome) * 100))
      : totalMonthlyExpenses > 0
      ? 100
      : 0;

  useFocusEffect(
    useCallback(() => {
      fetchData();
    }, [])
  );

  const fetchData = () => {
    try {
      // Recent transactions for the list
      const txs = FinanceService.getTransactions({ limit: 20 }) as TransactionData[];
      setTransactions(txs);

      // Accounts & total balance
      const accounts = FinanceService.getAccounts();
      const totalBal = accounts.reduce((sum, a) => sum + (a.balance || 0), 0);
      setBalance(totalBal);

      // Categories
      const cats = FinanceService.getCategories();
      setCategories(cats);

      // Sync privacy default from profile
      const profile = FinanceService.getUserProfile();
      setShowBalance(profile.hide_balance_default === 0);

      // Accurate SQL/local aggregation bypassing LIMIT 20!
      const summary = FinanceService.getMonthlySummary();
      setTotalMonthlyExpenses(summary.totalExpense);
      setTotalMonthlyIncome(summary.totalIncome);
    } catch (e) {
      console.warn('Dashboard fetchData failed:', e);
    }
  };

  const formatDateLabel = (isoString: string) => formatRelativeDateLabel(isoString);

  const handleExportData = async () => {
    const fileUri = (FileSystem.cacheDirectory || FileSystem.documentDirectory || '') + 'spent_backup.json';
    try {
      const jsonStr = FinanceService.exportBackupJSON();
      if (Platform.OS === 'web') {
        const blob = new Blob([jsonStr], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'spent_backup.json';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        return;
      }
      await FileSystem.writeAsStringAsync(fileUri, jsonStr, { encoding: FileSystem.EncodingType.UTF8 });
      const canShare = await Sharing.isAvailableAsync();
      if (canShare) {
        await Sharing.shareAsync(fileUri, { dialogTitle: 'Export Backup', mimeType: 'application/json' });
      } else {
        await Clipboard.setStringAsync(jsonStr);
        Alert.alert('Copied to Clipboard!', 'Backup data copied.');
      }
    } catch (e) {
      Alert.alert('Export Failed', (e as Error).message);
    } finally {
      if (Platform.OS !== 'web' && fileUri) {
        try {
          await FileSystem.deleteAsync(fileUri, { idempotent: true });
        } catch {}
      }
    }
  };

  return (
    <View style={tw`flex-1 bg-[#FEF7FF] dark:bg-[#141218] relative`}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={tw`pb-28`}>
        {/* Header Gradient Card */}
        <LinearGradient
          colors={isDark ? ['#141218', '#211F26'] : [palette.dark, palette.light]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={tw`pt-14 pb-6 px-6 rounded-b-3xl overflow-hidden border-b border-slate-800/40 dark:border-white/[0.08]`}
        >
          <View style={tw`flex-row justify-between items-center mb-3`}>
            <View
              style={[
                tw`px-3 py-1 rounded-full border`,
                {
                  backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.18)',
                  borderColor: isDark ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0.28)',
                },
              ]}
            >
              <Text style={tw`text-white text-[11px] font-bold tracking-wide`}>
                {currentMonthLabel}
              </Text>
            </View>
            <TouchableOpacity
              onPress={() => bottomSheetRef.current?.openScanner()}
              style={[
                tw`flex-row items-center px-3 py-1.5 rounded-full border min-h-[34px]`,
                {
                  backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.18)',
                  borderColor: isDark ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0.28)',
                },
              ]}
              activeOpacity={0.8}
              accessibilityLabel="Scan Receipt from Dashboard"
            >
              <Camera size={14} color="#FFFFFF" style={tw`mr-1.5`} />
              <Text style={tw`text-white text-xs font-bold`}>Scan</Text>
            </TouchableOpacity>
          </View>

          <View style={tw`flex-row justify-between items-end mb-5`}>
            <View style={tw`flex-1 mr-2`}>
              <View style={tw`flex-row items-center mb-1`}>
                <Text style={tw`text-blue-100 dark:text-slate-400 text-xs font-bold uppercase tracking-wider mr-2`}>
                  Total Balance
                </Text>
                <TouchableOpacity 
                  onPress={() => setShowBalance(!showBalance)}
                  style={tw`min-h-[32px] min-w-[32px] items-center justify-center`}
                >
                  {showBalance ? <Eye color={isDark ? '#94a3b8' : '#bfdbfe'} size={16} /> : <EyeOff color={isDark ? '#94a3b8' : '#bfdbfe'} size={16} />}
                </TouchableOpacity>
              </View>
              <View style={tw`flex-row flex-wrap items-center gap-2`}>
                <Text style={[tw`text-white text-4xl font-black tracking-tight`, { fontVariant: ['tabular-nums'] }]}>
                  {showBalance ? formatCurrency(balance) : '••••••••'}
                </Text>
                {showBalance && (
                  <View
                    style={[
                      tw`px-2.5 py-1 rounded-full border`,
                      netMonthly >= 0
                        ? tw`bg-emerald-500/20 border-emerald-400/35`
                        : tw`bg-rose-500/20 border-rose-400/35`,
                    ]}
                  >
                    <Text
                      style={[
                        tw`text-[11px] font-bold`,
                        netMonthly >= 0 ? tw`text-emerald-200` : tw`text-rose-200`,
                        { fontVariant: ['tabular-nums'] },
                      ]}
                    >
                      {netMonthly >= 0
                        ? `+${formatCurrency(netMonthly)} saved`
                        : `${formatCurrency(netMonthly)} net`}
                    </Text>
                  </View>
                )}
              </View>
            </View>
          </View>

          {/* Monthly Income & Expense Cards */}
          <View style={tw`flex-row justify-between gap-3 mb-3`}>
            <View style={tw`flex-1 bg-[#F4EFF4] dark:bg-[#1D1B22] border border-slate-200/80 dark:border-white/[0.08] px-3.5 py-3 rounded-2xl shadow-sm`}>
              <View style={tw`flex-row items-center justify-between mb-1.5`}>
                <Text style={tw`text-slate-500 dark:text-slate-300 text-xs font-semibold`}>This Month</Text>
                <View style={tw`bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 rounded-full`}>
                  <Text style={tw`text-[10px] font-bold text-emerald-600 dark:text-emerald-400`}>Income</Text>
                </View>
              </View>
              <Text style={[tw`text-slate-900 dark:text-[#F8FAFC] font-black text-base`, { fontVariant: ['tabular-nums'] }]}>
                {showBalance ? formatCurrency(totalMonthlyIncome) : '••••••'}
              </Text>
            </View>

            <View style={tw`flex-1 bg-[#F4EFF4] dark:bg-[#1D1B22] border border-slate-200/80 dark:border-white/[0.08] px-3.5 py-3 rounded-2xl shadow-sm`}>
              <View style={tw`flex-row items-center justify-between mb-1.5`}>
                <Text style={tw`text-slate-500 dark:text-slate-300 text-xs font-semibold`}>This Month</Text>
                <View style={tw`bg-rose-500/15 border border-rose-500/30 px-2 py-0.5 rounded-full`}>
                  <Text style={tw`text-[10px] font-bold text-rose-600 dark:text-rose-400`}>Expense</Text>
                </View>
              </View>
              <Text style={[tw`text-slate-900 dark:text-[#F8FAFC] font-black text-base`, { fontVariant: ['tabular-nums'] }]}>
                {showBalance ? formatCurrency(totalMonthlyExpenses) : '••••••'}
              </Text>
            </View>
          </View>

          {/* Lightweight Monthly Spending Ratio Bar */}
          <View
            style={[
              tw`px-3.5 py-2.5 rounded-2xl border`,
              {
                backgroundColor: isDark ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.16)',
                borderColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.16)',
              },
            ]}
          >
            <View style={tw`flex-row justify-between items-center mb-1.5`}>
              <Text style={[tw`text-[11px] font-bold`, { color: isDark ? '#A1A1AA' : 'rgba(255,255,255,0.9)' }]}>
                Monthly Spending Ratio
              </Text>
              <Text style={[tw`text-[11px] font-black text-white`, { fontVariant: ['tabular-nums'] }]}>
                {showBalance ? `${spendingRatio.toFixed(0)}% of income` : '••%'}
              </Text>
            </View>
            <View
              style={[
                tw`h-1.5 rounded-full overflow-hidden`,
                { backgroundColor: isDark ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0.28)' },
              ]}
            >
              <View
                style={[
                  tw`h-full rounded-full`,
                  {
                    width: `${spendingRatio}%`,
                    backgroundColor: spendingRatio > 90 ? '#fb7185' : spendingRatio > 70 ? '#fbbf24' : '#34d399',
                  },
                ]}
              />
            </View>
          </View>
        </LinearGradient>

        {/* Quick Actions Row (48px Touch Targets) */}
        <View style={tw`flex-row justify-between px-8 py-5 bg-[#FEF7FF] dark:bg-[#141218]`}>
          {[
            { icon: Target, label: 'Budget', color: '#8b5cf6', action: () => router.push('/budgets') },
            { icon: PieChart, label: 'Analytics', color: '#10b981', action: () => router.push('/analytics') },
            { icon: List, label: 'Reminders', color: '#f59e0b', action: () => router.push('/reminders') },
            { icon: Download, label: 'Export', color: '#06b6d4', action: handleExportData },
          ].map((item, i) => (
            <TouchableOpacity 
              key={i} 
              style={tw`items-center min-h-[48px] justify-center`} 
              onPress={item.action}
              activeOpacity={0.7}
            >
              <View style={tw`w-13 h-13 bg-[#F4EFF4] dark:bg-[#1D1B22] rounded-full items-center justify-center mb-1.5 border border-slate-200/80 dark:border-white/[0.08] shadow-sm`}>
                <item.icon size={22} color={item.color} />
              </View>
              <Text style={[tw`text-xs font-bold`, { color: textSecondary }]}>{item.label}</Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Recent Transactions List with Clean Content-Fitting Height */}
        <View style={tw`px-6 pb-4`}>
          <View style={tw`flex-row items-center justify-between mb-3`}>
            <Text style={[tw`text-lg font-black`, { color: textPrimary }]}>Recent Transactions</Text>
            <TouchableOpacity onPress={() => router.push('/(tabs)/transactions')} style={tw`min-h-[32px] justify-center`}>
              <Text style={[tw`text-xs font-bold`, { color: accentColor }]}>View All</Text>
            </TouchableOpacity>
          </View>

          <View style={tw`bg-[#F4EFF4] dark:bg-[#1D1B22] rounded-3xl p-3 border border-slate-200/80 dark:border-white/[0.08] overflow-hidden shadow-sm`}>
            {transactions.length === 0 ? (
              <View style={tw`items-center justify-center py-8 px-4`}>
                <View style={tw`w-12 h-12 rounded-full bg-[#F3EDF7] dark:bg-[#2B2930] items-center justify-center mb-2.5`}>
                  <List size={22} color={textMuted} />
                </View>
                <Text style={[tw`font-bold text-sm mb-1`, { color: textPrimary }]}>No transactions yet</Text>
                <Text style={[tw`text-xs text-center max-w-xs leading-4`, { color: textMuted }]}>
                  Tap the + button below to log an expense, income, or loan.
                </Text>
              </View>
            ) : (
              transactions.slice(0, 5).map((item, idx) => {
                const catObj = categoryMap.get(item.category);
                const catColor = catObj ? catObj.color : (item.type === 'income' ? '#10b981' : item.type === 'loan' ? '#f59e0b' : '#f43f5e');
                const IconComp = catObj ? (IconMap[catObj.icon] || Tag) : Tag;
                const isIncome = item.type === 'income' || (item.type === 'loan' && item.amount > 0);
                const isLoan = item.type === 'loan';
                const isTransfer = item.type === 'transfer';
                const isLast = idx === Math.min(transactions.length, 5) - 1;

                return (
                  <TouchableOpacity 
                    key={item.id ?? idx} 
                    onPress={() => bottomSheetRef.current?.openEdit(item)} 
                    style={[
                      tw`flex-row items-center justify-between py-3 px-2 min-h-[56px]`,
                      !isLast && tw`border-b border-slate-100/80 dark:border-white/[0.05]`
                    ]}
                    activeOpacity={0.7}
                  >
                    <View style={tw`flex-row items-center flex-1 mr-2`}>
                      <View style={[tw`w-10 h-10 rounded-full items-center justify-center mr-3`, { backgroundColor: `${catColor}15` }]}>
                        <IconComp size={18} color={catColor} />
                      </View>
                      <View style={tw`flex-1`}>
                        <Text style={[tw`text-sm font-bold`, { color: textPrimary }]} numberOfLines={1}>
                          {item.title}
                        </Text>
                        <View style={tw`flex-row items-center gap-1.5 mt-0.5`}>
                          <Text style={[tw`text-[11px] font-semibold`, { color: textMuted }]}>
                            {item.category} • {formatDateLabel(item.date)}
                          </Text>
                          {item.notes ? (
                            <View style={[tw`px-1.5 py-0.5 rounded-md flex-row items-center`, { backgroundColor: `${accentColor}18` }]}>
                              <Receipt size={10} color={accentColor} style={tw`mr-0.5`} />
                              <Text style={[tw`text-[10px] font-bold`, { color: accentColor }]}>Receipt</Text>
                            </View>
                          ) : null}
                          {isLoan && item.due_date && (
                            <View style={tw`bg-amber-100 dark:bg-amber-500/10 px-2 py-0.5 rounded-full flex-row items-center`}>
                              <Clock size={10} color="#f59e0b" style={tw`mr-1`} />
                              <Text style={tw`text-[10px] font-bold text-amber-600 dark:text-amber-400`}>
                                Due {formatDateLabel(item.due_date)}
                              </Text>
                            </View>
                          )}
                        </View>
                      </View>
                    </View>

                    <Text 
                      style={[
                        tw`text-sm font-black`,
                        isTransfer 
                          ? { color: textSecondary }
                          : isIncome 
                          ? tw`text-emerald-500` 
                          : { color: textPrimary },
                        { fontVariant: ['tabular-nums'] },
                      ]}
                    >
                      {isTransfer ? '' : isIncome ? '+' : '-'}{formatCurrency(Math.abs(item.amount))}
                    </Text>
                  </TouchableOpacity>
                );
              })
            )}
          </View>
        </View>
      </ScrollView>

      {/* Floating Action Button (FAB) */}
      <TouchableOpacity
        style={[
          tw`absolute bottom-6 right-6 w-16 h-16 rounded-full shadow-xl min-h-[48px] min-w-[48px] border border-white/20`, 
          { elevation: 10, shadowColor: accentColor }
        ]}
        onPress={() => bottomSheetRef.current?.openAdd('expense')}
        activeOpacity={0.85}
      >
        <LinearGradient 
          colors={[palette.light, palette.dark]} 
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={tw`w-full h-full rounded-full items-center justify-center`}
        >
          <Plus color="#FFFFFF" size={28} strokeWidth={2.5} />
        </LinearGradient>
      </TouchableOpacity>

      {/* Shared Transaction Entry Bottom Sheet */}
      <TransactionBottomSheet ref={bottomSheetRef} onSuccess={fetchData} />
    </View>
  );
}
