use laravel::inertia::{self, Page, props};
use laravel::prelude::*;

use crate::models::{Category, Product};

pub async fn index() -> laravel::Result<Page> {
    let products = Product::query()
        .filter(Product::is_active.eq(true))
        .order_by(Product::name)
        .order_by(Product::id)
        .get()
        .await?;
    let categories = Category::query()
        .order_by(Category::name)
        .order_by(Category::id)
        .get()
        .await?;

    Ok(inertia::render("Welcome", props! { products, categories }))
}

pub async fn product(Params(id): Params<i64>) -> laravel::Result<Page> {
    let product = Product::query()
        .filter(Product::id.eq(id))
        .filter(Product::is_active.eq(true))
        .first()
        .await?
        .or_abort(404)?;

    Ok(inertia::render("Product", props! { product }))
}

pub async fn cart() -> Page {
    inertia::render("Cart", ())
}

pub async fn checkout() -> Page {
    inertia::render("Checkout", ())
}

pub async fn login() -> Page {
    inertia::render("Auth", props! { mode => "login" })
}

pub async fn register() -> Page {
    inertia::render("Auth", props! { mode => "register" })
}

pub async fn orders() -> Page {
    inertia::render("Orders", props! { orderId => Option::<i64>::None })
}

pub async fn order(Params(order_id): Params<i64>) -> Page {
    inertia::render("Orders", props! { orderId => Some(order_id) })
}

pub async fn admin() -> Page {
    inertia::render("Admin", ())
}
