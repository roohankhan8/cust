use laravel::db;
use laravel::http::{Created, NoContent};
use laravel::model::{create, update};
use laravel::prelude::*;
use serde_json::{Value, json};

use crate::models::{Cart, CartItem, CartStatus, Product, User};

#[laravel::input]
#[validate(authenticated)]
pub struct StoreCartItem {
    #[validate(required, exists(Product::id))]
    pub product_id: i64,
    #[validate(required, min_value(1))]
    pub quantity: i32,
}

#[laravel::input]
#[validate(authenticated)]
pub struct UpdateCartItem {
    #[validate(required, min_value(1))]
    pub quantity: i32,
}

pub async fn index(Authenticated(user): Authenticated<User>) -> laravel::Result<Json<Value>> {
    let cart = Cart::query()
        .filter(Cart::user_id.eq(user.id))
        .filter(Cart::status.eq(CartStatus::Active))
        .order_by(Cart::id.desc())
        .first()
        .await?;

    let Some(cart) = cart else {
        return Ok(Json(json!({ "cart": null, "items": [] })));
    };

    let items = CartItem::query()
        .filter(CartItem::cart_id.eq(cart.id))
        .order_by(CartItem::id)
        .get()
        .await?;

    Ok(Json(json!({ "cart": cart, "items": items })))
}

pub async fn store(
    Authenticated(user): Authenticated<User>,
    Valid(form): Valid<StoreCartItem>,
) -> laravel::Result<Created<CartItem>> {
    let product = Product::query()
        .filter(Product::id.eq(form.product_id))
        .filter(Product::is_active.eq(true))
        .first_or_fail()
        .await?;

    let item = db::transaction(async |_| {
        User::query()
            .filter(User::id.eq(user.id))
            .lock_for_update()
            .first_or_fail()
            .await?;

        let cart = match Cart::query()
            .filter(Cart::user_id.eq(user.id))
            .filter(Cart::status.eq(CartStatus::Active))
            .order_by(Cart::id.desc())
            .first()
            .await?
        {
            Some(cart) => cart,
            None => {
                create!(Cart {
                    user_id: user.id,
                    status: CartStatus::Active,
                })
                .await?
            }
        };

        let existing = CartItem::query()
            .filter(CartItem::cart_id.eq(cart.id))
            .filter(CartItem::product_id.eq(product.id))
            .first()
            .await?;

        match existing {
            Some(mut item) => {
                let Some(quantity) = item.quantity.checked_add(form.quantity) else {
                    return Err(laravel::abort(422));
                };

                update!(item {
                    quantity,
                    unit_price_minor: product.price_minor,
                })
                .await?;

                Ok(item)
            }
            None => Ok(create!(CartItem {
                cart_id: cart.id,
                product_id: product.id,
                quantity: form.quantity,
                unit_price_minor: product.price_minor,
            })
            .await?),
        }
    })
    .await?;

    Ok(Created(item))
}

pub async fn update(
    Authenticated(user): Authenticated<User>,
    Params(id): Params<i64>,
    Valid(form): Valid<UpdateCartItem>,
) -> laravel::Result<Json<CartItem>> {
    let item = db::transaction(async |_| {
        let cart = lock_active_cart(&user).await?;
        let mut item = CartItem::query()
            .filter(CartItem::id.eq(id))
            .filter(CartItem::cart_id.eq(cart.id))
            .first()
            .await?
            .or_abort(404)?;
        let product = active_product(item.product_id).await?;

        update!(item {
            quantity: form.quantity,
            unit_price_minor: product.price_minor,
        })
        .await?;

        Ok(item)
    })
    .await?;

    Ok(Json(item))
}

pub async fn destroy(Authenticated(user): Authenticated<User>, Params(id): Params<i64>) -> laravel::Result<NoContent> {
    db::transaction(async |_| {
        let cart = lock_active_cart(&user).await?;
        let item = CartItem::query()
            .filter(CartItem::id.eq(id))
            .filter(CartItem::cart_id.eq(cart.id))
            .first()
            .await?
            .or_abort(404)?;

        item.delete().await?;

        Ok(())
    })
    .await?;

    Ok(NoContent)
}

async fn lock_active_cart(user: &User) -> laravel::Result<Cart> {
    User::query()
        .filter(User::id.eq(user.id))
        .lock_for_update()
        .first_or_fail()
        .await?;

    Cart::query()
        .filter(Cart::user_id.eq(user.id))
        .filter(Cart::status.eq(CartStatus::Active))
        .order_by(Cart::id.desc())
        .lock_for_update()
        .first()
        .await?
        .or_abort(404)
}

async fn active_product(product_id: i64) -> laravel::Result<Product> {
    match Product::query()
        .filter(Product::id.eq(product_id))
        .filter(Product::is_active.eq(true))
        .first()
        .await?
    {
        Some(product) => Ok(product),
        None => Err(laravel::abort(404)),
    }
}
