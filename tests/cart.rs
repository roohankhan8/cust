use laravel::model::{create, update};
use laravel::testing::prelude::*;

use app::models::{Cart, CartItem, Category, Product, User};

#[laravel::test]
async fn customers_can_add_update_and_remove_cart_items(app: Application) -> laravel::Result<()> {
    let user = create!(User {
        name: "Customer",
        email: "cart@example.com",
        password: "password",
    })
    .await?;
    let category = create!(Category {
        name: "Cameras",
        slug: "cameras",
    })
    .await?;
    let mut product = create!(Product {
        category_id: category.id,
        name: "Film Camera",
        slug: "film-camera",
        price_minor: 120000,
        sku: "CAM-001",
    })
    .await?;

    app.post("/api/cart/items")
        .acting_as(&user)
        .json(json!({ "product_id": product.id, "quantity": 2, "unit_price_minor": 1 }))
        .await
        .assert_created()
        .assert_json_path("quantity", 2)
        .assert_json_path("unit_price_minor", 120000);

    app.post("/api/cart/items")
        .acting_as(&user)
        .json(json!({ "product_id": product.id, "quantity": 1, "unit_price_minor": 1 }))
        .await
        .assert_created()
        .assert_json_path("quantity", 3)
        .assert_json_path("unit_price_minor", 120000);

    let item = CartItem::first_where(CartItem::product_id.eq(product.id))
        .await?
        .expect("cart item should be created");

    app.get("/api/cart")
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_json_path("items.0.unit_price_minor", 120000);

    update!(product { price_minor: 130000 }).await?;

    app.patch(&format!("/api/cart/items/{}", item.id))
        .acting_as(&user)
        .json(json!({ "quantity": 3 }))
        .await
        .assert_ok()
        .assert_json_path("quantity", 3)
        .assert_json_path("unit_price_minor", 130000);

    app.delete(&format!("/api/cart/items/{}", item.id))
        .acting_as(&user)
        .await
        .assert_no_content();

    assert_eq!(Cart::all().await?.len(), 1);
    assert!(CartItem::all().await?.is_empty());
    Ok(())
}

#[laravel::test]
async fn customers_cannot_add_archived_products_or_invalid_quantities(app: Application) -> laravel::Result<()> {
    let user = create!(User {
        name: "Customer",
        email: "invalid-cart@example.com",
        password: "password",
    })
    .await?;
    let category = create!(Category {
        name: "Cameras",
        slug: "cameras",
    })
    .await?;
    let mut product = create!(Product {
        category_id: category.id,
        name: "Film Camera",
        slug: "archived-film-camera",
        price_minor: 120000,
        sku: "CAM-002",
    })
    .await?;

    app.post("/api/cart/items")
        .acting_as(&user)
        .json(json!({ "product_id": product.id, "quantity": 0 }))
        .await
        .assert_invalid(&["quantity"]);

    update!(product { is_active: false }).await?;

    app.post("/api/cart/items")
        .acting_as(&user)
        .json(json!({ "product_id": product.id, "quantity": 1 }))
        .await
        .assert_not_found();

    assert!(Cart::all().await?.is_empty());
    Ok(())
}

#[laravel::test]
async fn customers_cannot_change_another_users_cart_item(app: Application) -> laravel::Result<()> {
    let owner = create!(User {
        name: "Owner",
        email: "cart-owner@example.com",
        password: "password",
    })
    .await?;
    let other = create!(User {
        name: "Other",
        email: "cart-other@example.com",
        password: "password",
    })
    .await?;
    let category = create!(Category {
        name: "Cameras",
        slug: "owner-cameras",
    })
    .await?;
    let product = create!(Product {
        category_id: category.id,
        name: "Film Camera",
        slug: "owner-film-camera",
        price_minor: 120000,
        sku: "CAM-003",
    })
    .await?;

    app.post("/api/cart/items")
        .acting_as(&owner)
        .json(json!({ "product_id": product.id, "quantity": 1 }))
        .await
        .assert_created();
    let item = CartItem::first_where(CartItem::product_id.eq(product.id))
        .await?
        .expect("owner's cart item should exist");

    app.patch(&format!("/api/cart/items/{}", item.id))
        .acting_as(&other)
        .json(json!({ "quantity": 10 }))
        .await
        .assert_not_found();

    let item = CartItem::find_or_fail(item.id).await?;
    assert_eq!(item.quantity, 1);
    Ok(())
}
