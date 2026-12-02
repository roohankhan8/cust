use laravel::model::create;
use laravel::testing::prelude::*;

use app::models::{Category, Product};

#[laravel::test]
async fn customers_can_list_categories_and_filter_products(app: Application) -> laravel::Result<()> {
    let category = create!(Category {
        name: "Cameras",
        slug: "cameras",
        description: None::<String>,
    })
    .await?;
    create!(Product {
        category_id: category.id,
        name: "Film Camera",
        slug: "film-camera",
        description: Some("35mm camera".to_owned()),
        price_minor: 120_000,
        sku: "CAM-001",
        is_active: true,
    })
    .await?;
    create!(Product {
        category_id: category.id,
        name: "Tripod",
        slug: "tripod",
        description: None::<String>,
        price_minor: 8_000,
        sku: "ACC-001",
        is_active: true,
    })
    .await?;

    app.get("/api/categories")
        .await
        .assert_json_fragment(json!({ "slug": "cameras" }));
    app.get(&format!(
        "/api/products?category_id={}&search=film&min_price_minor=100000",
        category.id
    ))
    .await
    .assert_ok()
    .assert_json_fragment(json!({ "slug": "film-camera", "price_minor": 120000 }))
    .assert_json_missing(json!({ "slug": "tripod" }));

    Ok(())
}

#[laravel::test]
async fn customers_can_view_a_product_and_inactive_products_are_hidden(app: Application) -> laravel::Result<()> {
    let category = create!(Category {
        name: "Accessories",
        slug: "accessories",
        description: None::<String>,
    })
    .await?;
    let active = create!(Product {
        category_id: category.id,
        name: "Tripod",
        slug: "tripod-detail",
        description: None::<String>,
        price_minor: 8_000,
        sku: "ACC-DETAIL",
        is_active: true,
    })
    .await?;
    let inactive = create!(Product {
        category_id: category.id,
        name: "Archived Tripod",
        slug: "archived-tripod",
        description: None::<String>,
        price_minor: 1_000,
        sku: "ACC-OLD",
        is_active: false,
    })
    .await?;

    app.get(&format!("/api/products/{}", active.id))
        .await
        .assert_json_fragment(json!({ "slug": "tripod-detail" }));
    app.get(&format!("/api/products/{}", inactive.id))
        .await
        .assert_not_found();

    Ok(())
}
