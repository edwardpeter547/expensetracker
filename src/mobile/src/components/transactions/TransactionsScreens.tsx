/**
 * Approved Transactions V1 screens, adapted from the supplied native source.
 *
 * The supplied source owned its own bottom tab bar; because Expo Router's tab
 * navigator already renders the approved five-tab bar, that duplicate is
 * removed here and the floating add button is repositioned to sit above the
 * navigator-owned tab bar. All other structure, styles, gradients, and
 * interactions are preserved. Data and actions are supplied by the host app.
 */

import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { useTranslation } from 'react-i18next';
import { calendarDayDifference } from '@/localization/relative-date';
import { MoneyText } from '@/components/ui/MoneyText';
import {
    ActivityIndicator,
    FlatList,
    KeyboardAvoidingView,
    Platform,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    View,
    type StyleProp,
    type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
    transactionColors,
    transactionTypography,
} from '@/constants/transactionsTheme';
import ReceiptActionButtons, {
    ReceiptManualEntryDivider,
} from '@/components/receipts/ReceiptActionButtons';
import ReceiptAttachmentPreview from '@/components/receipts/ReceiptAttachmentPreview';
import type { ReceiptAttachmentState } from '@/types/receipt';
import RecurringShortcut from '@/components/recurring/RecurringShortcut';
import SwipeableTransactionRow from '@/components/transactions/SwipeableTransactionRow';
import AdditionalDetailsAccordion from '@/components/transactions/AdditionalDetailsAccordion';
import type { Swipeable } from 'react-native-gesture-handler';
import MerchantDetailsFields from '@/components/transactions/MerchantDetailsFields';
import PurchasedItemsEditor from '@/components/transactions/PurchasedItemsEditor';
import { isValidQuantity, isValidUnitPrice } from '@/utils/itemization';
import type {
    MerchantDetails,
    PurchasedItem,
} from '@/types/transaction';

/** Direction used by the approved UI. */
export type TransactionKind = 'income' | 'expense';

/** Mapped transaction row consumed by the list. */
export type TransactionItem = {
    id: string;
    title: string;
    categoryName: string;
    kind: TransactionKind;
    amount: string;
    currency: string;
    occurredAt: string;
    iconName?: keyof typeof Ionicons.glyphMap;
    iconColor?: string;
    iconBackground?: string;
};

/** Option used by the category and budget selector sheets. */
export type SelectOption = {
    id: string;
    label: string;
    iconName?: keyof typeof Ionicons.glyphMap;
};

/** Values emitted by the Add Transaction form on save. */
export type TransactionDraft = {
    kind: TransactionKind;
    title: string;
    amount: string;
    categoryId: string;
    date: string;
    description: string;
    budgetId: string | null;
    merchant?: MerchantDetails;
    items?: PurchasedItem[];
};

/** Approved color tokens. */
const C = transactionColors;
/** Shared typography scale. */
const T = transactionTypography;

/**
 * Build a local `YYYY-MM-DD` string without UTC date drift.
 *
 * @param {Date} date The source date.
 * @returns {string} The local date string.
 */
