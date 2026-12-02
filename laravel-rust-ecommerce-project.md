# Project Blueprint: E-commerce Platform with Laravel Rust

## 1. Project overview

**Project name:** RustCart\
**Project type:** Full-stack e-commerce platform\
**Backend:** Laravel Rust\
**Frontend:** React + Inertia (if supported by the installed framework
version)\
**Database:** PostgreSQL (or another database officially supported by
the framework version)\
**Cache / queue:** Redis, where supported\
**Deployment target:** Linux container or VM

### Objective

Build a realistic e-commerce application that exercises the main backend
engineering capabilities of Laravel Rust:

-   HTTP routing and request handling
-   Typed input and validation
-   Authentication and authorization
-   Database models, relationships, migrations and transactions
-   Caching
-   Background jobs and queues
-   Durable workflows
-   File storage
-   Email and notifications
-   Testing, observability and deployment

The project should be treated as a learning and portfolio project, not
as a production payment system until its security, reliability and
framework-version constraints have been independently reviewed.

> **Framework maturity note:** Laravel Rust is a fast-moving/beta
> project. Before implementing each feature, check the current official
> documentation and examples for the exact API supported by the version
> you install. The names and syntax in this blueprint describe desired
> behaviour, not guaranteed method signatures.

------------------------------------------------------------------------

## 2. Product scope

RustCart will support three user roles:

  -----------------------------------------------------------------------
  Role                                Capabilities
  ----------------------------------- -----------------------------------
  Customer                            Browse products, manage cart, place
                                      orders, view order history

  Administrator                       Manage products, categories,
                                      inventory and orders

  Support staff                       View customer and order
                                      information, update permitted order
                                      statuses
  -----------------------------------------------------------------------

### Core customer journey

1.  A visitor browses the product catalogue.
2.  A customer registers or signs in.
3.  The customer adds products to a cart.
4.  The customer submits an order.
5.  The system validates stock and creates the order in a database
    transaction.
6.  The system queues confirmation and fulfilment tasks.
7.  The customer can view the order status and history.

### Explicitly out of scope for the first release

-   Multi-vendor marketplace
-   Multiple warehouses
-   International tax calculation
-   Complex discount and loyalty engines
-   Real-money payment processing
-   Native mobile applications
-   Microservices

Keep the first version as a modular monolith. This makes it easier to
learn the framework without introducing distributed-system complexity
too early.

------------------------------------------------------------------------

## 3. Architecture

Start with one backend application and one relational database. Add
Redis and external services only when the corresponding feature is
introduced and verified to work with the current framework release.

``` text
Browser
  |
  v
React / Inertia frontend (if supported)
  |
  v
Laravel Rust application
  |
  +-- HTTP routes and middleware
  +-- Authentication and authorization
  +-- Request validation
  +-- Application / domain services
  +-- Models and query layer
  +-- Queue jobs and workflows
  |
  +----------+-------------+----------------+
  |          |             |                |
  v          v             v                v
PostgreSQL  Redis       File storage    External services
                         (local/S3)     (email/payment sandbox)
```

### Suggested domain modules

``` text
src/
  app/
    auth/
    catalog/
    cart/
    checkout/
    orders/
    inventory/
    notifications/
    admin/
  http/
  jobs/
  workflows/
  shared/

database/
  migrations/

resources/
  frontend/

tests/
  unit/
  integration/
  feature/
```

This is a conceptual organisation. Adapt it to the structure generated
by the official Laravel Rust project tooling rather than forcing the
framework into this exact directory layout.

### Architectural rules

-   Keep HTTP handlers thin.
-   Put business rules in application/domain services where appropriate.
-   Validate all external input.
-   Enforce authorization on the server, not only in the frontend.
-   Use database transactions for order and inventory changes.
-   Make retryable jobs idempotent.
-   Do not store secrets in source control.
-   Avoid adding abstractions before a real use case requires them.

------------------------------------------------------------------------

## 4. Data model

Use database migrations to create the following tables. Add
framework-specific model definitions only after checking the current ORM
documentation.

