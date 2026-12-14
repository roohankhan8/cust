import { Link, router } from '@inertiajs/react';
import { useEffect, useMemo, useRef, useState } from 'react';

import { Alert, Button, PageIntro, StoreShell } from '../components/StoreShell';
import { api, formatPrice, loadCart } from '../lib/store-api';

type Line = Awaited<ReturnType<typeof loadCart>>[number];

export default function Checkout() {
    const [lines, setLines] = useState<Line[]>([]);
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(true);
    const [processing, setProcessing] = useState(false);
    const checkoutKey = useRef<string | null>(null);
    const subtotal = useMemo(
        () =>
            lines.reduce(
                (total, line) => total + (line.product?.price_minor ?? line.item.unit_price_minor) * line.item.quantity,
                0,
            ),
        [lines],
    );

    useEffect(() => {
        void loadCart()
            .then(setLines)
            .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : 'Sign in to continue.'))
            .finally(() => setLoading(false));
    }, []);

    async function placeOrder(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setProcessing(true);
        setError('');
        try {
            checkoutKey.current ??= crypto.randomUUID();
            const order = await api<{ id: number }>('/api/checkout', {
                method: 'POST',
                headers: { 'Idempotency-Key': checkoutKey.current },
            });
            router.visit(`/orders/${order.id}`);
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : 'We could not place your order.');
            setProcessing(false);
        }
    }

    return (
        <StoreShell>
            <div className="mx-auto max-w-6xl px-5 py-12 lg:px-8">
                <PageIntro
                    eyebrow="Almost there"
                    title="Checkout"
                    description="Review your order before placing it. Your total is recalculated from current prices when you submit."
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
                    <p className="text-sm text-[#7c857d]">Loading your order…</p>
                ) : lines.length === 0 ? (
                    <div className="rounded-3xl bg-white p-10 text-center">
                        <p className="font-serif text-2xl text-[#233b31]">Your bag is empty.</p>
                        <Link href="/" className="mt-5 inline-block text-sm font-bold underline">
                            Return to the collection
                        </Link>
                    </div>
                ) : (
                    <div className="grid gap-8 lg:grid-cols-[1fr_360px]">
                        <div className="space-y-3">
                            {lines.map(({ item, product }) => (
                                <div key={item.id} className="flex items-center gap-4 rounded-2xl bg-white p-4">
                                    <div className="grid size-14 shrink-0 place-items-center rounded-xl bg-[#e5e7dc] font-serif text-xl text-[#315342]">
                                        {product?.name.slice(0, 2).toUpperCase() ?? 'CT'}
                                    </div>
                                    <div className="min-w-0 flex-1">
                                        <p className="truncate text-sm font-bold text-[#29372e]">
                                            {product?.name ?? 'Product'}
                                        </p>
                                        <p className="mt-1 text-xs text-[#899088]">Quantity {item.quantity}</p>
                                    </div>
                                    <span className="text-sm font-bold text-[#233b31]">
                                        {formatPrice((product?.price_minor ?? item.unit_price_minor) * item.quantity)}
                                    </span>
                                </div>
                            ))}
                        </div>
                        <form
                            onSubmit={placeOrder}
                            className="h-fit rounded-3xl bg-white p-6 shadow-sm shadow-[#233b31]/5"
                        >
                            <h2 className="font-serif text-2xl text-[#233b31]">Summary</h2>
                            <div className="mt-6 flex justify-between text-sm text-[#737c73]">
                                <span>Subtotal</span>
                                <span>{formatPrice(subtotal)}</span>
                            </div>
                            <div className="mt-3 flex justify-between text-sm text-[#737c73]">
                                <span>Delivery</span>
                                <span>Arranged after confirmation</span>
                            </div>
                            <div className="mt-5 border-t border-[#eeede7] pt-5">
                                <div className="flex justify-between font-bold text-[#233b31]">
                                    <span>Order total</span>
                                    <span>{formatPrice(subtotal)}</span>
                                </div>
                            </div>
                            <Button disabled={processing} className="mt-6 w-full">
                                {processing ? 'Placing order…' : 'Place order'}
                            </Button>
                            <p className="mt-4 text-center text-xs leading-5 text-[#8a928a]">
                                By placing your order, you confirm your bag is correct. Payment and delivery details
                                will be arranged separately.
                            </p>
                        </form>
                    </div>
                )}
            </div>
        </StoreShell>
    );
}
