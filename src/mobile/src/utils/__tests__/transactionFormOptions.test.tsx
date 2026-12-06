/**
 * Unit tests for the Add Transaction selector mapping helpers.
 *
 * These pin the bridge between the budget/category API records and the
 * `SelectOption` shape the approved form renders, so newly persisted budgets
 * can never be mapped with a wrong id, label, or icon.
 */

import {
    filterBudgetsForCategory,
    toBudgetOptions,
    toCategoryOptions,
} from '@/utils/transactionFormOptions';
import type { Budget, Category } from '@/types/transaction';

const category: Category = {
    id: 'sys.food',
    name: 'Food',
    icon: 'restaurant-outline',
    isSystem: true,
    userId: null,
};

const budget: Budget = {
    id: 'budget-1',
    amount: '500.50',
    currency: 'GBP',
    period: 'MONTHLY',
    startDate: '2026-11-01T00:00:00.000Z',
    endDate: null,
    alertThreshold: 80,
    isActive: true,
    userId: 7,
    categoryId: 'sys.food',
    category,
    spent: '0',
    remaining: '500.5',
    percentage: 0,
};

describe('toBudgetOptions', () => {
    /**
     * A persisted API budget must map into a selector option with its stable
     * id, localized category label, and expense icon.
     */
    it('maps a budget API record into a dropdown option', () => {
        expect(toBudgetOptions([budget], 'en')).toEqual([
            {
                id: 'budget-1',
                label: 'Food',
                iconName: 'restaurant-outline',
            },
        ]);
    });

    /**
     * A budget without a resolved category must still render a safe label and
     * icon instead of crashing the selector.
     */
    it('falls back safely when the budget has no category', () => {
        expect(toBudgetOptions([{ ...budget, category: null }], 'en')).toEqual([
            {
                id: 'budget-1',
                label: 'Budget',
                iconName: 'receipt-outline',
            },
        ]);
    });
});

describe('toCategoryOptions', () => {
    /**
     * Category ids and localized labels must survive the mapping unchanged.
     */
    it('maps categories into selector options', () => {
        expect(toCategoryOptions([category], 'en', 'expense')).toEqual([
            {
                id: 'sys.food',
                label: 'Food',
                iconName: 'restaurant-outline',
            },
        ]);
    });
});

describe('filterBudgetsForCategory', () => {
    /**
     * The transaction form must filter by the budget's category id relation,
     * never by a category display name, so renamed or translated labels cannot
     * cause an incompatible budget to be offered.
     */
    it('keeps only budgets whose category id matches the selection', () => {
        const otherCategoryBudget = {
            ...budget,
            id: 'budget-2',
            categoryId: 'sys.transport',
            category: { ...category, id: 'sys.transport', name: 'Transport' },
        };

        expect(filterBudgetsForCategory([budget, otherCategoryBudget], 'sys.food'))
            .toEqual([budget]);
        expect(filterBudgetsForCategory([budget], 'sys.transport')).toEqual([]);
    });
});
