/**
 * Budgets list route for the Planning workspace.
 *
 * Reuses the existing budget API for real data and the in-memory demo store in
 * demo mode. Create-budget submits a backend-compatible payload and refreshes
 * the list so newly created budgets appear without restarting the app.
 */

import BudgetsScreen from '@/components/planning/BudgetsScreen';
import { normalizeApiError } from '@/api/errors';
import { isDemoMode, planningBudgetDataSource } from '@/contracts';
import type { CreatePlanningBudgetInput } from '@/contracts/types';
import { useLocale } from '@/contexts/LocaleContext';
import { useCategories } from '@/hooks/useCategories';
import { usePlanningBudgets } from '@/hooks/usePlanningBudgets';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef } from 'react';

/**
 * Render the Budgets list route.
 *
 * @returns {JSX.Element} The Budgets screen.
 */
const BudgetsRoute = () => {
    const { language, currency } = useLocale();
    const { budgets, loading, error, refresh } = usePlanningBudgets();
    const {
        categories,
        loading: categoriesLoading,
        error: categoriesError,
        reload: reloadCategories,
    } = useCategories();
    const notice = isDemoMode
        ? 'Preview — new budgets are saved in memory only.'
        : null;
    const firstFocus = useRef(true);

    useFocusEffect(
        useCallback(() => {
            if (firstFocus.current) {
                firstFocus.current = false;
                return;
            }
            void refresh();
        }, [refresh]),
    );

    /**
     * Persist a budget through the resolved data source and refresh the list.
     *
     * Errors are normalized to a display-ready message before being rethrown
     * so the screen can show meaningful feedback while preserving form input.
     *
     * @param {CreatePlanningBudgetInput} input The budget fields to persist.
     * @returns {Promise<void>}
     */
    const handleCreate = async (input: CreatePlanningBudgetInput): Promise<void> => {
        try {
            await planningBudgetDataSource.create(input);
            await refresh();
        } catch (cause) {
            throw new Error(normalizeApiError(cause).message);
        }
    };

    /**
     * Navigate back to the Planning dashboard, falling back to the tab.
     *
     * @returns {void}
     */
    const handleBack = (): void => {
        if (router.canGoBack()) {
            router.back();
        } else {
            router.replace('/(tabs)/budgets');
        }
    };

    return (
        <BudgetsScreen
            budgets={budgets}
            loading={loading}
            error={error}
            currency={currency}
            language={language}
            notice={notice}
            categories={categories}
            categoriesLoading={categoriesLoading}
            categoriesError={categoriesError}
            onBack={handleBack}
            onRetry={() => void refresh()}
            onRetryCategories={() => void reloadCategories()}
            onSelectBudget={(id) => router.push(`/planning/budgets/${id}`)}
            onCreate={handleCreate}
        />
    );
};

export default BudgetsRoute;
