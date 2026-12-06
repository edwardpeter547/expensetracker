/**
 * Unit tests for explicit transaction budget-assignment validation.
 *
 * These tests pin the service-level rules shared by create and update:
 * ownership, active eligibility, category compatibility, expense-only
 * assignment, and same-currency matching.
 */

import { describe, expect, jest, test } from '@jest/globals';
import { fileURLToPath } from 'url';
import path from 'path';

const findFirst = jest.fn();

const mockPrisma = {
    budget: {
        findFirst,
    },
};

const prismaModulePath = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    '../../configurations/prisma.connect.js'
);

jest.unstable_mockModule(prismaModulePath, () => ({ default: mockPrisma }));

const { assertBudgetAssignment } = await import('../budget.service.js');

const makeBudget = (overrides = {}) => ({
    id: 'b1',
    userId: 7,
    amount: '100',
    currency: 'USD',
    period: 'MONTHLY',
    isActive: true,
    categoryId: 'c1',
    ...overrides,
});

describe('assertBudgetAssignment', () => {
    beforeEach(() => findFirst.mockReset());

    /**
     * A valid expense assignment resolves to the owned budget record.
     */
    test('accepts a valid new assignment', async () => {
        findFirst.mockResolvedValue(makeBudget());

        const result = await assertBudgetAssignment(7, 'b1', {
            categoryId: 'c1',
            transType: 'EXPENSE',
            currency: 'USD',
        });

        expect(result.id).toBe('b1');
    });

    /**
     * A missing id means no assignment and must not query the database.
     */
    test('returns null without querying for a missing budget id', async () => {
        const result = await assertBudgetAssignment(7, null, {
            categoryId: 'c1',
            transType: 'EXPENSE',
            currency: 'USD',
        });

        expect(result).toBeNull();
        expect(findFirst).not.toHaveBeenCalled();
    });

    /**
     * A non-owned or nonexistent budget maps to the existing not-found code.
     */
    test('rejects a nonexistent budget as not found', async () => {
        findFirst.mockResolvedValue(null);

        await expect(assertBudgetAssignment(7, 'missing', {
            categoryId: 'c1',
            transType: 'EXPENSE',
            currency: 'USD',
        })).rejects.toMatchObject({code: 'BUDGET_NOT_FOUND'});
    });

    /**
     * New assignments require an active budget; retained associations do not.
     */
    test('rejects a new assignment to an inactive budget but allows a retained one', async () => {
        findFirst.mockResolvedValue(makeBudget({isActive: false}));

        await expect(assertBudgetAssignment(7, 'b1', {
            categoryId: 'c1',
            transType: 'EXPENSE',
            currency: 'USD',
        }, {newAssignment: true})).rejects.toMatchObject({code: 'BUDGET_INACTIVE'});

        await expect(assertBudgetAssignment(7, 'b1', {
            categoryId: 'c1',
            transType: 'EXPENSE',
            currency: 'USD',
        }, {newAssignment: false})).resolves.toMatchObject({id: 'b1'});
    });

    /**
     * Category, type, and currency incompatibilities each use a distinct code.
     */
    test('rejects category, type, and currency mismatches with stable codes', async () => {
        findFirst.mockResolvedValue(makeBudget({categoryId: 'c1', currency: 'USD'}));

        await expect(assertBudgetAssignment(7, 'b1', {
            categoryId: 'c2',
            transType: 'EXPENSE',
            currency: 'USD',
        })).rejects.toMatchObject({code: 'BUDGET_CATEGORY_MISMATCH'});

        await expect(assertBudgetAssignment(7, 'b1', {
            categoryId: 'c1',
            transType: 'INCOME',
            currency: 'USD',
        })).rejects.toMatchObject({code: 'BUDGET_TYPE_MISMATCH'});

        await expect(assertBudgetAssignment(7, 'b1', {
            categoryId: 'c1',
            transType: 'EXPENSE',
            currency: 'GBP',
        })).rejects.toMatchObject({code: 'BUDGET_CURRENCY_MISMATCH'});
    });
});
