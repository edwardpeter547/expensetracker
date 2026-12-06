/**
 * Route-level regression tests for Budget Detail navigation.
 *
 * These verify that tapping a recent transaction row passes the correct
 * transaction id to the existing transaction detail route while preserving
 * the budget detail back stack.
 */

import { act, create } from 'react-test-renderer';
import BudgetDetailRoute from '../../../app/planning/budgets/[id]';
import { planningBudgetDataSource, transactionDataSource } from '@/contracts';
import { recentBudgetTransactions, weeklyBudgetSpending } from '@/utils/planning';
import { router } from 'expo-router';

jest.mock('@/contracts', () => ({
    isDemoMode: false,
    planningBudgetDataSource: { get: jest.fn() },
    transactionDataSource: { list: jest.fn() },
}));

jest.mock('@/contexts/LocaleContext', () => ({
    useLocale: () => ({ language: 'en', currency: 'GBP' }),
}));

jest.mock('@/utils/planning', () => ({
    weeklyBudgetSpending: jest.fn(() => [10, 20, 30, 40]),
    recentBudgetTransactions: jest.fn(() => [
        {
            id: 'tx-1',
            title: 'Lunch',
            dateLabel: '4 Dec',
            amount: 12.5,
            icon: 'restaurant-outline',
            color: '#F06B3A',
            bg: '#FDEAE1',
        },
    ]),
}));

jest.mock('expo-router', () => ({
    router: {
        push: jest.fn(),
        replace: jest.fn(),
        back: jest.fn(),
        canGoBack: () => false,
    },
    useLocalSearchParams: () => ({ id: 'budget-1' }),
}));

jest.mock('@expo/vector-icons', () => {
    const Ionicons = () => null;
    Ionicons.displayName = 'Ionicons';
    return { Ionicons };
});

jest.mock('expo-status-bar', () => ({
    StatusBar: () => null,
}));

jest.mock('react-native-safe-area-context', () => ({
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

const mockListTransactions = transactionDataSource.list as jest.Mock;
const mockPlanningBudgetGet = planningBudgetDataSource.get as jest.Mock;
const mockWeeklyBudgetSpending = weeklyBudgetSpending as jest.Mock;
const mockRecentBudgetTransactions = recentBudgetTransactions as jest.Mock;
const mockPush = router.push as jest.Mock;
const mockReplace = router.replace as jest.Mock;
const mockBack = router.back as jest.Mock;

describe('Budget Detail route', () => {
    beforeEach(() => {
        mockPush.mockReset();
        mockReplace.mockReset();
        mockBack.mockReset();
        mockListTransactions.mockReset();
        mockPlanningBudgetGet.mockReset();
        mockWeeklyBudgetSpending.mockClear();
        mockRecentBudgetTransactions.mockClear();
    });

    /**
     * Recent transaction rows must navigate to the existing transaction
     * detail route with the matching transaction id.
     */
    it('opens the transaction detail route for a recent transaction', async () => {
        mockPlanningBudgetGet.mockResolvedValue({
            id: 'budget-1',
            categoryId: 'sys.food',
            name: 'Food',
            spent: 50,
            limit: 200,
            icon: 'restaurant-outline',
            color: '#F06B3A',
            bg: '#FDEAE1',
        });
        mockListTransactions.mockResolvedValue([]);

        let tree!: ReturnType<typeof create>;
        await act(async () => {
            tree = create(<BudgetDetailRoute />);
            await Promise.resolve();
            await Promise.resolve();
        });

        const row = tree.root.findByProps({ accessibilityLabel: 'Lunch' });
        expect(row).toBeDefined();

        await act(async () => {
            row.props.onPress();
        });

        expect(mockPush).toHaveBeenCalledWith('/transaction/tx-1');
        expect(mockWeeklyBudgetSpending).toHaveBeenCalledWith([], 'budget-1');
        expect(mockRecentBudgetTransactions).toHaveBeenCalledWith([], 'budget-1', 'en');
    });
});
