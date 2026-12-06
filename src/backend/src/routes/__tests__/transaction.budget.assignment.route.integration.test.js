/**
 * Database-gated HTTP tests for explicit transaction budget assignment.
 *
 * These tests verify the approved business rules for `budgetId` on transaction
 * create and update: category compatibility, expense-only assignment, active
 * budget eligibility, same-currency eligibility, ownership scoping, retained
 * historical associations, and the authoritative budget spending calculation.
 */

import { afterAll, beforeAll, describe, expect, test } from '@jest/globals';
import { execSync } from 'child_process';
import { fileURLToPath } from 'url';
import path from 'path';
import { Client } from 'pg';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import request from 'supertest';

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

const RUN_DB = process.env.RUN_DB_INTEGRATION === '1';
const ADMIN_DATABASE_URL = process.env.TEST_DATABASE_URL;

/**
 * Report whether an integration database URL targets the local machine.
 *
 * @param {string|undefined} url The candidate administration URL.
 * @returns {boolean} True when the hostname is a loopback address.
 */
const isLocalDisposableDatabaseUrl = (url) => {
    if (!url) return false;
    try {
        const hostname = new URL(url).hostname;
        return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1';
    } catch {
        return false;
    }
};

if (RUN_DB && !isLocalDisposableDatabaseUrl(ADMIN_DATABASE_URL)) {
    throw new Error(
        'Refusing to run integration tests: TEST_DATABASE_URL must point at a ' +
        'disposable local PostgreSQL (localhost, 127.0.0.1, or ::1).',
    );
}

const describeDb = RUN_DB ? describe : describe.skip;

const backendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');

/**
 * Build a unique disposable database name for one test run.
 *
 * @param {string} prefix The database-name prefix.
 * @returns {string} A collision-resistant database name.
 */
