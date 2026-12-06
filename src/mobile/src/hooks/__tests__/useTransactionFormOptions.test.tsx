/**
 * Hook tests for Add Transaction form options.
 *
 * These verify that budgets and categories load together and that the hook
 * refreshes the budget list when the screen regains focus, which is how a
 * budget created in another route becomes available without an app restart.
 */

import { act, create } from 'react-test-renderer';
import { Text } from 'react-native';
import { budgetDataSource, categoryDataSource } from '@/contracts';
import { useTransactionFormOptions } from '@/hooks/useTransactionFormOptions';
import { useFocusEffect } from 'expo-router';
import type { Budget } from '@/types/transaction';

jest.mock('@/contracts', () => ({
    budgetDataSource: { list: jest.fn() },
    categoryDataSource: { list: jest.fn() },
}));

jest.mock('expo-router', () => ({
    useFocusEffect: jest.fn(),
}));

const mockListBudgets = budgetDataSource.list as jest.Mock;
const mockListCategories = categoryDataSource.list as jest.Mock;
const mockUseFocusEffect = useFocusEffect as jest.Mock;

/**
 * Build a minimal budget record for hook assertions.
 *
 * @param id - The budget id.
 * @returns A budget record.
 */
const budget = (id: string): Budget => ({
    id,
    amount: '100',
    currency: 'USD',
    period: 'MONTHLY',
    startDate: null,
    endDate: null,
    alertThreshold: 80,
    isActive: true,
    userId: 1,
    categoryId: `cat-${id}`,
    category: { id: `cat-${id}`, name: `Category ${id}` },
});

/**
 * Render a host component that exposes the hook state as text.
 *
 * @returns The mounted test renderer.
 */
const renderHarness = (): ReturnType<typeof create> => {
    const Harness = () => {
        const { budgets } = useTransactionFormOptions();
        return <Text>{JSON.stringify(budgets.map((entry) => entry.id))}</Text>;
    };

    let tree: ReturnType<typeof create>;
    act(() => {
        tree = create(<Harness />);
    });
    return tree!;
};

/**
 * Flush pending microtasks so asynchronous state updates settle.
 *
 * @returns A promise that resolves after the microtask queue drains.
 */
const flush = async (): Promise<void> => {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
};

describe('useTransactionFormOptions', () => {
    beforeEach(() => {
        mockListCategories.mockReset();
        mockListBudgets.mockReset();
        mockUseFocusEffect.mockReset();
    });

    /**
     * The hook must load budgets and categories on mount through the resolved
     * data sources.
     */
    it('loads budgets and categories on mount', async () => {
        mockListCategories.mockResolvedValueOnce([]);
        mockListBudgets.mockResolvedValueOnce([budget('budget-1')]);

        const tree = renderHarness();
        await act(async () => {
            await flush();
        });

        expect(mockListBudgets).toHaveBeenCalledTimes(1);
        expect(tree.root.findByType(Text).props.children).toBe('["budget-1"]');
    });

    /**
     * Regaining focus after the initial mount must reload the budget list so
     * budgets created in another route appear without restarting the app.
     */
    it('refreshes the budget list when the screen regains focus', async () => {
        mockListCategories.mockResolvedValue([]);
        mockListBudgets.mockResolvedValueOnce([budget('budget-1')]);

        const tree = renderHarness();
        await act(async () => {
            await flush();
        });

        const focusEffect = mockUseFocusEffect.mock.calls[0][0];
        await act(async () => {
            focusEffect();
            await flush();
        });

        mockListBudgets.mockResolvedValueOnce([budget('budget-1'), budget('budget-2')]);
        await act(async () => {
            focusEffect();
            await flush();
        });

        expect(tree.root.findByType(Text).props.children).toBe(
            '["budget-1","budget-2"]',
        );
    });
});
