/**
 * Adapter tests for the API-mode Planning budget data source.
 *
 * These verify that `apiPlanningBudgetDataSource.create` delegates to the
 * authenticated budget API and maps the persisted record into the Planning
 * view model. The API modules are mocked so the demo in-memory store is never
 * loaded and no network is required.
 */

import {
    apiBudgetDataSource,
    apiPlanningBudgetDataSource,
} from '@/contracts/apiDataSources';
import { createBudget, fetchBudgets } from '@/api/transactions';
import type { Budget } from '@/types/transaction';

jest.mock('@/api/dashboard', () => ({
    loadDashboardData: jest.fn(),
}));

jest.mock('@/api/transactions', () => ({
    createBudget: jest.fn(),
    fetchBudgets: jest.fn(),
}));

const mockCreateBudget = createBudget as jest.Mock;
const mockFetchBudgets = fetchBudgets as jest.Mock;

const persisted: Budget = {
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
    category: {
        id: 'sys.food',
        name: 'Food',
        icon: 'restaurant-outline',
        isSystem: true,
        userId: null,
    },
};

describe('apiPlanningBudgetDataSource.create', () => {
    beforeEach(() => {
        mockCreateBudget.mockReset();
        mockFetchBudgets.mockReset();
    });

    /**
     * The create operation must call the real API with the selected category
     * id and canonical amount, then map the returned record into the card.
     */
    it('delegates to createBudget and maps the persisted budget', async () => {
        mockCreateBudget.mockResolvedValue(persisted);

        const result = await apiPlanningBudgetDataSource.create({
            categoryId: 'sys.food',
            amount: '500.50',
            currency: 'GBP',
            period: 'MONTHLY',
        });

        expect(mockCreateBudget).toHaveBeenCalledTimes(1);
        expect(mockCreateBudget).toHaveBeenCalledWith({
            categoryId: 'sys.food',
            amount: '500.50',
            currency: 'GBP',
            period: 'MONTHLY',
        });

        expect(result).toEqual({
            id: 'budget-1',
            categoryId: 'sys.food',
            name: 'Food',
            spent: 0,
            limit: 500.5,
            icon: 'restaurant-outline',
            color: '#F06B3A',
            bg: '#FDEAE1',
        });
    });

    /** List reads must come from the budget API, never the demo fixtures. */
    it('maps list results from the budget API', async () => {
        mockFetchBudgets.mockResolvedValue([persisted]);

        const result = await apiPlanningBudgetDataSource.list();

        expect(mockFetchBudgets).toHaveBeenCalledTimes(1);
        expect(result).toHaveLength(1);
        expect(result[0].name).toBe('Food');
        expect(result[0].limit).toBe(500.5);
    });
});

describe('apiBudgetDataSource', () => {
    beforeEach(() => {
        mockFetchBudgets.mockReset();
    });

    /**
     * The raw transaction-form budget source must read the authenticated
     * budget API, never a demo fixture, and must return exactly the mapped
     * API records.
     */
    it('reads persisted budgets from the budget API', async () => {
        mockFetchBudgets.mockResolvedValue([persisted]);

        await expect(apiBudgetDataSource.list()).resolves.toEqual([persisted]);
        expect(mockFetchBudgets).toHaveBeenCalledTimes(1);
    });

    /**
     * An API failure must propagate instead of silently falling back to demo
     * budgets.
     */
    it('propagates API failures without demo fallback', async () => {
        mockFetchBudgets.mockRejectedValue(
            Object.assign(new Error('Network Error'), { isAxiosError: true }),
        );

        await expect(apiBudgetDataSource.list()).rejects.toThrow('Network Error');
    });
});
