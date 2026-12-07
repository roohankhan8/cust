import { Link } from '@inertiajs/react';
import { useEffect, useMemo, useState } from 'react';

import { Alert, PageIntro, StoreShell } from '../components/StoreShell';
import { api, cartChanged, formatPrice, json, loadCart, type Product } from '../lib/store-api';

type Line = Awaited<ReturnType<typeof loadCart>>[number];

export default function CartPage() {
    const [lines, setLines] = useState<Line[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const subtotal = useMemo(
        () =>
            lines.reduce(
                (total, line) => total + (line.product?.price_minor ?? line.item.unit_price_minor) * line.item.quantity,
                0,
            ),
        [lines],
    );

    async function refresh() {
        setLoading(true);
        try {
            setLines(await loadCart());
            setError('');
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : 'Sign in to view your bag.');
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        void refresh();
    }, []);

    async function setQuantity(id: number, quantity: number) {
        try {
            await api(`/api/cart/items/${id}`, json('PATCH', { quantity }));
            cartChanged();
            await refresh();
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : 'Could not update this item.');
        }
    }

    async function remove(id: number) {
        try {
            await api(`/api/cart/items/${id}`, { method: 'DELETE' });
            cartChanged();
            await refresh();
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : 'Could not remove this item.');
        }
    }

    return (
        <StoreShell>
            <div className="mx-auto max-w-7xl px-5 py-12 lg:px-8">
                <PageIntro
                    eyebrow="Your selection"
                    title="Your bag"
                    description="Take a moment to check your essentials before you head to checkout."
                />
                {error && (
                    <div className="mb-6">
                        <Alert>
                            {error}{' '}
                            <Link href="/login" className="font-bold underline">
                                Sign in
                            </Link>
                        </Alert>
                    </div>
                )}
                {loading ? (
                    <div className="rounded-2xl bg-white p-8 text-sm text-[#7c857d]">Loading your bag…</div>
                ) : lines.length ? (
                    <div className="grid gap-8 lg:grid-cols-[1fr_340px]">
                        <div className="space-y-3">
                            {lines.map(({ item, product }) => (
                                <CartLine
                                    key={item.id}
                                    item={item}
                                    product={product}
                                    onQuantity={setQuantity}
                                    onRemove={remove}
                                />
                            ))}
                        </div>
                        <aside className="h-fit rounded-3xl bg-white p-6 shadow-sm shadow-[#233b31]/5">
                            <h2 className="font-serif text-2xl text-[#233b31]">Order summary</h2>
                            <div className="mt-6 flex justify-between text-sm text-[#737c73]">
                                <span>Subtotal</span>
                                <span>{formatPrice(subtotal)}</span>
                            </div>
                            <div className="mt-3 flex justify-between text-sm text-[#737c73]">
                                <span>Shipping</span>
                                <span>Calculated later</span>
                            </div>
                            <div className="mt-5 border-t border-[#eeede7] pt-5">
                                <div className="flex justify-between font-bold text-[#233b31]">
                                    <span>Total</span>
                                    <span>{formatPrice(subtotal)}</span>
                                </div>
                                <p className="mt-2 text-xs text-[#8a928a]">Final pricing is confirmed at checkout.</p>
                            </div>
                            <Link
                                href="/checkout"
                                className="mt-6 block rounded-full bg-[#233b31] px-5 py-3.5 text-center text-sm font-bold text-white transition hover:bg-[#355444]"
                            >
                                Continue to checkout
                            </Link>
                            <Link
                                href="/"
                                className="mt-4 block text-center text-xs font-bold text-[#687568] hover:text-[#233b31]"
                            >
                                Continue shopping
                            </Link>
                        </aside>
                    </div>
                ) : (
                    <div className="rounded-3xl bg-white px-6 py-16 text-center">
                        <p className="font-serif text-2xl text-[#233b31]">Your bag is ready for something good.</p>
                        <p className="mt-2 text-sm text-[#7a8279]">Explore the collection and add a road essential.</p>
                        <Link
                            href="/"
                            className="mt-6 inline-block rounded-full bg-[#233b31] px-5 py-3 text-sm font-bold text-white"
                        >
                            Browse the collection
                        </Link>
                    </div>
                )}
            </div>
        </StoreShell>
    );
}

function CartLine({
    item,
    product,
    onQuantity,
    onRemove,
}: {
    item: Line['item'];
    product: Product | undefined;
    onQuantity: (id: number, quantity: number) => void;
    onRemove: (id: number) => void;
}) {
    return (
        <article className="flex flex-col gap-4 rounded-2xl bg-white p-4 sm:flex-row sm:items-center">
            <div className="grid size-24 shrink-0 place-items-center rounded-xl bg-[#e5e7dc] font-serif text-2xl text-[#315342]">
                {product?.name.slice(0, 2).toUpperCase() ?? 'CT'}
            </div>
            <div className="min-w-0 flex-1">
                <Link href={`/products/${item.product_id}`} className="font-bold text-[#29372e] hover:text-[#587360]">
                    {product?.name ?? 'Product'}
                </Link>
                <p className="mt-1 text-xs text-[#899088]">
                    {formatPrice(product?.price_minor ?? item.unit_price_minor)} each
                </p>
            </div>
            <div className="flex items-center justify-between gap-4 sm:justify-end">
                <div className="flex items-center gap-2 rounded-full border border-[#e5e3dc] px-2 py-1">
                    <button
                        aria-label="Decrease quantity"
                        onClick={() => item.quantity > 1 && onQuantity(item.id, item.quantity - 1)}
                        className="grid size-7 place-items-center rounded-full hover:bg-[#f0efe9]"
                    >
                        −
                    </button>
                    <span className="w-5 text-center text-sm font-bold">{item.quantity}</span>
                    <button
                        aria-label="Increase quantity"
                        onClick={() => onQuantity(item.id, item.quantity + 1)}
                        className="grid size-7 place-items-center rounded-full hover:bg-[#f0efe9]"
                    >
                        +
                    </button>
                </div>
                <span className="min-w-20 text-right text-sm font-extrabold text-[#233b31]">
                    {formatPrice((product?.price_minor ?? item.unit_price_minor) * item.quantity)}
                </span>
                <button
                    onClick={() => onRemove(item.id)}
                    className="text-xs font-semibold text-[#9b6253] hover:underline"
                >
                    Remove
                </button>
            </div>
        </article>
    );
}