### Users

  -----------------------------------------------------------------------
  Column                              Type / rule
  ----------------------------------- -----------------------------------
  id                                  Primary key

  name                                Required

  email                               Required, unique

  password_hash                       Required; use the framework's
                                      supported password hashing

  role                                Customer, admin or support

  created_at / updated_at             Timestamps
  -----------------------------------------------------------------------

### Categories

  Column        Type / rule
  ------------- ------------------
  id            Primary key
  name          Required
  slug          Required, unique
  description   Optional

### Products

  Column                    Type / rule
  ------------------------- ----------------------------------------------
  id                        Primary key
  category_id               Foreign key
  name                      Required
  slug                      Required, unique
  description               Optional
  price_minor               Integer amount in the smallest currency unit
  sku                       Required, unique
  is_active                 Boolean
  created_at / updated_at   Timestamps

Store money as an integer in the smallest currency unit (for example,
paisa) rather than a floating-point number. Define the currency
explicitly for the application.

### Inventory

  -----------------------------------------------------------------------
  Column                              Type / rule
  ----------------------------------- -----------------------------------
  id                                  Primary key

  product_id                          Foreign key, unique for the simple
                                      single-warehouse version

  quantity_available                  Non-negative integer

  updated_at                          Timestamp
  -----------------------------------------------------------------------

### Carts

  Column                    Type / rule
  ------------------------- --------------------------------
  id                        Primary key
  user_id                   Foreign key
  status                    Active, converted or abandoned
  created_at / updated_at   Timestamps

### Cart items

  Column             Type / rule
  ------------------ ------------------
  id                 Primary key
  cart_id            Foreign key
  product_id         Foreign key
  quantity           Positive integer
  unit_price_minor   Price snapshot

Add a unique constraint on `(cart_id, product_id)` if each product
should appear only once per cart.

### Orders

  -----------------------------------------------------------------------
  Column                              Type / rule
  ----------------------------------- -----------------------------------
  id                                  Primary key

  user_id                             Foreign key

  order_number                        Unique, non-sequential public
                                      identifier

  status                              Pending, confirmed, processing,
                                      shipped, delivered, cancelled

  subtotal_minor                      Integer

  total_minor                         Integer

  currency                            ISO currency code

  created_at / updated_at             Timestamps
  -----------------------------------------------------------------------

### Order items

  Column             Type / rule
  ------------------ -------------------------------------
  id                 Primary key
  order_id           Foreign key
  product_id         Foreign key; define deletion policy
  product_name       Snapshot at purchase time
  sku                Snapshot at purchase time
  quantity           Positive integer
  unit_price_minor   Snapshot at purchase time
  line_total_minor   Snapshot at purchase time

Order items must preserve the price and product details at the time of
purchase. Do not calculate historical order totals from the current
product record.

### Supporting tables

Add these as their features are implemented:

-   `addresses`
-   `order_status_history`
-   `product_images`
-   `idempotency_keys` (if implementing idempotent checkout)
-   `notifications` or an equivalent delivery log
-   framework-required queue, session and workflow tables, where
    applicable

### Relationship map

``` text
User 1 ---- many Orders
User 1 ---- many Carts
Cart 1 ---- many CartItems
Product 1 ---- many CartItems
Category 1 ---- many Products
Product 1 ---- 1 Inventory
Order 1 ---- many OrderItems
Order 1 ---- many OrderStatusHistory records
```

------------------------------------------------------------------------

## 5. API design

Use consistent JSON responses and status codes. The paths below are a
suggested API contract; implement them using the routing conventions
supported by your installed framework version.

### Authentication

  Method   Endpoint          Purpose
  -------- ----------------- ----------------------------
  POST     `/api/register`   Create an account
  POST     `/api/login`      Sign in
  POST     `/api/logout`     Sign out
  GET      `/api/me`         Current authenticated user

Use the framework's supported authentication mechanism. Do not invent a
custom password or session implementation when a maintained framework
feature is available.

