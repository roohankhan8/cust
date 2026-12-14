import { Link } from '@inertiajs/react';
import { useEffect, useState } from 'react';

import { Alert, PageIntro, StoreShell } from '../components/StoreShell';
import { api, formatPrice, json, type Order, type OrderItem } from '../lib/store-api';

interface Details {
    order: Order;
    items: OrderItem[];
}

export default function OrdersPage({ orderId = null }: { orderId?: number | null }) {
    const [orders, setOrders] = useState<Order[]>([]);
    const [details, setDetails] = useState<Details | null>(null);
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        let active = true;
        const load = async () => {
            try {
                if (orderId !== null) {
                    const result = await api<Details>(`/api/orders/${orderId}`);
                    if (active) setDetails(result);
                } else {
                    const result = await api<Order[]>('/api/orders');
                    if (active) setOrders(result);
                }
            } catch (cause) {
                if (active) setError(cause instanceof Error ? cause.message : 'Please sign in to view your orders.');
            } finally {
                if (active) setLoading(false);
            }
        };
        void load();
        return () => {
            active = false;
        };
    }, [orderId]);

    return (
        <StoreShell>
            <div className="mx-auto max-w-6xl px-5 py-12 lg:px-8">
                <PageIntro
                    eyebrow={orderId !== null ? 'Order details' : 'Your account'}
                    title={orderId !== null ? 'Your order' : 'Order history'}
                    description={
                        orderId !== null
                            ? 'Your order progress and item details, all in one place.'
                            : 'A clear view of what you have ordered and where it is in its journey.'
                    }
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
                    <p className="text-sm text-[#7c857d]">Loading your orders…</p>
                ) : orderId !== null ? (
                    details &&
                    details.order.id === orderId && (
                        <OrderDetail key={orderId} details={details} onChange={setDetails} />
                    )
                ) : orders.length ? (
                    <div className="space-y-3">
                        {orders.map((order) => (
                            <Link
                                key={order.id}
                                href={`/orders/${order.id}`}
                                className="flex flex-col gap-4 rounded-2xl bg-white p-5 transition hover:shadow-md sm:flex-row sm:items-center sm:justify-between"
                            >
                                <div>
                                    <p className="text-xs font-semibold uppercase tracking-widest text-[#8b938a]">
                                        Order number
                                    </p>
                                    <p className="mt-1 font-bold text-[#29372e]">{order.order_number}</p>
                                </div>
                                <div>
                                    <p className="text-xs font-semibold uppercase tracking-widest text-[#8b938a]">
                                        Status
                                    </p>
                                    <p className="mt-1 text-sm font-semibold capitalize text-[#395843]">
                                        {order.status}
                                    </p>
                                </div>
                                <div>
                                    <p className="text-xs font-semibold uppercase tracking-widest text-[#8b938a]">
                                        Total
                                    </p>
                                    <p className="mt-1 font-bold text-[#29372e]">{formatPrice(order.total_minor)}</p>
                                </div>
                                <span aria-hidden="true" className="text-xl text-[#8b938a]">
                                    →
                                </span>
                            </Link>
                        ))}
                    </div>
                ) : (
                    <div className="rounded-3xl bg-white px-6 py-16 text-center">
                        <p className="font-serif text-2xl text-[#233b31]">Your order history starts here.</p>
                        <p className="mt-2 text-sm text-[#7a8279]">Find something useful for your next journey.</p>
                        <Link
                            href="/"
                            className="mt-6 inline-block rounded-full bg-[#233b31] px-5 py-3 text-sm font-bold text-white"
                        >
                            Explore the collection
                        </Link>
                    </div>
                )}
            </div>
        </StoreShell>
    );
}

