use laravel::prelude::*;

use crate::models::Category;

pub async fn index() -> laravel::Result<Json<Vec<Category>>> {
    let categories = Category::query()
        .order_by(Category::name)
        .order_by(Category::id)
        .get()
        .await?;

    Ok(Json(categories))
}
