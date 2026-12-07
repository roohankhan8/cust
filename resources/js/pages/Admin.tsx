import { useEffect, useState, type FormEvent } from 'react';

import { Alert, Button, PageIntro, StoreShell } from '../components/StoreShell';
import { api, formatPrice, json, type Category, type Order, type Product, type User } from '../lib/store-api';

interface Inventory {
    product_id: number;
    quantity_available: number;
}
type Paged<T> = T[] | { data?: T[] };
const unwrap = <T,>(value: Paged<T>) => (Array.isArray(value) ? value : (value.data ?? []));

export default function Admin() {
    const [products, setProducts] = useState<Product[]>([]);
    const [categories, setCategories] = useState<Category[]>([]);
    const [orders, setOrders] = useState<Order[]>([]);
    const [users, setUsers] = useState<User[]>([]);
    const [inventory, setInventory] = useState<Inventory[]>([]);
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');
    const [loading, setLoading] = useState(true);
    const [categoryName, setCategoryName] = useState('');
    const [productName, setProductName] = useState('');
    const [sku, setSku] = useState('');
    const [price, setPrice] = useState('');
    const [categoryId, setCategoryId] = useState('');
    const [stock, setStock] = useState<Record<number, string>>({});

    async function refresh() {
        setLoading(true);
        try {
            const [productData, categoryData, orderData, userData, inventoryData] = await Promise.all([
                api<Paged<Product>>('/api/admin/products'),
                api<Category[]>('/api/admin/categories'),
                api<Order[]>('/api/admin/orders'),
                api<User[]>('/api/admin/users'),
                api<Inventory[]>('/api/admin/inventory'),
            ]);
            setProducts(unwrap(productData));
            setCategories(categoryData);
            setOrders(orderData);
            setUsers(userData);
            setInventory(inventoryData);
            setError('');
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : 'Admin access is required to view this dashboard.');
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        void refresh();
    }, []);

    async function saveCategory(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        await action(async () => {
            await api('/api/admin/categories', json('POST', { name: categoryName, slug: slugify(categoryName) }));
            setCategoryName('');
            setNotice('Category added.');
            await refresh();
        });
    }

    async function saveProduct(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        await action(async () => {
            await api(
                '/api/admin/products',
                json('POST', {
                    name: productName,
                    slug: slugify(productName),
                    category_id: Number(categoryId),
                    sku,
                    price_minor: Math.round(Number(price) * 100),
                }),
            );
            setProductName('');
            setSku('');
            setPrice('');
            setNotice('Product added.');
            await refresh();
        });
    }

    async function saveStock(productId: number) {
        await action(async () => {
            await api(
                `/api/admin/inventory/${productId}`,
                json('PATCH', { quantity_available: Number(stock[productId]) }),
            );
            setNotice('Inventory updated.');
            await refresh();
        });
    }

    async function advanceOrder(order: Order) {
        const actionPath =
            order.status === 'pending' ? 'confirmation' : order.status === 'processing' ? 'shipment' : 'delivery';
        await action(async () => {
            await api(`/api/admin/orders/${order.id}/${actionPath}`, { method: 'POST', body: '{}' });
            setNotice(
                actionPath === 'confirmation'
                    ? 'Order confirmed.'
                    : actionPath === 'shipment'
                      ? 'Shipment recorded.'
                      : 'Delivery event recorded.',
            );
            await refresh();
        });
    }

    async function changeRole(user: User, role: User['role']) {
        await action(async () => {
            await api(`/api/admin/users/${user.id}/role`, json('PATCH', { role }));
            setNotice(`${user.name}'s role updated.`);
            await refresh();
        });
    }

    async function archive(product: Product) {
        await action(async () => {
            await api(`/api/admin/products/${product.id}`, { method: 'DELETE' });
            setNotice(`${product.name} archived.`);
            await refresh();
        });
    }

    async function action(work: () => Promise<void>) {
        setError('');
        setNotice('');
        try {
            await work();
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : 'The change could not be saved.');
        }
    }

    const pendingOrders = orders.filter((order) => order.status === 'pending').length;

    return (
        <StoreShell>
            <div className="mx-auto max-w-7xl px-5 py-12 lg:px-8">
                <PageIntro
                    eyebrow="CarTrust operations"
                    title="Admin dashboard"
                    description="Keep the catalogue tidy, inventory accurate, and orders moving."
                />
                {error && (
                    <div className="mb-5">
                        <Alert>{error}</Alert>
                    </div>
                )}
                {notice && (
                    <div className="mb-5">
                        <Alert success>{notice}</Alert>
                    </div>
                )}
                {loading ? (
                    <div className="rounded-2xl bg-white p-8 text-sm text-[#7c857d]">Loading store operations…</div>
                ) : error ? null : (
                    <>
                        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                            <Metric
                                label="Active products"
                                value={String(products.filter((product) => product.is_active).length).padStart(2, '0')}
                            />
                            <Metric label="Categories" value={String(categories.length).padStart(2, '0')} />
                            <Metric label="Orders" value={String(orders.length).padStart(2, '0')} />
                            <Metric label="Need confirmation" value={String(pendingOrders).padStart(2, '0')} accent />
                        </div>

                        <section className="mt-10 grid gap-6 lg:grid-cols-2">
                            <div className="rounded-3xl bg-white p-6">
                                <div className="flex items-start justify-between">
                                    <div>
                                        <p className="text-xs font-bold uppercase tracking-widest text-[#9c6840]">
                                            Catalogue
                                        </p>
                                        <h2 className="mt-2 font-serif text-2xl text-[#233b31]">Add a category</h2>
                                    </div>
                                    <span className="text-2xl text-[#c7c8bc]">＋</span>
                                </div>
                                <form onSubmit={saveCategory} className="mt-5 flex gap-3">
                                    <input
                                        required
                                        value={categoryName}
                                        onChange={(event) => setCategoryName(event.target.value)}
                                        placeholder="e.g. Touring essentials"
                                        className="min-w-0 flex-1 rounded-xl border border-[#e2e1d9] bg-[#fbfaf7] px-4 py-3 text-sm outline-none focus:border-[#66806a]"
                                    />
                                    <Button className="shrink-0">Add</Button>
                                </form>
                            </div>
                            <div className="rounded-3xl bg-white p-6">
                                <p className="text-xs font-bold uppercase tracking-widest text-[#9c6840]">
                                    New arrival
                                </p>
                                <h2 className="mt-2 font-serif text-2xl text-[#233b31]">Add a product</h2>
                                <form onSubmit={saveProduct} className="mt-5 grid gap-3 sm:grid-cols-2">
                                    <input
                                        required
                                        value={productName}
                                        onChange={(event) => setProductName(event.target.value)}
                                        placeholder="Product name"
                                        className="rounded-xl border border-[#e2e1d9] bg-[#fbfaf7] px-4 py-3 text-sm outline-none focus:border-[#66806a]"
                                    />
                                    <input
                                        required
                                        value={sku}
                                        onChange={(event) => setSku(event.target.value)}
                                        placeholder="SKU"
                                        className="rounded-xl border border-[#e2e1d9] bg-[#fbfaf7] px-4 py-3 text-sm outline-none focus:border-[#66806a]"
                                    />
                                    <select
                                        required
                                        value={categoryId}
                                        onChange={(event) => setCategoryId(event.target.value)}
                                        className="rounded-xl border border-[#e2e1d9] bg-[#fbfaf7] px-4 py-3 text-sm text-[#58655a] outline-none focus:border-[#66806a]"
                                    >
                                        <option value="">Choose a category</option>
                                        {categories.map((item) => (
                                            <option key={item.id} value={item.id}>
                                                {item.name}
                                            </option>
                                        ))}
                                    </select>
                                    <input
                                        required
                                        type="number"
                                        min="0"
                                        step="1"
                                        value={price}
                                        onChange={(event) => setPrice(event.target.value)}
                                        placeholder="Price in PKR"
                                        className="rounded-xl border border-[#e2e1d9] bg-[#fbfaf7] px-4 py-3 text-sm outline-none focus:border-[#66806a]"
                                    />
                                    <Button className="sm:col-span-2">Create product</Button>
                                </form>
                            </div>
                        </section>

                        <section className="mt-10 rounded-3xl bg-white p-6 sm:p-8">
                            <div className="flex flex-wrap items-end justify-between gap-3">
                                <div>
                                    <p className="text-xs font-bold uppercase tracking-widest text-[#9c6840]">
                                        On the shelf
                                    </p>
                                    <h2 className="mt-2 font-serif text-2xl text-[#233b31]">Products & inventory</h2>
                                </div>
                                <span className="text-xs text-[#8a928a]">{products.length} products</span>
                            </div>
                            <div className="mt-5 divide-y divide-[#eeede7]">
                                {products.map((product) => {
                                    const quantity = inventory.find(
                                        (item) => item.product_id === product.id,
                                    )?.quantity_available;
                                    return (
                                        <div
                                            key={product.id}
                                            className="grid gap-3 py-4 sm:grid-cols-[1fr_130px_120px_auto] sm:items-center"
                                        >
                                            <div>
                                                <p className="font-bold text-[#29372e]">{product.name}</p>
                                                <p className="mt-1 text-xs text-[#8a928a]">
                                                    {product.sku} · {formatPrice(product.price_minor)}
                                                    {!product.is_active && ' · archived'}
                                                </p>
                                            </div>
                                            <p className="text-xs text-[#788176]">Stock {quantity ?? 'not set'}</p>
                                            <input
                                                type="number"
                                                min="0"
                                                value={stock[product.id] ?? ''}
                                                onChange={(event) =>
                                                    setStock({ ...stock, [product.id]: event.target.value })
                                                }
                                                placeholder="Set stock"
                                                aria-label={`Stock for ${product.name}`}
                                                className="w-full rounded-lg border border-[#e2e1d9] px-3 py-2 text-sm outline-none focus:border-[#66806a]"
                                            />
                                            <div className="flex gap-3">
                                                <button
                                                    onClick={() => void saveStock(product.id)}
                                                    className="text-xs font-bold text-[#315342] hover:underline"
                                                >
                                                    Save stock
                                                </button>
                                                {product.is_active && (
                                                    <button
                                                        onClick={() => void archive(product)}
                                                        className="text-xs font-semibold text-[#9b6253] hover:underline"
                                                    >
                                                        Archive
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </section>

                        <section className="mt-10 grid gap-6 lg:grid-cols-[1.1fr_.9fr]">
                            <div className="rounded-3xl bg-[#233b31] p-6 text-white sm:p-8">
                                <div className="flex items-end justify-between">
                                    <div>
                                        <p className="text-xs font-bold uppercase tracking-widest text-[#e0b27d]">
                                            Fulfilment
                                        </p>
                                        <h2 className="mt-2 font-serif text-2xl">Orders in motion</h2>
                                    </div>
                                    <span className="text-xs text-white/50">{orders.length} total</span>
                                </div>
                                <div className="mt-5 space-y-3">
                                    {orders.slice(0, 8).map((order) => (
                                        <div
                                            key={order.id}
                                            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white/8 p-4"
                                        >
                                            <div>
                                                <p className="text-sm font-bold">{order.order_number}</p>
                                                <p className="mt-1 text-xs capitalize text-white/60">
                                                    {order.status} · {formatPrice(order.total_minor)}
                                                </p>
                                            </div>
                                            {actionFor(order.status) && (
                                                <button
                                                    onClick={() => void advanceOrder(order)}
                                                    className="rounded-full bg-[#d9a56c] px-4 py-2 text-xs font-extrabold text-[#233b31] hover:bg-[#e6bd91]"
                                                >
                                                    {actionFor(order.status)}
                                                </button>
                                            )}
                                        </div>
                                    ))}
                                    {orders.length === 0 && (
                                        <p className="py-8 text-sm text-white/60">New orders will appear here.</p>
                                    )}
                                </div>
                            </div>
                            <div className="rounded-3xl bg-white p-6 sm:p-8">
                                <p className="text-xs font-bold uppercase tracking-widest text-[#9c6840]">People</p>
                                <h2 className="mt-2 font-serif text-2xl text-[#233b31]">Accounts & roles</h2>
                                <div className="mt-5 divide-y divide-[#eeede7]">
                                    {users.map((user) => (
                                        <div
                                            key={user.id}
                                            className="flex flex-wrap items-center justify-between gap-3 py-3"
                                        >
                                            <div>
                                                <p className="text-sm font-bold text-[#29372e]">{user.name}</p>
                                                <p className="mt-1 text-xs text-[#8a928a]">{user.email}</p>
                                            </div>
                                            <select
                                                value={user.role}
                                                onChange={(event) =>
                                                    void changeRole(user, event.target.value as User['role'])
                                                }
                                                aria-label={`Role for ${user.name}`}
                                                className="rounded-full border border-[#e2e1d9] bg-[#fbfaf7] px-3 py-2 text-xs font-semibold capitalize text-[#58655a]"
                                            >
                                                <option value="customer">Customer</option>
                                                <option value="support">Support</option>
                                                <option value="administrator">Administrator</option>
                                            </select>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </section>
                    </>
                )}
            </div>
        </StoreShell>
    );
}

function Metric({ label, value, accent = false }: { label: string; value: string; accent?: boolean }) {
    return (
        <div className={`rounded-2xl p-5 ${accent ? 'bg-[#d9a56c] text-[#233b31]' : 'bg-white text-[#233b31]'}`}>
            <p className="text-xs font-semibold text-current/65">{label}</p>
            <p className="mt-3 font-serif text-4xl">{value}</p>
        </div>
    );
}

function actionFor(status: Order['status']) {
    if (status === 'pending') return 'Confirm order';
    if (status === 'processing') return 'Record shipment';
    if (status === 'shipped') return 'Record delivery';
    return '';
}

function slugify(value: string) {
    return value
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
}