### Catalogue

  Method   Endpoint               Purpose
  -------- ---------------------- ----------------------
  GET      `/api/categories`      List categories
  GET      `/api/products`        List/filter products
  GET      `/api/products/{id}`   Product details

Catalogue filters can include category, search term, minimum/maximum
price and pagination. Validate and cap pagination parameters.

### Cart

  Method   Endpoint                 Purpose
  -------- ------------------------ -------------------
  GET      `/api/cart`              View current cart
  POST     `/api/cart/items`        Add an item
  PATCH    `/api/cart/items/{id}`   Change quantity
  DELETE   `/api/cart/items/{id}`   Remove an item

The backend must retrieve current product prices. Never trust a price
supplied by the browser.

### Checkout and orders

  ---------------------------------------------------------------------------
  Method                  Endpoint                    Purpose
  ----------------------- --------------------------- -----------------------
  POST                    `/api/checkout`             Create an order from
                                                      the cart

  GET                     `/api/orders`               List the current user's
                                                      orders

  GET                     `/api/orders/{id}`          View an order

  POST                    `/api/orders/{id}/cancel`   Request cancellation,
                                                      subject to policy
  ---------------------------------------------------------------------------

A customer must only be able to access their own orders. Administrators
and support staff should have explicitly defined permissions.

### Admin

  -------------------------------------------------------------------------------------
  Method                  Endpoint                              Purpose
  ----------------------- ------------------------------------- -----------------------
  POST                    `/api/admin/products`                 Create product

  PATCH                   `/api/admin/products/{id}`            Update product

  DELETE                  `/api/admin/products/{id}`            Archive/deactivate
                                                                product

  PATCH                   `/api/admin/inventory/{product_id}`   Adjust inventory

  GET                     `/api/admin/orders`                   Search orders

  PATCH                   `/api/admin/orders/{id}/status`       Change permitted order
                                                                status
  -------------------------------------------------------------------------------------

Prefer archiving products over deleting records referenced by historical
orders.

------------------------------------------------------------------------

## 6. Business logic and important engineering decisions

### Checkout must be transactional

A safe checkout flow should:

1.  Authenticate the customer.
2.  Validate the cart and quantities.
3.  Begin a database transaction.
4.  Lock or safely update relevant inventory rows using the database's
    supported concurrency mechanism.
5.  Confirm that enough stock exists.
6.  Recalculate prices on the server.
7.  Create the order and order-item snapshots.
8.  Decrement inventory.
9.  Mark the cart as converted.
10. Commit the transaction.
11. Dispatch post-commit jobs, such as confirmation email.

If any required database operation fails, roll back the transaction.

Do not call a payment provider while holding database locks. For a later
payment integration, create a payment state machine and use idempotency
keys and verified provider webhooks.

### Prevent overselling

Two customers may try to purchase the final unit at the same time.

Do not rely on this unsafe pattern:

``` text
Read quantity
If quantity > 0:
    Reduce quantity
```

Both requests could read the same stock value before either updates it.

Use an atomic conditional update or an appropriate row-locking
transaction. Check affected rows and fail checkout when stock is no
longer available.

### Idempotency

A customer may double-click the checkout button or retry after a network
timeout.

Design checkout so the same idempotency key cannot create two orders for
the same request. Store the key with the authenticated user and the
result, enforce uniqueness in the database, and define how expired keys
are handled.

### Order status transitions

Do not allow arbitrary status changes. Define valid transitions, for
example:

``` text
Pending -> Confirmed -> Processing -> Shipped -> Delivered
    |
    +-> Cancelled (only when policy permits)
```

Record who changed the status, when it changed and the reason. Enforce
transitions in backend logic.

------------------------------------------------------------------------

## 7. Background jobs

Use queues for work that should not delay the HTTP response.

Suggested jobs:

  Job                     Trigger                   Behaviour
  ----------------------- ------------------------- --------------------------------
  SendOrderConfirmation   Order created             Send confirmation
  GenerateInvoice         Order confirmed           Generate invoice document
  NotifyAdminOfOrder      Order created             Notify operations
  SyncInventory           Inventory changed         Synchronise an external system
  SendShipmentUpdate      Shipment status changed   Notify customer
  CleanupAbandonedCarts   Scheduled                 Find and process stale carts

