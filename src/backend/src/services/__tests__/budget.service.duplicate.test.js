/**
 * Unit tests for the budget duplicate check.
 *
 * `checkBudget` must query Prisma through the compound unique key
 * (`userId_categoryId_period`) generated from the schema's
 * `@@unique([userId, categoryId, period])`. A flat `{userId, categoryId,
 * period}` where clause is rejected by `findUnique`, so this test pins the
 * correct shape.
 */

import { beforeEach, describe, expect, jest, test } from '@jest/globals';
import { fileURLToPath } from 'url';
import path from 'path';

const findUnique = jest.fn();

const mockPrisma = {
    budget: {
        findUnique,
    },
};

const prismaModulePath = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    '../../configurations/prisma.connect.js'
);

jest.unstable_mockModule(prismaModulePath, () => ({ default: mockPrisma }));

const { checkBudget } = await import('../budget.service.js');

describe('checkBudget', () => {
    beforeEach(() => {
        findUnique.mockReset();
    });

    test('queries the compound unique key for the duplicate check', async () => {
        findUnique.mockResolvedValue({ id: 'b1' });

        const result = await checkBudget(7, 'sys.food', 'MONTHLY');

        expect(findUnique).toHaveBeenCalledWith({
            where: {
                userId_categoryId_period: {
                    userId: 7,
                    categoryId: 'sys.food',
                    period: 'MONTHLY',
                },
            },
        });
        expect(result).toEqual({ id: 'b1' });
    });
});
