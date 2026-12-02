use laravel::db::seeder;
use laravel::model::create;

use crate::models::{Category, Product, User};

#[seeder(default, without_events)]
pub async fn database() -> laravel::Result<()> {
    // User::factory().count(10).create().await?;

    create!(User::factory() {
        name: "Test User",
        email: "test@example.com",
    })
    .await?;

    let cameras = create!(Category {
        name: "Cameras",
        slug: "cameras",
        description: Some("Cameras for every kind of photographer.".to_owned()),
    })
    .await?;

    create!(Product {
        category_id: cameras.id,
        name: "35mm Film Camera",
        slug: "35mm-film-camera",
        description: Some("A compact camera for 35mm film.".to_owned()),
        price_minor: 129_900,
        sku: "CAM-35MM-001",
        is_active: true,
    })
    .await?;

    create!(Product {
        category_id: cameras.id,
        name: "Camera Strap",
        slug: "camera-strap",
        description: Some("A woven adjustable camera strap.".to_owned()),
        price_minor: 2_500,
        sku: "CAM-STRAP-001",
        is_active: true,
    })
    .await?;

    Ok(())
}