function OrderDetail({
    details: { order, items },
    onChange,
}: {
    details: Details;
    onChange: (details: Details) => void;
}) {
    const [confirming, setConfirming] = useState(false);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    async function cancelOrder() {
        setSaving(true);
        setError('');
        try {
            const updated = await api<Order>(`/api/orders/${order.id}/cancel`, json('POST'));
            onChange({ order: updated, items });
        } catch {
            setError('Cancellation could not be verified. Refresh this page to check the current order status.');
        } finally {
            setSaving(false);
        }
    }
    const progress: Order['status'][] = ['pending', 'confirmed', 'processing', 'shipped', 'delivered'];
    const active = progress.indexOf(order.status);
    return (
        <div className="grid gap-8 lg:grid-cols-[1fr_320px]">
            <div className="space-y-6">
                <section className="rounded-3xl bg-white p-6 sm:p-8">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                        <div>
                            <p className="text-xs font-bold uppercase tracking-widest text-[#8b938a]">Order number</p>
                            <h2 className="mt-2 text-lg font-bold text-[#29372e]">{order.order_number}</h2>
                        </div>
                        <span className="rounded-full bg-[#e6ede3] px-4 py-2 text-xs font-bold capitalize text-[#36563e]">
                            {order.status}
                        </span>
                    </div>
                    {active >= 0 && (
                        <div className="mt-10 grid grid-cols-5">
                            {progress.map((status, index) => (
                                <div key={status} className="relative text-center">
                                    <span
                                        className={`relative z-10 mx-auto grid size-7 place-items-center rounded-full text-[10px] font-bold ${index <= active ? 'bg-[#315342] text-white' : 'bg-[#ecebe5] text-[#929991]'}`}
                                    >
                                        {index < active ? '✓' : String(index + 1).padStart(2, '0')}
                                    </span>
                                    <p
                                        className={`mt-3 text-[10px] capitalize sm:text-xs ${index <= active ? 'font-bold text-[#395843]' : 'text-[#929991]'}`}
                                    >
                                        {status}
                                    </p>
                                    {index < progress.length - 1 && (
                                        <span
                                            className={`absolute left-1/2 top-3.5 h-px w-full ${index < active ? 'bg-[#315342]' : 'bg-[#e4e3dc]'}`}
                                        />
                                    )}
                                </div>
                            ))}
                        </div>
                    )}
                </section>
                <section className="rounded-3xl bg-white p-6 sm:p-8">
                    <h2 className="font-serif text-2xl text-[#233b31]">Items in your order</h2>
                    <div className="mt-5 divide-y divide-[#eeede7]">
                        {items.map((item) => (
                            <div key={item.id} className="flex items-center justify-between gap-4 py-4">
                                <div>
                                    <p className="font-bold text-[#29372e]">{item.product_name}</p>
                                    <p className="mt-1 text-xs text-[#8a928a]">
                                        {item.sku} · Qty {item.quantity}
                                    </p>
                                </div>
                                <span className="text-sm font-bold text-[#233b31]">
                                    {formatPrice(item.line_total_minor)}
                                </span>
                            </div>
                        ))}
                    </div>
                </section>
            </div>
            <aside className="h-fit rounded-3xl bg-[#e9e8df] p-6">
                <h2 className="font-serif text-2xl text-[#233b31]">Summary</h2>
                <div className="mt-6 flex justify-between text-sm text-[#737c73]">
                    <span>Subtotal</span>
                    <span>{formatPrice(order.subtotal_minor)}</span>
                </div>
                <div className="mt-4 flex justify-between border-t border-[#d7d7ce] pt-4 font-bold text-[#233b31]">
                    <span>Total</span>
                    <span>{formatPrice(order.total_minor)}</span>
                </div>
                <p className="mt-4 text-xs leading-5 text-[#7d857c]">Currency: {order.currency}</p>
                {order.status === 'pending' && (
                    <div className="mt-6 border-t border-[#d7d7ce] pt-4 text-sm">
                        {confirming ? (
                            <>
                                <p>Cancel this entire order? This cannot be undone.</p>
                                <div className="mt-3 flex flex-wrap gap-4">
                                    <button
                                        disabled={saving}
                                        onClick={() => void cancelOrder()}
                                        className="font-bold text-red-800 disabled:opacity-50"
                                    >
                                        {saving ? 'Cancelling…' : 'Yes, cancel order'}
                                    </button>
                                    <button
                                        disabled={saving}
                                        onClick={() => setConfirming(false)}
                                        className="underline"
                                    >
                                        Keep order
                                    </button>
                                </div>
                            </>
                        ) : (
                            <button className="font-bold text-red-800 underline" onClick={() => setConfirming(true)}>
                                Cancel order
                            </button>
                        )}
                        {error && (
                            <p role="alert" className="mt-3 text-red-800">
                                {error}
                            </p>
                        )}
                    </div>
                )}
                {order.status === 'cancelled' && (
                    <p role="status" className="mt-4 text-sm">
                        This order was cancelled.
                    </p>
                )}
                <Link href="/orders" className="mt-6 block text-sm font-bold text-[#405c48] underline">
                    All orders
                </Link>
            </aside>
        </div>
    );
}
