import { Link, router } from '@inertiajs/react';
import { type ReactNode, useEffect, useState } from 'react';

import { api, type CartItem, type User } from '../lib/store-api';

export function StoreShell({ children }: { children: ReactNode }) {
    const [user, setUser] = useState<User | null>(null);
    const [cartCount, setCartCount] = useState(0);

    useEffect(() => {
        let active = true;
        const refresh = async () => {
            try {
                const value = await api<User>('/api/me');
                if (!active) return;
                setUser(value);
                const { items } = await api<{ items: CartItem[] }>('/api/cart');
                if (active) setCartCount(items.reduce((count, item) => count + item.quantity, 0));
            } catch {
                if (active) {
                    setUser(null);
                    setCartCount(0);
                }
            }
        };
        void refresh();
        window.addEventListener('cartrust:cart-changed', refresh);
        return () => {
            active = false;
            window.removeEventListener('cartrust:cart-changed', refresh);
        };
    }, []);

    async function logout() {
        await api('/api/logout', { method: 'POST', body: '{}' });
        setUser(null);
        router.visit('/');
    }

    return (
        <div className="min-h-screen bg-[#f7f6f2] text-[#20251f]">
            <div className="bg-[#233b31] px-4 py-2 text-center text-xs font-medium tracking-wide text-white/90">
                Thoughtful gear for the road ahead <span className="mx-2 text-[#d5a66b]">·</span> Secure checkout, local
                support
            </div>
            <header className="sticky top-0 z-20 border-b border-[#e8e6df] bg-[#f7f6f2]/95 backdrop-blur">
                <div className="mx-auto flex max-w-7xl items-center justify-between gap-6 px-5 py-4 lg:px-8">
                    <Link href="/" className="flex items-center gap-3" aria-label="CarTrust home">
                        <span className="grid size-10 place-items-center rounded-xl bg-[#d9a56c] text-sm font-black text-[#20362c]">
                            CT
                        </span>
                        <span className="text-lg font-black tracking-[0.16em]">CARTRUST</span>
                    </Link>
                    <nav
                        className="hidden items-center gap-8 text-sm font-semibold text-[#69716a] md:flex"
                        aria-label="Main navigation"
                    >
                        <Link href="/" className="transition hover:text-[#1d3a2d]">
                            Shop
                        </Link>
                        {user && (
                            <Link href="/orders" className="transition hover:text-[#1d3a2d]">
                                My orders
                            </Link>
                        )}
                        {user && user.role !== 'customer' && (
                            <Link href="/admin" className="transition hover:text-[#1d3a2d]">
                                Admin
                            </Link>
                        )}
                    </nav>
                    <div className="flex items-center gap-3">
                        {user ? (
                            <button
                                onClick={logout}
                                className="hidden text-sm font-semibold text-[#69716a] hover:text-[#1d3a2d] sm:block"
                            >
                                Sign out
                            </button>
                        ) : (
                            <Link
                                href="/login"
                                className="hidden text-sm font-semibold text-[#69716a] hover:text-[#1d3a2d] sm:block"
                            >
                                Sign in
                            </Link>
                        )}
                        <Link
                            href="/cart"
                            className="flex items-center gap-2 rounded-full border border-[#dad8d0] bg-white px-4 py-2 text-sm font-bold transition hover:border-[#233b31]"
                        >
                            <CartIcon /> <span>Bag</span>
                            {cartCount > 0 && (
                                <span className="grid size-5 place-items-center rounded-full bg-[#d9a56c] text-[11px]">
                                    {cartCount}
                                </span>
                            )}
                        </Link>
                    </div>
                </div>
            </header>
            <main>{children}</main>
            <footer className="mt-20 border-t border-[#e8e6df] bg-[#eeede7]">
                <div className="mx-auto flex max-w-7xl flex-col gap-3 px-5 py-8 text-xs text-[#70786f] sm:flex-row sm:items-center sm:justify-between lg:px-8">
                    <span className="font-bold tracking-[0.15em] text-[#34463a]">CARTRUST</span>
                    <span>Built for the miles that matter.</span>
                    <span>© {new Date().getFullYear()} CarTrust</span>
                </div>
            </footer>
        </div>
    );
}

export function PageIntro({ eyebrow, title, description }: { eyebrow: string; title: string; description?: string }) {
    return (
        <div className="mb-9 max-w-2xl">
            <p className="mb-3 text-xs font-bold uppercase tracking-[0.2em] text-[#9c6840]">{eyebrow}</p>
            <h1 className="font-serif text-4xl tracking-tight text-[#233b31] sm:text-5xl">{title}</h1>
            {description && <p className="mt-4 text-base leading-7 text-[#70786f]">{description}</p>}
        </div>
    );
}

export function Button({ children, className = '', ...props }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
    return (
        <button
            className={`rounded-full bg-[#233b31] px-5 py-3 text-sm font-bold text-white transition hover:bg-[#355444] disabled:cursor-not-allowed disabled:opacity-50 ${className}`}
            {...props}
        >
            {children}
        </button>
    );
}

export function Alert({ children, success = false }: { children: ReactNode; success?: boolean }) {
    return (
        <p
            role="status"
            className={`rounded-xl px-4 py-3 text-sm ${success ? 'bg-[#e4efe6] text-[#28533c]' : 'bg-[#fae9e4] text-[#9a392a]'}`}
        >
            {children}
        </p>
    );
}

export function CartIcon() {
    return (
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className="size-4">
            <path
                d="M3 4h2l2.4 11.1a2 2 0 0 0 2 1.6h7.8a2 2 0 0 0 1.9-1.4L21 8H6"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
            />
            <circle cx="10" cy="20" r="1" fill="currentColor" />
            <circle cx="18" cy="20" r="1" fill="currentColor" />
        </svg>
    );
}
