import { createInterface } from 'node:readline';

const totals = {
    cacheHits: 0,
    cacheMisses: 0,
    queries: 0,
    slowQueries: 0,
    fulfilmentsCompleted: 0,
    fulfilmentsFailed: 0,
    fulfilmentsCancelled: 0,
    timedCompletions: 0,
    requests: 0,
    clientErrors: 0,
    serverErrors: 0,
    jobs: 0,
    failedJobs: 0,
    retryingJobs: 0,
    ordersCreated: 0,
    checkoutReplays: 0,
    ordersConfirmed: 0,
    invalidLines: 0,
};
let elapsed = 0;
let maxMs = 0;
let queryMs = 0;
let maxQueryMs = 0;
let fulfilmentMs = 0;
let queueDepth = null;
let latestSample = -Infinity;
const validDuration = (ms) => Number.isFinite(ms) && ms >= 0;
for await (const line of createInterface({ input: process.stdin })) {
    if (!line.trim()) continue;
    let entry;
    try {
        entry = JSON.parse(line);
    } catch {
        totals.invalidLines++;
        continue;
    }
    const { target, message } = entry ?? {};
    const fields = entry?.fields ?? {};
    if (target === 'laravel::cache') {
        if (message === 'Cache hit') totals.cacheHits++;
        if (message === 'Cache missed') totals.cacheMisses++;
    } else if (target === 'app::queue_depth' && message === 'Queue sampled') {
        const { pending, delayed, reserved, approximate } = fields;
        const timestamp = Date.parse(entry.time);
        if (
            !Number.isFinite(timestamp) ||
            ![pending, delayed, reserved].every((value) => Number.isSafeInteger(value) && value >= 0) ||
            typeof approximate !== 'boolean'
        ) {
            totals.invalidLines++;
        } else if (timestamp >= latestSample) {
            latestSample = timestamp;
            queueDepth = { time: new Date(timestamp).toISOString(), pending, delayed, reserved, approximate };
        }
    } else if (target === 'laravel::request') {
        const { status, duration_ms: ms } = fields;
        if (!Number.isInteger(status) || status < 100 || status > 599 || !validDuration(ms)) {
            totals.invalidLines++;
            continue;
        }
        totals.requests++;
        elapsed += ms;
        maxMs = Math.max(maxMs, ms);
        if (status >= 500) totals.serverErrors++;
        else if (status >= 400) totals.clientErrors++;
    } else if (target === 'app::queries' && message === 'Query executed') {
        const ms = fields.duration_ms;
        if (!validDuration(ms)) {
            totals.invalidLines++;
            continue;
        }
        totals.queries++;
        queryMs += ms;
        maxQueryMs = Math.max(maxQueryMs, ms);
        if (ms >= 500) totals.slowQueries++;
    } else if (target === 'app::fulfilment' && message === 'Fulfilment ended') {
        const { outcome, duration_ms: ms } = fields;
        if (outcome === 'completed') {
            totals.fulfilmentsCompleted++;
            if (validDuration(ms)) {
                totals.timedCompletions++;
                fulfilmentMs += ms;
            } else if (ms != null) totals.invalidLines++;
        } else if (outcome === 'failed') totals.fulfilmentsFailed++;
        else if (outcome === 'cancelled') totals.fulfilmentsCancelled++;
        else totals.invalidLines++;
    } else if (target === 'laravel::queue' && message === 'Job processed') {
        totals.jobs++;
        if (fields.outcome === 'failed') totals.failedJobs++;
        if (fields.outcome === 'retrying') totals.retryingJobs++;
    } else if (target === 'app::http::handlers::orders') {
        if (message === 'Checkout completed') {
            if (fields.created === true) totals.ordersCreated++;
            if (fields.created === false) totals.checkoutReplays++;
        }
        if (message === 'Order confirmed') totals.ordersConfirmed++;
    }
}
const { requests, serverErrors } = totals;
const cacheReads = totals.cacheHits + totals.cacheMisses;
console.log(
    JSON.stringify(
        {
            ...totals,
            queueDepth,
            cacheHitRate: cacheReads ? totals.cacheHits / cacheReads : null,
            meanQueryMs: totals.queries ? queryMs / totals.queries : null,
            maxQueryMs: totals.queries ? maxQueryMs : null,
            meanFulfilmentMs: totals.timedCompletions ? fulfilmentMs / totals.timedCompletions : null,
            meanMs: requests ? elapsed / requests : null,
            maxMs: requests ? maxMs : null,
            serverErrorRate: requests ? serverErrors / requests : null,
        },
        null,
        2,
    ),
);
