use laravel::model::{create, update};
use laravel::prelude::*;
use laravel::validation::Sometimes;

use crate::models::{AdminPolicy, Category, User};

#[laravel::input(fills = Category)]
#[validate(authorize(AdminPolicy::manage_catalog))]
pub struct StoreCategory {
    #[validate(required, max_length(255))]
    pub name: String,
    #[validate(required, max_length(255), unique(Category::slug))]
    pub slug: String,
    #[validate(max_length(2000))]
    pub description: Option<String>,
}

#[laravel::input(fills = Category)]
#[validate(authorize(AdminPolicy::manage_catalog))]
pub struct UpdateCategory {
    #[validate(required, max_length(255))]
    pub name: Sometimes<String>,
    #[validate(required, max_length(255), unique(Category::slug, ignore = route("category")))]
    pub slug: Sometimes<String>,
    #[validate(max_length(2000))]
    pub description: Sometimes<Option<String>>,
}

pub async fn index(user: Authenticated<User>) -> laravel::Result<Json<Vec<Category>>> {
    user.authorize(AdminPolicy::manage_catalog, ()).await?;

    let categories = Category::query()
        .order_by(Category::name)
        .order_by(Category::id)
        .get()
        .await?;

    Ok(Json(categories))
}

pub async fn store(Valid(form): Valid<StoreCategory>) -> laravel::Result<Json<Category>> {
    Ok(Json(create!(Category { ..form }).await?))
}

pub async fn update(mut category: Category, Valid(form): Valid<UpdateCategory>) -> laravel::Result<Json<Category>> {
    update!(category { ..form }).await?;

    Ok(Json(category))
}
