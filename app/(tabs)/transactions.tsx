import React, { useState, useCallback, useRef, useMemo, useEffect } from 'react';
import { View, Text, TouchableOpacity, TextInput, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FlashList } from '@shopify/flash-list';
import {
  Clock,
  Search,
  X,
  Plus,
  Inbox,
  Camera,
  Receipt,
  Tag,
} from 'lucide-react-native';
import { useFocusEffect } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import tw, { useAppColorScheme } from 'twrnc';
import { FinanceService, Category } from '../../services/FinanceService';
import { IconMap } from '../../utils/Icons';
import { useTheme } from '../../context/ThemeContext';
import { TransactionBottomSheet, TransactionBottomSheetRef, TransactionData } from '../../components/TransactionBottomSheet';
import { formatRelativeDateLabel } from '../../utils/dates';

const PAGE_SIZE = 60;
type TransactionFilter = 'all' | 'expense' | 'income' | 'loan' | 'transfer';

interface TransactionRowProps {
  item: TransactionData;
  categoryObj?: Category;
  accentColor: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  formatCurrency: (val: number) => string;
  onPress: (item: TransactionData) => void;
}

const TransactionRow = React.memo(({
  item,
  categoryObj,
  accentColor,
  textPrimary,
  textSecondary,
  textMuted,
  formatCurrency,
  onPress,
}: TransactionRowProps) => {
  const isIncome = item.type === 'income' || (item.type === 'loan' && item.amount > 0);
  const isLoan = item.type === 'loan';
  const isTransfer = item.type === 'transfer';

  const catColor =
    categoryObj?.color ||
    (isTransfer ? '#3b82f6' : isLoan ? '#f59e0b' : isIncome ? '#10b981' : '#f43f5e');
  const IconComp = categoryObj ? (IconMap[categoryObj.icon] || Tag) : Tag;
  const dateText = formatRelativeDateLabel(item.date);

  return (
    <TouchableOpacity
      onPress={() => onPress(item)}
      style={tw`flex-row items-center justify-between py-3.5 px-2 border-b border-slate-100/80 dark:border-slate-800/60 min-h-[56px]`}
      activeOpacity={0.7}
    >
      <View style={tw`flex-row items-center flex-1 mr-2`}>
        <View
          style={[
            tw`w-11 h-11 rounded-full items-center justify-center mr-3.5`,
            { backgroundColor: `${catColor}1A` },
          ]}
        >
          <IconComp size={19} color={catColor} />
        </View>

        <View style={tw`flex-1`}>
          <Text style={[tw`text-sm font-bold`, { color: textPrimary }]} numberOfLines={1}>
            {item.title}
          </Text>
          <View style={tw`flex-row items-center flex-wrap gap-1.5 mt-0.5`}>
            <Text style={[tw`text-[11px] font-semibold`, { color: textMuted }]}>
              {dateText} • {item.category || (isTransfer ? 'Transfer' : item.type)}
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
                  Due {formatRelativeDateLabel(item.due_date)}
                </Text>
              </View>
            )}
          </View>
        </View>
      </View>

      <Text
        style={[
          tw`text-sm font-black tracking-tight`,
          isTransfer
            ? { color: textSecondary }
            : isIncome
            ? tw`text-emerald-500 dark:text-emerald-400`
            : { color: textPrimary },
          { fontVariant: ['tabular-nums'] },
        ]}
      >
        {isTransfer ? '' : isIncome ? '+' : '-'}
        {formatCurrency(Math.abs(item.amount))}
      </Text>
    </TouchableOpacity>
  );
});

