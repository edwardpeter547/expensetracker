/**
 * Regression tests for budget spending aggregation.
 *
 * Spending is matched by the explicit `Transaction.budgetId`, expense
 * direction, and the budget's own currency, so a category match alone never
 * consumes a budget and different currencies are never summed. These tests
 * pin the filters and timezone-aware period boundaries, and assert zero
 * spending when a budget's currency is unavailable.
 */

import { beforeEach, describe, expect, jest, test } from '@jest/globals';
import { fileURLToPath } from 'url';
import path from 'path';

const USER_ID = 1;

const aggregateSpending = jest.fn();

const mockPrisma = {
    transaction: {
        aggregate: aggregateSpending,
    },
};

const prismaModulePath = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    '../../configurations/prisma.connect.js'
);

jest.unstable_mockModule(prismaModulePath, () => ({ default: mockPrisma }));

const budgetService = await import('../budget.service.js');

const makeBudget = (overrides = {}) => ({
    id: 'b1',
    userId: USER_ID,
    amount: 100,
    currency: 'USD',
    period: 'MONTHLY',
    startDate: null,
    endDate: null,
    categoryId: 'c1',
    category: { id: 'c1', name: 'Food' },
    ...overrides,
});

describe('budget spending aggregation', () => {
    beforeEach(() => jest.clearAllMocks());

    /**
     * Aggregation must filter expenses by explicit budget id and the budget's
     * own currency.
     */
    test('aggregates spending by budgetId and currency', async () => {
        aggregateSpending.mockResolvedValue({ _sum: { amount: '40' } });
        const currentDate = new Date('2026-05-10T12:00:00.000Z');

        const result = await budgetService.getBudgetWithSpending([makeBudget()], currentDate, USER_ID);

        expect(aggregateSpending).toHaveBeenCalledTimes(1);
        const where = aggregateSpending.mock.calls[0][0].where;
        expect(where).toMatchObject({
            userId: USER_ID,
            budgetId: 'b1',
            currency: 'USD',
            transType: 'EXPENSE',
        });
        expect(result[0].spent).toBe('40');
        expect(result[0].remaining).toBe('60');
        expect(result[0].isOverBudget).toBe(false);
    });

    /**
     * Spending is matched by explicit budget id, direction, and currency only.
     * A transaction whose category matches without a budget id must not be
     * counted.
     */
    test('filters by budgetId and never by categoryId', async () => {
        aggregateSpending.mockResolvedValue({ _sum: { amount: '40' } });
        const currentDate = new Date('2026-05-10T12:00:00.000Z');

        const result = await budgetService.getBudgetWithSpending(
            [makeBudget()],
            currentDate,
            USER_ID,
            'UTC',
        );

        const where = aggregateSpending.mock.calls[0][0].where;
        expect(aggregateSpending).toHaveBeenCalledTimes(1);
        expect(where).not.toHaveProperty('categoryId');
        expect(where).toMatchObject({
            userId: USER_ID,
            budgetId: 'b1',
            currency: 'USD',
            transType: 'EXPENSE',
        });
        expect(result[0].spent).toBe('40');
    });

    /**
     * A budget whose currency is unavailable must report zero
     * spending instead of aggregating unrelated records.
     */
    test('returns zero spending when currency is unavailable', async () => {
        aggregateSpending.mockResolvedValue({ _sum: { amount: 999 } });
        const currentDate = new Date('2026-05-10T12:00:00.000Z');

        const result = await budgetService.getBudgetWithSpending(
            [makeBudget({ category: null, currency: null })],
            currentDate,
            USER_ID,
        );

        expect(aggregateSpending).not.toHaveBeenCalled();
        expect(result[0].spent).toBe('0');
        expect(result[0].remaining).toBe('100');
    });

    /**
     * Monthly spending boundaries must be derived from the user's timezone and
     * converted into UTC instants for the database query.
     */
    test('derives monthly spending boundaries from the user timezone', async () => {
        aggregateSpending.mockResolvedValue({ _sum: { amount: '10' } });
        const currentDate = new Date('2026-05-10T12:00:00.000Z');

        await budgetService.getBudgetWithSpending(
            [makeBudget()],
            currentDate,
            USER_ID,
            'America/New_York',
        );

        const where = aggregateSpending.mock.calls[0][0].where;
        expect(where.transactionDate).toEqual({
            gte: new Date('2026-05-01T04:00:00.000Z'),
            lt: new Date('2026-06-01T04:00:00.000Z'),
        });
    });

    /**
     * The schema's `startDate` defaults to the budget's creation instant, so
     * it must not narrow a recurring period and hide qualifying transactions
     * that predate the budget row.
     */
    test('does not narrow the period to the budget creation date', async () => {
        aggregateSpending.mockResolvedValue({ _sum: { amount: '75' } });
        const currentDate = new Date('2026-05-10T12:00:00.000Z');

        await budgetService.getBudgetWithSpending(
            [makeBudget({ startDate: new Date('2026-05-08T09:00:00.000Z') })],
            currentDate,
            USER_ID,
            'UTC',
        );

        const where = aggregateSpending.mock.calls[0][0].where;
        expect(where.transactionDate).toEqual({
            gte: new Date('2026-05-01T00:00:00.000Z'),
            lt: new Date('2026-06-01T00:00:00.000Z'),
        });
    });

    /**
     * Weekly spending boundaries must start on Sunday in the recipient's
     * timezone, including zones with a half-hour offset from UTC.
     */
    test('derives weekly spending boundaries in a half-hour timezone', async () => {
        aggregateSpending.mockResolvedValue({ _sum: { amount: '10' } });
        const currentDate = new Date('2026-05-13T12:00:00.000Z');

        await budgetService.getBudgetWithSpending(
            [makeBudget({ period: 'WEEKLY' })],
            currentDate,
            USER_ID,
            'Asia/Kolkata',
        );

        const where = aggregateSpending.mock.calls[0][0].where;
        expect(where.transactionDate.gte.toISOString()).toBe('2026-05-09T18:30:00.000Z');
        expect(where.transactionDate.lt.toISOString()).toBe('2026-05-16T18:30:00.000Z');
    });

    /**
     * Yearly spending boundaries must span the recipient's local calendar
     * year and be converted into UTC query instants.
     */
    test('derives yearly spending boundaries in the user timezone', async () => {
        aggregateSpending.mockResolvedValue({ _sum: { amount: '1' } });
        const currentDate = new Date('2026-07-01T12:00:00.000Z');

        await budgetService.getBudgetWithSpending(
            [makeBudget({ period: 'YEARLY' })],
            currentDate,
            USER_ID,
            'Asia/Kolkata',
        );

        const where = aggregateSpending.mock.calls[0][0].where;
        expect(where.transactionDate.gte.toISOString()).toBe('2025-12-31T18:30:00.000Z');
        expect(where.transactionDate.lt.toISOString()).toBe('2026-12-31T18:30:00.000Z');
    });

    /**
     * Fractional spending must be summed and subtracted with Decimal
     * precision, and the source budget record must remain untouched.
     */
    test('computes fractional totals with Decimal precision without mutation', async () => {
        aggregateSpending.mockResolvedValue({ _sum: { amount: '0.30' } });
        const budget = makeBudget({ amount: '100.0000' });
        const currentDate = new Date('2026-05-10T12:00:00.000Z');

        const result = await budgetService.getBudgetWithSpending([budget], currentDate, USER_ID, 'UTC');

        expect(result[0].spent).toBe('0.3');
        expect(result[0].remaining).toBe('99.7');
        expect(budget.amount).toBe('100.0000');
        expect(budget.currency).toBe('USD');
    });

    /**
     * Spending above the limit must still be represented exactly, with a
     * negative remaining balance, rounded utilisation, and an over-budget flag.
     */
    test('represents overspending without capping the total', async () => {
        aggregateSpending.mockResolvedValue({ _sum: { amount: '120' } });
        const currentDate = new Date('2026-05-10T12:00:00.000Z');

        const result = await budgetService.getBudgetWithSpending(
            [makeBudget({ amount: '100' })],
            currentDate,
            USER_ID,
            'UTC',
        );

        expect(result[0].spent).toBe('120');
        expect(result[0].remaining).toBe('-20');
        expect(result[0].percentage).toBe(120);
        expect(result[0].isOverBudget).toBe(true);
    });
});
