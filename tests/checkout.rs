use laravel::model::{create, update};
use laravel::queue;
use laravel::testing::prelude::*;

use app::jobs::{GenerateInvoice, SendOrderConfirmation};
use app::models::{
    Cart, CartItem, Category, Inventory, Order, OrderItem, OrderStatus, OrderStatusChange, Product, User, UserRole,
};

#[laravel::test]
async fn checkout_uses_current_prices_and_replays_the_same_order(app: Application) -> laravel::Result<()> {
    let queue = queue::fake();
    let customer = create!(User {
        name: "Customer",
        email: "checkout@example.com",
        password: "password",
    })
    .await?;
    let mut admin = create!(User {
        name: "Admin",
        email: "checkout-admin@example.com",
        password: "password",
    })
    .await?;
    update!(admin {
        role: UserRole::Administrator
    })
    .await?;
    let category = create!(Category {
        name: "Cameras",
        slug: "checkout-cameras",
    })
    .await?;
    let mut product = create!(Product {
        category_id: category.id,
        name: "Film Camera",
        slug: "checkout-camera",
        price_minor: 120000,
        sku: "CHECKOUT-001",
    })
    .await?;

    app.post("/api/cart/items")
        .acting_as(&customer)
        .json(json!({ "product_id": product.id, "quantity": 2 }))
        .await
        .assert_created();
    app.patch(&format!("/api/admin/inventory/{}", product.id))
        .acting_as(&admin)
        .json(json!({ "quantity_available": 3 }))
        .await
        .assert_ok();
    update!(product { price_minor: 125000 }).await?;

    app.post("/api/checkout")
        .acting_as(&customer)
        .header("idempotency-key", "checkout-attempt-1")
        .await
        .assert_created()
        .assert_json_missing_path("idempotency_key")
        .assert_json_path("subtotal_minor", 250000)
        .assert_json_path("total_minor", 250000)
        .assert_json_path("currency", "PKR")
        .assert_json_path("status", "pending");

    let order = Order::first_where(Order::user_id.eq(customer.id))
        .await?
        .expect("checkout should create an order");
    assert_eq!(order.idempotency_key, "checkout-attempt-1");
    assert_eq!(
        OrderItem::first_where(OrderItem::order_id.eq(order.id))
            .await?
            .unwrap()
            .product_name,
        "Film Camera"
    );
    assert_eq!(
        OrderItem::first_where(OrderItem::order_id.eq(order.id))
            .await?
            .unwrap()
            .unit_price_minor,
        125000
    );

    app.post("/api/checkout")
        .acting_as(&customer)
        .header("idempotency-key", "checkout-attempt-1")
        .await
        .assert_created()
        .assert_json_path("order_number", order.order_number.as_str());

    assert_eq!(Order::all().await?.len(), 1);
    assert_eq!(
        Inventory::first_where(Inventory::product_id.eq(product.id))
            .await?
            .unwrap()
            .quantity_available,
        1
    );
    assert_eq!(
        Cart::first_where(Cart::user_id.eq(customer.id)).await?.unwrap().status,
        app::models::CartStatus::Converted
    );
    assert!(CartItem::all().await?.len() == 1);

    queue.assert_pushed_times::<SendOrderConfirmation>(1);
    app.post(&format!("/api/admin/orders/{}/confirmation", order.id))
        .acting_as(&admin)
        .await
        .assert_ok()
        .assert_json_path("status", "confirmed");
    app.post(&format!("/api/admin/orders/{}/confirmation", order.id))
        .acting_as(&admin)
        .await
        .assert_ok();
    queue.assert_pushed_times::<GenerateInvoice>(1);
    app.post(&format!("/api/orders/{}/cancel", order.id))
        .acting_as(&customer)
        .await
        .assert_status(409);
    let changes = OrderStatusChange::all().await?;
    assert_eq!(changes.len(), 1);
    assert_eq!(changes[0].user_id, Some(admin.id));
    assert_eq!(changes[0].to_status, OrderStatus::Confirmed);
    Ok(())
}

#[laravel::test]
async fn checkout_rejects_insufficient_stock_without_changing_the_cart_or_inventory(
    app: Application,
) -> laravel::Result<()> {
    let customer = create!(User {
        name: "Customer",
        email: "stock-checkout@example.com",
        password: "password",
    })
    .await?;
    let mut admin = create!(User {
        name: "Admin",
        email: "stock-admin@example.com",
        password: "password",
    })
    .await?;
    update!(admin {
        role: UserRole::Administrator
    })
    .await?;
    let category = create!(Category {
        name: "Cameras",
        slug: "stock-cameras",
    })
    .await?;
    let product = create!(Product {
        category_id: category.id,
        name: "Film Camera",
        slug: "stock-camera",
        price_minor: 120000,
        sku: "CHECKOUT-002",
    })
    .await?;

    app.post("/api/cart/items")
        .acting_as(&customer)
        .json(json!({ "product_id": product.id, "quantity": 2 }))
        .await
        .assert_created();
    app.patch(&format!("/api/admin/inventory/{}", product.id))
        .acting_as(&admin)
        .json(json!({ "quantity_available": 1 }))
        .await
        .assert_ok();

    let response = app
        .post("/api/checkout")
        .acting_as(&customer)
        .header("idempotency-key", "insufficient-stock")
        .await;
    assert_eq!(response.status().as_u16(), 409);
    assert!(Order::all().await?.is_empty());
    assert_eq!(
        Inventory::first_where(Inventory::product_id.eq(product.id))
            .await?
            .unwrap()
            .quantity_available,
        1
    );
    assert_eq!(
        Cart::first_where(Cart::user_id.eq(customer.id)).await?.unwrap().status,
        app::models::CartStatus::Active
    );
    Ok(())
}

