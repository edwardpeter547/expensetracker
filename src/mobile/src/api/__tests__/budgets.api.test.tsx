/**
 * API contract tests for the budget create adapter.
 *
 * These verify that `createBudget` posts the backend-compatible payload to
 * `POST /budgets`, preserves amount precision, and propagates server/network
 * failures instead of fabricating a success. The authenticated client is
 * mocked so no device or network is required.
 */

import { apiClient } from '@/api/client';
import { createBudget } from '@/api/transactions';
import type { Budget } from '@/types/transaction';

jest.mock('@/api/client', () => ({
    apiClient: { post: jest.fn() },
}));

const mockPost = apiClient.post as jest.Mock;

const created: Budget = {
    id: 'budget-1',
    amount: '500.50',
    currency: 'GBP',
    period: 'MONTHLY',
    startDate: '2026-11-01T00:00:00.000Z',
    endDate: null,
    alertThreshold: 80,
    isActive: true,
    userId: 7,
    categoryId: 'sys.food',
    category: { id: 'sys.food', name: 'Food', icon: 'restaurant-outline', isSystem: true, userId: null },
};

describe('createBudget', () => {
    beforeEach(() => {
        mockPost.mockReset();
    });

    /**
     * The adapter must call the exact authenticated endpoint with the request
     * body names the backend expects.
     */
    it('posts the backend payload to POST /budgets', async () => {
        mockPost.mockResolvedValue({
            data: { success: true, message: 'Budget Created', data: created, errors: null },
        });

        await createBudget({
            categoryId: 'sys.food',
            amount: '500.50',
            currency: 'GBP',
            period: 'MONTHLY',
        });

        expect(mockPost).toHaveBeenCalledTimes(1);
        expect(mockPost).toHaveBeenCalledWith('/budgets', {
            categoryId: 'sys.food',
            amount: '500.50',
            currency: 'GBP',
            period: 'MONTHLY',
        });
    });

    /** Optional fields are forwarded only when the caller supplies them. */
    it('forwards optional date and alert-threshold fields', async () => {
        mockPost.mockResolvedValue({
            data: { success: true, message: 'Budget Created', data: created, errors: null },
        });

        await createBudget({
            categoryId: 'sys.food',
            amount: '100',
            period: 'WEEKLY',
            startDate: '2026-11-01',
            endDate: '2026-11-07',
            alertThreshold: 90,
        });

        expect(mockPost).toHaveBeenCalledWith('/budgets', {
            categoryId: 'sys.food',
            amount: '100',
            period: 'WEEKLY',
            startDate: '2026-11-01',
            endDate: '2026-11-07',
            alertThreshold: 90,
        });
    });

    /** The returned record is the persisted budget from the response envelope. */
    it('returns the persisted budget from the envelope', async () => {
        mockPost.mockResolvedValue({
            data: { success: true, message: 'Budget Created', data: created, errors: null },
        });

        await expect(
            createBudget({ categoryId: 'sys.food', amount: '500.50' }),
        ).resolves.toEqual(created);
    });

    /** Amounts must survive the round trip as canonical decimal strings. */
    it('preserves amount precision as a canonical decimal string', async () => {
        mockPost.mockResolvedValue({
            data: {
                success: true,
                message: 'ok',
                data: { ...created, amount: '999999999999999.9999' },
                errors: null,
            },
        });

        const result = await createBudget({ categoryId: 'sys.food', amount: '999999999999999.9999' });
        expect(result.amount).toBe('999999999999999.9999');
    });

    /**
     * A 409 duplicate-budget response must reject with the server error so the
     * caller can show the conflict instead of reporting success.
     */
    it('propagates a duplicate-budget conflict', async () => {
        mockPost.mockRejectedValue(
            Object.assign(new Error('Request failed with status code 409'), {
                isAxiosError: true,
                response: {
                    status: 409,
                    data: {
                        success: false,
                        message: 'A budget already exists for this category and period',
                        code: 'BUDGET_ALREADY_EXISTS',
                        errors: null,
                    },
                },
            }),
        );

        await expect(createBudget({ categoryId: 'sys.food', amount: '10' })).rejects.toThrow();
    });

    /** A network failure must reject rather than resolving with demo data. */
    it('propagates a network failure', async () => {
        mockPost.mockRejectedValue(
            Object.assign(new Error('Network Error'), { isAxiosError: true }),
        );

        await expect(createBudget({ categoryId: 'sys.food', amount: '10' })).rejects.toThrow(
            'Network Error',
        );
    });

    /** An unexpected server error must reject so the UI never reports success. */
    it('propagates an unexpected server error', async () => {
        mockPost.mockRejectedValue(
            Object.assign(new Error('Request failed with status code 500'), {
                isAxiosError: true,
                response: { status: 500, data: { message: 'Internal server error' } },
            }),
        );

        await expect(createBudget({ categoryId: 'sys.food', amount: '10' })).rejects.toThrow();
    });
});
