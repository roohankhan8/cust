## Storefront operations

See the [staging release guide](deploy/README.md) for image verification, database backups, HTTPS, smoke tests and rollback.

### Dependency checks

Run `npm audit --audit-level=high` and `cargo audit --deny yanked` from the repository root. Install the Rust checker with `cargo install cargo-audit --locked --version 0.23.0`. CI checks the committed lockfiles on pushes and pull requests.

### Checkout retries

The checkout page reuses its idempotency key if a submission fails and the customer tries again on the same page. The server scopes the key to the signed-in customer and omits it from order responses. Reloading the page starts a new attempt. Check order history after a lost response before placing a fresh order.

### Order cancellation and history

Run `cargo run -- migrate` before starting the updated web and queue processes. The new `order_status_changes` table records subsequent transitions only. Each row includes the previous and new state, reason, timestamp, and acting user ID. A null user ID indicates an automated workflow step.

Customers can cancel their own pending orders from the order details page or with `POST /api/orders/{order_id}/cancel`. The server locks the order and restores all quantities in one transaction. Repeating a successful cancellation returns the cancelled order without restoring stock again. Another customer's order returns 404. An order that has reached confirmation returns 409.

### Monitoring

The health endpoint is `GET /up`. Use the response header `X-Request-Id` to find the matching JSON log entries under `request.id`.

To collect request and job summaries, set these environment variables for both the web server and queue workers, then restart them. An existing `RUST_LOG` overrides `LOG_LEVEL`.

```dotenv
LOG_FORMAT=json
LOG_CHANNEL=stderr
LOG_LEVEL=info,laravel::request=debug,laravel::queue=debug
```

From the project root, pipe newline-delimited JSON from a single observation window into the report. Include each event once across server and worker logs. Keep raw logs private.

```powershell
Get-Content .\web.jsonl, .\worker.jsonl, .\scheduler.jsonl | node scripts/metrics.mjs
node --test scripts/metrics.test.mjs
```

Use only the log files you collected. The report gives mean and maximum request duration in milliseconds. The server error rate is the fraction of completed requests with a 5xx response. Client errors include 499 disconnects. Missing request samples produce null timings and rates. Check `invalidLines` for malformed JSON or invalid measurements.

With the scheduler running, `store:queue-depth` samples the configured default queue every five minutes. Run `cargo run -- store:queue-depth` for an immediate sample. Capture the command's JSON logs alongside the worker logs. The report keeps the most recent valid sample by timestamp, so check its age. A null sample means that no usable measurement was supplied. The counts distinguish ready, delayed, and reserved work.

For a local cache test with synthetic data, append `,laravel::cache=debug` to the log filter. Laravel includes cache keys in the raw log, which can expose account identifiers. Use a private log stream and turn off debug logging after the test. The report discards keys and calculates hits divided by total reads. With no reads the ratio is null.

On Windows, find the web or worker PID with `Get-Process cust` and run `.\scripts\process-usage.ps1 -ProcessId 1234 -Seconds 5` with that PID. The JSON sample reports average CPU usage in cores (1.0 means one fully occupied logical processor) and working set bytes at the end of the interval. Sample each process separately.

Job counts represent attempts. Retrying jobs are separate from terminal failures. Checkout and confirmation events record committed state before downstream work is dispatched. A replay counts separately from a new order. These totals reflect the supplied logs and cannot verify delivery or replace database reconciliation.

For a short database performance sample, append `,app::queries=debug` to the log filter and restart the processes being measured. This produces one timing event per successful query, including transaction commands, without SQL or bindings. Disable it after sampling to limit log volume. The report counts queries taking at least 500 ms as slow and returns null for mean and maximum latency when no timings were collected.

Fulfilment counts come from terminal events for `orders.fulfil`. The mean covers completed runs with recorded start and finish times, including time waiting for shipment and delivery. Compare `timedCompletions` with `fulfilmentsCompleted` to spot missing timings. Failed and cancelled runs are counted separately. A run can start before the reporting window.

<p align="center"><a href="https://laravel.com" target="_blank"><img src="https://raw.githubusercontent.com/laravel/art/master/logo-lockup/5%20SVG/2%20CMYK/1%20Full%20Color/laravel-logolockup-cmyk-red.svg" width="400" alt="Laravel Logo"></a></p>

## About Laravel

Laravel for Rust is a full-stack web framework built for ambitious applications. We believe building software should be a productive, rewarding experience from day one. Laravel gives you everything you need out of the box by handling the foundational pieces of modern web development, such as:

- [Simple, fast routing engine](https://laravel.com/rust/docs/routing).
- Modern frontends in React or Vue with [Inertia](https://laravel.com/rust/docs/inertia).
- Expressive [request validation](https://laravel.com/rust/docs/validation).
- Multiple back-ends for [session](https://laravel.com/rust/docs/session) and [cache](https://laravel.com/rust/docs/cache) storage.
- Expressive, intuitive [database ORM](https://laravel.com/rust/docs/models).
- Database agnostic [schema migrations](https://laravel.com/rust/docs/migrations).
- [Robust background job processing](https://laravel.com/rust/docs/queues).
- [Concurrent task management](https://laravel.com/rust/docs/tasks).
- [Durable, fault-tolerant workflows](https://laravel.com/rust/docs/workflows).
- [Real-time event broadcasting](https://laravel.com/rust/docs/broadcasting).

Laravel is accessible, powerful, and provides tools required for large, robust applications.

## Learning Laravel

Laravel for Rust has extensive and thorough [documentation](https://laravel.com/rust/docs), making it a breeze to get started with the framework. If you're new to Laravel for Rust, start with the [installation guide](https://laravel.com/rust/docs/installation).

## Code of Conduct

In order to ensure that the Laravel community is welcoming to all, please review and abide by the [Code of Conduct](https://laravel.com/docs/contributions#code-of-conduct).

## Security Vulnerabilities

If you discover a security vulnerability within Laravel, please send an e-mail to Taylor Otwell via [taylor@laravel.com](mailto:taylor@laravel.com). All security vulnerabilities will be promptly addressed.

## License

Laravel for Rust is open-sourced software licensed under the [MIT license](https://opensource.org/licenses/MIT).
