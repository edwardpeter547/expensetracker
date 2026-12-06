/**
 * Validation tests for budget creation and update schemas.
 *
 * These pin the shared positive-money rule at the budget boundary so a
 * canonical-zero budget amount cannot be persisted even when supplied as a
 * decimal string.
 */

import { describe, expect, test } from '@jest/globals';
import { createBudgetSchema, updateBudgetSchema } from '../budget.validation.js';

describe('budget validation', () => {
    const validBudget = {
        amount: '500.50',
        categoryId: 'sys.food',
        currency: 'GBP',
        period: 'MONTHLY',
    };

    test('accepts a valid budget and defaults period and alert threshold', () => {
        const { error, value } = createBudgetSchema.validate({
            amount: '500.50',
            categoryId: 'sys.food',
            currency: 'GBP',
        });

        expect(error).toBeUndefined();
        expect(value.period).toBe('MONTHLY');
        expect(value.alertThreshold).toBe(80);
    });

    test('rejects a canonical-zero budget amount', () => {
        for (const amount of ['0', '0.0', '0.0000']) {
            const { error } = createBudgetSchema.validate({
                ...validBudget,
                amount,
            });

            expect(error).toBeDefined();
            expect(error.message).toContain('amount');
        }
    });

    test('rejects a negative budget amount', () => {
        const { error } = createBudgetSchema.validate({
            ...validBudget,
            amount: '-5',
        });

        expect(error).toBeDefined();
        expect(error.message).toContain('amount');
    });

    test('rejects a zero amount during update', () => {
        const { error } = updateBudgetSchema.validate({ amount: '0' });

        expect(error).toBeDefined();
        expect(error.message).toContain('amount');
    });
});
