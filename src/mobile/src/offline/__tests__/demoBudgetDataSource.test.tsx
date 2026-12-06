/**
 * Demo data-source tests for the transaction budget dropdown.
 *
 * These verify that the raw budget source used by the transaction form reads
 * the same mutable store as the Planning budget list, so a budget created in
 * Planning is available for transaction selection without an app restart.
 */

import {
    demoBudgetDataSource,
    demoPlanningBudgetDataSource,
    demoTransactionDataSource,
} from '@/offline/demoDataSources';
import { resetDemoPlanningBudgets } from '@/offline/planningDemo';
import { getDemoCategories, resetDemoTransactions } from '@/offline/transactionsDemo';

describe('demoBudgetDataSource', () => {
    beforeEach(() => {
        resetDemoPlanningBudgets();
        resetDemoTransactions();
    });

    /**
     * The transaction form's budget source and the Planning source must be
     * backed by one mutable store.
     */
    it('exposes budgets created through the Planning data source', async () => {
        const billsCategory = getDemoCategories().find((category) => category.id === 'sys.bills');
        expect(billsCategory).toBeDefined();

        await demoPlanningBudgetDataSource.create({
            categoryId: 'sys.bills',
            amount: '125.50',
            currency: 'USD',
            period: 'MONTHLY',
        });

        const rawBudgets = await demoBudgetDataSource.list();
        const created = rawBudgets.find((budget) => budget.categoryId === 'sys.bills');

        expect(created).toBeDefined();
        expect(created?.id).toMatch(/^demo-budget-/);
        expect(created?.category?.name).toBe('Bills');
        expect(created?.amount).toBe('125.5');
    });

    /**
     * Initial demo budgets must map into the raw shape consumed by the
     * dropdown, preserving the stable ids shared with the Planning list.
     */
    it('maps the shared demo budget store into raw budget records', async () => {
        const rawBudgets = await demoBudgetDataSource.list();
        const transport = rawBudgets.find((budget) => budget.id === 'demo-budget-transport');

        expect(transport).toMatchObject({
            id: 'demo-budget-transport',
            categoryId: 'sys.transport',
            currency: 'USD',
            period: 'MONTHLY',
            isActive: true,
        });
        expect(transport?.category?.name).toBe('Transport');
        expect(transport?.amount).toBe('400');
    });

    /**
     * Demo spending must be derived from explicit `budgetId` matches rather
     * than the static handoff `spent` value or a category-name match.
     */
    it('computes spending from explicitly assigned demo transactions', async () => {
        const rawBudgets = await demoBudgetDataSource.list();
        const food = rawBudgets.find((budget) => budget.categoryId === 'sys.food');

        expect(food?.spent).toBe('4.5');
    });

    /**
     * An unassigned transaction in the same category must not consume the demo
     * budget, matching the authoritative backend rule.
     */
    it('excludes unassigned category transactions from demo budget spending', async () => {
        await demoTransactionDataSource.create({
            amount: '100',
            title: 'Unassigned food',
            type: 'EXPENSE',
            category: 'Food',
            categoryId: 'sys.food',
            currency: 'USD',
            budgetId: null,
            date: new Date().toISOString(),
        });

        const rawBudgets = await demoBudgetDataSource.list();
        const food = rawBudgets.find((budget) => budget.categoryId === 'sys.food');
        expect(food?.spent).toBe('4.5');
    });

    /**
     * Creating, reassigning, and deleting demo transactions must update demo
     * budget balances without mutating the shared fixture array.
     */
    it('updates demo budget balances for assign, clear, and delete', async () => {
        const created = await demoTransactionDataSource.create({
            amount: '25',
            title: 'Assigned food',
            type: 'EXPENSE',
            category: 'Food',
            categoryId: 'sys.food',
            currency: 'USD',
            budgetId: 'demo-budget-food',
            date: new Date().toISOString(),
        });

        expect(created).not.toBeNull();
        let rawBudgets = await demoBudgetDataSource.list();
        expect(rawBudgets.find((budget) => budget.categoryId === 'sys.food')?.spent).toBe('29.5');

        await demoTransactionDataSource.update(created!.id, {budgetId: null});
        rawBudgets = await demoBudgetDataSource.list();
        expect(rawBudgets.find((budget) => budget.categoryId === 'sys.food')?.spent).toBe('4.5');

        await demoTransactionDataSource.remove(created!.id);
        rawBudgets = await demoBudgetDataSource.list();
        expect(rawBudgets.find((budget) => budget.categoryId === 'sys.food')?.spent).toBe('4.5');
    });
});