const uniqueDbName = (prefix) => `${prefix}_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;

/**
 * Replace the database component of a connection URL.
 *
 * @param {string} url The source URL.
 * @param {string} name The replacement database name.
 * @returns {string} The rewritten URL.
 */
const replaceDatabaseName = (url, name) => {
    const parsed = new URL(url);
    parsed.pathname = `/${name}`;
    return parsed.toString();
};

describeDb('transaction budget assignment routes (HTTP, real PostgreSQL)', () => {
    let app;
    let prisma;
    let adminClient;
    let ownerToken;
    let otherToken;
    let ownerId;
    let otherId;
    const createdDatabases = new Set();

    /**
     * Connect a PostgreSQL client using an administration URL.
     *
     * @param {string} url The PostgreSQL connection URL.
     * @returns {Promise<Client>} The connected client.
     */
    const connectPg = async (url) => {
        const client = new Client({connectionString: url});
        await client.connect();
        return client;
    };

    /**
     * Create a verified, active user row through the Prisma client.
     *
     * @param {string} email The unique email address.
     * @param {string} username The unique username.
     * @param {string} firstname The user's first name.
     * @param {string} lastname The user's last name.
     * @returns {Promise<object>} The created user.
     */
    const createUser = async (email, username, firstname, lastname) => {
        return prisma.user.create({
            data: {
                email,
                username,
                password: bcrypt.hashSync('Password123', 4),
                firstname,
                lastname,
                isActive: true,
                isEmailVerified: true,
                isPhoneVerified: false,
            },
        });
    };

    /**
     * Create a user-owned category fixture directly through Prisma.
     *
     * @param {string} name The category name.
     * @param {number} userId The owning user id.
     * @returns {Promise<object>} The created category.
     */
    const createCategory = async (name, userId) => {
        return prisma.category.create({
            data: {name, icon: null, userId},
        });
    };

    /**
     * Create a budget fixture directly through Prisma.
     *
     * @param {object} data The budget fields.
     * @returns {Promise<object>} The created budget.
     */
    const createBudget = async (data) => prisma.budget.create({data});

    /**
     * Create a transaction through the API and assert the success envelope.
     *
     * @param {object} payload The transaction fields.
     * @param {string} token The bearer token.
     * @param {number} [status=201] The expected HTTP status.
     * @returns {Promise<object>} The response body.
     */
    const sendCreate = async (payload, token, status = 201) => {
        const response = await request(app)
            .post('/api/v1/transactions')
            .set({Authorization: `Bearer ${token}`})
            .send(payload);

        if (response.status !== status) {
            throw new Error(
                `Expected ${status} for POST /transactions, got ${response.status}: ` +
                JSON.stringify(response.body),
            );
        }
        return response.body;
    };

    /**
     * Update a transaction through the API.
     *
     * @param {string} id The transaction id.
     * @param {object} patch The update fields.
     * @param {string} token The bearer token.
     * @param {number} [status=200] The expected HTTP status.
     * @returns {Promise<object>} The response body.
     */
    const sendUpdate = async (id, patch, token, status = 200) => {
        const response = await request(app)
            .put(`/api/v1/transactions/${id}`)
            .set({Authorization: `Bearer ${token}`})
            .send(patch);

        if (response.status !== status) {
            throw new Error(
                `Expected ${status} for PUT /transactions/${id}, got ${response.status}: ` +
                JSON.stringify(response.body),
            );
        }
        return response.body;
    };

    /**
     * Create an active budget through the API and return its persisted record.
     *
     * @param {object} payload The budget fields.
     * @returns {Promise<object>} The created budget.
     */
    const createBudgetThroughApi = async (payload) => {
        const response = await request(app)
            .post('/api/v1/budgets')
            .set({Authorization: `Bearer ${ownerToken}`})
            .send(payload);

        if (response.status !== 201) {
            throw new Error(
                `Expected 201 for POST /budgets, got ${response.status}: ` +
                JSON.stringify(response.body),
            );
        }
        return response.body.data;
    };

    /**
     * Read the owner's budgets and return the computed list.
     *
     * @returns {Promise<object[]>} The budget view models.
     */
    const listBudgets = async () => {
        const response = await request(app)
            .get('/api/v1/budgets')
            .set({Authorization: `Bearer ${ownerToken}`})
            .expect(200);
        return response.body.data;
    };

    beforeAll(async () => {
        adminClient = await connectPg(ADMIN_DATABASE_URL);
        const dbName = uniqueDbName('transaction_budget_assignment_test');
        await adminClient.query(`CREATE DATABASE "${dbName}"`);
        createdDatabases.add(dbName);

        const dbUrl = replaceDatabaseName(ADMIN_DATABASE_URL, dbName);
        execSync('npx prisma db push', {
            cwd: backendRoot,
            env: {...process.env, DATABASE_URL: dbUrl},
            stdio: 'ignore',
        });
        process.env.DATABASE_URL = dbUrl;

        prisma = (await import('../../configurations/prisma.connect.js')).default;
        const owner = await createUser('tx.budget.owner@example.com', 'txbudgetowner', 'Tx', 'BudgetOwner');
        const other = await createUser('tx.budget.other@example.com', 'txbudgetother', 'Tx', 'BudgetOther');
        ownerId = owner.id;
        otherId = other.id;
        ownerToken = jwt.sign(
            {userId: owner.id, email: owner.email, tokenVersion: owner.tokenVersion},
            process.env.JWT_SECRET,
            {
                expiresIn: '1h',
                algorithm: 'HS256',
                issuer: 'expensetracker-api',
                audience: 'expensetracker',
            },
        );
        otherToken = jwt.sign(
            {userId: other.id, email: other.email, tokenVersion: other.tokenVersion},
            process.env.JWT_SECRET,
            {
                expiresIn: '1h',
                algorithm: 'HS256',
                issuer: 'expensetracker-api',
                audience: 'expensetracker',
            },
        );

        app = (await import('../../app.js')).default;
    });

    afterAll(async () => {
        await prisma?.$disconnect().catch(() => {});
        if (adminClient) {
            for (const name of [...createdDatabases]) {
                await adminClient.query(`DROP DATABASE IF EXISTS "${name}"`).catch(() => {});
                createdDatabases.delete(name);
            }
            await adminClient.end();
        }
    });

    /**
     * An omitted budget id is persisted as null and never consumes a budget.
     */
    test('creates an expense with an omitted budget id', async () => {
        const category = await createCategory('Omitted Childcare', ownerId);
        const budget = await createBudget({
            amount: '500',
            currency: 'USD',
            period: 'MONTHLY',
            userId: ownerId,
            categoryId: category.id,
        });

        const created = await sendCreate({
            amount: '120',
            title: 'Unallocated childcare',
            type: 'EXPENSE',
            category: category.name,
            categoryId: category.id,
            currency: 'USD',
            date: new Date().toISOString(),
        }, ownerToken);

        expect(created.data.record.budgetId).toBeNull();
        const persisted = (await listBudgets()).find((item) => item.id === budget.id);
        expect(persisted.spent).toBe('0');
        expect(persisted.remaining).toBe('500');
    });

    /**
     * An explicit null budget id clears assignment and still creates the
     * transaction as a normal unallocated expense.
     */
    test('creates an expense with an explicit null budget id', async () => {
        const category = await createCategory('Null Childcare', ownerId);
        const budget = await createBudget({
            amount: '500',
            currency: 'USD',
            period: 'MONTHLY',
            userId: ownerId,
            categoryId: category.id,
        });

        const created = await sendCreate({
            amount: '120',
            title: 'Null budget childcare',
            type: 'EXPENSE',
            category: category.name,
            categoryId: category.id,
            currency: 'USD',
            budgetId: null,
            date: new Date().toISOString(),
        }, ownerToken);

        expect(created.data.record.budgetId).toBeNull();
        const persisted = (await listBudgets()).find((item) => item.id === budget.id);
        expect(persisted.spent).toBe('0');
    });

    /**
     * A valid, explicitly matching budget id contributes to that budget.
     */
    test('creates an expense with a valid matching budget id', async () => {
        const category = await createCategory('Assigned Childcare', ownerId);
        const budget = await createBudgetThroughApi({
            amount: '500',
            categoryId: category.id,
            period: 'MONTHLY',
            currency: 'USD',
        });

        const persistedBudget = await prisma.budget.findFirst({
            where: {id: budget.id, userId: ownerId},
        });
        expect(persistedBudget).toBeDefined();
        expect(persistedBudget.categoryId).toBe(category.id);
        expect(persistedBudget.currency).toBe('USD');
        expect(persistedBudget.isActive).toBe(true);

        const created = await sendCreate({
            amount: '80',
            title: 'Assigned childcare',
            type: 'EXPENSE',
            category: category.name,
            categoryId: category.id,
            currency: 'USD',
            budgetId: budget.id,
            date: new Date().toISOString(),
        }, ownerToken);

        expect(created.data.record.budgetId).toBe(budget.id);
        const persisted = (await listBudgets()).find((item) => item.id === budget.id);
        expect(persisted.spent).toBe('80');
        expect(persisted.remaining).toBe('420');
        expect(persisted.percentage).toBe(16);
    });

    /**
     * A nonexistent or foreign budget is rejected as not found.
     */
    test('rejects a nonexistent or another user budget', async () => {
        const category = await createCategory('Foreign Budget Category', ownerId);
        const otherBudget = await createBudget({
            amount: '100',
            currency: 'USD',
            period: 'MONTHLY',
            userId: otherId,
            categoryId: category.id,
        });

        const missing = await sendCreate({
            amount: '10',
            title: 'Missing budget',
            type: 'EXPENSE',
            category: category.name,
            categoryId: category.id,
            currency: 'USD',
            budgetId: 'does-not-exist',
            date: new Date().toISOString(),
        }, ownerToken, 404);
        expect(missing.code).toBe('BUDGET_NOT_FOUND');

        const foreign = await sendCreate({
            amount: '10',
            title: 'Foreign budget',
            type: 'EXPENSE',
            category: category.name,
            categoryId: category.id,
            currency: 'USD',
            budgetId: otherBudget.id,
            date: new Date().toISOString(),
        }, ownerToken, 404);
        expect(foreign.code).toBe('BUDGET_NOT_FOUND');
    });

    /**
     * A budget from a different category cannot be attached.
     */
    test('rejects a mismatched category and budget', async () => {
        const category = await createCategory('Mismatch Childcare', ownerId);
        const otherCategory = await createCategory('Mismatch Transport', ownerId);
        const budget = await createBudget({
            amount: '400',
            currency: 'USD',
            period: 'MONTHLY',
            userId: ownerId,
            categoryId: otherCategory.id,
        });

        const response = await sendCreate({
            amount: '10',
            title: 'Mismatched budget',
            type: 'EXPENSE',
            category: category.name,
            categoryId: category.id,
            currency: 'USD',
            budgetId: budget.id,
            date: new Date().toISOString(),
        }, ownerToken, 400);
        expect(response.code).toBe('BUDGET_CATEGORY_MISMATCH');
    });

    /**
     * An archived budget is not eligible for a new assignment.
     */
    test('rejects a new assignment to an inactive budget', async () => {
        const category = await createCategory('Inactive Childcare', ownerId);
        const budget = await createBudget({
            amount: '500',
            currency: 'USD',
            period: 'MONTHLY',
            userId: ownerId,
            categoryId: category.id,
            isActive: false,
        });

        const response = await sendCreate({
            amount: '10',
            title: 'Inactive budget',
            type: 'EXPENSE',
            category: category.name,
            categoryId: category.id,
            currency: 'USD',
            budgetId: budget.id,
            date: new Date().toISOString(),
        }, ownerToken, 400);
        expect(response.code).toBe('BUDGET_INACTIVE');
    });

    /**
     * A budget whose currency differs from the transaction is rejected.
     */
    test('rejects a currency mismatch on assignment', async () => {
        const category = await createCategory('Currency Childcare', ownerId);
        const budget = await createBudget({
            amount: '500',
            currency: 'USD',
            period: 'MONTHLY',
            userId: ownerId,
            categoryId: category.id,
        });

        const response = await sendCreate({
            amount: '10',
            title: 'Currency mismatch',
            type: 'EXPENSE',
            category: category.name,
            categoryId: category.id,
            currency: 'GBP',
            budgetId: budget.id,
            date: new Date().toISOString(),
        }, ownerToken, 400);
        expect(response.code).toBe('BUDGET_CURRENCY_MISMATCH');
    });

    /**
     * Income transactions cannot acquire an individual expense budget.
     */
    test('rejects a budget assignment on income', async () => {
        const category = await createCategory('Income Childcare', ownerId);
        const budget = await createBudget({
            amount: '500',
            currency: 'USD',
            period: 'MONTHLY',
            userId: ownerId,
            categoryId: category.id,
        });

        const response = await sendCreate({
            amount: '1000',
            title: 'Income with budget',
            type: 'INCOME',
            category: category.name,
            categoryId: category.id,
            currency: 'USD',
            budgetId: budget.id,
            date: new Date().toISOString(),
        }, ownerToken, 400);
        expect(response.code).toBe('BUDGET_TYPE_MISMATCH');
    });

    /**
     * An unassigned expense can be edited to assign a budget.
     */
    test('edits a transaction to assign a budget', async () => {
        const category = await createCategory('Edit Assign Childcare', ownerId);
        const budget = await createBudget({
            amount: '500',
            currency: 'USD',
            period: 'MONTHLY',
            userId: ownerId,
            categoryId: category.id,
        });
        const created = await sendCreate({
            amount: '80',
            title: 'Edit assign',
            type: 'EXPENSE',
            category: category.name,
            categoryId: category.id,
            currency: 'USD',
            date: new Date().toISOString(),
        }, ownerToken);

        const updated = await sendUpdate(created.data.record.id, {budgetId: budget.id}, ownerToken);
        expect(updated.data.transaction.budgetId).toBe(budget.id);
        const persisted = (await listBudgets()).find((item) => item.id === budget.id);
        expect(persisted.spent).toBe('80');
    });

    /**
     * Editing with an explicit null clears the existing assignment.
     */
    test('edits a transaction to clear a budget', async () => {
        const category = await createCategory('Edit Clear Childcare', ownerId);
        const budget = await createBudget({
            amount: '500',
            currency: 'USD',
            period: 'MONTHLY',
            userId: ownerId,
            categoryId: category.id,
        });
        const created = await sendCreate({
            amount: '80',
            title: 'Edit clear',
            type: 'EXPENSE',
            category: category.name,
            categoryId: category.id,
            currency: 'USD',
            budgetId: budget.id,
            date: new Date().toISOString(),
        }, ownerToken);

        const updated = await sendUpdate(created.data.record.id, {budgetId: null}, ownerToken);
        expect(updated.data.transaction.budgetId).toBeNull();
        const persisted = (await listBudgets()).find((item) => item.id === budget.id);
        expect(persisted.spent).toBe('0');
    });

    /**
     * A transaction can be reassigned to another eligible budget in the same
     * category, and the previous budget balance returns to zero.
     */
    test('reassigns a transaction to another eligible budget', async () => {
        const category = await createCategory('Reassign Childcare', ownerId);
        const monthly = await createBudget({
            amount: '500',
            currency: 'USD',
            period: 'MONTHLY',
            userId: ownerId,
            categoryId: category.id,
        });
        const weekly = await createBudget({
            amount: '200',
            currency: 'USD',
            period: 'WEEKLY',
            userId: ownerId,
            categoryId: category.id,
        });
        const created = await sendCreate({
            amount: '60',
            title: 'Reassign',
            type: 'EXPENSE',
            category: category.name,
            categoryId: category.id,
            currency: 'USD',
            budgetId: monthly.id,
            date: new Date().toISOString(),
        }, ownerToken);

        const updated = await sendUpdate(created.data.record.id, {budgetId: weekly.id}, ownerToken);
        expect(updated.data.transaction.budgetId).toBe(weekly.id);

        const budgets = await listBudgets();
        expect(budgets.find((item) => item.id === monthly.id).spent).toBe('0');
        expect(budgets.find((item) => item.id === weekly.id).spent).toBe('60');
    });

    /**
     * Changing category while explicitly clearing or replacing the budget is
     * accepted, but retaining an incompatible budget is rejected atomically.
     */
    test('changes category with clearing, replacing, or an incompatible retained budget', async () => {
        const childcare = await createCategory('Change Childcare', ownerId);
        const transport = await createCategory('Change Transport', ownerId);
        const childcareBudget = await createBudget({
            amount: '500',
            currency: 'USD',
            period: 'MONTHLY',
            userId: ownerId,
            categoryId: childcare.id,
        });
        const transportBudget = await createBudget({
            amount: '300',
            currency: 'USD',
            period: 'MONTHLY',
            userId: ownerId,
            categoryId: transport.id,
        });
        const created = await sendCreate({
            amount: '70',
            title: 'Category change',
            type: 'EXPENSE',
            category: childcare.name,
            categoryId: childcare.id,
            currency: 'USD',
            budgetId: childcareBudget.id,
            date: new Date().toISOString(),
        }, ownerToken);

        const cleared = await sendUpdate(created.data.record.id, {
            categoryId: transport.id,
            category: transport.name,
            budgetId: null,
        }, ownerToken);
        expect(cleared.data.transaction.categoryId).toBe(transport.id);
        expect(cleared.data.transaction.budgetId).toBeNull();

        const replaced = await sendUpdate(created.data.record.id, {
            categoryId: childcare.id,
            category: childcare.name,
            budgetId: childcareBudget.id,
        }, ownerToken);
        expect(replaced.data.transaction.categoryId).toBe(childcare.id);
        expect(replaced.data.transaction.budgetId).toBe(childcareBudget.id);

        const rejected = await sendUpdate(created.data.record.id, {
            categoryId: transport.id,
            category: transport.name,
            amount: '99',
        }, ownerToken, 400);
        expect(rejected.code).toBe('BUDGET_CATEGORY_MISMATCH');

        const readBack = await request(app)
            .get(`/api/v1/transactions/${created.data.record.id}`)
            .set({Authorization: `Bearer ${ownerToken}`})
            .expect(200);
        expect(readBack.body.data.transaction.categoryId).toBe(childcare.id);
        expect(readBack.body.data.transaction.budgetId).toBe(childcareBudget.id);
        expect(readBack.body.data.transaction.amount).toBe('70');

        // `transportBudget` stays unused in this test; reference it so the
        // fixture remains an intentional, in-scope setup for replacement cases.
        expect(transportBudget.id).toEqual(expect.any(String));
    });

    /**
     * Unrelated valid edits preserve the existing historical association.
     */
    test('preserves a retained association on unrelated valid edits', async () => {
        const category = await createCategory('Preserve Childcare', ownerId);
        const budget = await createBudget({
            amount: '500',
            currency: 'USD',
            period: 'MONTHLY',
            userId: ownerId,
            categoryId: category.id,
        });
        const created = await sendCreate({
            amount: '80',
            title: 'Preserve',
            type: 'EXPENSE',
            category: category.name,
            categoryId: category.id,
            currency: 'USD',
            budgetId: budget.id,
            date: new Date().toISOString(),
        }, ownerToken);

        const updated = await sendUpdate(created.data.record.id, {amount: '95'}, ownerToken);
        expect(updated.data.transaction.budgetId).toBe(budget.id);
        expect(updated.data.transaction.amount).toBe('95');
    });

    /**
     * Deleting an assigned transaction removes its contribution to the budget.
     */
    test('deletes an assigned transaction and reduces spending', async () => {
        const category = await createCategory('Delete Childcare', ownerId);
        const budget = await createBudget({
            amount: '500',
            currency: 'USD',
            period: 'MONTHLY',
            userId: ownerId,
            categoryId: category.id,
        });
        const created = await sendCreate({
            amount: '80',
            title: 'Delete assigned',
            type: 'EXPENSE',
            category: category.name,
            categoryId: category.id,
            currency: 'USD',
            budgetId: budget.id,
            date: new Date().toISOString(),
        }, ownerToken);

        await request(app)
            .delete(`/api/v1/transactions/${created.data.record.id}`)
            .set({Authorization: `Bearer ${ownerToken}`})
            .expect(200);

        const persisted = (await listBudgets()).find((item) => item.id === budget.id);
        expect(persisted.spent).toBe('0');
    });
});
