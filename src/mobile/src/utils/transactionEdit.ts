/**
 * Pure helpers for building the backend update payload when editing a
 * transaction.
 *
 * The edit form never exposes a currency field, so currency is intentionally
 * absent from the generated patch: the backend keeps the persisted value.
 * `budgetId` is emitted only when the user actually changes the association,
 * which preserves the backend's retained-association handling for historical
 * rows (for example, transactions linked to archived budgets or legacy rows
 * with a null currency).
 */

import type {
    MerchantDetails,
    PurchasedItem,
    TransactionRecord,
    TransactionType,
} from '@/types/transaction';

/** Values collected by the Add Transaction form in edit mode. */
export interface EditTransactionDraft {
    kind: 'income' | 'expense';
    title: string;
    amount: string;
    categoryId: string;
    date: string;
    description: string;
    budgetId: string | null;
    merchant?: MerchantDetails;
    items?: PurchasedItem[];
}

/**
 * Build a backend-compatible update patch for an edited transaction.
 *
 * Unchanged associations are omitted rather than re-submitted. Clearing a
 * budget emits `null`, and assigning/reassigning emits the new id. Currency
 * is never included because it is not editable in the current interface, so
 * the persisted (possibly null) currency is preserved by the backend.
 *
 * @param {TransactionRecord} original The persisted transaction being edited.
 * @param {EditTransactionDraft} draft The edited form values.
 * @param {{id: string, name: string}} category The resolved edited category.
 * @param {string} dateISO The edited transaction date as an ISO instant.
 * @param {MerchantDetails} [merchant] The resolved merchant fields.
 * @param {PurchasedItem[]} [items] The resolved purchased items.
 * @returns {Record<string, unknown>} The update payload.
 */
export const buildEditTransactionPatch = (
    original: TransactionRecord,
    draft: EditTransactionDraft,
    category: { id: string; name: string },
    dateISO: string,
    merchant?: MerchantDetails,
    items?: PurchasedItem[],
): Record<string, unknown> => {
    const type: TransactionType = draft.kind === 'income' ? 'INCOME' : 'EXPENSE';
    const originalBudgetId = original.budgetId ?? null;
    const nextBudgetId = draft.budgetId ?? null;

    const patch: Record<string, unknown> = {
        amount: draft.amount,
        title: draft.title,
        transType: type,
        category: category.name,
        categoryId: category.id,
        description: draft.description.trim() || null,
        transactionDate: dateISO,
    };

    if (merchant !== undefined) patch.merchant = merchant;
    if (items !== undefined) patch.items = items;

    if (nextBudgetId !== originalBudgetId) {
        patch.budgetId = nextBudgetId;
    }

    return patch;
};