### Job reliability checklist

-   Make jobs idempotent.
-   Configure bounded retries and backoff.
-   Record failures and provide a way to inspect them.
-   Avoid putting secrets or unnecessary personal data in job payloads.
-   Dispatch jobs after the relevant database transaction commits.
-   Define what happens when a job permanently fails.

------------------------------------------------------------------------

## 8. Durable workflow exercise

After ordinary queue jobs work, implement an order-fulfilment workflow
using the framework's documented durable-workflow feature, if available
in your installed release.

Conceptual workflow:

``` text
Order confirmed
      |
      v
Generate invoice
      |
      v
Request fulfilment
      |
      v
Wait for shipment event
      |
      v
Send shipment notification
      |
      v
Wait for delivery confirmation
      |
      v
Mark order delivered
```

The workflow should survive process restarts and resume from persisted
progress. Use durable waits/events rather than keeping a worker occupied
while waiting.

Test failure and recovery deliberately:

-   Restart the application while the workflow is waiting.
-   Deliver the same event twice.
-   Deliver an event late.
-   Simulate a failed step.
-   Retry a step and verify it does not duplicate side effects.

If durable workflows are not supported or sufficiently documented in the
installed beta version, implement this phase with ordinary persisted
state and queue jobs instead.

------------------------------------------------------------------------

## 9. Caching

Introduce caching only after the uncached catalogue works correctly.

Good initial candidates:

-   Active category list
-   Product detail pages
-   Frequently requested catalogue filters

Cache design:

-   Define cache keys consistently.
-   Set a sensible expiry.
-   Invalidate or refresh entries when products change.
-   Avoid caching customer-specific data under shared keys.
-   Treat the database as the source of truth.

Measure whether caching actually improves response times.

------------------------------------------------------------------------

## 10. File uploads and storage

Allow administrators to upload product images.

Requirements:

-   Validate file size and allowed image formats.
-   Do not trust the filename or MIME type supplied by the client.
-   Generate server-side object names.
-   Store files outside publicly executable application directories.
-   Use private storage for invoices and customer documents.
-   Use an object-storage provider for deployment where appropriate.
-   Restrict upload and deletion permissions.

Start with local development storage. Add S3-compatible storage only
after the framework's storage integration has been verified.

------------------------------------------------------------------------

## 11. Frontend

Build a simple customer storefront and an admin dashboard.

### Customer pages

-   Home / product catalogue
-   Product detail
-   Cart
-   Checkout
-   Login / registration
-   Order history
-   Order detail

### Admin pages

-   Dashboard
-   Product management
-   Category management
-   Inventory management
-   Order management
-   User and role management

If using Inertia, follow the current Laravel Rust documentation for its
supported frontend adapter and setup. Otherwise, use a separate frontend
that consumes the JSON API.

Keep authorization on the backend even when the UI hides restricted
actions.

------------------------------------------------------------------------

## 12. Security requirements

Treat this as a required project phase, not optional polish.

-   Hash passwords using a maintained, framework-supported password
    hashing implementation.
-   Enforce authorization on every protected resource.
-   Validate and constrain all input.
-   Use parameterized database queries.
-   Apply rate limits to authentication and sensitive endpoints.
-   Protect cookie-based sessions against CSRF where applicable.
-   Configure secure cookies and HTTPS in production.
-   Avoid leaking stack traces, secrets or internal database details.
-   Verify webhook signatures before processing events.
-   Keep dependencies updated and review advisories.
-   Use least-privilege database and infrastructure credentials.
-   Log security-relevant events without logging passwords, tokens or
    payment secrets.

------------------------------------------------------------------------

## 13. Testing strategy

Write tests as each module is developed.

### Unit tests

-   Price and subtotal calculations
-   Discount rules, if added
-   Order status transitions
-   Inventory rules
-   Permission policies

### Integration tests

