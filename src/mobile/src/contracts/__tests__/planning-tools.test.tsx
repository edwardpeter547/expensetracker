/**
 * Regression tests for the Planning tools grid.
 *
 * The tools are static navigation entries, not financial data, so the
 * API-backed Planning data source must expose the same grid as demo mode
 * instead of returning an empty list.
 */

import { apiPlanningDataSource } from '@/contracts/apiDataSources';
import { PLANNING_TOOLS } from '@/components/planning/planningTheme';

jest.mock('@/api/dashboard', () => ({
    loadDashboardData: jest.fn(),
}));

jest.mock('@/api/transactions', () => ({
    createBudget: jest.fn(),
    createCategory: jest.fn(),
    createTransaction: jest.fn(),
    deleteCategory: jest.fn(),
    deleteTransaction: jest.fn(),
    fetchBudgets: jest.fn(),
    fetchCategories: jest.fn(),
    fetchTransactions: jest.fn(),
    updateCategory: jest.fn(),
    updateTransaction: jest.fn(),
}));

describe('apiPlanningDataSource.tools', () => {
    /**
     * The API data source must return the shared six-tool grid so the Planning
     * dashboard keeps its navigation cards when demo mode is disabled.
     */
    it('returns the shared planning tool grid in API mode', async () => {
        await expect(apiPlanningDataSource.tools()).resolves.toEqual([...PLANNING_TOOLS]);
    });
});
