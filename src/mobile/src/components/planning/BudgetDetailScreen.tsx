/**
 * Budget Detail screen for a single category budget.
 *
 * Presents the category summary, spending progress, a weekly spending chart,
 * and recent transactions, with a route to the full transaction list.
 */

import type { PlanningBudget } from '@/types/planning';
import type { PlanningTransactionItem } from '@/utils/planning';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { MoneyText } from '@/components/ui/MoneyText';
import {
    PlanningBarChart,
    PlanningButton,
    PlanningCard,
    PlanningIcon,
    PlanningIconTile,
    PlanningProgress,
    PlanningScreen,
    planningStyles,
} from './PlanningUI';
import { planningColors } from './planningTheme';

/** Labels for the four weekly spending buckets. */
const WEEK_LABELS = ['W1', 'W2', 'W3', 'W4'];

/**
 * Render the Budget Detail screen.
 *
 * @param {object} props Screen props.
 * @returns {JSX.Element} The Budget Detail screen.
 */
const BudgetDetailScreen = ({
    budget,
    weeklyValues,
    transactions,
    currency,
    language,
    onBack,
    onSeeAll,
    onTransactionPress,
}: {
    budget: PlanningBudget;
    weeklyValues: number[];
    transactions: PlanningTransactionItem[];
    currency: string;
    language: string;
    onBack: () => void;
    onSeeAll: () => void;
    onTransactionPress: (id: string) => void;
}) => {
    const { t } = useTranslation('planning');
    const usedPercent = budget.limit > 0 ? Math.round((budget.spent / budget.limit) * 100) : 0;

    return (
        <PlanningScreen
            title={budget.name}
            subtitle={t('Category budget details')}
            onBack={onBack}
        >
            <PlanningCard>
                <View style={[planningStyles.row, { gap: 12 }]}>
                    <PlanningIconTile icon={budget.icon} color={budget.color} bg={budget.bg} size={54} />
                    <View style={{ flex: 1, gap: 6 }}>
                        <Text style={planningStyles.muted}>{t('Monthly budget')}</Text>
                        <Text style={planningStyles.heading}>
                            <MoneyText
                                value={budget.spent}
                                currency={currency}
                                language={language}
                                style={planningStyles.heading}
                            />
                            {' / '}
                            <MoneyText
                                value={budget.limit}
                                currency={currency}
                                language={language}
                                style={planningStyles.heading}
                            />
                        </Text>
                    </View>
                </View>
                <PlanningProgress value={usedPercent} color={budget.color} />
                <View style={[planningStyles.row, { justifyContent: 'space-between' }]}>
                    <Text style={planningStyles.muted}>{t('{{percent}}% used', {percent: usedPercent})}</Text>
                    <Text style={{ color: planningColors.emerald, fontWeight: '700' }}>
                        <MoneyText
                            value={budget.limit - budget.spent}
                            currency={currency}
                            language={language}
                            style={{ color: planningColors.emerald, fontWeight: '700', fontSize: 14 }}
                        />
                        {' '}{t('left')}
                    </Text>
                </View>
            </PlanningCard>

            <PlanningCard>
                <Text style={planningStyles.heading}>{t('Weekly Spending')}</Text>
                <PlanningBarChart values={weeklyValues} labels={WEEK_LABELS} />
            </PlanningCard>

            <PlanningCard>
                <Text style={planningStyles.heading}>{t('Recent Transactions')}</Text>
                {transactions.length === 0 ? (
                    <Text style={planningStyles.muted}>{t('No recent transactions for this category.')}</Text>
                ) : (
                    transactions.map((transaction) => (
                        <TouchableOpacity
                            key={transaction.id}
                            accessibilityRole="button"
                            accessibilityLabel={transaction.title}
                            onPress={() => onTransactionPress(transaction.id)}
                            style={[planningStyles.row, styles.transactionRow]}
                        >
                            <PlanningIconTile
                                icon={transaction.icon}
                                color={transaction.color}
                                bg={transaction.bg}
                                size={42}
                            />
                            <View style={{ flex: 1 }}>
                                <Text style={planningStyles.body}>{transaction.title}</Text>
                                <Text style={planningStyles.muted}>{transaction.dateLabel}</Text>
                            </View>
                            <Text style={planningStyles.body}>
                                −<MoneyText
                                    value={transaction.amount}
                                    currency={currency}
                                    language={language}
                                    style={planningStyles.body}
                                />
                            </Text>
                            <PlanningIcon name="chevron-right" size={18} color="#A1ADBD" />
                        </TouchableOpacity>
                    ))
                )}
                <PlanningButton label={t('See All Transactions')} outline onPress={onSeeAll} />
            </PlanningCard>
        </PlanningScreen>
    );
};

/** Local Budget Detail styles. */
const styles = StyleSheet.create({
    transactionRow: {
        gap: 12,
        paddingVertical: 6,
    },
});

export default BudgetDetailScreen;
