export interface Product {
    id: number;
    category_id: number;
    name: string;
    slug: string;
    description: string | null;
    price_minor: number;
    sku: string;
    is_active: boolean;
}

export interface Category {
    id: number;
    name: string;
    slug: string;
    description: string | null;
}

export interface User {
    id: number;
    name: string;
    email: string;
    role: 'customer' | 'administrator' | 'support';
}

export interface CartItem {
    id: number;
    cart_id: number;
    product_id: number;
    quantity: number;
    unit_price_minor: number;
}

export interface Order {
    id: number;
    user_id: number;
    order_number: string;
    status: 'pending' | 'confirmed' | 'processing' | 'shipped' | 'delivered' | 'cancelled';
    subtotal_minor: number;
    total_minor: number;
    currency: string;
}

export interface OrderItem {
    id: number;
    product_name: string;
    sku: string;
    quantity: number;
    unit_price_minor: number;
    line_total_minor: number;
}

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
    const headers = new Headers(init.headers);
    headers.set('Accept', 'application/json');
    if (init.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');

    const response = await fetch(path, {
        ...init,
        credentials: 'same-origin',
        headers,
    });

    if (response.status === 204) return undefined as T;
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
        const validation = body.errors && Object.values(body.errors as Record<string, string[]>).flat()[0];
        throw new Error(validation || body.message || 'Something went wrong. Please try again.');
    }
    return body as T;
}

export const formatPrice = (minor: number) =>
    new Intl.NumberFormat('en-PK', { style: 'currency', currency: 'PKR', maximumFractionDigits: 0 }).format(
        minor / 100,
    );

export const json = (method: string, data?: unknown): RequestInit => ({
    method,
    ...(data === undefined ? {} : { body: JSON.stringify(data) }),
});

export async function loadCart() {
    const cart = await api<{ items: CartItem[] }>('/api/cart');
    const response = await api<Product[] | { data?: Product[] }>('/api/products');
    const products = Array.isArray(response) ? response : (response.data ?? []);
    return cart.items.map((item) => ({ item, product: products.find((product) => product.id === item.product_id) }));
}

export function cartChanged() {
    if (typeof window !== 'undefined') window.dispatchEvent(new Event('cartrust:cart-changed'));
}
