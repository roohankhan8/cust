import { Link, router } from '@inertiajs/react';
import { useState } from 'react';

import { Alert, Button, StoreShell } from '../components/StoreShell';
import { api, json } from '../lib/store-api';

export default function AuthPage({ mode }: { mode: 'login' | 'register' }) {
    const registering = mode === 'register';
    const [name, setName] = useState('');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [confirmation, setConfirmation] = useState('');
    const [error, setError] = useState('');
    const [processing, setProcessing] = useState(false);

    async function submit(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setProcessing(true);
        setError('');
        try {
            await api(
                `/api/${registering ? 'register' : 'login'}`,
                json(
                    'POST',
                    registering ? { name, email, password, password_confirmation: confirmation } : { email, password },
                ),
            );
            router.visit('/');
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : 'Please review your details and try again.');
            setProcessing(false);
        }
    }

    return (
        <StoreShell>
            <div className="mx-auto grid min-h-[70vh] max-w-7xl place-items-center px-5 py-12 lg:px-8">
                <div className="grid w-full max-w-4xl overflow-hidden rounded-3xl bg-white shadow-[0_20px_80px_rgba(35,59,49,.08)] md:grid-cols-[.85fr_1.15fr]">
                    <div className="relative hidden min-h-[500px] flex-col justify-between overflow-hidden bg-[#233b31] p-9 text-white md:flex">
                        <div className="absolute -bottom-24 -right-24 size-80 rounded-full border border-white/15" />
                        <div className="absolute -bottom-12 -right-12 size-56 rounded-full border border-[#d9a56c]/35" />
                        <span className="relative text-xs font-bold uppercase tracking-[.2em] text-[#e0b27d]">
                            CarTrust account
                        </span>
                        <div className="relative">
                            <p className="font-serif text-4xl leading-tight">
                                Your next
                                <br />
                                journey starts here.
                            </p>
                            <p className="mt-4 max-w-xs text-sm leading-6 text-white/65">
                                Save your bag, follow your orders, and get back to what matters: the drive.
                            </p>
                        </div>
                        <span className="relative text-xs tracking-widest text-white/50">GO FAR. FEEL READY.</span>
                    </div>
                    <div className="p-7 sm:p-10 md:p-12">
                        <p className="text-xs font-bold uppercase tracking-[.2em] text-[#9c6840]">
                            {registering ? 'Start your account' : 'Welcome back'}
                        </p>
                        <h1 className="mt-3 font-serif text-4xl text-[#233b31]">
                            {registering ? 'Join the journey' : 'Sign in'}
                        </h1>
                        <p className="mt-3 text-sm leading-6 text-[#7a8279]">
                            {registering
                                ? 'Create an account to save your bag and keep track of every order.'
                                : 'Pick up right where you left off.'}
                        </p>
                        {error && (
                            <div className="mt-6">
                                <Alert>{error}</Alert>
                            </div>
                        )}
                        <form onSubmit={submit} className="mt-7 space-y-4">
                            {registering && (
                                <Field label="Your name" value={name} onChange={setName} autoComplete="name" />
                            )}
                            <Field
                                label="Email address"
                                type="email"
                                value={email}
                                onChange={setEmail}
                                autoComplete="email"
                            />
                            <Field
                                label="Password"
                                type="password"
                                value={password}
                                onChange={setPassword}
                                autoComplete={registering ? 'new-password' : 'current-password'}
                            />
                            {registering && (
                                <Field
                                    label="Confirm password"
                                    type="password"
                                    value={confirmation}
                                    onChange={setConfirmation}
                                    autoComplete="new-password"
                                />
                            )}
                            <Button disabled={processing} className="mt-2 w-full">
                                {processing ? 'Please wait…' : registering ? 'Create account' : 'Sign in to CarTrust'}
                            </Button>
                        </form>
                        <p className="mt-6 text-center text-sm text-[#7a8279]">
                            {registering ? 'Already have an account?' : 'New to CarTrust?'}{' '}
                            <Link
                                href={registering ? '/login' : '/register'}
                                className="font-bold text-[#315342] underline underline-offset-4"
                            >
                                {registering ? 'Sign in' : 'Create an account'}
                            </Link>
                        </p>
                    </div>
                </div>
            </div>
        </StoreShell>
    );
}

function Field({
    label,
    value,
    onChange,
    type = 'text',
    autoComplete,
}: {
    label: string;
    value: string;
    onChange: (value: string) => void;
    type?: string;
    autoComplete: string;
}) {
    return (
        <label className="block text-xs font-bold text-[#4f5d52]">
            {label}
            <input
                required
                type={type}
                autoComplete={autoComplete}
                value={value}
                onChange={(event) => onChange(event.target.value)}
                className="mt-2 h-12 w-full rounded-xl border border-[#e2e1d9] bg-[#fbfaf7] px-4 text-sm font-normal text-[#26372d] outline-none transition placeholder:text-[#a6aaa3] focus:border-[#66806a]"
            />
        </label>
    );
}
