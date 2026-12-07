import { createInterface } from 'node:readline';

const totals = {
    requests: 0, clientErrors: 0, serverErrors: 0,
    jobs: 0, failedJobs: 0, retryingJobs: 0,
    ordersCreated: 0, checkoutReplays: 0, ordersConfirmed: 0, invalidLines: 0,
};
let elapsed = 0;
let maxMs = 0;
for await (const line of createInterface({ input: process.stdin })) {
    if (!line.trim()) continue;
    let entry;
    try {
        entry = JSON.parse(line);
    } catch {
        totals.invalidLines++;
        continue;
    }
    const { target, message, fields } = entry ?? {};
    if (!fields && target !== 'laravel::request') continue;
    if (target === 'laravel::request') {
        const { status, duration_ms: ms } = fields ?? {};
        if (!Number.isInteger(status) || status < 100 || status > 599 || !Number.isFinite(ms) || ms < 0) {
            totals.invalidLines++;
            continue;
        }
        totals.requests++;
        elapsed += ms;
        maxMs = Math.max(maxMs, ms);
        if (status >= 500) totals.serverErrors++;
        else if (status >= 400) totals.clientErrors++;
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
console.log(JSON.stringify({
    ...totals,
    meanMs: requests ? elapsed / requests : null,
    maxMs: requests ? maxMs : null,
    serverErrorRate: requests ? serverErrors / requests : null,
}, null, 2));