export default function TransactionsScreen() {
  useAppColorScheme(tw);
  const { accentColor, palette, textPrimary, textSecondary, textMuted, textOnAccent, formatCurrency } = useTheme();

  const [filter, setFilter] = useState<TransactionFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [allData, setAllData] = useState<TransactionData[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [categories, setCategories] = useState<Category[]>([]);

  const bottomSheetRef = useRef<TransactionBottomSheetRef>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery);
    }, 180);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const fetchInitialData = useCallback(() => {
    try {
      const txs = FinanceService.getTransactions({
        type: filter === 'all' ? undefined : filter,
        search: debouncedSearch,
        limit: PAGE_SIZE,
        offset: 0,
      }) as TransactionData[];
      setAllData(txs);
      setHasMore(txs.length === PAGE_SIZE);
      setCategories(FinanceService.getCategories());
    } catch (e) {
      console.warn('Transactions fetchData error:', e);
    }
  }, [filter, debouncedSearch]);

  useFocusEffect(
    useCallback(() => {
      fetchInitialData();
    }, [fetchInitialData])
  );

  const handleLoadMore = useCallback(() => {
    if (!hasMore) return;
    try {
      const nextPage = FinanceService.getTransactions({
        type: filter === 'all' ? undefined : filter,
        search: debouncedSearch,
        limit: PAGE_SIZE,
        offset: allData.length,
      }) as TransactionData[];
      if (nextPage.length > 0) {
        setAllData(prev => [...prev, ...nextPage]);
      }
      setHasMore(nextPage.length === PAGE_SIZE);
    } catch (e) {
      console.warn('Transactions loadMore error:', e);
    }
  }, [hasMore, filter, debouncedSearch, allData.length]);

  const categoryMap = useMemo(
    () => new Map(categories.map(c => [c.name, c])),
    [categories]
  );

  const filteredSummary = useMemo(() => {
    let net = 0;
    for (const tx of allData) {
      if (tx.type === 'transfer') continue;
      net += Number(tx.amount) || 0;
    }
    return { count: allData.length, net };
  }, [allData]);

  const handleOpenEdit = useCallback((tx: TransactionData) => {
    bottomSheetRef.current?.openEdit(tx);
  }, []);

  const renderItem = useCallback(
    ({ item }: { item: TransactionData }) => (
      <TransactionRow
        item={item}
        categoryObj={categoryMap.get(item.category)}
        accentColor={accentColor}
        textPrimary={textPrimary}
        textSecondary={textSecondary}
        textMuted={textMuted}
        formatCurrency={formatCurrency}
        onPress={handleOpenEdit}
      />
    ),
    [categoryMap, accentColor, textPrimary, textSecondary, textMuted, formatCurrency, handleOpenEdit]
  );

  const keyExtractor = useCallback((item: TransactionData, index: number) => String(item.id ?? index), []);

  const listEmptyComponent = useMemo(
    () => (
      <View style={tw`items-center justify-center py-20 px-4`}>
        <View style={tw`w-16 h-16 rounded-full bg-[#F3EDF7] dark:bg-[#1D1B22] items-center justify-center mb-4`}>
          <Inbox size={28} color={textMuted} />
        </View>
        <Text style={[tw`font-bold text-base mb-1`, { color: textPrimary }]}>
          {debouncedSearch ? 'No matching transactions' : 'No transactions found'}
        </Text>
        <Text style={[tw`text-xs text-center max-w-xs leading-5`, { color: textMuted }]}>
          {debouncedSearch
            ? `No transactions matched "${debouncedSearch}". Try another keyword.`
            : 'Start tracking your spending by adding your first transaction below.'}
        </Text>
      </View>
    ),
    [debouncedSearch, textMuted, textPrimary]
  );

  return (
    <SafeAreaView style={tw`flex-1 bg-[#FEF7FF] dark:bg-[#141218] relative`} edges={['top']}>
      {/* Top Header & Search */}
      <View style={tw`px-6 pt-4 pb-3 border-b border-slate-100/80 dark:border-slate-800/80`}>
        <View style={tw`flex-row items-center justify-between mb-3.5`}>
          <Text style={[tw`text-3xl font-black tracking-tight`, { color: textPrimary }]}>
            Transactions
          </Text>
          <TouchableOpacity
            onPress={() => bottomSheetRef.current?.openScanner()}
            style={[
              tw`flex-row items-center px-3.5 py-2 rounded-2xl border min-h-[40px]`,
              { backgroundColor: `${accentColor}15`, borderColor: `${accentColor}30` },
            ]}
            accessibilityLabel="Scan Receipt"
          >
            <Camera size={16} color={accentColor} style={tw`mr-1.5`} />
            <Text style={[tw`text-xs font-bold`, { color: accentColor }]}>Scan</Text>
          </TouchableOpacity>
        </View>

        {/* Real-time Search Input */}
        <View style={tw`flex-row items-center bg-[#F3EDF7] dark:bg-[#1D1B22] px-3.5 py-2.5 rounded-2xl mb-3 border border-slate-200/50 dark:border-white/[0.08] min-h-[48px]`}>
          <Search size={18} color={textMuted} style={tw`mr-2.5`} />
          <TextInput
            style={[tw`flex-1 text-sm font-semibold`, { color: textPrimary }]}
            placeholder="Search by title or category..."
            placeholderTextColor={textMuted}
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={() => setSearchQuery('')} style={tw`p-1 min-h-[32px] justify-center`}>
              <X size={16} color={textMuted} />
            </TouchableOpacity>
          )}
        </View>

        {/* Filter Chips */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={tw`flex-row gap-2 pb-1`}>
          {(['all', 'expense', 'income', 'loan', 'transfer'] as const).map(f => (
            <TouchableOpacity
              key={f}
              onPress={() => setFilter(f)}
              style={[
                tw`px-4 py-2 rounded-full min-h-[38px] justify-center`,
                filter === f
                  ? [{ backgroundColor: accentColor }]
                  : tw`bg-[#F3EDF7] dark:bg-[#1D1B22] border border-slate-200/40 dark:border-white/[0.08]`,
              ]}
            >
              <Text style={[tw`font-bold capitalize text-xs tracking-wide`, { color: filter === f ? textOnAccent : textSecondary }]}>
                {f}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        {/* Compact Filtered Summary Bar */}
        <View style={tw`flex-row items-center justify-between mt-2.5 pt-2 border-t border-slate-100/70 dark:border-white/[0.06]`}>
          <Text style={[tw`text-[11px] font-bold`, { color: textMuted }]}>
            {filteredSummary.count}{hasMore ? '+' : ''} {filteredSummary.count === 1 ? 'transaction' : 'transactions'}
          </Text>
          <Text
            style={[
              tw`text-[11px] font-black`,
              filteredSummary.net >= 0 ? tw`text-emerald-600 dark:text-emerald-400` : tw`text-rose-500`,
              { fontVariant: ['tabular-nums'] },
            ]}
          >
            Net {filteredSummary.net >= 0 ? '+' : '-'}{formatCurrency(Math.abs(filteredSummary.net))}
          </Text>
        </View>
      </View>

      {/* Transaction List */}
      <View style={tw`flex-1 px-6 pt-1`}>
        <FlashList
          data={allData}
          estimatedItemSize={72}
          drawDistance={320}
          keyExtractor={keyExtractor}
          renderItem={renderItem}
          onEndReached={handleLoadMore}
          onEndReachedThreshold={0.4}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={tw`pb-24 pt-1`}
          ListEmptyComponent={listEmptyComponent}
        />
      </View>

      {/* Floating Action Button (FAB) */}
      <TouchableOpacity
        style={[
          tw`absolute bottom-6 right-6 w-16 h-16 rounded-full shadow-xl min-h-[48px] min-w-[48px]`,
          { elevation: 10, shadowColor: accentColor },
        ]}
        onPress={() => bottomSheetRef.current?.openAdd(filter === 'income' ? 'income' : filter === 'loan' ? 'loan' : 'expense')}
        activeOpacity={0.85}
      >
        <LinearGradient colors={[palette.light, palette.dark]} style={tw`w-full h-full rounded-full items-center justify-center`}>
          <Plus color="#fff" size={28} />
        </LinearGradient>
      </TouchableOpacity>

      {/* Shared Transaction Entry Bottom Sheet */}
      <TransactionBottomSheet ref={bottomSheetRef} onSuccess={fetchInitialData} />
    </SafeAreaView>
  );
}