-   Model relationships
-   Database constraints
-   Transaction rollback
-   Inventory concurrency
-   Queue dispatch
-   Cache invalidation

### Feature tests

-   Registration and login
-   Product listing and filtering
-   Cart operations
-   Checkout
-   Customer order isolation
-   Admin-only operations
-   Cancellation rules

### Essential edge cases

-   Empty cart checkout
-   Inactive product in cart
-   Product deleted or archived after being added to cart
-   Insufficient stock
-   Two customers buying the last unit
-   Duplicate checkout submission
-   Invalid order status transition
-   Unauthorized access to another user's order
-   Queue job retry
-   Database failure during checkout

Do not consider a feature complete because its happy path works.

------------------------------------------------------------------------

## 14. Observability

Add observability after the core request and job flows work.

Track:

-   Request count and latency
-   Error rate
-   Database query latency
-   Queue depth and job failures
-   Workflow failures and duration
-   Cache hit/miss rates
-   Application CPU and memory usage

Use structured logs with a request or correlation ID. Explore the
framework's OpenTelemetry support and export traces to a compatible
observability backend.

Never put passwords, access tokens, full payment details or unnecessary
personal information in logs.

------------------------------------------------------------------------

## 15. Deployment and DevOps

Use Docker for a reproducible environment, but keep the first deployment
simple.

### Local development

Run:

-   Laravel Rust application
-   PostgreSQL
-   Redis, if required by the features being tested
-   Frontend development server, if separate

### Production deployment checklist

-   Build an optimized release binary for the target operating system
    and architecture.
-   Pin dependency versions and retain the lockfile.
-   Supply configuration through environment variables or a secret
    manager.
-   Run migrations as a controlled deployment step.
-   Run the application as a non-root user.
-   Configure a reverse proxy and HTTPS.
-   Configure health and readiness checks.
-   Configure restart behaviour and graceful shutdown.
-   Back up the database and test restoration.
-   Monitor application and worker processes.
-   Keep a rollback plan for application releases and database changes.

### CI/CD pipeline

``` text
Push / Pull Request
       |
       v
Formatting and lint checks
       |
       v
Compile / build
       |
       v
Unit and integration tests
       |
       v
Security and dependency checks
       |
       v
Build release artifact / container
       |
       v
Deploy to staging
       |
       v
Smoke tests
       |
       v
Manual approval
       |
       v
Production deployment
```

Use the exact formatting, linting and test commands recommended by the
framework's current repository and documentation.

------------------------------------------------------------------------

## 16. Project milestones

A realistic learning sequence is more useful than trying to implement
every feature immediately.

  -----------------------------------------------------------------------
  Milestone               Deliverable             Completion criteria
  ----------------------- ----------------------- -----------------------
  0\. Setup               Rust toolchain and      App builds, runs and
                          working framework app   has a basic test

  1\. Foundations         Routes, handlers and    Product read endpoints
                          validation              work

  2\. Database            Migrations, models and  Catalogue persists in
                          relationships           database

  3\. Authentication      Login and access        Protected routes
                          control                 enforce identity

  4\. Catalogue           Product/category        Admin can manage
                          administration          catalogue

  5\. Cart                Cart and item           Quantity and price
                          operations              rules are enforced

  6\. Checkout            Transactional order     No overselling or
                          creation                duplicate orders

  7\. Queues              Confirmation and        Jobs retry safely
                          invoice jobs            

  8\. Workflows           Durable fulfilment      Workflow resumes after
                          process                 restart

  9\. Frontend            Storefront and admin UI Main customer journey
                                                  works

  10\. Quality            Security, tests and     Critical edge cases are
                          observability           covered

  11\. Deployment         Staging deployment and  Reproducible release
                          CI/CD                   and rollback
  -----------------------------------------------------------------------

------------------------------------------------------------------------

## 17. Definition of done

The first complete version is ready for portfolio demonstration when:

