
import { describe, expect, test } from '@jest/globals';
import { bulkCreateSchema, createTransactionSchema, updateTransactionSchema } from '../transaction.validation.js';


/**
 * Create Transaction Schema Validation Tests
 *
 * Validates the createTransactionSchema which enforces constraints on
 * transaction creation requests. Required fields: amount, type, category.
 * Optional fields: description, date, receiptUrl, location.
 *
 * @module transaction.validation.test
 */
describe('Create Transaction Schema Test Suite - createTransactionSchema', () => {

    const transactionData = {
        amount: '500',
        title: 'Monthly salary',
        type: 'INCOME',
        category: 'Salary',
        description: `My salary for the month of ${new Date().toISOString().split('T')}`,
        date: new Date().toISOString(),
        receiptUrl: 'http://localhost:800/api/reports/reciept.jpg',
        location: 'United Kingdom'
    }

    const requiredFields = ['amount', 'title', 'type', 'category'];
    const optionalFields = ['description', 'date', 'receiptUrl', 'location'];

    /**
     * Validates that validation fails when any required field (amount, type, category)
     * is omitted from the transaction payload.
     */
    test('fails when any required field is missing', () => {
        requiredFields.forEach(field => {
            const {[field]: removedField, ...inputWithoutField } = transactionData;
            const { error } = createTransactionSchema.validate({...inputWithoutField});
            expect(error).toBeDefined();
            expect(error.message).toContain(field);
        });
    });

    /**
     * Validates that the amount field rejects non-numeric values.
     * Amount must be a valid number.
     */
    test('fails when transaction amount is not a number', () => {
        const { error } = createTransactionSchema.validate({
            ...transactionData,
            amount: '500.00A'
        });
        expect(error).toBeDefined();
        expect(error.message).toContain('amount');
    });

    /**
     * Validates that the required title rejects empty, whitespace-only, and
     * over-length values so the displayed transaction name is always usable.
     */
    test('fails for empty, whitespace-only, or over-length titles', () => {
        for (const title of ['', '   ', 'x'.repeat(121)]) {
            const { error } = createTransactionSchema.validate({
                ...transactionData,
                title
            });
            expect(error).toBeDefined();
            expect(error.message).toContain('title');
        }
    });

    /**
     * Validates that the title is normalized to a trimmed value.
     */
    test('trims the title before accepting it', () => {
        const { error, value } = createTransactionSchema.validate({
            ...transactionData,
            title: '  Weekly groceries  '
        });

        expect(error).toBeUndefined();
        expect(value.title).toBe('Weekly groceries');
    });

    /**
     * Validates that the amount field rejects negative values.
     * Transaction amounts must be positive.
     */
    test('fails when transaction amount is negative', () => {
        const { error } = createTransactionSchema.validate({
            ...transactionData,
            amount: '-500.00'
        });

        expect(error).toBeDefined();
        expect(error.message).toContain('amount');
    });

    /**
     * A canonical-zero amount is not a positive monetary amount and must be
     * rejected by the shared money schema, including when supplied as the
     * string `"0"`.
     */
    test('fails when transaction amount is zero', () => {
        for (const amount of ['0', '0.0', '0.0000']) {
            const { error } = createTransactionSchema.validate({
                ...transactionData,
                amount,
            });
            expect(error).toBeDefined();
            expect(error.message).toContain('amount');
        }
    });

    /**
     * Line-item unit prices follow the same positive-money rule as the parent
     * transaction amount: a zero-priced item is rejected.
     */
    test('fails when a line-item unit price is zero', () => {
        const { error } = createTransactionSchema.validate({
            ...transactionData,
            type: 'EXPENSE',
            items: [
                { name: 'Free item', quantity: '1', unitPrice: '0' },
            ],
        });

        expect(error).toBeDefined();
        expect(error.message).toContain('unitPrice');
    });

    /**
     * Validates that validation succeeds when any optional field
     * (description, date, receiptUrl, location) is omitted from the payload.
     */
    test('passes even if any optional field is missing', () => {
        optionalFields.forEach(field => {
            const {[field]: removedField, ...inputWithoutField } = transactionData;
            const { error, value } = createTransactionSchema.validate({...inputWithoutField});
            expect(error).toBeUndefined();
            expect(value).toBeDefined();
            expect(JSON.stringify(value)).not.toContain(JSON.stringify(field));
        })
    })

    /**
     * Income transactions never require a budget, so the mobile client sends
     * `budgetId: null` when the optional selector is left empty. The create
     * schema must accept that same null the update schema already allows.
     */
    test('allows a null budgetId for transactions without a budget', () => {
        const { error, value } = createTransactionSchema.validate({
            ...transactionData,
            type: 'INCOME',
            budgetId: null,
        });

        expect(error).toBeUndefined();
        expect(value.budgetId).toBeNull();
    });

    /**
     * Validates that the type field rejects invalid transaction types.
     * Only uppercase INCOME and EXPENSE are accepted.
     */
    test('fails for invalid transaction type', () => {
        const invalidTransactionType = ['Income', 'Expense', 'income', 'expense'];
        invalidTransactionType.forEach(transType => {
            const { error } = createTransactionSchema.validate({
                ...transactionData,
                type: transType
            });

            expect(error).toBeDefined();
            expect(error.message).toContain('type');
        });
    });

    /**
     * Validates that the type field accepts valid transaction types.
     * Only uppercase INCOME and EXPENSE are valid.
     */
    test('validates for valid transaction type [INCOME, EXPENSE]', () => {
        const validTransactionTypes = ['INCOME', 'EXPENSE'];
        validTransactionTypes.forEach(transType => {
            const { error, value } = createTransactionSchema.validate({
                ...transactionData,
                type: transType
            });

            expect(error).toBeUndefined();
            expect(JSON.stringify(value)).toEqual(JSON.stringify({...transactionData, type: transType}));
        });
    });

    /**
     * Currency is optional, normalised to uppercase, and must be a recognised
     * ISO 4217 code so budgets and transactions persist a comparable value.
     */
    test('normalises a valid currency code and rejects an unrecognised code', () => {
        const { error, value } = createTransactionSchema.validate({
            ...transactionData,
            currency: 'gbp'
        });

        expect(error).toBeUndefined();
        expect(value.currency).toBe('GBP');

        const invalid = createTransactionSchema.validate({
            ...transactionData,
            currency: 'ZZZ'
        });
        expect(invalid.error).toBeDefined();
        expect(invalid.error.message).toContain('currency');
    });

    /**
     * Validates that the date field rejects invalid date formats.
     * Date must be a valid ISO date string.
     */
    test('fails invalid transaction date format', () => {
        const invalidDates = ['26/15/2026'];
        invalidDates.forEach(date => {
            const { error } = createTransactionSchema.validate({
                ...transactionData,
                date: date
            });
            expect(error).toBeDefined();
            expect(error.message).toContain('date');
        });
    });

    /**
     * Validates that the description field has a maximum length of 500 characters.
     * Descriptions exceeding this limit should be rejected.
     */
    test('fails when description is more than 500 characters', () => {
        const { error } = createTransactionSchema.validate({
            ...transactionData,
            description: 'This is some random text'.repeat(30)
        });
        expect(error).toBeDefined();
        expect(error.message).toContain('description');
    })

    /**
     * Validates that the receiptUrl field must be a valid URI.
     * Invalid URLs should be rejected.
     */
    test('fails if reciept url is not a valid uri', () => {
        const { error } = createTransactionSchema.validate({
            ...transactionData,
            receiptUrl: 'welcome'
        });
        expect(error).toBeDefined();
        expect(error.message).toContain('receiptUrl');
    })


});