#[laravel::test]
async fn concurrent_checkouts_cannot_sell_the_last_unit_twice(app: Application) -> laravel::Result<()> {
    let first = create!(User {
        name: "First Customer",
        email: "first-checkout@example.com",
        password: "password",
    })
    .await?;
    let second = create!(User {
        name: "Second Customer",
        email: "second-checkout@example.com",
        password: "password",
    })
    .await?;
    let mut admin = create!(User {
        name: "Admin",
        email: "concurrency-admin@example.com",
        password: "password",
    })
    .await?;
    update!(admin {
        role: UserRole::Administrator
    })
    .await?;
    let category = create!(Category {
        name: "Cameras",
        slug: "concurrency-cameras",
    })
    .await?;
    let product = create!(Product {
        category_id: category.id,
        name: "Film Camera",
        slug: "concurrency-camera",
        price_minor: 120000,
        sku: "CHECKOUT-003",
    })
    .await?;

    for user in [&first, &second] {
        app.post("/api/cart/items")
            .acting_as(user)
            .json(json!({ "product_id": product.id, "quantity": 1 }))
            .await
            .assert_created();
    }
    app.patch(&format!("/api/admin/inventory/{}", product.id))
        .acting_as(&admin)
        .json(json!({ "quantity_available": 1 }))
        .await
        .assert_ok();

    let (first_response, second_response) = tokio::join!(
        app.post("/api/checkout")
            .acting_as(&first)
            .header("idempotency-key", "first-checkout"),
        app.post("/api/checkout")
            .acting_as(&second)
            .header("idempotency-key", "second-checkout"),
    );

    let statuses = [first_response.status().as_u16(), second_response.status().as_u16()];
    assert_eq!(statuses.iter().filter(|status| **status == 201).count(), 1);
    assert_eq!(statuses.iter().filter(|status| **status == 409).count(), 1);
    assert_eq!(Order::all().await?.len(), 1);
    assert_eq!(
        Inventory::first_where(Inventory::product_id.eq(product.id))
            .await?
            .unwrap()
            .quantity_available,
        0
    );
    Ok(())
}

#[laravel::test]
async fn checkout_validates_the_idempotency_key_before_looking_up_the_cart(app: Application) -> laravel::Result<()> {
    let queue = queue::fake();
    let customer = create!(User {
        name: "Customer",
        email: "checkout-keys@example.com",
        password: "password",
    })
    .await?;

    app.post("/api/checkout")
        .acting_as(&customer)
        .await
        .assert_bad_request();
    for key in ["   ", &"x".repeat(256)] {
        app.post("/api/checkout")
            .acting_as(&customer)
            .header("idempotency-key", key)
            .await
            .assert_bad_request();
    }

    // A valid key reaches the empty-cart check.
    app.post("/api/checkout")
        .acting_as(&customer)
        .header("idempotency-key", "x".repeat(255))
        .await
        .assert_status(409);
    assert!(Order::all().await?.is_empty());
    queue.assert_pushed_times::<SendOrderConfirmation>(0);
    Ok(())
}

#[laravel::test]
async fn only_the_owner_can_cancel_and_restore_stock_once(app: Application) -> laravel::Result<()> {
    let queue = queue::fake();
    let owner = create!(User {
        name: "Owner",
        email: "owner@example.com",
        password: "password"
    })
    .await?;
    let mut other = create!(User {
        name: "Other",
        email: "other@example.com",
        password: "password"
    })
    .await?;
    let category = create!(Category {
        name: "Travel",
        slug: "travel"
    })
    .await?;
    let product = create!(Product {
        category_id: category.id,
        name: "Tripod",
        slug: "tripod",
        price_minor: 2000,
        sku: "TRIPOD",
    })
    .await?;
    let mut stock = create!(Inventory {
        product_id: product.id,
        quantity_available: 5
    })
    .await?;
    app.post("/api/cart/items")
        .acting_as(&owner)
        .json(json!({ "product_id": product.id, "quantity": 2 }))
        .await
        .assert_created();
    app.post("/api/checkout")
        .acting_as(&owner)
        .header("idempotency-key", "cancel-me")
        .await
        .assert_created();
    let order = Order::all().await?.pop().unwrap();
    let path = format!("/api/orders/{}/cancel", order.id);
    app.post(&path).acting_as(&other).await.assert_not_found();
    assert_eq!(Inventory::find_or_fail(stock.id).await?.quantity_available, 3);

    update!(stock {
        quantity_available: i32::MAX
    })
    .await?;
    app.post(&path).acting_as(&owner).await.assert_status(409);
    assert_eq!(Order::find_or_fail(order.id).await?.status, OrderStatus::Pending);
    assert!(OrderStatusChange::all().await?.is_empty());
    update!(stock { quantity_available: 3 }).await?;

    for _ in 0..2 {
        app.post(&path)
            .acting_as(&owner)
            .await
            .assert_ok()
            .assert_json_path("status", "cancelled");
    }
    assert_eq!(Inventory::find_or_fail(stock.id).await?.quantity_available, 5);
    update!(other {
        role: UserRole::Administrator
    })
    .await?;
    for action in ["confirmation", "shipment", "delivery"] {
        app.post(&format!("/api/admin/orders/{}/{action}", order.id))
            .acting_as(&other)
            .await
            .assert_status(409);
    }
    queue.assert_pushed_times::<GenerateInvoice>(0);
    let changes = OrderStatusChange::all().await?;
    assert_eq!(changes.len(), 1);
    assert_eq!(changes[0].order_id, order.id);
    assert_eq!(changes[0].user_id, Some(owner.id));
    assert_eq!(changes[0].from_status, OrderStatus::Pending);
    assert_eq!(changes[0].to_status, OrderStatus::Cancelled);
    Ok(())
}
