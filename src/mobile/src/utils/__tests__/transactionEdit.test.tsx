/**
 * Regression tests for the transaction edit payload builder.
 *
 * These pin the corrected edit contract: unchanged historical budget and
 * currency associations are omitted so the backend keeps them, while explicit
 * clear/assign/reassign operations still reach the backend as null or an id.
 */

import type { TransactionRecord } from '@/types/transaction';
import { buildEditTransactionPatch } from '@/utils/transactionEdit';

/** Build a persisted expense fixture with the supplied overrides. */
const originalTransaction = (
    overrides: Partial<TransactionRecord> = {},
): TransactionRecord => ({
    id: 'tx-1',
    userId: 7,
    amount: '12.50',
    currency: 'GBP',
    transType: 'EXPENSE',
    title: 'Lunch',
    category: 'Food',
    categoryId: 'sys.food',
    description: 'Lunch',
    receiptUrl: null,
    location: null,
    budgetId: 'budget-1',
    transactionDate: '2026-11-10T12:00:00.000Z',
    ...overrides,
});

/** Build an edit draft matching the original apart from the overrides. */
const editDraft = (
    overrides: Partial<{
        kind: 'income' | 'expense';
        title: string;
        amount: string;
        categoryId: string;
        date: string;
        description: string;
        budgetId: string | null;
    }> = {},
) => ({
    kind: 'expense' as const,
    title: 'Lunch',
    amount: '12.50',
    categoryId: 'sys.food',
    date: '2026-11-10',
    description: 'Lunch',
    budgetId: 'budget-1',
    ...overrides,
});

const foodCategory = { id: 'sys.food', name: 'Food' };
const DATE_ISO = '2026-11-10T12:00:00.000Z';

describe('buildEditTransactionPatch', () => {
    it('omits unchanged budgetId and currency when only the description changes', () => {
        const patch = buildEditTransactionPatch(
            originalTransaction(),
            editDraft({ description: 'Late lunch' }),
            foodCategory,
            DATE_ISO,
        );

        expect(patch.description).toBe('Late lunch');
        expect(patch).not.toHaveProperty('budgetId');
        expect(patch).not.toHaveProperty('currency');
    });

    it('preserves an association to an archived budget on unrelated edits', () => {
        const patch = buildEditTransactionPatch(
            originalTransaction({ budgetId: 'budget-archived' }),
            editDraft({ title: 'Lunch (updated)', budgetId: 'budget-archived' }),
            foodCategory,
            DATE_ISO,
        );

        expect(patch).not.toHaveProperty('budgetId');
        expect(patch.title).toBe('Lunch (updated)');
    });

    it('does not substitute the profile currency for a legacy null currency', () => {
        const patch = buildEditTransactionPatch(
            originalTransaction({ currency: null, budgetId: 'budget-1' }),
            editDraft({ description: 'Updated' }),
            foodCategory,
            DATE_ISO,
        );

        expect(patch).not.toHaveProperty('currency');
        expect(patch).not.toHaveProperty('budgetId');
    });

    it('sends explicit null when clearing an existing budget', () => {
        const patch = buildEditTransactionPatch(
            originalTransaction({ budgetId: 'budget-1' }),
            editDraft({ budgetId: null }),
            foodCategory,
            DATE_ISO,
        );

        expect(patch.budgetId).toBeNull();
    });

    it('sends the selected id when assigning an unallocated transaction', () => {
        const patch = buildEditTransactionPatch(
            originalTransaction({ budgetId: null }),
            editDraft({ budgetId: 'budget-2' }),
            foodCategory,
            DATE_ISO,
        );

        expect(patch.budgetId).toBe('budget-2');
    });

    it('sends the replacement id when reassigning a transaction', () => {
        const patch = buildEditTransactionPatch(
            originalTransaction({ budgetId: 'budget-1' }),
            editDraft({ budgetId: 'budget-2' }),
            foodCategory,
            DATE_ISO,
        );

        expect(patch.budgetId).toBe('budget-2');
    });

    it('clears an incompatible budget when the category changes', () => {
        const patch = buildEditTransactionPatch(
            originalTransaction({ budgetId: 'budget-1', categoryId: 'sys.food' }),
            editDraft({ categoryId: 'sys.transport', budgetId: null }),
            { id: 'sys.transport', name: 'Transport' },
            DATE_ISO,
        );

        expect(patch.categoryId).toBe('sys.transport');
        expect(patch.budgetId).toBeNull();
    });

    it('preserves unchanged historical associations after asynchronous initialisation', () => {
        const patch = buildEditTransactionPatch(
            originalTransaction({ budgetId: 'budget-1', currency: null }),
            editDraft(),
            foodCategory,
            DATE_ISO,
        );

        expect(patch).not.toHaveProperty('budgetId');
        expect(patch).not.toHaveProperty('currency');
    });

    it('does not rewrite the original currency when the display currency differs', () => {
        const patch = buildEditTransactionPatch(
            originalTransaction({ currency: 'GBP' }),
            editDraft({ description: 'Updated' }),
            foodCategory,
            DATE_ISO,
        );

        expect(patch).not.toHaveProperty('currency');
    });

    it('still emits a changed budget id so the backend validates the new assignment', () => {
        const patch = buildEditTransactionPatch(
            originalTransaction({ budgetId: 'budget-1' }),
            editDraft({ budgetId: 'budget-2' }),
            foodCategory,
            DATE_ISO,
        );

        expect(patch.budgetId).toBe('budget-2');
    });
});
