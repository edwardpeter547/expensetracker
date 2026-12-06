/**
 * Behavioural tests for the Planning budgets create form.
 *
 * These mount the real `BudgetsScreen` and exercise category selection, money
 * parsing, period mapping, saving state, and error handling through the same
 * `onCreate` seam the route uses.
 */

import { act, create } from 'react-test-renderer';
import { Text, TextInput, TouchableOpacity } from 'react-native';
import type { ReactElement } from 'react';
import i18n from '@/i18n';
import BudgetsScreen from '@/components/planning/BudgetsScreen';
import type { Category } from '@/types/transaction';

jest.mock('@expo/vector-icons', () => {
    const Ionicons = () => null;
    Ionicons.displayName = 'Ionicons';
    return { Ionicons };
});

jest.mock('react-native-safe-area-context', () => ({
    useSafeAreaInsets: () => ({ top: 47, bottom: 34, left: 0, right: 0 }),
}));

const CATEGORIES: Category[] = [
    { id: 'sys.food', name: 'Food', icon: 'restaurant-outline', isSystem: true, userId: null },
    { id: 'sys.transport', name: 'Transport', icon: 'car-outline', isSystem: true, userId: null },
];

/** Flush queued microtasks so pending state updates settle inside `act`. */
const flush = async (): Promise<void> => {
    await Promise.resolve();
    await Promise.resolve();
};

/**
 * Mount the screen inside an `act` scope.
 *
 * @param element - The element to mount.
 * @returns The mounted test renderer.
 */
const render = (element: ReactElement): ReturnType<typeof create> => {
    let tree: ReturnType<typeof create>;
    act(() => {
        tree = create(element);
    });
    return tree!;
};

/** Find a touchable by its accessibility label and invoke its `onPress`. */
const pressLabel = async (tree: ReturnType<typeof create>, label: string): Promise<void> => {
    const node = tree.root.findByProps({ accessibilityLabel: label });
    await act(async () => {
        node.props.onPress();
        await flush();
    });
};

/**
 * Find a pressable ancestor of the rendered label text.
 *
 * `TouchableOpacity` is a composite component whose `onPress` lives on the
 * composite instance rather than the host `View` it renders, so the search
 * walks up from the label's host `Text` until it reaches that composite.
 *
 * @param node - The host text node.
 * @returns The pressable instance, or null.
 */
const findPressable = (node: { props: { onPress?: () => void }; parent?: unknown } | null): { props: { onPress: () => void } } | null => {
    let current = node as { props: { onPress?: () => void }; parent?: unknown } | null;
    while (current) {
        if (typeof current.props?.onPress === 'function') {
            return current as { props: { onPress: () => void } };
        }
        current = current.parent as typeof current | undefined;
    }
    return null;
};

/** Find the create-submit button by its rendered label and invoke `onPress`. */
const pressButtonLabel = async (
    tree: ReturnType<typeof create>,
    label: string,
): Promise<void> => {
    const text = tree.root
        .findAllByType(Text)
        .find((node) => node.props.children === label);
    expect(text).toBeDefined();
    const pressable = findPressable(text! as unknown as { props: { onPress?: () => void }; parent?: unknown });
    expect(pressable).not.toBeNull();
    await act(async () => {
        pressable!.props.onPress();
        await flush();
    });
};

/** Concatenate every visible string in a rendered tree. */
const allText = (tree: ReturnType<typeof create>): string =>
    tree.root
        .findAllByType(Text)
        .map((node) => node.props.children)
        .flat(Infinity)
        .filter((child): child is string => typeof child === 'string')
        .join('\n');

/** Standard screen props with overrides for the fields under test. */
const screenProps = (
    onCreate: jest.Mock,
    overrides: Record<string, unknown> = {},
) => ({
    budgets: [],
    loading: false,
    error: null,
    currency: 'GBP',
    language: 'en',
    notice: null,
    categories: CATEGORIES,
    categoriesLoading: false,
    categoriesError: null,
    onBack: jest.fn(),
    onRetry: jest.fn(),
    onRetryCategories: jest.fn(),
    onSelectBudget: jest.fn(),
    onCreate,
    ...overrides,
});

