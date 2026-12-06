/**
 * Regression tests for the dashboard data hook.
 *
 * These tests pin the request lifecycle that previously produced an
 * unbounded `/user/profile` and `/transactions` loop: unstable refresh
 * callbacks caused `useFocusEffect` to re-run the dashboard load on every
 * render while the screen was focused.
 */

import { act, create } from 'react-test-renderer';
import { Pressable, Text } from 'react-native';
import { useCallback, useRef, useState } from 'react';
import { dashboardDataSource } from '@/contracts';
import { useDashboard, type UseDashboardResult } from '@/hooks/useDashboard';
import { useFocusEffect } from 'expo-router';
import type { DashboardData, DashboardPeriodSelection } from '@/types/dashboard';

jest.mock('@/contracts', () => ({
    dashboardDataSource: { load: jest.fn() },
}));

/**
 * Mock `useFocusEffect` with the same identity-sensitive behaviour as React
 * Navigation: while the screen is focused, a changed callback re-runs the
 * effect immediately.
 */
jest.mock('expo-router', () => {
    const React = jest.requireActual('react');
    return {
        useFocusEffect: (effect: () => void | (() => void)) => {
            React.useEffect(() => {
                effect();
            }, [effect]);
        },
    };
});

const mockLoad = dashboardDataSource.load as jest.Mock;

const SELECTION: DashboardPeriodSelection = { kind: 'preset', period: 'This Month' };
const DASHBOARD: DashboardData = {
    firstName: 'Ada',
    currency: 'GBP',
    totalSpending: '0',
    spendingChangePercent: 0,
    income: '0',
    expenses: '0',
    remaining: '0',
    monthlySpending: '0',
    spendingGoal: '0',
    trend: [],
    categories: [],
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

describe('useDashboard', () => {
    beforeEach(() => {
        mockLoad.mockReset();
    });

    /**
     * Initial mounting must trigger exactly one dashboard load. A normal
     * re-render must not trigger another request, and the refresh callbacks
     * must keep stable identities across that re-render.
     */
    it('loads once on mount and keeps refresh callbacks stable across re-renders', async () => {
        let current!: UseDashboardResult;
        const Harness = () => {
            const [, setTick] = useState(0);
            current = useDashboard(SELECTION, 'GBP', 'en-GB');
            return (
                <Pressable accessibilityLabel="force" onPress={() => setTick((tick) => tick + 1)}>
                    <Text>dashboard</Text>
                </Pressable>
            );
        };

        mockLoad.mockResolvedValueOnce(DASHBOARD);
        let tree!: ReturnType<typeof create>;
        await act(async () => {
            tree = create(<Harness />);
            await flush();
        });

        expect(mockLoad).toHaveBeenCalledTimes(1);
        const initialRefresh = current.refresh;
        const initialRefreshSilently = current.refreshSilently;

        await act(async () => {
            tree.root.findByProps({ accessibilityLabel: 'force' }).props.onPress();
            await flush();
        });

        expect(mockLoad).toHaveBeenCalledTimes(1);
        expect(current.refresh).toBe(initialRefresh);
        expect(current.refreshSilently).toBe(initialRefreshSilently);
    });

    /**
     * Successful state updates must not schedule another request, while
     * explicit manual refresh actions must each trigger exactly one load.
     */
    it('performs exactly one request per explicit refresh action', async () => {
        let current!: UseDashboardResult;
        const Harness = () => {
            current = useDashboard(SELECTION, 'GBP', 'en-GB');
            return <Text>dashboard</Text>;
        };

        mockLoad.mockResolvedValue(DASHBOARD);
        await act(async () => {
            create(<Harness />);
            await flush();
        });

        await act(async () => {
            await current.refresh();
            await flush();
        });
        expect(mockLoad).toHaveBeenCalledTimes(2);

        await act(async () => {
            await current.refreshSilently();
            await flush();
        });
        expect(mockLoad).toHaveBeenCalledTimes(3);
    });

    /**
     * An error response must be surfaced and must not cause an unbounded
     * retry loop when ordinary re-renders occur.
     */
    it('does not retry repeatedly after a failed load', async () => {
        let current!: UseDashboardResult;
        const Harness = () => {
            const [, setTick] = useState(0);
            current = useDashboard(SELECTION, 'GBP', 'en-GB');
            return (
                <Pressable accessibilityLabel="force" onPress={() => setTick((tick) => tick + 1)}>
                    <Text>dashboard</Text>
                </Pressable>
            );
        };

        mockLoad.mockRejectedValueOnce(new Error('Request failed with status code 429'));
        let tree!: ReturnType<typeof create>;
        await act(async () => {
            tree = create(<Harness />);
            await flush();
        });

        expect(mockLoad).toHaveBeenCalledTimes(1);
        expect(current.error).toContain('429');

        await act(async () => {
            tree.root.findByProps({ accessibilityLabel: 'force' }).props.onPress();
            await flush();
        });

        expect(mockLoad).toHaveBeenCalledTimes(1);
    });

    /**
     * The dashboard screen's focus effect must not re-run the load merely
     * because the screen re-rendered while focused.
     */
    it('does not reload from a stable focus effect on ordinary re-renders', async () => {
        const Harness = () => {
            const [, setTick] = useState(0);
            const firstFocus = useRef(true);
            const result = useDashboard(SELECTION, 'GBP', 'en-GB');
            const { refreshSilently } = result;
            useFocusEffect(
                useCallback(() => {
                    if (firstFocus.current) {
                        firstFocus.current = false;
                        return;
                    }
                    void refreshSilently();
                }, [refreshSilently]),
            );
            return (
                <Pressable accessibilityLabel="force" onPress={() => setTick((tick) => tick + 1)}>
                    <Text>dashboard</Text>
                </Pressable>
            );
        };

        mockLoad.mockResolvedValue(DASHBOARD);
        let tree!: ReturnType<typeof create>;
        await act(async () => {
            tree = create(<Harness />);
            await flush();
        });

        expect(mockLoad).toHaveBeenCalledTimes(1);

        await act(async () => {
            tree.root.findByProps({ accessibilityLabel: 'force' }).props.onPress();
            await flush();
        });

        expect(mockLoad).toHaveBeenCalledTimes(1);
    });
});
