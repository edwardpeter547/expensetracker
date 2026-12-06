/**
 * Unit tests for the Planning budget mapping helpers.
 *
 * These pin the bridge between the backend budget response (which carries
 * `spent`, `remaining`, and `amount`) and the Planning card view model so a
 * spending value can never silently regress to zero.
 */

import {
    mapBudgetToPlanningBudget,
    recentBudgetTransactions,
    weeklyBudgetSpending,
} from '@/utils/planning';
import type { Budget, TransactionRecord } from '@/types/transaction';

const budget: Budget = {
    id: 'b1',
    amount: '300',
    currency: 'GBP',
    period: 'MONTHLY',
    startDate: '2026-11-01T00:00:00.000Z',
    endDate: null,
    alertThreshold: 80,
    isActive: true,
    userId: 7,
    categoryId: 'sys.shopping',
    category: { id: 'sys.shopping', name: 'Shopping', icon: 'cart-outline', isSystem: true, userId: null },
    spent: '75',
    remaining: '225',
    percentage: 25,
};

describe('mapBudgetToPlanningBudget', () => {
    /**
     * Non-zero backend spending must reach the card view model so individual
     * and overall budget totals render real utilisation rather than zero.
     */
    it('maps non-zero spending and allocation', () => {
        const result = mapBudgetToPlanningBudget(budget);

        expect(result.id).toBe('b1');
        expect(result.categoryId).toBe('sys.shopping');
        expect(result.name).toBe('Shopping');
        expect(result.spent).toBe(75);
        expect(result.limit).toBe(300);
    });

    /** Missing spending is treated as zero without throwing. */
    it('maps a budget with no spending to zero', () => {
        const result = mapBudgetToPlanningBudget({ ...budget, spent: undefined });
        expect(result.spent).toBe(0);
        expect(result.limit).toBe(300);
    });
});

describe('budget detail transaction helpers', () => {
    const now = new Date(2026, 10, 15, 12, 0, 0);
    const transactions: TransactionRecord[] = [
        {
            id: 'tx-1',
            userId: 7,
            amount: '50',
            currency: 'GBP',
            transType: 'EXPENSE',
            title: 'Cinema',
            category: 'Entertainment',
            categoryId: 'sys.entertainment',
            description: null,
            receiptUrl: null,
            location: null,
            budgetId: 'budget-1',
            transactionDate: new Date(2026, 10, 10, 12, 0, 0).toISOString(),
        },
        {
            id: 'tx-2',
            userId: 7,
            amount: '80',
            currency: 'GBP',
            transType: 'EXPENSE',
            title: 'Cinema without budget',
            category: 'Entertainment',
            categoryId: 'sys.entertainment',
            description: null,
            receiptUrl: null,
            location: null,
            budgetId: null,
            transactionDate: new Date(2026, 10, 11, 12, 0, 0).toISOString(),
        },
    ];

    /**
     * The detail route must filter by explicit budget id, not category id, so
     * an unassigned transaction in the same category never appears.
     */
    it('buckets weekly spending by budget id', () => {
        expect(weeklyBudgetSpending(transactions, 'budget-1', now)).toEqual([
            0, 50, 0, 0,
        ]);
        expect(weeklyBudgetSpending(transactions, 'sys.entertainment', now)).toEqual([0, 0, 0, 0]);
    });

    it('returns recent transactions for the matching budget only', () => {
        expect(recentBudgetTransactions(transactions, 'budget-1', 'en-US'))
            .toHaveLength(1);
        expect(recentBudgetTransactions(transactions, 'sys.entertainment', 'en-US'))
            .toHaveLength(0);
    });
});