-   [ ] A customer can register and sign in.
-   [ ] Customers can browse and search products.
-   [ ] Administrators can manage products and categories.
-   [ ] Customers can add, update and remove cart items.
-   [ ] The server calculates all prices.
-   [ ] Checkout uses a safe database transaction.
-   [ ] Concurrent checkout cannot oversell inventory.
-   [ ] Duplicate checkout requests do not create duplicate orders.
-   [ ] Customers can only access their own orders.
-   [ ] Order status transitions are validated and audited.
-   [ ] Confirmation jobs retry safely.
-   [ ] A multi-stage fulfilment workflow can recover after restart, if
    supported.
-   [ ] Critical business rules have automated tests.
-   [ ] Secrets are not committed to the repository.
-   [ ] The app is deployed to a staging environment.
-   [ ] Logs, health checks and basic metrics are available.
-   [ ] The README explains setup, architecture, trade-offs and known
    limitations.

------------------------------------------------------------------------

## 18. Performance experiment: Laravel PHP vs Laravel Rust

A major learning outcome should be a fair comparison with a conventional
Laravel PHP implementation.

Implement the same small catalogue API in both frameworks.

Keep constant:

-   Database engine and schema
-   Seed data
-   Hardware and deployment region
-   Endpoint behaviour
-   Response payload
-   Authentication requirements
-   Cache configuration
-   Load-test duration and concurrency

Measure:

  Metric                What it tells you
  --------------------- ------------------------
  Requests per second   Throughput
  p50 latency           Typical response time
  p95 latency           Slower-user experience
  p99 latency           Tail latency
  CPU usage             Compute cost
  Memory usage          Runtime footprint
  Error rate            Reliability under load

Run at least two test types:

1.  **Database-light endpoint:** A simple response with minimal database
    work.
2.  **Database-heavy endpoint:** A realistic product listing with
    filtering and pagination.

Publish the test setup and results. Do not claim a framework is faster
based on one run or an uncontrolled benchmark.

------------------------------------------------------------------------

## 19. Portfolio deliverables

The GitHub repository should include:

``` text
rustcart/
  README.md
  ARCHITECTURE.md
  API.md
  SECURITY.md
  BENCHMARKS.md
  docker-compose.yml
  Dockerfile
  .env.example
  src/
  database/
  resources/
  tests/
  .github/
    workflows/
```

The README should explain:

-   What the application does
-   Why Laravel Rust was selected
-   Framework and dependency versions
-   How to run the application
-   Architecture and data model
-   API documentation
-   Testing instructions
-   Deployment process
-   Known beta limitations
-   Benchmark methodology and results

Never commit `.env`, credentials, database dumps containing personal
data or production secrets.

------------------------------------------------------------------------

## 20. Recommended implementation order

Do not begin with durable workflows, caching, AI features or performance
tuning.

Build in this order:

1.  Get the official starter application running.
2.  Read the routing and request-validation documentation.
3.  Build product listing and detail endpoints.
4.  Add database migrations and typed models.
5.  Add authentication and authorization.
6.  Build cart and transactional checkout.
7.  Add tests for stock concurrency and duplicate requests.
8.  Add queue jobs.
9.  Experiment with durable workflows.
10. Build the frontend.
11. Deploy to staging.
12. Benchmark against a comparable Laravel PHP application.

This order gives you a working application early and introduces
complexity only when the preceding layer is understood.

## 21. Learning resources

-   [Laravel Rust GitHub repository](https://github.com/laravel/rust)
-   [Laravel Rust documentation](https://laravel.com/rust/docs)
-   [Rust official learning book](https://doc.rust-lang.org/book/)
-   [Rust by Example](https://doc.rust-lang.org/rust-by-example/)
-   [Tokio documentation](https://tokio.rs/)
-   [Axum documentation](https://docs.rs/axum/latest/axum/)

## Final recommendation

Build RustCart as a **modular monolith**, not as microservices. The
project's real value is learning how Laravel-style application
development maps to Rust's type system, ownership model and asynchronous
execution.

Prioritise correctness, database consistency, testing and deployment
before chasing benchmark numbers. Because Laravel Rust is in beta,
verify every framework-specific API against the version you actually
install and document any gaps you encounter.
