/**
 * Database-gated HTTP tests for the budget create contract.
 *
 * These tests verify that `POST /api/v1/budgets` persists an authenticated
 * user's budget in PostgreSQL, returns the persisted record, enforces the
 * category/period uniqueness rule, rejects categories the caller cannot
 * access, and validates amount/period input. They only run when
 * `RUN_DB_INTEGRATION=1` and `TEST_DATABASE_URL` points at a disposable local
 * PostgreSQL instance.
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

const uniqueDbName = (prefix) => `${prefix}_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;

const replaceDatabaseName = (url, name) => {
    const parsed = new URL(url);
    parsed.pathname = `/${name}`;
    return parsed.toString();
};

describeDb('budget create route (HTTP, real PostgreSQL)', () => {
    let app;
    let prisma;
    let adminClient;
    let ownerToken;
    let otherToken;
    let ownerId;
    let ownerCategoryId;
    let ownerTransportCategoryId;
    let ownerEntertainmentCategoryId;
    let otherCategoryId;
    const createdDatabases = new Set();

    const connectPg = async (url) => {
        const client = new Client({ connectionString: url });
        await client.connect();
        return client;
    };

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

    beforeAll(async () => {
        adminClient = await connectPg(ADMIN_DATABASE_URL);
        const dbName = uniqueDbName('budget_create_test');
        await adminClient.query(`CREATE DATABASE "${dbName}"`);
        createdDatabases.add(dbName);

        const dbUrl = replaceDatabaseName(ADMIN_DATABASE_URL, dbName);
        execSync('npx prisma db push', {
            cwd: backendRoot,
            env: { ...process.env, DATABASE_URL: dbUrl },
            stdio: 'ignore',
        });
        process.env.DATABASE_URL = dbUrl;

        prisma = (await import('../../configurations/prisma.connect.js')).default;
        const owner = await createUser('budget.owner@example.com', 'bgowner', 'Bg', 'Owner');
        const other = await createUser('budget.other@example.com', 'bgother', 'Bg', 'Other');
        ownerId = owner.id;
        ownerToken = jwt.sign(
            { userId: owner.id, email: owner.email, tokenVersion: owner.tokenVersion },
            process.env.JWT_SECRET,
            {
                expiresIn: '1h',
                algorithm: 'HS256',
                issuer: 'expensetracker-api',
                audience: 'expensetracker',
            },
        );
        otherToken = jwt.sign(
            { userId: other.id, email: other.email, tokenVersion: other.tokenVersion },
            process.env.JWT_SECRET,
            {
                expiresIn: '1h',
                algorithm: 'HS256',
                issuer: 'expensetracker-api',
                audience: 'expensetracker',
            },
        );

        ownerCategoryId = (
            await prisma.category.create({
                data: { name: 'Food', icon: 'restaurant-outline', userId: ownerId },
            })
        ).id;
        ownerTransportCategoryId = (
            await prisma.category.create({
                data: { name: 'Transport', icon: 'car-outline', userId: ownerId },
            })
        ).id;
        ownerEntertainmentCategoryId = (
            await prisma.category.create({
                data: { name: 'Entertainment', icon: 'game-controller-outline', userId: ownerId },
            })
        ).id;
        otherCategoryId = (
            await prisma.category.create({
                data: { name: 'Private', userId: other.id },
            })
        ).id;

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
     * Create a budget through the API and assert the successful envelope.
     *
     * @param {object} payload The budget fields.
     * @returns {Promise<object>} The created budget from the response body.
     */
    const createThroughApi = async (payload) => {
        const response = await request(app)
            .post('/api/v1/budgets')
            .set({ Authorization: `Bearer ${ownerToken}` })
            .send(payload)
            .expect(201);

        expect(response.body.success).toBe(true);
        expect(response.body.errors).toBeNull();
        expect(response.body.data).toBeDefined();
        return response.body.data;
    };

    test('create persists a budget and the read-back returns the same record', async () => {
        const created = await createThroughApi({
            amount: '500.50',
            categoryId: ownerCategoryId,
            currency: 'GBP',
            period: 'MONTHLY',
        });

        expect(created.id).toEqual(expect.any(String));
        expect(created.userId).toBe(ownerId);
        expect(created.categoryId).toBe(ownerCategoryId);
        expect(created.amount).toBe('500.5');
        expect(created.currency).toBe('GBP');
        expect(created.period).toBe('MONTHLY');
        expect(created.alertThreshold).toBe(80);
        expect(created.category).toMatchObject({ id: ownerCategoryId, name: 'Food' });

        const readBack = await request(app)
            .get(`/api/v1/budgets/${created.id}`)
            .set({ Authorization: `Bearer ${ownerToken}` })
            .expect(200);

        expect(readBack.body.data.id).toBe(created.id);
        expect(readBack.body.data.amount).toBe('500.5');
        expect(readBack.body.data.categoryId).toBe(ownerCategoryId);
    });

    test('a subsequent GET returns the persisted budget with zero spending', async () => {
        const created = await createThroughApi({
            amount: '120.00',
            categoryId: ownerCategoryId,
            period: 'WEEKLY',
        });

        const list = await request(app)
            .get('/api/v1/budgets')
            .set({ Authorization: `Bearer ${ownerToken}` })
            .expect(200);

        const persisted = list.body.data.find((budget) => budget.id === created.id);
        expect(persisted).toBeDefined();
        expect(persisted.spent).toBe('0');
        expect(persisted.remaining).toBe('120');
    });

    /**
     * A budget and its expenses must share the client-supplied currency. When
     * both are created as GBP, the monthly budget aggregation must include the
     * expense and return exact Decimal-derived totals.
     */
    test('a GBP expense is included in the GBP budget spending totals', async () => {
        const created = await createThroughApi({
            amount: '500',
            categoryId: ownerEntertainmentCategoryId,
            currency: 'GBP',
            period: 'MONTHLY',
        });

        expect(created.currency).toBe('GBP');

        const transaction = await request(app)
            .post('/api/v1/transactions')
            .set({ Authorization: `Bearer ${ownerToken}` })
            .send({
                amount: '50',
                title: 'Cinema trip',
                type: 'EXPENSE',
                category: 'Entertainment',
                categoryId: ownerEntertainmentCategoryId,
                currency: 'GBP',
                budgetId: created.id,
                date: new Date().toISOString(),
            })
            .expect(201);

        expect(transaction.body.data.record.currency).toBe('GBP');

        const list = await request(app)
            .get('/api/v1/budgets')
            .set({ Authorization: `Bearer ${ownerToken}` })
            .expect(200);

        const persisted = list.body.data.find((budget) => budget.id === created.id);
        expect(persisted).toBeDefined();
        expect(persisted.spent).toBe('50');
        expect(persisted.remaining).toBe('450');
        expect(persisted.percentage).toBe(10);
    });

    test('duplicate category and period is rejected with a conflict', async () => {
        await createThroughApi({
            amount: '80',
            categoryId: ownerTransportCategoryId,
            period: 'MONTHLY',
        });

        const duplicate = await request(app)
            .post('/api/v1/budgets')
            .set({ Authorization: `Bearer ${ownerToken}` })
            .send({ amount: '90', categoryId: ownerTransportCategoryId, period: 'MONTHLY' })
            .expect(409);

        expect(duplicate.body.code).toBe('BUDGET_ALREADY_EXISTS');
    });

    test('a category owned by another user is rejected as not found', async () => {
        await request(app)
            .post('/api/v1/budgets')
            .set({ Authorization: `Bearer ${ownerToken}` })
            .send({ amount: '50', categoryId: otherCategoryId, period: 'MONTHLY' })
            .expect(404);
    });

    test.each([
        ['missing amount', { categoryId: 'does-not-matter', period: 'MONTHLY' }],
        ['zero amount', { amount: '0', categoryId: 'does-not-matter', period: 'MONTHLY' }],
        ['negative amount', { amount: '-5', categoryId: 'does-not-matter', period: 'MONTHLY' }],
        ['excess precision', { amount: '1.23456', categoryId: 'does-not-matter', period: 'MONTHLY' }],
        ['invalid period', { amount: '10', categoryId: 'does-not-matter', period: 'DAILY' }],
    ])('rejects %s with a validation error', async (_label, payload) => {
        await request(app)
            .post('/api/v1/budgets')
            .set({ Authorization: `Bearer ${ownerToken}` })
            .send(payload)
            .expect(400);
    });

    test('unauthenticated requests are rejected', async () => {
        await request(app)
            .post('/api/v1/budgets')
            .send({ amount: '10', categoryId: ownerCategoryId, period: 'MONTHLY' })
            .expect(401);
    });

    test('another user cannot read the created budget', async () => {
        const created = await createThroughApi({
            amount: '25',
            categoryId: ownerCategoryId,
            period: 'YEARLY',
        });

        await request(app)
            .get(`/api/v1/budgets/${created.id}`)
            .set({ Authorization: `Bearer ${otherToken}` })
            .expect(404);
    });
});
