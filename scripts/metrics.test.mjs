import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';

function report(lines) {
    const input = lines.map((line) => (typeof line === 'string' ? line : JSON.stringify(line))).join('\n');
    return JSON.parse(execFileSync(process.execPath, ['scripts/metrics.mjs'], { input }));
}

test('counts completed requests and separates client and server errors', () => {
    const rows = [200, 404, 503].map((status, i) => ({
        target: 'laravel::request',
        fields: { status, duration_ms: i * 2.5 },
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
        ...['failed', 'retrying', 'succeeded'].map((outcome) => ({
            target: 'laravel::queue',
            message: 'Job processed',
            fields: { outcome },
        })),
        ...[true, false].map((created) => ({ target, message: 'Checkout completed', fields: { created } })),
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
    const result = report([
        'broken',
        { target: 'laravel::request' },
        { target: 'laravel::request', fields: { status: 200, duration_ms: -1 } },
    ]);
    assert.equal(result.invalidLines, 3);
    assert.equal(result.meanMs, null);
    assert.equal(result.maxMs, null);
    assert.equal(result.serverErrorRate, null);
});

test('measures database time and flags queries taking at least 500 ms', () => {
    const rows = [0.25, 500, 999.75, -1, 'bad'].map((duration_ms) => ({
        target: 'app::queries',
        message: 'Query executed',
        fields: { duration_ms },
    }));
    const result = report(rows);
    assert.equal(result.queries, 3);
    assert.equal(result.slowQueries, 2);
    assert.equal(result.meanQueryMs, 500);
    assert.equal(result.maxQueryMs, 999.75);
    assert.equal(result.invalidLines, 2);
});

test('counts terminal fulfilment outcomes even when run history is missing', () => {
    const rows = [
        { outcome: 'completed', duration_ms: 1000 },
        { outcome: 'completed', duration_ms: 3000 },
        { outcome: 'failed', duration_ms: 50 },
        { outcome: 'cancelled' },
        { outcome: 'completed' },
        { outcome: 'retrying' },
    ].map((fields) => ({ target: 'app::fulfilment', message: 'Fulfilment ended', fields }));
    const result = report(rows);
    assert.equal(result.fulfilmentsCompleted, 3);
    assert.equal(result.fulfilmentsFailed, 1);
    assert.equal(result.fulfilmentsCancelled, 1);
    assert.equal(result.timedCompletions, 2);
    assert.equal(result.meanFulfilmentMs, 2000);
    assert.equal(result.invalidLines, 1);
    assert.equal(result.meanQueryMs, null);
    assert.equal(result.maxQueryMs, null);
    assert.equal(report([]).meanFulfilmentMs, null);
});

test('counts cache reads without exposing cache keys or counting writes', () => {
    const rows = ['Cache hit', 'Cache missed', 'Cache hit', 'Cache written'].map((message) => ({
        target: 'laravel::cache',
        message,
        fields: { key: 'private-key' },
    }));
    const result = report(rows);
    assert.equal(result.cacheHits, 2);
    assert.equal(result.cacheMisses, 1);
    assert.equal(result.cacheHitRate, 2 / 3);
    assert.equal(JSON.stringify(result).includes('private-key'), false);
    assert.equal(report([]).cacheHitRate, null);
});

test('keeps the newest valid queue snapshot across unordered input', () => {
    const sample = (time, pending) => ({
        time,
        target: 'app::queue_depth',
        message: 'Queue sampled',
        fields: { pending, delayed: 2, reserved: 1, approximate: false },
    });
    const latest = '2026-12-14T08:30:00.000Z';
    const result = report([
        sample(latest, 0),
        sample('2026-12-14T08:25:00Z', 3),
        sample('2026-12-14T08:35:00Z', -1),
        sample('bad', 4),
    ]);
    assert.deepEqual(result.queueDepth, { time: latest, pending: 0, delayed: 2, reserved: 1, approximate: false });
    assert.equal(result.invalidLines, 2);
    assert.equal(report([]).queueDepth, null);
});