describe('Planning budgets create form', () => {
    /** Open the create modal by tapping the outlined list button. */
    const openCreate = async (tree: ReturnType<typeof create>): Promise<void> => {
        await pressButtonLabel(tree, '＋ Create New Budget');
    };

    /** Open the category dropdown and choose one of its options. */
    const selectCategory = async (
        tree: ReturnType<typeof create>,
        categoryName: string,
    ): Promise<void> => {
        await pressLabel(tree, 'Budget category');
        await pressLabel(tree, categoryName);
    };

    it('renders loaded categories in the create modal', async () => {
        const tree = render(<BudgetsScreen {...screenProps(jest.fn(async () => undefined))} />);
        await openCreate(tree);

        await pressLabel(tree, 'Budget category');
        expect(tree.root.findByProps({ accessibilityLabel: 'Food' })).toBeDefined();
        expect(tree.root.findByProps({ accessibilityLabel: 'Transport' })).toBeDefined();
    });

    /**
     * Selecting a readable category must submit the backend category id, not
     * the display name.
     */
    it('submits the selected category id with the parsed amount', async () => {
        const onCreate = jest.fn(async () => undefined);
        const tree = render(<BudgetsScreen {...screenProps(onCreate)} />);
        await openCreate(tree);

        await selectCategory(tree, 'Food');
        await act(async () => {
            tree.root.findByType(TextInput).props.onChangeText('500.50');
            await flush();
        });
        await pressButtonLabel(tree, 'Create Budget');

        expect(onCreate).toHaveBeenCalledTimes(1);
        expect(onCreate).toHaveBeenCalledWith({
            categoryId: 'sys.food',
            amount: '500.50',
            currency: 'GBP',
            period: 'MONTHLY',
            startDate: undefined,
            endDate: undefined,
        });
    });

    /** The amount must keep its exact decimal value without rounding. */
    it('preserves exact decimal precision', async () => {
        const onCreate = jest.fn(async () => undefined);
        const tree = render(<BudgetsScreen {...screenProps(onCreate)} />);
        await openCreate(tree);

        await selectCategory(tree, 'Food');
        await act(async () => {
            tree.root.findByType(TextInput).props.onChangeText('1234.9999');
            await flush();
        });
        await pressButtonLabel(tree, 'Create Budget');

        expect(onCreate).toHaveBeenCalledWith(
            expect.objectContaining({ amount: '1234.9999' }),
        );
    });

    /** An empty or non-positive amount must never reach the data source. */
    it('rejects an empty amount without submitting', async () => {
        const onCreate = jest.fn(async () => undefined);
        const tree = render(<BudgetsScreen {...screenProps(onCreate)} />);
        await openCreate(tree);

        await selectCategory(tree, 'Food');
        await pressButtonLabel(tree, 'Create Budget');

        expect(onCreate).not.toHaveBeenCalled();
        expect(allText(tree)).toContain('Enter a valid amount greater than zero');
    });

    /** A category is required and is validated before submission. */
    it('rejects submission without a selected category', async () => {
        const onCreate = jest.fn(async () => undefined);
        const tree = render(<BudgetsScreen {...screenProps(onCreate)} />);
        await openCreate(tree);

        await act(async () => {
            tree.root.findByType(TextInput).props.onChangeText('100');
            await flush();
        });
        await pressButtonLabel(tree, 'Create Budget');

        expect(onCreate).not.toHaveBeenCalled();
        expect(allText(tree)).toContain('Select a category');
    });

    /** The selected period is forwarded as the backend enum value. */
    it('maps the selected period to the backend enum', async () => {
        const onCreate = jest.fn(async () => undefined);
        const tree = render(<BudgetsScreen {...screenProps(onCreate)} />);
        await openCreate(tree);

        await selectCategory(tree, 'Food');
        await act(async () => {
            tree.root.findByType(TextInput).props.onChangeText('100');
            await flush();
        });
        await pressLabel(tree, 'Yearly');
        await pressButtonLabel(tree, 'Create Budget');

        expect(onCreate).toHaveBeenCalledWith(
            expect.objectContaining({ period: 'YEARLY' }),
        );
    });

    /**
     * While a request is pending the button shows the saving label and repeat
     * taps are ignored, preventing duplicate budget records.
     */
    it('enters a saving state and prevents duplicate submissions', async () => {
        let resolveCreate!: () => void;
        const onCreate = jest.fn(
            () =>
                new Promise<void>((resolve) => {
                    resolveCreate = resolve;
                }),
        );
        const tree = render(<BudgetsScreen {...screenProps(onCreate)} />);
        await openCreate(tree);

        await selectCategory(tree, 'Food');
        await act(async () => {
            tree.root.findByType(TextInput).props.onChangeText('100');
            await flush();
        });

        await pressButtonLabel(tree, 'Create Budget');
        expect(onCreate).toHaveBeenCalledTimes(1);
        expect(allText(tree)).toContain('Saving…');

        await pressButtonLabel(tree, 'Saving…');
        expect(onCreate).toHaveBeenCalledTimes(1);

        await act(async () => {
            resolveCreate();
            await flush();
        });
    });

    /**
     * A failed create must keep the entered values and surface the server
     * error instead of closing the modal as if creation succeeded.
     */
    it('preserves entered values and shows a duplicate-budget error', async () => {
        const onCreate = jest.fn(async () => {
            throw new Error('A budget already exists for this category and period');
        });
        const tree = render(<BudgetsScreen {...screenProps(onCreate)} />);
        await openCreate(tree);

        await selectCategory(tree, 'Food');
        await act(async () => {
            tree.root.findByType(TextInput).props.onChangeText('500.50');
            await flush();
        });
        await pressButtonLabel(tree, 'Create Budget');

        expect(onCreate).toHaveBeenCalledTimes(1);
        expect(allText(tree)).toContain('A budget already exists for this category and period');
        expect(tree.root.findByType(TextInput).props.value).toBe('500.50');
        expect(tree.root.findAllByType(TouchableOpacity).length).toBeGreaterThan(0);
        expect(allText(tree)).toContain('Create Budget');
    });

    /**
     * A budget with real spending must render readable localised labels and a
     * non-zero utilisation percentage rather than leaking catalogue keys.
     */
    it('renders localised spending labels and a non-zero percentage', () => {
        expect(i18n.isInitialized).toBe(true);
        const onCreate = jest.fn(async () => undefined);
        const tree = render(
            <BudgetsScreen
                {...screenProps(onCreate, {
                    budgets: [
                        {
                            id: 'b1',
                            categoryId: 'sys.shopping',
                            name: 'Shopping',
                            spent: 50,
                            limit: 500,
                            icon: 'cart-outline',
                            color: '#F06B3A',
                            bg: '#FDEAE1',
                        },
                    ],
                })}
            />,
        );

        const text = allText(tree);
        expect(text).toContain('spent of');
        expect(text).toContain('left');
        expect(text).not.toContain('spentOfLabel');
        expect(text).not.toContain('leftLabel');
        expect(text).toContain('10%');
    });
});
