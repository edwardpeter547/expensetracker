/**
 * Demo-backed data-source implementations.
 *
 * These adapters read and mutate the in-memory stores in `src/constants/*Demo.ts`.
 * This directory is the offline/demo layer; it is kept isolated so it can be
 * excluded from production builds without touching the online implementations.
 */

import { DEMO_DASHBOARD, DEMO_MEMBERSHIP } from '@/offline/dashboardDemo';
import {
    addDemoGoalContribution,
    addDemoPlannedExpense,
    addDemoPlanningBudget,
    addDemoPlanningGoal,
    getDemoPlannedExpenses,
    getDemoPlanningBudget,
    getDemoPlanningBudgets,
    getDemoPlanningGoals,
    PLANNING_DASHBOARD_SUMMARIES,
    PLANNING_DEMO_ALLOCATIONS,
    PLANNING_DEMO_CASH_FLOW_SERIES,
    PLANNING_DEMO_CASH_MOVEMENTS,
    PLANNING_DEMO_INCOME,
    PLANNING_DEMO_INSIGHT_CATEGORIES,
    PLANNING_TOOLS,
    withDemoBudgetSpending,
} from '@/offline/planningDemo';
import {
    DEMO_RECURRING_DRAFT,
    DEMO_RECURRING_SCHEDULES,
} from '@/offline/recurringDemo';
import {
    addDemoInvitation,
    addDemoPlannedRequest,
    addDemoTeamExpense,
    addDemoTeamMessage,
    archiveDemoTeam,
    completeDemoPlannedRequest,
    createDemoTeam,
    decideDemoPlannedRequest,
    editDemoTeam,
    getDemoInvitations,
    getDemoMembers,
    getDemoPlannedRequest,
    getDemoPlannedRequests,
    getDemoTeam,
    getDemoTeamActivity,
    getDemoTeamExpenses,
    getDemoTeamMessages,
    getDemoTeams,
    restoreDemoTeam,
} from '@/offline/teamsDemo';
import {
    addDemoCategory,
    addDemoTransaction,
    deleteDemoCategory,
    deleteDemoTransaction,
    getDemoCategories,
    getDemoTransaction,
    getDemoTransactions,
    updateDemoCategory,
    updateDemoTransaction,
} from '@/offline/transactionsDemo';
import type { PlanningBudget } from '@/types/planning';
import type { Budget, Category } from '@/types/transaction';
import type {
    BudgetDataSource,
    CategoryDataSource,
    DashboardDataSource,
    MembershipDataSource,
    PlanningBudgetDataSource,
    PlanningDataSource,
    RecurringDataSource,
    TeamDataSource,
    TransactionDataSource,
} from '@/contracts/types';

/** Dashboard adapter returning the supplied V1.5 demonstration view model. */
export const demoDashboardDataSource: DashboardDataSource = {
    load: async () => DEMO_DASHBOARD,
};

/** Transaction adapter backed by the in-memory demo transaction store. */
export const demoTransactionDataSource: TransactionDataSource = {
    list: async () => getDemoTransactions(),
    create: async (input) => {
        const category: Category = {
            id: input.categoryId ?? '',
            name: input.category,
            icon: null,
            isSystem: input.categoryId ? input.categoryId.startsWith('sys.') : false,
            userId: null,
        };
        return addDemoTransaction({
            amount: input.amount,
            title: input.title,
            type: input.type,
            category,
            date: input.date ?? new Date().toISOString(),
            currency: 'USD',
            description: input.description,
            budgetId: input.budgetId ?? null,
            merchant: input.merchant ?? null,
            items: input.items ?? null,
        });
    },
    get: async (id) => getDemoTransaction(id) ?? null,
    update: async (id, patch) => updateDemoTransaction(id, patch),
    remove: async (id) => deleteDemoTransaction(id),
};

/** Category adapter backed by the in-memory demo category store. */
export const demoCategoryDataSource: CategoryDataSource = {
    list: async () => getDemoCategories(),
    create: async (name) => addDemoCategory({ name }),
    rename: async (id, name) => {
        const updated = updateDemoCategory(id, { name });
        if (!updated) throw new Error('Category not found.');
        return updated;
    },
    remove: async (id) => {
        deleteDemoCategory(id);
    },
};

/**
 * Map a mutable demo Planning budget into the raw budget shape consumed by
 * the transaction and recurring-transaction forms.
 *
 * The transaction budget dropdown and the Planning budget list intentionally
 * read the same store, so a budget created in Planning is immediately
 * available for transaction selection without an app restart.
 *
 * @param {PlanningBudget} budget The Planning budget to map.
 * @returns {Budget} The raw budget view.
 */
