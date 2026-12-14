use laravel::model::{create, update};
use laravel::testing::prelude::*;

use app::models::{Category, Order, OrderStatus, Product, User, UserRole};

#[laravel::test]
async fn customers_can_browse_products_and_only_see_their_own_orders(app: Application) -> laravel::Result<()> {
    let customer = create!(User {
        name: "Store Customer",
        email: "store-customer@example.com",
        password: "password",
    })
    .await?;
    let another_customer = create!(User {
        name: "Another Customer",
        email: "another-customer@example.com",
        password: "password",
    })
    .await?;
    let category = create!(Category {
        name: "Touring",
        slug: "storefront-touring",
    })
    .await?;
    let product = create!(Product {
        category_id: category.id,
        name: "Road Kit",
        slug: "storefront-road-kit",
        price_minor: 25000,
        sku: "STORE-001",
    })
    .await?;
    let order = create!(Order {
        user_id: customer.id,
        order_number: "01STOREFRONT",
        idempotency_key: "storefront-key",
        status: OrderStatus::Pending,
        subtotal_minor: 25000,
        total_minor: 25000,
        currency: "PKR",
    })
    .await?;
    let private_order = create!(Order {
        user_id: another_customer.id,
        order_number: "01PRIVATE",
        idempotency_key: "private-key",
        status: OrderStatus::Pending,
        subtotal_minor: 50000,
        total_minor: 50000,
        currency: "PKR",
    })
    .await?;

    app.get("/").await.assert_ok();
    app.get(&format!("/products/{}", product.id)).await.assert_ok();
    app.get(&format!("/api/orders/{}", order.id))
        .acting_as(&customer)
        .await
        .assert_ok()
        .assert_json_missing_path("order.idempotency_key")
        .assert_json_path("order.order_number", "01STOREFRONT");
    app.get(&format!("/api/orders/{}", private_order.id))
        .acting_as(&customer)
        .await
        .assert_not_found();

    let mut admin = create!(User {
        name: "Store Administrator",
        email: "store-admin@example.com",
        password: "password",
    })
    .await?;
    update!(admin {
        role: UserRole::Administrator
    })
    .await?;
    app.get("/api/admin/users")
        .acting_as(&customer)
        .await
        .assert_forbidden();
    app.get("/api/admin/users").acting_as(&admin).await.assert_ok();

    Ok(())
}

#[laravel::test]
async fn customers_cannot_manage_their_own_orders(app: Application) -> laravel::Result<()> {
    let customer = create!(User {
        name: "Customer",
        email: "order-access@example.com",
        password: "password",
    })
    .await?;
    let order = create!(Order {
        user_id: customer.id,
        order_number: "01ACCESS",
        idempotency_key: "access-key",
        status: OrderStatus::Pending,
        subtotal_minor: 25000,
        total_minor: 25000,
        currency: "PKR",
    })
    .await?;

    app.get("/api/admin/orders")
        .acting_as(&customer)
        .await
        .assert_forbidden();
    for action in ["confirmation", "shipment", "delivery"] {
        app.post(&format!("/api/admin/orders/{}/{action}", order.id))
            .acting_as(&customer)
            .await
            .assert_forbidden();
    }
    app.get(&format!("/api/orders/{}", order.id))
        .acting_as(&customer)
        .await
        .assert_ok()
        .assert_json_path("order.status", "pending");
    Ok(())
}
