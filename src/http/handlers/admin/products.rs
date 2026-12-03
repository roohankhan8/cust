use laravel::model::{create, update};
use laravel::pagination::Paginator;
use laravel::prelude::*;
use laravel::validation::Sometimes;

use crate::models::{AdminPolicy, Category, Product, User};

#[laravel::input(fills = Product)]
#[validate(authorize(AdminPolicy::manage_catalog))]
pub struct StoreProduct {
    #[validate(required, exists(Category::id))]
    pub category_id: i64,
    #[validate(required, max_length(255))]
    pub name: String,
    #[validate(required, max_length(255), unique(Product::slug))]
    pub slug: String,
    #[validate(max_length(2000))]
    pub description: Option<String>,
    #[validate(min_value(0))]
    pub price_minor: i64,
    #[validate(required, max_length(255), unique(Product::sku))]
    pub sku: String,
}

#[laravel::input(fills = Product)]
#[validate(authorize(AdminPolicy::manage_catalog))]
pub struct UpdateProduct {
    #[validate(exists(Category::id))]
    pub category_id: Sometimes<i64>,
    #[validate(required, max_length(255))]
    pub name: Sometimes<String>,
    #[validate(required, max_length(255), unique(Product::slug, ignore = route("product")))]
    pub slug: Sometimes<String>,
    #[validate(max_length(2000))]
    pub description: Sometimes<Option<String>>,
    #[validate(min_value(0))]
    pub price_minor: Sometimes<i64>,
    #[validate(required, max_length(255), unique(Product::sku, ignore = route("product")))]
    pub sku: Sometimes<String>,
    pub is_active: Sometimes<bool>,
}

pub async fn index(user: Authenticated<User>) -> laravel::Result<Json<Paginator<Product>>> {
    user.authorize(AdminPolicy::manage_catalog, ()).await?;

    let products = Product::query()
        .order_by(Product::name)
        .order_by(Product::id)
        .paginate(20)
        .await?;

    Ok(Json(products))
}

pub async fn store(Valid(form): Valid<StoreProduct>) -> laravel::Result<Json<Product>> {
    Ok(Json(create!(Product { ..form }).await?))
}

pub async fn show(user: Authenticated<User>, product: Product) -> laravel::Result<Json<Product>> {
    user.authorize(AdminPolicy::manage_catalog, ()).await?;

    Ok(Json(product))
}

pub async fn update(mut product: Product, Valid(form): Valid<UpdateProduct>) -> laravel::Result<Json<Product>> {
    update!(product { ..form }).await?;

    Ok(Json(product))
}

pub async fn destroy(user: Authenticated<User>, mut product: Product) -> laravel::Result<Json<Product>> {
    user.authorize(AdminPolicy::manage_catalog, ()).await?;
    update!(product { is_active: false }).await?;

    Ok(Json(product))
}
