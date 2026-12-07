import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';

function report(lines) {
    const input = lines.map(line => typeof line === 'string' ? line : JSON.stringify(line)).join('\n');
    return JSON.parse(execFileSync(process.execPath, ['scripts/metrics.mjs'], { input }));
}

test('counts completed requests and separates client and server errors', () => {
    const rows = [200, 404, 503].map((status, i) => ({
        target: 'laravel::request', fields: { status, duration_ms: i * 2.5 },
    }));
    const result = report([...rows, { target: 'other', fields: rows[0].fields }]);
    assert.equal(result.requests, 3);
    assert.equal(result.clientErrors, 1);
    assert.equal(result.serverErrors, 1);
    assert.equal(result.serverErrorRate, 1 / 3);
    assert.equal(result.meanMs, 2.5);
    assert.equal(result.maxMs, 5);
});

test('separates retries from terminal failures and new orders', () => {
    const target = 'app::http::handlers::orders';
    const result = report([
        ...['failed', 'retrying', 'succeeded'].map(outcome => ({
            target: 'laravel::queue', message: 'Job processed', fields: { outcome },
        })),
        ...[true, false].map(created => ({ target, message: 'Checkout completed', fields: { created } })),
        { target, message: 'Order confirmed', fields: { order_id: 42 } },
    ]);
    assert.equal(result.jobs, 3);
    assert.equal(result.failedJobs, 1);
    assert.equal(result.retryingJobs, 1);
    assert.equal(result.ordersCreated, 1);
    assert.equal(result.checkoutReplays, 1);
    assert.equal(result.ordersConfirmed, 1);
});

test('invalid data does not produce a misleading zero latency or error rate', () => {
    const result = report(['broken', { target: 'laravel::request' }, { target: 'laravel::request', fields: { status: 200, duration_ms: -1 } }]);
    assert.equal(result.invalidLines, 3);
    assert.equal(result.meanMs, null);
    assert.equal(result.maxMs, null);
    assert.equal(result.serverErrorRate, null);
});