/**
 * Update Transaction Schema Validation Tests
 *
 * Validates the updateTransactionSchema which enforces constraints on
 * transaction update requests. Same field constraints as createTransactionSchema
 * but all fields are optional for partial updates.
 *
 * @module transaction.validation.test
 */
describe('Update Transaction Schema Test Suite - updateTransactionSchema', () => {

    const transactionData = {
        amount: '500',
        title: 'Monthly salary',
        type: 'INCOME',
        category: 'Salary',
        description: `My salary for the month of ${new Date().toISOString().split('T')}`,
        date: new Date().toISOString(),
        receiptUrl: 'http://localhost:800/api/reports/reciept.jpg',
        location: 'United Kingdom'
    }

    const requiredFields = ['amount', 'type', 'category'];
    const optionalFields = ['description', 'date', 'receiptUrl', 'location'];


    /**
     * Validates that the amount field rejects non-numeric values during update.
     * Amount must be a valid number.
     */
    test('update transaction fails when transaction amount is not a number', () => {
        const { error } = updateTransactionSchema.validate({
            ...transactionData,
            amount: '500.00A'
        });
        expect(error).toBeDefined();
        expect(error.message).toContain('amount');
    });

    /**
     * Validates that an optional title can be supplied during an update and is
     * trimmed, while whitespace-only titles remain invalid.
     */
    test('update transaction validates and trims an optional title', () => {
        const { error, value } = updateTransactionSchema.validate({
            title: '  New title  '
        });

        expect(error).toBeUndefined();
        expect(value.title).toBe('New title');

        const invalid = updateTransactionSchema.validate({ title: '   ' });
        expect(invalid.error).toBeDefined();
        expect(invalid.error.message).toContain('title');
    });

    /**
     * Validates that the amount field rejects negative values during update.
     * Transaction amounts must be positive.
     */
    test('update transaction fails when transaction amount is negative', () => {
        const { error } = updateTransactionSchema.validate({
            ...transactionData,
            amount: '-500.00'
        });

        expect(error).toBeDefined();
        expect(error.message).toContain('amount');
    });

    /**
     * A canonical-zero amount must also be rejected during partial updates.
     */
    test('update transaction fails when transaction amount is zero', () => {
        const { error } = updateTransactionSchema.validate({
            amount: '0',
        });

        expect(error).toBeDefined();
        expect(error.message).toContain('amount');
    });

    /**
     * Validates that validation succeeds when any optional field
     * (description, date, receiptUrl, location) is omitted during update.
     */
    test('update transaction validates even if any optional field is missing', () => {
        optionalFields.forEach(field => {
            const {[field]: removedField, ...inputWithoutField } = transactionData;
            const { error, value } = updateTransactionSchema.validate({...inputWithoutField});
            expect(error).toBeUndefined();
            expect(value).toBeDefined();
            expect(JSON.stringify(value)).not.toContain(JSON.stringify(field));
        })
    })

    /**
     * Validates that the type field rejects invalid transaction types during update.
     * Only uppercase INCOME and EXPENSE are accepted.
     */
    test('update transaction fails for invalid transaction type', () => {
        const invalidTransactionType = ['Income', 'Expense', 'income', 'expense'];
        invalidTransactionType.forEach(transType => {
            const { error } = updateTransactionSchema.validate({
                ...transactionData,
                type: transType
            });

            expect(error).toBeDefined();
            expect(error.message).toContain('type');
        });
    });

    /**
     * Validates that the type field accepts valid transaction types during update.
     * Only uppercase INCOME and EXPENSE are valid.
     */
    test('update transaction validates for valid transaction type [INCOME, EXPENSE]', () => {
        const validTransactionTypes = ['INCOME', 'EXPENSE'];
        validTransactionTypes.forEach(transType => {
            const { error, value } = updateTransactionSchema.validate({
                ...transactionData,
                type: transType
            });

            expect(error).toBeUndefined();
            expect(JSON.stringify(value)).toEqual(JSON.stringify({...transactionData, type: transType}));
        });
    });

    /**
     * Validates that the date field rejects invalid date formats during update.
     * Date must be a valid ISO date string.
     */
    test('update transaction fails invalid transaction date format', () => {
        const invalidDates = ['26/15/2026'];
        invalidDates.forEach(date => {
            const { error } = updateTransactionSchema.validate({
                ...transactionData,
                date: date
            });
            expect(error).toBeDefined();
            expect(error.message).toContain('date');
        });
    });

    /**
     * Validates that the description field has a maximum length of 500 characters during update.
     * Descriptions exceeding this limit should be rejected.
     */
    test('update transaction fails when description is more than 500 characters', () => {
        const { error } = updateTransactionSchema.validate({
            ...transactionData,
            description: 'This is some random text'.repeat(30)
        });
        expect(error).toBeDefined();
        expect(error.message).toContain('description');
    })

    /**
     * Validates that the receiptUrl field must be a valid URI during update.
     * Invalid URLs should be rejected.
     */
    test('update transaction fails if reciept url is not a valid uri', () => {
        const { error } = updateTransactionSchema.validate({
            ...transactionData,
            receiptUrl: 'welcome'
        });
        expect(error).toBeDefined();
        expect(error.message).toContain('receiptUrl');
    })

    /**
     * Validates that nullable optional fields can be explicitly cleared with
     * null, matching the nullable PostgreSQL columns they map to.
     */
    test('update transaction allows clearing nullable fields with null', () => {
        const { error, value } = updateTransactionSchema.validate({
            description: null,
            receiptUrl: null,
            location: null
        });

        expect(error).toBeUndefined();
        expect(value).toEqual({
            description: null,
            receiptUrl: null,
            location: null
        });
    });

    /**
     * Validates that an empty update payload is rejected so the endpoint never
     * performs a no-op write or reaches Prisma with an empty data object.
     */
    test('update transaction rejects an empty payload', () => {
        const { error } = updateTransactionSchema.validate({});

        expect(error).toBeDefined();
        expect(error.message).toContain('at least 1 key');
    });


});


