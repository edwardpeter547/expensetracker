/**
 * Tests for boundary error-message localisation.
 *
 * The helper maps a stable error code to the negotiated locale catalogue and
 * falls back to the supplied message whenever the key is absent or the
 * translation input is unusable.
 */

import { describe, expect, test } from '@jest/globals';
import { localizeErrorMessage } from '../localize-error.js';

describe('localizeErrorMessage', () => {
    /**
     * A registered code must resolve to its English catalogue entry.
     */
    test('localizes a known code in English', () => {
        expect(localizeErrorMessage('TRANSACTION_NOT_FOUND', 'en', null, 'Transaction not found'))
            .toBe('Transaction not found');
    });

    /**
     * The same code must resolve to the French catalogue entry when the
     * negotiated locale is French.
     */
    test('localizes a known code in French', () => {
        expect(localizeErrorMessage('TRANSACTION_NOT_FOUND', 'fr', null, 'Transaction not found'))
            .toBe('Transaction introuvable');
    });

    /**
     * The four explicit-assignment error codes must resolve to their authored
     * English catalogue entries rather than the raw fallback message.
     */
    test('localizes budget assignment codes in English', () => {
        expect(localizeErrorMessage('BUDGET_INACTIVE', 'en', null, 'fallback'))
            .toBe('This budget is no longer active');
        expect(localizeErrorMessage('BUDGET_CATEGORY_MISMATCH', 'en', null, 'fallback'))
            .toBe('This budget does not belong to the selected category');
        expect(localizeErrorMessage('BUDGET_TYPE_MISMATCH', 'en', null, 'fallback'))
            .toBe('Only expense transactions can be assigned to a budget');
        expect(localizeErrorMessage('BUDGET_CURRENCY_MISMATCH', 'en', null, 'fallback'))
            .toBe('This budget uses a different currency than the transaction');
    });

    /**
     * The same codes must resolve to the authored French catalogue entries.
     */
    test('localizes budget assignment codes in French', () => {
        expect(localizeErrorMessage('BUDGET_INACTIVE', 'fr', null, 'fallback'))
            .toBe("Ce budget n'est plus actif");
        expect(localizeErrorMessage('BUDGET_CATEGORY_MISMATCH', 'fr', null, 'fallback'))
            .toBe("Ce budget n'appartient pas à la catégorie sélectionnée");
        expect(localizeErrorMessage('BUDGET_TYPE_MISMATCH', 'fr', null, 'fallback'))
            .toBe('Seules les dépenses peuvent être affectées à un budget');
        expect(localizeErrorMessage('BUDGET_CURRENCY_MISMATCH', 'fr', null, 'fallback'))
            .toBe('Ce budget utilise une devise différente de la transaction');
    });

    /**
     * Interpolation parameters must be applied to the translated template.
     */
    test('interpolates safe parameters', () => {
        expect(localizeErrorMessage('CATEGORY_IN_USE', 'en', {budgetCount: 2, transactionCount: 5}, 'fallback'))
            .toBe('Category is in use by 2 budgets and 5 transactions');
    });

    /**
     * A code without a catalogue entry must return the supplied fallback.
     */
    test('falls back for an unregistered code', () => {
        expect(localizeErrorMessage('NOT_A_REAL_CODE', 'en', null, 'fallback message'))
            .toBe('fallback message');
    });

    /**
     * Non-string phrases must return the fallback without throwing.
     */
    test('falls back for a missing phrase', () => {
        expect(localizeErrorMessage(null, 'en', null, 'fallback message')).toBe('fallback message');
    });
});
