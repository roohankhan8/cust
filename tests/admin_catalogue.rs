use laravel::model::{create, update};
use laravel::testing::prelude::*;

use app::models::{Category, Product, User, UserRole};

#[laravel::test]
async fn administrators_can_manage_categories_and_archive_products(app: Application) -> laravel::Result<()> {
    let mut admin = create!(User {
        name: "Store Admin",
        email: "admin@example.com",
        password: "password",
    })
    .await?;
    update!(admin {
        role: UserRole::Administrator
    })
    .await?;

    app.post("/api/admin/categories")
        .acting_as(&admin)
        .json(json!({
            "name": "Cameras",
            "slug": "cameras",
            "description": "Camera equipment",
        }))
        .await
        .assert_ok()
        .assert_json_path("slug", "cameras");
    let category = Category::first_where(Category::slug.eq("cameras"))
        .await?
        .expect("category should be created");

    app.patch(&format!("/api/admin/categories/{}", category.id))
        .acting_as(&admin)
        .json(json!({ "name": "Photography" }))
        .await
        .assert_ok()
        .assert_json_path("name", "Photography");

    app.post("/api/admin/products")
        .acting_as(&admin)
        .json(json!({
            "category_id": category.id,
            "name": "Film Camera",
            "slug": "film-camera",
            "description": "35mm camera",
            "price_minor": 120000,
            "sku": "CAM-001",
        }))
        .await
        .assert_ok()
        .assert_json_path("is_active", true);
    let product = Product::first_where(Product::slug.eq("film-camera"))
        .await?
        .expect("product should be created");

    app.patch(&format!("/api/admin/products/{}", product.id))
        .acting_as(&admin)
        .json(json!({ "price_minor": 125000 }))
        .await
        .assert_ok()
        .assert_json_path("price_minor", 125000);

    app.delete(&format!("/api/admin/products/{}", product.id))
        .acting_as(&admin)
        .await
        .assert_ok()
        .assert_json_path("is_active", false);

    app.get(&format!("/api/products/{}", product.id))
        .await
        .assert_not_found();

    Ok(())
}

#[laravel::test]
async fn customers_cannot_manage_the_catalogue(app: Application) -> laravel::Result<()> {
    let customer = create!(User {
        name: "Customer",
        email: "customer@example.com",
        password: "password",
    })
    .await?;

    app.get("/api/admin/categories")
        .acting_as(&customer)
        .await
        .assert_forbidden();

    app.post("/api/admin/categories")
        .acting_as(&customer)
        .json(json!({ "name": "Cameras", "slug": "cameras" }))
        .await
        .assert_forbidden();

    assert!(Category::all().await?.is_empty());

    Ok(())
}
