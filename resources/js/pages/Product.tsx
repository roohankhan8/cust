import { Link } from '@inertiajs/react';
import { useState } from 'react';

import { Alert, Button, StoreShell } from '../components/StoreShell';
import { api, formatPrice, json, type Product } from '../lib/store-api';

export default function ProductPage({ product }: { product: Product }) {
    const [quantity, setQuantity] = useState(1);
    const [message, setMessage] = useState('');
    const [added, setAdded] = useState(false);

    async function addToBag() {
        setMessage('');
        setAdded(false);
        try {
            await api('/api/cart/items', json('POST', { product_id: product.id, quantity }));
            setAdded(true);
        } catch (error) {
            setMessage(error instanceof Error ? error.message : 'Please sign in to add this item.');
        }
    }

    return (
        <StoreShell>
            <div className="mx-auto max-w-7xl px-5 py-10 lg:px-8 lg:py-16">
                <Link href="/" className="text-sm font-semibold text-[#738074] hover:text-[#233b31]">
                    ← Back to the collection
                </Link>
                <div className="mt-8 grid gap-12 lg:grid-cols-2">
                    <div className="relative grid min-h-[340px] place-items-center overflow-hidden rounded-3xl bg-[#e3e4d9] sm:min-h-[520px]">
                        <div className="absolute inset-10 rounded-[42%] border border-[#233b31]/10" />
                        <div className="grid size-56 place-items-center rounded-full bg-white/60 shadow-[0_24px_75px_rgba(35,59,49,.18)] sm:size-72">
                            <span className="font-serif text-6xl text-[#315342]">
                                {product.name.slice(0, 2).toUpperCase()}
                            </span>
                        </div>
                        <span className="absolute bottom-6 left-6 rounded-full bg-white/80 px-4 py-2 text-xs font-bold uppercase tracking-widest text-[#536459]">
                            CarTrust selection
                        </span>
                    </div>
                    <div className="flex flex-col justify-center py-3">
                        <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#9c6840]">
                            Road-tested essentials
                        </p>
                        <h1 className="mt-4 font-serif text-4xl leading-tight text-[#233b31] sm:text-5xl">
                            {product.name}
                        </h1>
                        <p className="mt-5 text-2xl font-bold text-[#34483a]">{formatPrice(product.price_minor)}</p>
                        <p className="mt-6 max-w-xl leading-7 text-[#747d74]">
                            {product.description ||
                                'A reliable addition to your everyday drive, selected for quality and lasting usefulness.'}
                        </p>
                        <p className="mt-6 text-xs font-semibold uppercase tracking-widest text-[#8a9188]">
                            Item code · {product.sku}
                        </p>
                        <div className="mt-8 flex flex-wrap items-center gap-3">
                            <label className="sr-only" htmlFor="quantity">
                                Quantity
                            </label>
                            <input
                                id="quantity"
                                type="number"
                                min={1}
                                max={99}
                                value={quantity}
                                onChange={(event) =>
                                    setQuantity(Math.max(1, Math.min(99, Number(event.target.value) || 1)))
                                }
                                className="h-12 w-20 rounded-full border border-[#d8d8cf] bg-white px-4 text-center text-sm font-bold outline-none focus:border-[#496b53]"
                            />
                            <Button onClick={addToBag} className="px-7">
                                Add to bag
                            </Button>
                        </div>
                        {message && (
                            <div className="mt-5">
                                <Alert>
                                    {message}{' '}
                                    <Link href="/login" className="font-bold underline">
                                        Sign in
                                    </Link>
                                </Alert>
                            </div>
                        )}
                        {added && (
                            <div className="mt-5">
                                <Alert success>
                                    Added to your bag.{' '}
                                    <Link href="/cart" className="font-bold underline">
                                        View bag
                                    </Link>
                                </Alert>
                            </div>
                        )}
                        <div className="mt-10 grid grid-cols-2 gap-4 border-t border-[#e2e0d8] pt-6 text-xs text-[#777f76]">
                            <span>Secure checkout</span>
                            <span>Helpful local support</span>
                        </div>
                    </div>
                </div>
            </div>
        </StoreShell>
    );
}
