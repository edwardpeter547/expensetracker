/**
 * Budgets list screen for the Planning workspace.
 *
 * Shows an overall budget summary and per-category budget cards. The create
 * modal submits a backend-compatible payload (`categoryId`, canonical decimal
 * `amount`, `currency`, and `period`) through the resolved Planning data
 * source, so demo and API modes share one form.
 */

import type { CreatePlanningBudgetInput } from '@/contracts/types';
import type { PlanningBudget } from '@/types/planning';
import type { BudgetPeriod, Category } from '@/types/transaction';
import OptionSelectorModal from '@/components/transactions/OptionSelectorModal';
import type { SelectOption } from '@/components/transactions/TransactionsScreens';
import { transactionTypography } from '@/constants/transactionsTheme';
import { parseMoneyInput } from '@/localization/format';
import { currencySymbol } from '@/utils/transactions';
import { useState } from 'react';
import {
    ActivityIndicator,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { MoneyText } from '@/components/ui/MoneyText';
import {
    PlanningButton,
    PlanningCard,
    PlanningIcon,
    PlanningIconTile,
    PlanningModalPanel,
    PlanningProgress,
    PlanningScreen,
    PlanningStat,
    planningStyles,
} from './PlanningUI';
import { planningColors } from './planningTheme';

/** Supported budget periods shown in the create modal. */
const PERIOD_OPTIONS: readonly { value: BudgetPeriod; labelKey: string }[] = [
    { value: 'WEEKLY', labelKey: 'Weekly' },
    { value: 'MONTHLY', labelKey: 'Monthly' },
    { value: 'YEARLY', labelKey: 'Yearly' },
];

/**
 * Render the Budgets list screen.
 *
 * @param {object} props Screen props.
 * @returns {JSX.Element} The Budgets screen.
 */
const BudgetsScreen = ({
    budgets,
    loading,
    error,
    currency,
    language,
    notice,
    categories,
    categoriesLoading,
    categoriesError,
    onBack,
    onRetry,
    onRetryCategories,
    onSelectBudget,
    onCreate,
}: {
    budgets: PlanningBudget[];
    loading: boolean;
    error: string | null;
    currency: string;
    language: string;
    notice: string | null;
    categories: Category[];
    categoriesLoading: boolean;
    categoriesError: string | null;
    onBack: () => void;
    onRetry: () => void;
    onRetryCategories: () => void;
    onSelectBudget: (id: string) => void;
    onCreate: (input: CreatePlanningBudgetInput) => Promise<void>;
}) => {
    const { t } = useTranslation('planning');
    const [showCreate, setShowCreate] = useState(false);
    const [categoryId, setCategoryId] = useState('');
    const [amount, setAmount] = useState('');
    const [period, setPeriod] = useState<BudgetPeriod>('MONTHLY');
    const [categoryPickerOpen, setCategoryPickerOpen] = useState(false);
    const [saving, setSaving] = useState(false);
    const [formError, setFormError] = useState<string | null>(null);

    const total = budgets.reduce((sum, budget) => sum + budget.limit, 0);
    const spent = budgets.reduce((sum, budget) => sum + budget.spent, 0);
    const usedPercent = total > 0 ? Math.round((spent / total) * 100) : 0;
    const selectedCategory = categories.find((category) => category.id === categoryId) ?? null;
    const categoryOptions: SelectOption[] = categories.map((category) => ({
        id: category.id,
        label: category.name,
    }));

    const openCreate = () => {
        setFormError(null);
        setShowCreate(true);
    };

    const closeCreate = () => {
        if (saving) return;
        setShowCreate(false);
    };

    const submitCreate = async () => {
        if (saving) return;
        setFormError(null);

        if (!categoryId) {
            setFormError(t('Select a category'));
            return;
        }

        const normalizedAmount = parseMoneyInput(amount, language, 4);
        if (!normalizedAmount || Number(normalizedAmount) <= 0) {
            setFormError(t('Enter a valid amount greater than zero'));
            return;
        }

        setSaving(true);
        try {
            await onCreate({
                categoryId,
                amount: normalizedAmount,
                currency,
                period,
                startDate: undefined,
                endDate: undefined,
            });
            setCategoryId('');
            setAmount('');
            setPeriod('MONTHLY');
            setShowCreate(false);
        } catch (cause) {
            setFormError(
                cause instanceof Error && cause.message
                    ? cause.message
                    : t('Something went wrong. Please try again.'),
            );
        } finally {
            setSaving(false);
        }
    };

    return (
        <View style={{ flex: 1 }}>
            <PlanningScreen
                title={t('Budgets')}
                subtitle={t('Manage your spending limits')}
                onBack={onBack}
                onAction={openCreate}
            >
                {loading ? (
                    <View style={styles.centered}>
                        <ActivityIndicator size="large" color={planningColors.emerald} />
                    </View>
                ) : error ? (
                    <PlanningCard>
                        <Text style={planningStyles.body}>{error}</Text>
                        <PlanningButton label={t('Try Again')} onPress={onRetry} />
                    </PlanningCard>
                ) : (
                    <>
                        <PlanningCard>
                            <View style={[planningStyles.row, { justifyContent: 'space-between' }]}>
                                <PlanningIconTile
                                    icon="wallet"
                                    color={planningColors.emerald}
                                    bg={planningColors.emeraldLight}
                                />
                                <Text style={{ color: planningColors.emerald, fontWeight: '700', fontSize: 12 }}>
                                    {t('On Track')}
                                </Text>
                            </View>
                            <Text style={planningStyles.muted}>{t('Total Monthly Budget')}</Text>
                            <MoneyText
                                value={total}
                                currency={currency}
                                language={language}
                                style={planningStyles.large}
                            />
                            <View style={[planningStyles.row, { justifyContent: 'space-between' }]}>
                                <PlanningStat
                                    label={t('Spent so far')}
                                    value={(
                                        <MoneyText
                                            value={spent}
                                            currency={currency}
                                            language={language}
                                            style={planningStyles.heading}
                                        />
                                    )}
                                />
                                <PlanningStat
                                    label={t('Remaining')}
                                    value={(
                                        <MoneyText
                                            value={total - spent}
                                            currency={currency}
                                            language={language}
                                            style={[planningStyles.heading, { color: planningColors.emerald }]}
                                        />
                                    )}
                                    color={planningColors.emerald}
                                />
                            </View>
                            <PlanningProgress value={usedPercent} />
                            <Text style={planningStyles.muted}>{t('{{percent}}% of budget used', {percent: usedPercent})}</Text>
                        </PlanningCard>

                        <View style={[planningStyles.row, { justifyContent: 'space-between' }]}>
                            <Text style={planningStyles.heading}>{t('Budget Categories')}</Text>
                            <Text style={planningStyles.muted}>{t('activeBudgets', {count: budgets.length})}</Text>
                        </View>

                        {budgets.length === 0 ? (
                            <PlanningCard>
                                <Text style={planningStyles.body}>{t('No budgets yet.')}</Text>
                                <Text style={planningStyles.muted}>
                                    {t('Create your first budget to start tracking a category.')}
                                </Text>
                            </PlanningCard>
                        ) : (
                            budgets.map((item) => {
                                const itemPercent = item.limit > 0
                                    ? Math.round((item.spent / item.limit) * 100)
                                    : 0;
                                return (
                                    <TouchableOpacity
                                        key={item.id}
                                        onPress={() => onSelectBudget(item.id)}
                                        accessibilityRole="button"
                                        accessibilityLabel={item.name}
                                    >
                                        <PlanningCard>
                                            <View style={[planningStyles.row, { gap: 12 }]}>
                                                <PlanningIconTile icon={item.icon} color={item.color} bg={item.bg} />
                                                <View style={{ flex: 1, gap: 5 }}>
                                                    <Text style={planningStyles.body}>{item.name}</Text>
                                                    <Text style={planningStyles.muted}>
                                                        <MoneyText
                                                            value={item.spent}
                                                            currency={currency}
                                                            language={language}
                                                            style={planningStyles.muted}
                                                        />
                                                        {' '}{t('spent of')}{' '}
                                                        <MoneyText
                                                            value={item.limit}
                                                            currency={currency}
                                                            language={language}
                                                            style={planningStyles.muted}
                                                        />
                                                    </Text>
                                                </View>
                                                <PlanningIcon name="chevron-right" color="#A1ADBD" />
                                            </View>
                                            <PlanningProgress value={itemPercent} color={item.color} />
                                            <View style={[planningStyles.row, { justifyContent: 'space-between' }]}>
                                                <Text style={planningStyles.muted}>{t('{{percent}}% used', {percent: itemPercent})}</Text>
                                                <Text style={planningStyles.muted}>
                                                    <MoneyText
                                                        value={item.limit - item.spent}
                                                        currency={currency}
                                                        language={language}
                                                        style={planningStyles.muted}
                                                    />
                                                    {' '}{t('left')}
                                                </Text>
                                            </View>
                                        </PlanningCard>
                                    </TouchableOpacity>
                                );
                            })
                        )}

                        <PlanningButton label={t('＋ Create New Budget')} outline onPress={openCreate} />
                    </>
                )}
            </PlanningScreen>

            {showCreate ? (
                <PlanningModalPanel title={t('Create New Budget')} onClose={closeCreate}>
                    <View style={styles.field}>
                        <Text style={planningStyles.fieldLabel}>{t('Budget category')}</Text>
                        {categoriesLoading ? (
                            <View style={styles.inlineStatus}>
                                <ActivityIndicator size="small" color={planningColors.emerald} />
                                <Text style={planningStyles.muted}>{t('Loading categories…')}</Text>
                            </View>
                        ) : categoriesError ? (
                            <View style={styles.inlineStatus}>
                                <Text style={planningStyles.muted}>{t('Failed to load categories')}</Text>
                                <PlanningButton label={t('Try Again')} outline onPress={onRetryCategories} />
                            </View>
                        ) : categories.length === 0 ? (
                            <Text style={planningStyles.muted}>{t('No categories available')}</Text>
                        ) : (
                            <TouchableOpacity
                                accessibilityRole="button"
                                accessibilityLabel={t('Budget category')}
                                onPress={() => setCategoryPickerOpen(true)}
                                style={styles.selectField}
                            >
                                <Text
                                    numberOfLines={1}
                                    style={[
                                        styles.selectValue,
                                        !selectedCategory && styles.selectPlaceholder,
                                    ]}
                                >
                                    {selectedCategory?.name ?? t('Select a category')}
                                </Text>
                                <PlanningIcon name="chevron-down" color={planningColors.muted} />
                            </TouchableOpacity>
                        )}
                    </View>

                    <View style={styles.field}>
                        <Text style={planningStyles.fieldLabel}>{t('Budget limit')}</Text>
                        <View style={styles.amountField}>
                            <Text style={styles.currency}>{currencySymbol(language, currency)}</Text>
                            <TextInput
                                keyboardType="decimal-pad"
                                placeholder="0.00"
                                placeholderTextColor="#b9c5d9"
                                value={amount}
                                onChangeText={setAmount}
                                style={styles.amountInput}
                            />
                        </View>
                    </View>

                    <View style={styles.field}>
                        <Text style={planningStyles.fieldLabel}>{t('Budget period')}</Text>
                        <View style={styles.periodRow}>
                            {PERIOD_OPTIONS.map((option) => {
                                const active = period === option.value;
                                return (
                                    <TouchableOpacity
                                        key={option.value}
                                        accessibilityRole="button"
                                        accessibilityLabel={t(option.labelKey)}
                                        accessibilityState={{ selected: active }}
                                        onPress={() => setPeriod(option.value)}
                                        style={[
                                            styles.periodChip,
                                            active && styles.periodChipActive,
                                        ]}
                                    >
                                        <Text
                                            style={[
                                                styles.periodChipText,
                                                active && styles.periodChipTextActive,
                                            ]}
                                        >
                                            {t(option.labelKey)}
                                        </Text>
                                    </TouchableOpacity>
                                );
                            })}
                        </View>
                    </View>

                    {notice ? <Text style={styles.modalNotice}>{notice}</Text> : null}
                    {formError ? <Text style={styles.modalError}>{formError}</Text> : null}
                    <PlanningButton
                        label={saving ? t('Saving…') : t('Create Budget')}
                        onPress={() => void submitCreate()}
                    />
                </PlanningModalPanel>
            ) : null}

            <OptionSelectorModal
                visible={categoryPickerOpen}
                title={t('Budget category')}
                options={categoryOptions}
                selectedId={categoryId}
                onClose={() => setCategoryPickerOpen(false)}
                onSelect={(id) => {
                    setCategoryId(id);
                    setFormError(null);
                }}
            />
        </View>
    );
};

/** Budgets screen local styles. */
const styles = StyleSheet.create({
    centered: {
        paddingVertical: 48,
        alignItems: 'center',
    },
    field: {
        gap: 7,
    },
    inlineStatus: {
        gap: 8,
        alignItems: 'flex-start',
    },
    selectField: {
        height: 53,
        borderWidth: 1,
        borderColor: planningColors.border,
        borderRadius: 12,
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 14,
        gap: 10,
        backgroundColor: '#FFFFFF',
    },
    selectValue: {
        flex: 1,
        fontSize: transactionTypography.selectValue,
        fontWeight: '700',
        color: planningColors.text,
    },
    selectPlaceholder: {
        color: planningColors.muted,
    },
    amountField: {
        height: 53,
        borderWidth: 1,
        borderColor: planningColors.border,
        borderRadius: 12,
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 14,
        gap: 9,
        backgroundColor: '#FFFFFF',
    },
    currency: {
        fontSize: transactionTypography.currency,
        color: planningColors.text,
    },
    amountInput: {
        flex: 1,
        fontSize: transactionTypography.amountInput,
        color: planningColors.text,
        padding: 0,
    },
    periodRow: {
        flexDirection: 'row',
        gap: 9,
    },
    periodChip: {
        flex: 1,
        paddingVertical: 12,
        borderRadius: 12,
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: planningColors.border,
        alignItems: 'center',
    },
    periodChipActive: {
        backgroundColor: planningColors.emeraldLight,
        borderColor: '#A3D9C1',
    },
    periodChipText: {
        color: planningColors.muted,
        fontWeight: '600',
        fontSize: 14,
    },
    periodChipTextActive: {
        color: planningColors.emerald,
        fontWeight: '700',
    },
    modalNotice: {
        fontSize: 12,
        color: planningColors.muted,
    },
    modalError: {
        fontSize: 13,
        color: '#C0392B',
        fontWeight: '600',
    },
});

export default BudgetsScreen;