/**
 * Bulk Create Schema Validation Tests
 *
 * Validates the bulkCreateSchema which accepts an array of transactions.
 * The array must contain between 1 and 100 transactions, each conforming
 * to the createTransactionSchema.
 *
 * @module transaction.validation.test
 */
describe('Bulk Create Schema Validation - bulkCreateSchema', () => {
    const validTransaction = {
        amount: 500.00,
        title: 'Monthly salary',
        type: 'INCOME',
        category: 'Salary',
        description: `My salary for the month of ${new Date().toISOString().split('T')}`,
        date: new Date().toISOString(),
        receiptUrl: 'http://localhost:800/api/reports/reciept.jpg',
        location: 'United Kingdom'
    }

    /**
     * Validates that a single valid transaction passes validation.
     */
    test('accepts a single valid transaction', () => {
        const { error } = bulkCreateSchema.validate({
            transactions: [validTransaction]
        });
        expect(error).toBeUndefined();
    })

    /**
     * Validates that multiple valid transactions pass validation.
     */
    test('accepts multiple valid transactions', () => {
        const { error } = bulkCreateSchema.validate({
            transactions: [validTransaction, validTransaction, validTransaction]
        });
        expect(error).toBeUndefined();
    });

    /**
     * Validates that the maximum of 100 transactions is accepted.
     */
    test('accepts upto 100 transactions', () => {
        const transactions = Array(100).fill(validTransaction);
        const { error } = bulkCreateSchema.validate({transactions});
        expect(error).toBeUndefined();
    })

    /**
     * Validates that the transactions field is required.
     */
    test('fails when transaction field is missing', () => {
        const { error } = bulkCreateSchema.validate({});
        expect(error).toBeDefined();
        expect(error.message).toContain('transactions');
    });

    /**
     * Validates that at least 1 transaction is required.
    */
    test('fails when transactions array is empty', () => {
        const { error } = bulkCreateSchema.validate({ transactions: [] });
        expect(error).toBeDefined();
        expect(error.message).toContain('transactions');
    });

    /**
     * Validates that the max limit of 100 transactions is enforced.
    */
    test('fails when exceeding 100 transactions', () => {
        const transactions = Array(101).fill(validTransaction);
        const { error } = bulkCreateSchema.validate({ transactions });
        expect(error).toBeDefined();
        expect(error.message).toContain('transactions');
    });

    /**
     * Validates that invalid transactions within the array are rejected.
    */
    test('fails when any transaction in the array is invalid', () => {
        const { error } = bulkCreateSchema.validate({
            transactions: [
                validTransaction,
                { amount: 'not-a-number' },
            ]
        });
        expect(error).toBeDefined();
    });

})
