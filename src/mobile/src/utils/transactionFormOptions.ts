/**
 * Pure mapping helpers for the Add Transaction form selectors.
 *
 * These functions turn backend/demo category and budget records into the
 * `SelectOption` shape consumed by the approved form and its selector sheet.
 */

import { categoryIconName } from '@/components/transactions/categoryPresentation';
import type {
    SelectOption,
    TransactionKind,
} from '@/components/transactions/TransactionsScreens';
import { systemCategoryLabel } from '@/localization/systemCategories';
import type { Budget, Category } from '@/types/transaction';

/**
 * Resolve a localized category label.
 *
 * @param {Category} category The category record.
 * @param {string} language The display language.
 * @returns {string} The localized label.
 */
export const categoryLabel = (category: Category, language: string): string => {
    const label = systemCategoryLabel(category.id, language);
    return label === category.id ? category.name : label;
};

/**
 * Map categories to selector options for the approved form.
 *
 * @param {Category[]} categories The available categories.
 * @param {string} language The display language.
 * @param {TransactionKind} kind The selected transaction direction.
 * @returns {SelectOption[]} The selector options.
 */
export const toCategoryOptions = (
    categories: Category[],
    language: string,
    kind: TransactionKind,
): SelectOption[] =>
    categories.map((category) => ({
        id: category.id,
        label: categoryLabel(category, language),
        iconName: categoryIconName(category, kind),
    }));

/**
 * Map budgets to selector options for the approved form.
 *
 * @param {Budget[]} budgets The available budgets.
 * @param {string} language The display language.
 * @returns {SelectOption[]} The selector options.
 */
export const toBudgetOptions = (budgets: Budget[], language: string): SelectOption[] =>
    budgets.map((budget) => {
        const category = budget.category ?? null;
        return {
            id: budget.id,
            label: category ? categoryLabel(category, language) : 'Budget',
            iconName: categoryIconName(category, 'expense'),
        };
    });

/**
 * Keep only budgets that belong to a selected transaction category.
 *
 * Budget allocation is explicit and category-scoped, so the transaction form
 * must filter by the budget's `categoryId` relation rather than by display
 * name or translated label.
 *
 * @param {Budget[]} budgets The available budgets.
 * @param {string} categoryId The selected category id.
 * @returns {Budget[]} Budgets compatible with the category.
 */
export const filterBudgetsForCategory = (
    budgets: Budget[],
    categoryId: string,
): Budget[] => budgets.filter((budget) => budget.categoryId === categoryId);