const mapDemoPlanningBudgetToBudget = (budget: PlanningBudget): Budget => {
    const category = getDemoCategories().find((item) => item.id === budget.categoryId) ?? null;
    const spent = Math.max(0, budget.spent);
    const limit = Math.max(0, budget.limit);

    return {
        id: budget.id,
        amount: String(limit),
        currency: 'USD',
        period: 'MONTHLY',
        startDate: new Date().toISOString(),
        endDate: null,
        alertThreshold: 80,
        isActive: true,
        userId: 1,
        categoryId: budget.categoryId,
        category,
        spent: String(spent),
        remaining: String(limit - spent),
        percentage: limit > 0 ? Math.round((spent / limit) * 100) : 0,
        isOverBudget: spent > limit,
    };
};

/**
 * Raw budget adapter backed by the same mutable store as Planning budgets.
 *
 * Deriving this list from `getDemoPlanningBudgets` prevents the transaction
 * dropdown from silently diverging from the Planning list when a budget is
 * created in demo mode.
 */
export const demoBudgetDataSource: BudgetDataSource = {
    list: async () =>
        withDemoBudgetSpending(getDemoPlanningBudgets()).map(mapDemoPlanningBudgetToBudget),
};

/** Planning budget adapter returning the demo Planning budget fixtures. */
export const demoPlanningBudgetDataSource: PlanningBudgetDataSource = {
    list: async () => withDemoBudgetSpending(getDemoPlanningBudgets()),
    get: async (id) => {
        const budget = getDemoPlanningBudget(id);
        return budget ? withDemoBudgetSpending([budget])[0] : null;
    },
    create: async (input) => {
        const category = getDemoCategories().find((item) => item.id === input.categoryId);
        if (!category) throw new Error('Category not found.');
        return addDemoPlanningBudget(category.name, Number(input.amount), category.id);
    },
};

/** Membership adapter returning the illustrative demo membership. */
export const demoMembershipDataSource: MembershipDataSource = {
    get: async () => DEMO_MEMBERSHIP,
};

/** Team adapter backed by the in-memory demo team stores. */
export const demoTeamDataSource: TeamDataSource = {
    list: async () => getDemoTeams(),
    get: async (id) => getDemoTeam(id) ?? null,
    members: async (teamId) => getDemoMembers(teamId),
    invitations: async (teamId) => getDemoInvitations(teamId),
    create: async (input) => createDemoTeam(input),
    addInvitation: async (input) => addDemoInvitation(input),
    edit: async (id, input) => editDemoTeam(id, input),
    archive: async (id) => archiveDemoTeam(id),
    restore: async (id) => restoreDemoTeam(id),
    addPlannedRequest: async (input) => addDemoPlannedRequest(input),
    plannedRequests: async (teamId) => getDemoPlannedRequests(teamId),
    plannedRequest: async (id) => getDemoPlannedRequest(id) ?? null,
    decideRequest: async (id, action) => decideDemoPlannedRequest(id, action),
    completeRequest: async (id, actualAmount) =>
        completeDemoPlannedRequest(id, actualAmount),
    expenses: async (teamId) => getDemoTeamExpenses(teamId),
    addExpense: async (input) => addDemoTeamExpense(input),
    messages: async (teamId) => getDemoTeamMessages(teamId),
    addMessage: async (teamId, message) => addDemoTeamMessage(teamId, message),
    activity: async (teamId) => getDemoTeamActivity(teamId),
};

/** Recurring adapter backed by the demo recurring fixtures. */
export const demoRecurringDataSource: RecurringDataSource = {
    list: async () => DEMO_RECURRING_SCHEDULES,
    get: async (id) => DEMO_RECURRING_SCHEDULES.find((schedule) => schedule.id === id) ?? null,
    defaultDraft: () => DEMO_RECURRING_DRAFT,
};

/** Planning adapter backed by the demo Planning fixtures and stores. */
export const demoPlanningDataSource: PlanningDataSource = {
    tools: async () => [...PLANNING_TOOLS],
    summaries: async () => PLANNING_DASHBOARD_SUMMARIES,
    goals: async () => getDemoPlanningGoals(),
    addGoal: async (name, target) => addDemoPlanningGoal(name, target),
    contribute: async (goalId, amount) => addDemoGoalContribution(goalId, amount),
    insightCategories: async () => PLANNING_DEMO_INSIGHT_CATEGORIES,
    monthlyPlan: async () => ({
        allocations: PLANNING_DEMO_ALLOCATIONS,
        income: PLANNING_DEMO_INCOME,
    }),
    cashFlow: async () => ({
        movements: PLANNING_DEMO_CASH_MOVEMENTS,
        series: PLANNING_DEMO_CASH_FLOW_SERIES,
    }),
    plannedExpenses: async () => getDemoPlannedExpenses(),
    addPlannedExpense: async (name, amount) => addDemoPlannedExpense(name, amount),
};
