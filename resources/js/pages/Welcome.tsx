import { Link } from '@inertiajs/react';
import { useMemo, useState } from 'react';

import { StoreShell } from '../components/StoreShell';
import { formatPrice, type Category, type Product } from '../lib/store-api';

interface Props {
    products: Product[];
    categories: Category[];
}

export default function Welcome({ products, categories }: Props) {
    const [category, setCategory] = useState<number | null>(null);
    const [search, setSearch] = useState('');
    const visibleProducts = useMemo(
        () =>
            products.filter(
                (product) =>
                    (category === null || product.category_id === category) &&
                    `${product.name} ${product.description ?? ''} ${product.sku}`
                        .toLowerCase()
                        .includes(search.toLowerCase()),
            ),
        [products, category, search],
    );

    return (
        <StoreShell>
            <section className="relative overflow-hidden bg-[#233b31] text-[#f7f6f2]">
                <div className="absolute -right-24 -top-40 size-[34rem] rounded-full border border-white/10" />
                <div className="absolute -right-8 -top-24 size-[23rem] rounded-full border border-white/10" />
                <div className="absolute right-[18%] top-16 size-3 rounded-full bg-[#d9a56c] shadow-[0_0_50px_15px_rgba(217,165,108,.2)]" />
                <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-5 py-16 sm:py-24 lg:grid-cols-[1.05fr_.95fr] lg:px-8 lg:py-28">
                    <div className="max-w-xl">
                        <p className="mb-5 flex items-center gap-3 text-xs font-bold uppercase tracking-[0.22em] text-[#e0b27d]">
                            <span className="h-px w-8 bg-[#d9a56c]" /> The road is yours
                        </p>
                        <h1 className="font-serif text-5xl leading-[1.04] tracking-tight sm:text-7xl">
                            Good gear.
                            <br />
                            <span className="text-[#d9a56c]">Longer journeys.</span>
                        </h1>
                        <p className="mt-6 max-w-md text-base leading-7 text-white/70">
                            Carefully chosen automotive essentials, made easy to find and ready for the miles ahead.
                        </p>
                        <a
                            href="#catalogue"
                            className="mt-8 inline-flex items-center gap-3 rounded-full bg-[#d9a56c] px-6 py-3.5 text-sm font-extrabold text-[#233b31] transition hover:bg-[#e6bd91]"
                        >
                            Explore the collection <span aria-hidden="true">↘</span>
                        </a>
                    </div>
                    <div className="relative mx-auto hidden aspect-square w-full max-w-[28rem] place-items-center lg:grid">
                        <div className="absolute inset-8 rotate-12 rounded-[42%] border border-white/15" />
                        <div className="absolute inset-16 -rotate-6 rounded-[42%] border border-[#d9a56c]/35" />
                        <div className="relative grid size-64 place-items-center rounded-[2.8rem] bg-gradient-to-br from-[#c9b49b] via-[#8d8d76] to-[#3a5645] shadow-2xl shadow-black/30 rotate-[-8deg]">
                            <div className="grid size-44 place-items-center rounded-full border-[14px] border-[#e8e0d4]/80 bg-[#25382e] shadow-inner">
                                <div className="grid size-24 place-items-center rounded-full border border-[#d9a56c]/60 text-[#d9a56c]">
                                    <span className="font-serif text-4xl">CT</span>
                                </div>
                            </div>
                            <span className="absolute -bottom-4 -right-7 rounded-full bg-[#f7f6f2] px-4 py-2 text-[11px] font-black uppercase tracking-[.18em] text-[#233b31] shadow-xl">
                                Drive with confidence
                            </span>
                        </div>
                        <span className="absolute left-4 top-14 font-serif text-xl italic text-white/50">
                            road tested
                        </span>
                    </div>
                </div>
            </section>

            <section id="catalogue" className="mx-auto max-w-7xl px-5 py-16 lg:px-8 lg:py-20">
                <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
                    <div>
                        <p className="mb-3 text-xs font-bold uppercase tracking-[0.2em] text-[#9c6840]">
                            The collection
                        </p>
                        <h2 className="font-serif text-4xl text-[#233b31]">Made for your kind of drive</h2>
                    </div>
                    <label className="flex w-full items-center gap-3 rounded-full border border-[#deddd5] bg-white px-4 py-3 sm:max-w-xs">
                        <svg aria-hidden="true" className="size-4 text-[#7b857d]" viewBox="0 0 24 24" fill="none">
                            <circle cx="10.8" cy="10.8" r="6.8" stroke="currentColor" strokeWidth="1.8" />
                            <path d="m16 16 4.3 4.3" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                        </svg>
                        <input
                            value={search}
                            onChange={(event) => setSearch(event.target.value)}
                            placeholder="Search the collection"
                            className="w-full bg-transparent text-sm outline-none placeholder:text-[#9a9f98]"
                            aria-label="Search products"
                        />
                    </label>
                </div>

                {categories.length > 0 && (
                    <div className="mt-8 flex flex-wrap gap-2" aria-label="Filter products by category">
                        <button
                            onClick={() => setCategory(null)}
                            className={`rounded-full px-4 py-2 text-xs font-bold transition ${category === null ? 'bg-[#233b31] text-white' : 'bg-white text-[#6f786f] hover:bg-[#e9e8e1]'}`}
                        >
                            Everything
                        </button>
                        {categories.map((item) => (
                            <button
                                key={item.id}
                                onClick={() => setCategory(item.id)}
                                className={`rounded-full px-4 py-2 text-xs font-bold transition ${category === item.id ? 'bg-[#233b31] text-white' : 'bg-white text-[#6f786f] hover:bg-[#e9e8e1]'}`}
                            >
                                {item.name}
                            </button>
                        ))}
                    </div>
                )}

                {visibleProducts.length ? (
                    <div className="mt-8 grid gap-x-6 gap-y-8 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                        {visibleProducts.map((product, index) => {
                            const categoryName =
                                categories.find((item) => item.id === product.category_id)?.name ?? 'Road essentials';
                            return (
                                <Link key={product.id} href={`/products/${product.id}`} className="group">
                                    <div
                                        className={`relative mb-4 grid aspect-[1.22] place-items-center overflow-hidden rounded-2xl ${index % 4 === 0 ? 'bg-[#e3e4d9]' : index % 4 === 1 ? 'bg-[#e9ded0]' : index % 4 === 2 ? 'bg-[#dfe7e2]' : 'bg-[#e5e1d9]'}`}
                                    >
                                        <div className="absolute inset-5 rounded-[42%] border border-[#233b31]/10 transition duration-500 group-hover:rotate-12 group-hover:scale-105" />
                                        <div className="grid size-32 place-items-center rounded-full bg-white/60 shadow-[0_20px_55px_rgba(35,59,49,.12)] transition duration-300 group-hover:-translate-y-1 group-hover:shadow-[0_25px_60px_rgba(35,59,49,.18)]">
                                            <span className="font-serif text-3xl text-[#315342]">
                                                {product.name.slice(0, 2).toUpperCase()}
                                            </span>
                                        </div>
                                        <span className="absolute left-4 top-4 rounded-full bg-white/80 px-3 py-1.5 text-[10px] font-bold uppercase tracking-widest text-[#536459]">
                                            {categoryName}
                                        </span>
                                    </div>
                                    <div className="flex items-start justify-between gap-3">
                                        <div>
                                            <h3 className="font-bold text-[#28352d] group-hover:text-[#56735d]">
                                                {product.name}
                                            </h3>
                                            <p className="mt-1 line-clamp-2 text-sm leading-5 text-[#81877f]">
                                                {product.description || 'Reliable essentials for the road.'}
                                            </p>
                                        </div>
                                        <span className="shrink-0 text-sm font-extrabold text-[#233b31]">
                                            {formatPrice(product.price_minor)}
                                        </span>
                                    </div>
                                </Link>
                            );
                        })}
                    </div>
                ) : (
                    <div className="mt-10 rounded-2xl border border-dashed border-[#d7d6ce] px-6 py-16 text-center text-sm text-[#767e76]">
                        No products match that search. Try another name or category.
                    </div>
                )}
            </section>

            <section className="mx-auto max-w-7xl px-5 pb-16 lg:px-8">
                <div className="grid gap-5 rounded-3xl bg-[#e9e8df] p-7 sm:grid-cols-3 sm:p-9">
                    <Feature number="01" title="Chosen with care" text="A focused range of useful, dependable gear." />
                    <Feature
                        number="02"
                        title="Clear from the start"
                        text="See the price before it reaches your bag."
                    />
                    <Feature
                        number="03"
                        title="Ready when you are"
                        text="A straightforward checkout, built around you."
                    />
                </div>
            </section>
        </StoreShell>
    );
}

function Feature({ number, title, text }: { number: string; title: string; text: string }) {
    return (
        <div className="flex gap-4">
            <span className="font-serif text-lg text-[#a16f46]">{number}</span>
            <div>
                <h3 className="text-sm font-bold text-[#233b31]">{title}</h3>
                <p className="mt-1 text-sm leading-5 text-[#777f76]">{text}</p>
            </div>
        </div>
    );
}
