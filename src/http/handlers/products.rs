use laravel::pagination::Paginator;
use laravel::prelude::*;

use crate::models::Product;

#[laravel::query]
pub struct ProductFilters {
    #[validate(min_value(1))]
    pub category_id: Option<i64>,
    #[validate(max_length(100))]
    pub search: Option<String>,
    #[validate(min_value(0))]
    pub min_price_minor: Option<i64>,
    #[validate(min_value(0))]
    pub max_price_minor: Option<i64>,
}

pub async fn index(Query(filters): Query<ProductFilters>) -> laravel::Result<Json<Paginator<Product>>> {
    let products = Product::query()
        .filter(Product::is_active.eq(true))
        .filter(filters.category_id.map(|id| Product::category_id.eq(id)))
        .filter(filters.min_price_minor.map(|price| Product::price_minor.ge(price)))
        .filter(filters.max_price_minor.map(|price| Product::price_minor.le(price)))
        .filter(
            filters
                .search
                .as_deref()
                .filter(|search| !search.is_empty())
                .map(|search| Product::name.contains(search) | Product::description.contains(search)),
        )
        .order_by(Product::name)
        .order_by(Product::id)
        .paginate(20)
        .await?;

    Ok(Json(products))
}

pub async fn show(Params(id): Params<i64>) -> laravel::Result<Json<Product>> {
    let product = Product::query()
        .filter(Product::id.eq(id))
        .filter(Product::is_active.eq(true))
        .first_or_fail()
        .await?;

    Ok(Json(product))
}