const toLocalDateString = (date: Date): string => {
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${date.getFullYear()}-${month}-${day}`;
};

/**
 * Render an emerald gradient button.
 *
 * @param {object} props Button props.
 * @returns {JSX.Element} The gradient button.
 */
const GradientButton = ({
    children,
    onPress,
    style,
    disabled,
    accessibilityLabel,
    accessibilityRole = 'button',
}: {
    children: ReactNode;
    onPress: () => void;
    style?: StyleProp<ViewStyle>;
    disabled?: boolean;
    accessibilityLabel?: string;
    accessibilityRole?: 'button';
}) => (
    <Pressable
        onPress={onPress}
        disabled={disabled}
        style={style}
        accessibilityLabel={accessibilityLabel}
        accessibilityRole={accessibilityRole}
    >
        <LinearGradient
            colors={['#198b62', '#2caf85']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.gradient}
        >
            {children}
        </LinearGradient>
    </Pressable>
);

/**
 * Render the shared centered title header.
 *
 * @param {object} props Header props.
 * @returns {JSX.Element} The header.
 */
const Header = ({
    title,
    onBack,
    onSearch,
}: {
    title: string;
    onBack: () => void;
    onSearch?: () => void;
}) => {
    const { t: tx } = useTranslation('transactions');

    return (
    <View style={styles.header}>
        <Pressable accessibilityLabel={tx('Back')} onPress={onBack} style={styles.headerSide}>
            <Ionicons name="chevron-back" size={22} color="#FFFFFF" />
        </Pressable>
        <Text style={styles.headerTitle}>{title}</Text>
        <View style={styles.headerSide}>
            {onSearch && (
                <Pressable accessibilityLabel={tx('Search')} onPress={onSearch}>
                    <Ionicons name="search-outline" size={21} color="#FFFFFF" />
                </Pressable>
            )}
        </View>
    </View>
    );
};

/**
 * Render the approved segmented pill control.
 *
 * @param {object} props Segment props.
 * @returns {JSX.Element} The segmented control.
 */
export const Segmented = <T extends string>({
    options,
    value,
    onChange,
}: {
    options: { label: string; value: T }[];
    value: T;
    onChange: (value: T) => void;
}) => (
    <View style={styles.segmented}>
        {options.map((option) =>
            option.value === value ? (
                <GradientButton
                    key={option.value}
                    style={styles.segment}
                    onPress={() => onChange(option.value)}
                    accessibilityLabel={option.label}
                >
                    <Text style={styles.segmentActive}>{option.label}</Text>
                </GradientButton>
            ) : (
                <Pressable
                    key={option.value}
                    onPress={() => onChange(option.value)}
                    style={styles.segment}
                    accessibilityRole="button"
                    accessibilityLabel={option.label}
                >
                    <Text style={styles.segmentInactive}>{option.label}</Text>
                </Pressable>
            ),
        )}
    </View>
);

/** One list row with its optional date heading. */
type TransactionRow = TransactionItem & { heading: string | null };

/** Transactions screen props. */
export interface TransactionsScreenProps {
    transactions: TransactionItem[];
    loading?: boolean;
    refreshing?: boolean;
    error?: string | null;
    onRetry?: () => void;
    onBack: () => void;
    onSearch?: (query: string) => void;
    onAdd: () => void;
    onRecurringPress?: () => void;
    onTransactionPress?: (id: string) => void;
    onEditTransaction?: (id: string) => void;
    onDeleteTransaction?: (id: string) => void;
    onRefresh?: () => void;
    blurSignal?: number;
    now?: Date;
    timeZone?: string | null;
}

/**
 * Render the approved Transactions list screen.
 *
 * @param {TransactionsScreenProps} props Screen props.
 * @returns {JSX.Element} The transactions screen.
 */
export function TransactionsScreen({
    transactions,
    loading = false,
    refreshing = false,
    error = null,
    onRetry,
    onBack,
    onSearch,
    onAdd,
    onRecurringPress,
    onTransactionPress,
    onEditTransaction,
    onDeleteTransaction,
    onRefresh,
    blurSignal,
    now = new Date(),
    timeZone,
}: TransactionsScreenProps) {
    const insets = useSafeAreaInsets();
    const { t, i18n } = useTranslation('common');
    const { t: tx } = useTranslation('transactions');
    const [filter, setFilter] = useState<'all' | 'income' | 'expense'>('all');
    const [searching, setSearching] = useState(false);
    const [query, setQuery] = useState('');
    const rowRefs = useRef<Record<string, Swipeable | null>>({});
    const openRowId = useRef<string | null>(null);

    const closeOtherRows = (id: string) => {
        Object.entries(rowRefs.current).forEach(([key, swipeable]) => {
            if (key !== id) swipeable?.close();
        });
        openRowId.current = id;
    };

    useEffect(() => {
        if (!blurSignal) return;
        const openId = openRowId.current;
        if (openId) {
            rowRefs.current[openId]?.close();
            openRowId.current = null;
        }
    }, [blurSignal]);

    const dateGroup = useCallback((iso: string, reference: Date): string => {
        const date = new Date(iso);
        if (Number.isNaN(date.valueOf())) return t('Other');

        const difference = calendarDayDifference(date, reference, timeZone);
        if (difference === 0) return t('Today');
        if (difference === 1) return t('Yesterday');

        return new Intl.DateTimeFormat(i18n.language, {
            timeZone: timeZone ?? undefined,
            month: 'short',
            day: 'numeric',
            year: 'numeric',
        }).format(date);
    }, [t, i18n.language, timeZone]);

    const rows = useMemo<TransactionRow[]>(() => {
        const sorted = [...transactions].sort(
            (left, right) =>
                new Date(right.occurredAt).valueOf() - new Date(left.occurredAt).valueOf(),
        );

        return sorted
            .filter(
                (transaction) =>
                    (filter === 'all' || transaction.kind === filter)
                    && `${transaction.title} ${transaction.categoryName}`
                        .toLowerCase()
                        .includes(query.toLowerCase()),
            )
            .reduce<TransactionRow[]>((rows, transaction) => {
                const group = dateGroup(transaction.occurredAt, now);
                const previousGroup = rows.length > 0
                    ? dateGroup(rows[rows.length - 1].occurredAt, now)
                    : null;
                const heading = group !== previousGroup ? group : null;
                return rows.concat({ ...transaction, heading });
            }, []);
    }, [transactions, filter, query, now, dateGroup]);

    return (
        <View style={[styles.screen, { marginTop: -insets.top, paddingTop: insets.top }]}>
            <StatusBar style="light" />
            <Header
                title={tx('Transactions')}
                onBack={onBack}
                onSearch={() => setSearching((value) => !value)}
            />
            {searching && (
                <View style={styles.searchRow}>
                    <Ionicons name="search-outline" size={20} color={C.muted} />
                    <TextInput
                        style={styles.searchInput}
                        placeholder={tx('Search by name or category')}
                        placeholderTextColor="#9AA9C0"
                        value={query}
                        onChangeText={(value) => {
                            setQuery(value);
                            onSearch?.(value);
                        }}
                    />
                </View>
            )}
            <RecurringShortcut onPress={onRecurringPress ?? (() => undefined)} />
            <Segmented
                options={[
                    { label: tx('All'), value: 'all' },
                    { label: tx('Income'), value: 'income' },
                    { label: tx('Expenses'), value: 'expense' },
                ]}
                value={filter}
                onChange={setFilter}
            />
            {loading ? (
                <ActivityIndicator style={styles.center} color={C.green} />
            ) : error ? (
                <View style={styles.center}>
                    <Text style={styles.empty}>{error}</Text>
                    <Pressable accessibilityLabel={tx('Retry')} onPress={onRetry}>
                        <Text style={styles.retry}>{tx('Retry')}</Text>
                    </Pressable>
                </View>
            ) : (
                <FlatList
                    style={styles.list}
                    data={rows}
                    keyExtractor={(transaction) => transaction.id}
                    contentContainerStyle={{ paddingBottom: 100 }}
                    showsVerticalScrollIndicator={false}
                    refreshing={refreshing}
                    onRefresh={onRefresh}
                    ListEmptyComponent={<Text style={styles.empty}>{tx('No transactions found')}</Text>}
                    renderItem={({ item }) => (
                        <>
                            {item.heading && <Text style={styles.day}>{item.heading}</Text>}
                            <SwipeableTransactionRow
                                ref={(swipeable) => {
                                    rowRefs.current[item.id] = swipeable;
                                }}
                                onWillOpen={() => closeOtherRows(item.id)}
                                onEdit={() => onEditTransaction?.(item.id)}
                                onDelete={() => onDeleteTransaction?.(item.id)}
                            >
                                <Pressable
                                    accessibilityRole="button"
                                    accessibilityLabel={item.title}
                                    onPress={() => onTransactionPress?.(item.id)}
                                    style={styles.transaction}
                                >
                                    <View
                                        style={[
                                            styles.txIcon,
                                            { backgroundColor: item.iconBackground || '#eeeeef' },
                                        ]}
                                    >
                                        <Ionicons
                                            name={item.iconName || 'receipt-outline'}
                                            size={20}
                                            color={item.iconColor || '#52627f'}
                                        />
                                    </View>
                                    <View style={styles.txName}>
                                        <Text numberOfLines={1} style={styles.txTitle}>
                                            {item.title}
                                        </Text>
                                        <Text numberOfLines={1} style={styles.txSub}>
                                            {item.categoryName}
                                        </Text>
                                    </View>
                                    <View style={styles.txRight}>
                                        <MoneyText
                                            value={item.amount}
                                            currency={item.currency}
                                            language={i18n.language}
                                            sign={item.kind === 'income' ? '+' : '-'}
                                            style={[
                                                styles.txAmount,
                                                item.kind === 'income' && { color: '#0c9c69' },
                                            ]}
                                        />
                                        <Text style={styles.txTime}>
                                            {new Date(item.occurredAt).toLocaleTimeString(undefined, {
                                                hour: 'numeric',
                                                minute: '2-digit',
                                            })}
                                        </Text>
                                    </View>
                                </Pressable>
                            </SwipeableTransactionRow>
                        </>
                    )}
                />
            )}
            <GradientButton
                style={styles.fab}
                onPress={onAdd}
                accessibilityLabel={tx('Add transaction')}
            >
                <Ionicons name="add" color="white" size={31} />
            </GradientButton>
        </View>
    );
}

/**
 * Render a labeled selector row for the form.
 *
 * @param {object} props Selector field props.
 * @returns {JSX.Element} The selector row.
 */
const SelectField = ({
    label,
    value,
    onPress,
    icon,
    disabled,
    error = false,
}: {
    label: string;
    value: string;
    onPress: () => void;
    icon?: keyof typeof Ionicons.glyphMap;
    disabled?: boolean;
    error?: boolean;
}) => (
    <View style={styles.field}>
        <Text style={styles.fieldLabel}>{label}</Text>
        <Pressable
            style={[
                styles.selectField,
                disabled && { opacity: 0.55 },
                error && styles.inputError,
            ]}
            onPress={onPress}
            disabled={disabled}
            accessibilityRole="button"
            accessibilityLabel={label}
        >
            {icon && <Ionicons name={icon} color="#f39a36" size={20} />}
            <Text numberOfLines={1} style={styles.selectText}>
                {value}
            </Text>
            <Ionicons name="chevron-forward" size={17} color="#49627e" />
        </Pressable>
    </View>
);

/** Field-level validation error with an alert icon. */
const FieldError = ({ message }: { message: string }) => (
    <View style={styles.fieldError}>
        <Ionicons name="alert-circle" size={14} color={C.error} />
        <Text style={styles.fieldErrorText}>{message}</Text>
    </View>
);

/** Form-level error banner for server, network, and cross-field failures. */
const ErrorBanner = ({ message }: { message: string }) => (
    <View style={styles.errorBanner}>
        <Ionicons name="alert-circle" size={16} color={C.error} />
        <Text style={styles.errorBannerText}>{message}</Text>
    </View>
);

/** Per-field validation errors emitted by the form. */
interface TransactionFieldErrors {
    title?: string;
    amount?: string;
    category?: string;
}

/** Add Transaction screen props. */
export interface AddTransactionScreenProps {
    categories: SelectOption[];
    budgets: SelectOption[];
    currencySymbol?: string;
    language?: string;
    currency?: string;
    saving?: boolean;
    optionsLoading?: boolean;
    optionsError?: string | null;
    formError?: string | null;
    onBack: () => void;
    onRetryOptions?: () => void;
    onKindChange?: (kind: TransactionKind) => void;
    onChooseCategory?: (
        options: SelectOption[],
        selectedId: string,
        setId: (id: string) => void,
    ) => void;
    onChooseBudget?: (
        options: SelectOption[],
        selectedId: string | null,
        setId: (id: string | null) => void,
    ) => void;
    onChooseDate?: (current: string, setDate: (date: string) => void) => void;
    onSave: (draft: TransactionDraft) => Promise<void> | void;
    selectedDate?: string;
    mode?: 'create' | 'edit';
    initialValues?: {
        kind?: TransactionKind;
        title?: string;
        amount?: string;
        categoryId?: string;
        date?: string;
        description?: string;
        budgetId?: string | null;
    };
    merchant?: MerchantDetails;
    items?: PurchasedItem[];
    onMerchantChange?: (merchant: MerchantDetails) => void;
    onItemsChange?: (items: PurchasedItem[]) => void;
    onScanReceipt?: () => void;
    onUploadReceipt?: () => void;
    receipt?: ReceiptAttachmentState | null;
    onViewReceipt?: () => void;
    onReplaceReceipt?: () => void;
    onRemoveReceipt?: () => void;
}

/**
 * Render the approved Add Transaction form.
 *
 * @param {AddTransactionScreenProps} props Form props.
 * @returns {JSX.Element} The add transaction screen.
 */
export function AddTransactionScreen({
    categories,
    budgets,
    currencySymbol = '$',
    language = 'en-US',
    currency = 'USD',
    saving = false,
    optionsLoading = false,
    optionsError = null,
    formError = null,
    onBack,
    onRetryOptions,
    onKindChange,
    onChooseCategory,
    onChooseBudget,
    onChooseDate,
    onSave,
    selectedDate,
    mode = 'create',
    initialValues,
    merchant = {},
    items = [],
    onMerchantChange,
    onItemsChange,
    onScanReceipt,
    onUploadReceipt,
    receipt = null,
    onViewReceipt,
    onReplaceReceipt,
    onRemoveReceipt,
}: AddTransactionScreenProps) {
    const insets = useSafeAreaInsets();
    const { t: tx } = useTranslation('transactions');
    const [kind, setKind] = useState<TransactionKind>(initialValues?.kind ?? 'expense');
    const [title, setTitle] = useState(initialValues?.title ?? '');
    const [amount, setAmount] = useState(initialValues?.amount ?? '');
    const [categoryId, setCategoryId] = useState(initialValues?.categoryId ?? '');
    const [budgetId, setBudgetId] = useState<string | null>(initialValues?.budgetId ?? null);
    const [date, setDate] = useState(
        initialValues?.date ?? selectedDate ?? toLocalDateString(new Date()),
    );
    const [description, setDescription] = useState(initialValues?.description ?? '');
    const [fieldErrors, setFieldErrors] = useState<TransactionFieldErrors>({});
    const [additionalExpanded, setAdditionalExpanded] = useState(false);
    const [itemsError, setItemsError] = useState<string | null>(null);
    const scrollRef = useRef<ScrollView>(null);
    const [formOffset, setFormOffset] = useState(0);
    const [detailsOffset, setDetailsOffset] = useState(0);
    const previousCategoryId = useRef(categoryId);

    const category = categories.find((option) => option.id === categoryId);
    const budget = budgets.find((option) => option.id === budgetId);

    /**
     * Clear a selected budget when the user changes to a category that no
     * longer contains it. The guard skips the initial mount and asynchronous
     * option refreshes so an existing edit-mode association is never dropped.
     */
    useEffect(() => {
        if (previousCategoryId.current === categoryId) return;
        previousCategoryId.current = categoryId;
        if (!optionsLoading && budgetId && !budgets.some((option) => option.id === budgetId)) {
            setBudgetId(null);
        }
    }, [budgetId, budgets, categoryId, optionsLoading]);

    /**
     * Expand Additional Details automatically when an edit loads with existing
     * merchant or line-item data, without scrolling away from the main fields.
     */
    useEffect(() => {
        if (mode !== 'edit' || kind !== 'expense') return;

        const merchantHasData = [
            merchant.name,
            merchant.address,
            merchant.purchaseTime,
            merchant.paymentMethod,
            merchant.reference,
        ].some((entry) => typeof entry === 'string' && entry.trim() !== '');

        if (merchantHasData || items.length > 0) {
            setAdditionalExpanded(true);
        }
    }, [items, kind, merchant, mode]);

    /**
     * Scroll the Additional Details section into view.
     *
     * Offsets are captured through `onLayout` relative to the scrollable
     * content, so the same target works for a manual expand and for an
     * automatic expand triggered by invalid nested fields.
     */
    const scrollToAdditionalDetails = () => {
        const target = formOffset + detailsOffset;
        if (target <= 0) return;
        scrollRef.current?.scrollTo({ y: Math.max(0, target - 8), animated: true });
    };

    /**
     * Toggle Additional Details and scroll it into view when expanding.
     */
    const toggleAdditionalDetails = () => {
        if (additionalExpanded) {
            setAdditionalExpanded(false);
            return;
        }
        setAdditionalExpanded(true);
        scrollToAdditionalDetails();
    };

    /**
     * Clear one field-level error as the user corrects that field.
     *
     * @param {keyof TransactionFieldErrors} field The field being edited.
     */
    const clearFieldError = (field: keyof TransactionFieldErrors) => {
        setFieldErrors((current) => {
            if (!current[field]) return current;
            const next = { ...current };
            delete next[field];
            return next;
        });
    };

    /**
     * Validate and emit the draft; host persistence and errors remain external.
     */
    const submit = () => {
        const errors: TransactionFieldErrors = {};
        if (!title.trim()) {
            errors.title = tx('Enter a title');
        } else if (title.trim().length > 120) {
            errors.title = tx('Title must be 120 characters or fewer');
        }
        if (!/^\d+(\.\d{1,2})?$/.test(amount) || Number(amount) <= 0) {
            errors.amount = tx('Enter a valid positive amount.');
        }
        if (!categoryId) {
            errors.category = tx('Select a category');
        }

        const itemsInvalid = kind === 'expense' && items.some((item) => (
            !item.name.trim()
            || !isValidQuantity(item.quantity)
            || !isValidUnitPrice(item.unitPrice)
        ));

        if (itemsInvalid) {
            setAdditionalExpanded(true);
            scrollToAdditionalDetails();
            setItemsError(tx('Complete or remove invalid line items.'));
        } else {
            setItemsError(null);
        }

        if (Object.keys(errors).length > 0 || itemsInvalid) {
            setFieldErrors(errors);
            return;
        }
        setFieldErrors({});
        onSave({
            kind,
            title: title.trim(),
            amount,
            categoryId,
            date,
            description,
            budgetId,
            merchant,
            items,
        });
    };

    return (
        <KeyboardAvoidingView
            style={[styles.screen, { marginTop: -insets.top, paddingTop: insets.top }]}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
            <StatusBar style="light" />
            <Header title={mode === 'edit' ? tx('Edit Transaction') : tx('Add Transaction')} onBack={onBack} />
            <ScrollView
                ref={scrollRef}
                contentContainerStyle={styles.formScroll}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
            >
                <Segmented
                    options={[
                        { label: tx('Expenses'), value: 'expense' },
                        { label: tx('Income'), value: 'income' },
                    ]}
                    value={kind}
                    onChange={(value) => {
                        setKind(value);
                        onKindChange?.(value);
                        setCategoryId('');
                        setBudgetId(null);
                    }}
                />
                {kind === 'expense' ? (
                    <>
                        <ReceiptActionButtons
                            onScan={onScanReceipt ?? (() => undefined)}
                            onUpload={onUploadReceipt ?? (() => undefined)}
                        />
                        <ReceiptManualEntryDivider />
                        {receipt?.file ? (
                            <ReceiptAttachmentPreview
                                attachment={receipt}
                                onView={onViewReceipt}
                                onReplace={onReplaceReceipt}
                                onRemove={onRemoveReceipt}
                            />
                        ) : null}
                    </>
                ) : null}
                <View
                    style={styles.form}
                    onLayout={(event) => setFormOffset(event.nativeEvent.layout.y)}
                >
                    {optionsError ? (
                        <View style={styles.optionsError}>
                            <Text style={styles.optionsErrorText}>{optionsError}</Text>
                            <Pressable accessibilityLabel={tx('Retry loading options')} onPress={onRetryOptions}>
                                <Text style={styles.retry}>{tx('Retry')}</Text>
                            </Pressable>
                        </View>
                    ) : null}

                    <View style={styles.field}>
                        <Text style={styles.fieldLabel}>{tx('Amount')}</Text>
                        <View style={[styles.amountField, fieldErrors.amount && styles.inputError]}>
                            <Text style={styles.currency}>{currencySymbol}</Text>
                            <TextInput
                                keyboardType="decimal-pad"
                                placeholder="0.00"
                                placeholderTextColor="#b9c5d9"
                                value={amount}
                                onChangeText={(value) => {
                                    setAmount(value);
                                    clearFieldError('amount');
                                }}
                                style={styles.amountInput}
                            />
                        </View>
                        {fieldErrors.amount ? <FieldError message={fieldErrors.amount} /> : null}
                    </View>

                    <View style={styles.field}>
                        <Text style={styles.fieldLabel}>{tx('Title')}</Text>
                        <TextInput
                            value={title}
                            onChangeText={(value) => {
                                setTitle(value);
                                clearFieldError('title');
                            }}
                            placeholder={tx('e.g. Weekly groceries, Monthly rent, Electricity bill')}
                            placeholderTextColor="#9aa9c0"
                            style={[styles.titleInput, fieldErrors.title && styles.inputError]}
                        />
                        {fieldErrors.title ? <FieldError message={fieldErrors.title} /> : null}
                    </View>

                    <SelectField
                        label={tx('Category')}
                        value={category?.label || tx('Select a category')}
                        icon={category?.iconName || 'fast-food-outline'}
                        disabled={optionsLoading}
                        error={Boolean(fieldErrors.category)}
                        onPress={() => onChooseCategory?.(categories, categoryId, setCategoryId)}
                    />
                    {fieldErrors.category ? <FieldError message={fieldErrors.category} /> : null}

                    <SelectField
                        label={tx('Date')}
                        value={date}
                        icon="calendar-outline"
                        onPress={() => onChooseDate?.(date, setDate)}
                    />

                    <View style={styles.field}>
                        <Text style={styles.fieldLabel}>{tx('Description (Optional)')}</Text>
                        <TextInput
                            multiline
                            textAlignVertical="top"
                            placeholder={tx('What was this for?')}
                            placeholderTextColor="#9aa9c0"
                            value={description}
                            onChangeText={setDescription}
                            style={styles.description}
                        />
                    </View>

                    <SelectField
                        label={tx('Add to Budget (Optional)')}
                        value={
                            categoryId
                                ? budget?.label || tx('Select a budget')
                                : tx('Select a category first')
                        }
                        disabled={optionsLoading || kind === 'income' || !categoryId}
                        onPress={() => onChooseBudget?.(budgets, budgetId, setBudgetId)}
                    />

                    <View
                        collapsable={false}
                        onLayout={(event) => setDetailsOffset(event.nativeEvent.layout.y)}
                    >
                        {kind === 'expense' ? (
                            <AdditionalDetailsAccordion
                                expanded={additionalExpanded}
                                onToggle={toggleAdditionalDetails}
                                errorText={itemsError}
                            >
                                <MerchantDetailsFields
                                    value={merchant}
                                    language={language}
                                    onChange={onMerchantChange ?? (() => undefined)}
                                />
                                <PurchasedItemsEditor
                                    items={items}
                                    transactionAmount={amount || '0'}
                                    language={language}
                                    currency={currency}
                                    onChange={onItemsChange ?? (() => undefined)}
                                />
                            </AdditionalDetailsAccordion>
                        ) : null}
                    </View>

                    {formError ? <ErrorBanner message={formError} /> : null}
                </View>
            </ScrollView>
            <GradientButton
                disabled={saving}
                style={styles.save}
                onPress={submit}
                accessibilityLabel={mode === 'edit' ? tx('Save Changes') : tx('Save Transaction')}
            >
                {saving ? (
                    <ActivityIndicator color="white" />
                ) : (
                    <Text style={styles.saveText}>
                        {mode === 'edit' ? tx('Save Changes') : tx('Save Transaction')}
                    </Text>
                )}
            </GradientButton>
        </KeyboardAvoidingView>
    );
}

/** Approved screen styles from the supplied source, minus the duplicate tab bar. */
const styles = StyleSheet.create({
    screen: { flex: 1, backgroundColor: C.background },
    header: {
        height: 58,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 22,
        backgroundColor: '#091525',
    },
    headerSide: { width: 28, alignItems: 'center' },
    headerTitle: {
        fontSize: T.screenTitle,
        fontWeight: T.screenTitleWeight,
        letterSpacing: T.screenTitleLetterSpacing,
        color: '#FFFFFF',
    },
    segmented: {
        marginHorizontal: 20,
        marginTop: 12,
        padding: 4,
        backgroundColor: C.pale,
        borderWidth: 1,
        borderColor: C.cardBorder,
        borderRadius: 14,
        flexDirection: 'row',
        gap: 3,
        shadowColor: C.shadow,
        shadowOpacity: 0.04,
        shadowRadius: 5,
        shadowOffset: { width: 0, height: 2 },
        elevation: 1,
    },
    segment: {
        flex: 1,
        height: 38,
        borderRadius: 11,
        overflow: 'hidden',
        justifyContent: 'center',
    },
    gradient: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: 11,
    },
    segmentActive: { color: C.white, fontSize: T.segment, fontWeight: T.segmentWeight },
    segmentInactive: {
        color: C.segmentInactive,
        fontSize: T.segment,
        fontWeight: T.segmentWeight,
        textAlign: 'center',
    },
    searchRow: {
        height: 50,
        marginHorizontal: 20,
        marginTop: 12,
        marginBottom: 12,
        borderWidth: 1,
        borderColor: C.line,
        borderRadius: 14,
        paddingHorizontal: 14,
        backgroundColor: C.white,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    searchInput: {
        flex: 1,
        height: '100%',
        padding: 0,
        fontSize: 16,
        color: C.ink,
    },
    list: { flex: 1, marginHorizontal: 20 },
    day: {
        fontSize: T.dayTitle,
        fontWeight: T.dayTitleWeight,
        color: C.label,
        marginTop: 18,
        marginBottom: 10,
    },
    transaction: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingVertical: 13,
        paddingHorizontal: 13,
        minHeight: 72,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: C.cardBorder,
        backgroundColor: C.white,
    },
    txIcon: {
        width: 44,
        height: 44,
        borderRadius: 22,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: 'rgba(18, 33, 59, 0.06)',
    },
    txName: { flex: 1, minWidth: 0 },
    txTitle: {
        fontSize: T.transactionTitle,
        fontWeight: T.transactionTitleWeight,
        color: C.ink,
    },
    txSub: { fontSize: T.transactionSubtitle, color: C.muted, marginTop: 3 },
    txRight: { alignItems: 'flex-end' },
    txAmount: {
        fontSize: T.amount,
        fontWeight: T.amountWeight,
        color: C.ink,
    },
    txAmountFraction: {
        fontSize: 12,
        fontWeight: '700',
        color: C.ink,
    },
    txTime: { fontSize: T.time, color: C.subtle, marginTop: 3 },
    fab: {
        position: 'absolute',
        right: 21,
        bottom: 24,
        width: 60,
        height: 60,
        borderRadius: 30,
        overflow: 'hidden',
        elevation: 7,
        shadowColor: '#0b7654',
        shadowOpacity: 0.32,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 6 },
    },
    center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
    empty: { color: C.muted, fontSize: T.selectValue, marginTop: 25, textAlign: 'center' },
    retry: { color: C.green, fontSize: T.selectValue, marginTop: 12 },
    formScroll: { paddingBottom: 24 },
    form: { paddingHorizontal: 22, paddingTop: 23 },
    field: { marginBottom: 20 },
    fieldLabel: {
        fontSize: T.fieldLabel,
        fontWeight: T.fieldLabelWeight,
        color: C.label,
        marginBottom: 9,
    },
    amountField: {
        height: 53,
        borderWidth: 1,
        borderColor: C.line,
        borderRadius: 10,
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 13,
        gap: 9,
        backgroundColor: C.white,
        shadowColor: C.shadow,
        shadowOpacity: 0.04,
        shadowRadius: 5,
        shadowOffset: { width: 0, height: 2 },
        elevation: 1,
    },
    currency: { fontSize: T.currency, color: C.ink },
    amountInput: { flex: 1, fontSize: T.amountInput, color: C.ink, padding: 0 },
    titleInput: {
        height: 53,
        borderWidth: 1,
        borderColor: C.line,
        borderRadius: 10,
        paddingHorizontal: 13,
        fontSize: 16,
        color: C.ink,
        backgroundColor: C.white,
    },
    selectField: {
        height: 53,
        borderWidth: 1,
        borderColor: C.line,
        borderRadius: 10,
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 13,
        gap: 10,
        backgroundColor: C.white,
        shadowColor: C.shadow,
        shadowOpacity: 0.04,
        shadowRadius: 5,
        shadowOffset: { width: 0, height: 2 },
        elevation: 1,
    },
    selectText: { flex: 1, fontSize: 16, color: C.ink },
    description: {
        minHeight: 96,
        borderWidth: 1,
        borderColor: C.line,
        borderRadius: 10,
        paddingHorizontal: 13,
        paddingTop: 12,
        paddingBottom: 12,
        fontSize: 16,
        color: C.ink,
        backgroundColor: C.white,
        shadowColor: C.shadow,
        shadowOpacity: 0.04,
        shadowRadius: 5,
        shadowOffset: { width: 0, height: 2 },
        elevation: 1,
    },
    save: {
        height: 47,
        marginHorizontal: 22,
        marginBottom: 20,
        borderRadius: 10,
        overflow: 'hidden',
        shadowColor: '#0B7654',
        shadowOpacity: 0.25,
        shadowRadius: 9,
        shadowOffset: { width: 0, height: 5 },
        elevation: 4,
    },
    saveText: {
        color: C.white,
        fontSize: T.saveButton,
        fontWeight: T.saveButtonWeight,
    },
    validation: { color: C.error, fontSize: T.validation, marginTop: 4 },
    inputError: {
        borderColor: C.error,
        borderWidth: 1.5,
    },
    fieldError: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        marginTop: 6,
    },
    fieldErrorText: {
        flex: 1,
        color: C.error,
        fontSize: T.validation,
        lineHeight: 18,
    },
    errorBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        marginTop: 16,
        paddingHorizontal: 12,
        paddingVertical: 10,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#F3C2C2',
        backgroundColor: C.errorBackground,
    },
    errorBannerText: {
        flex: 1,
        color: C.error,
        fontSize: T.validation,
        lineHeight: 18,
    },
    budgetHint: { color: C.muted, fontSize: T.hint, marginTop: -12, marginBottom: 12 },
    optionsError: {
        alignItems: 'center',
        padding: 12,
        marginBottom: 8,
        borderRadius: 10,
        backgroundColor: C.errorBackground,
    },
    optionsErrorText: { color: C.error, fontSize: T.validation, textAlign: 'center' },
});
