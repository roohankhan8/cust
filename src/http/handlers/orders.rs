use laravel::db;
use laravel::http::Created;
use laravel::model::{create, update};
use laravel::prelude::*;
use serde_json::{Value, json};

use crate::jobs::SendOrderConfirmation;
use crate::models::{Cart, CartItem, CartStatus, Inventory, Order, OrderItem, OrderStatus, Product, User};
use crate::workflows::{FulfilOrder, delivered, shipped};

const CURRENCY: &str = "PKR";

pub async fn store(Authenticated(user): Authenticated<User>, request: Request) -> laravel::Result<Created<Order>> {
    let idempotency_key = request
        .header("idempotency-key")
        .filter(|key| !key.trim().is_empty() && key.len() <= 255)
        .or_abort(400)?
        .to_owned();

    let (order, created) = db::transaction_with_attempts(3, async |_| {
        User::query()
            .filter(User::id.eq(user.id))
            .lock_for_update()
            .first_or_fail()
            .await?;

        if let Some(order) = Order::query()
            .filter(Order::user_id.eq(user.id))
            .filter(Order::idempotency_key.eq(&idempotency_key))
            .first()
            .await?
        {
            return Ok((order, false));
        }

        let mut cart = Cart::query()
            .filter(Cart::user_id.eq(user.id))
            .filter(Cart::status.eq(CartStatus::Active))
            .order_by(Cart::id.desc())
            .lock_for_update()
            .first()
            .await?
            .or_abort(409)?;
        let items = CartItem::query()
            .filter(CartItem::cart_id.eq(cart.id))
            .order_by(CartItem::product_id)
            .get()
            .await?;
        if items.is_empty() {
            return Err(laravel::abort(409));
        }

        let mut subtotal_minor = 0_i64;
        let mut lines = Vec::with_capacity(items.len());
        for item in items {
            let product = Product::query()
                .filter(Product::id.eq(item.product_id))
                .filter(Product::is_active.eq(true))
                .lock_for_update()
                .first()
                .await?
                .or_abort(409)?;
            let inventory = Inventory::query()
                .filter(Inventory::product_id.eq(product.id))
                .lock_for_update()
                .first()
                .await?
                .or_abort(409)?;
            if inventory.quantity_available < item.quantity {
                return Err(laravel::abort(409));
            }

            let line_total_minor = product
                .price_minor
                .checked_mul(i64::from(item.quantity))
                .ok_or_else(|| laravel::abort(422))?;
            subtotal_minor = subtotal_minor
                .checked_add(line_total_minor)
                .ok_or_else(|| laravel::abort(422))?;
            lines.push((item, product, inventory, line_total_minor));
        }

        let order = create!(Order {
            user_id: user.id,
            order_number: laravel::str::ulid().to_string(),
            idempotency_key: &idempotency_key,
            status: OrderStatus::Pending,
            subtotal_minor,
            total_minor: subtotal_minor,
            currency: CURRENCY,
        })
        .await?;

        for (item, product, mut inventory, line_total_minor) in lines {
            update!(inventory {
                quantity_available: inventory.quantity_available - item.quantity,
            })
            .await?;
            create!(OrderItem {
                order_id: order.id,
                product_id: product.id,
                product_name: &product.name,
                sku: &product.sku,
                quantity: item.quantity,
                unit_price_minor: product.price_minor,
                line_total_minor,
            })
            .await?;
        }

        update!(cart {
            status: CartStatus::Converted
        })
        .await?;

        Ok((order, true))
    })
    .await?;

    tracing::info!(order_id = order.id, created, "Checkout completed");
    if created {
        SendOrderConfirmation { order_id: order.id }.dispatch().await?;
    }

    Ok(Created(order))
}

pub async fn index(Authenticated(user): Authenticated<User>) -> laravel::Result<Json<Vec<Order>>> {
    let orders = Order::query()
        .filter(Order::user_id.eq(user.id))
        .order_by(Order::id.desc())
        .get()
        .await?;

    Ok(Json(orders))
}

pub async fn show(
    Authenticated(user): Authenticated<User>,
    Params(order_id): Params<i64>,
) -> laravel::Result<Json<Value>> {
    let order = Order::query()
        .filter(Order::id.eq(order_id))
        .filter(Order::user_id.eq(user.id))
        .first()
        .await?
        .or_abort(404)?;
    let items = OrderItem::query()
        .filter(OrderItem::order_id.eq(order.id))
        .order_by(OrderItem::id)
        .get()
        .await?;

    Ok(Json(json!({ "order": order, "items": items })))
}

pub async fn admin_index(Authenticated(user): Authenticated<User>) -> laravel::Result<Json<Vec<Order>>> {
    user.authorize(crate::models::AdminPolicy::manage_catalog, ()).await?;

    Ok(Json(Order::query().order_by(Order::id.desc()).get().await?))
}

pub async fn confirm(
    Authenticated(user): Authenticated<User>,
    Params(order_id): Params<i64>,
) -> laravel::Result<Json<Order>> {
    user.authorize(crate::models::AdminPolicy::manage_catalog, ()).await?;

    let (order, confirmed) = db::transaction(async |_| {
        let order = Order::query()
            .filter(Order::id.eq(order_id))
            .lock_for_update()
            .first_or_fail()
            .await?;

        if order.status == OrderStatus::Pending {
            let order = order.transition(OrderStatus::Confirmed, Some(user.id)).await?;
            Ok((order, true))
        } else if order.status == OrderStatus::Cancelled {
            Err(laravel::abort(409))
        } else {
            Ok((order, false))
        }
    })
    .await?;

    if confirmed {
        tracing::info!(order_id, "Order confirmed");
        crate::jobs::GenerateInvoice { order_id }.dispatch().await?;
    }
    if order.status == OrderStatus::Confirmed {
        FulfilOrder { order_id }
            .start()
            .claim(shipped(order_id))
            .claim(delivered(order_id))
            .unique(format!("orders.{order_id}.fulfilment"))
            .await?;
    }

    Ok(Json(order))
}

pub async fn cancel(
    Authenticated(user): Authenticated<User>,
    Params(order_id): Params<i64>,
) -> laravel::Result<Json<Order>> {
    let order = db::transaction(async |_| {
        let order = Order::query()
            .filter(Order::id.eq(order_id))
            .filter(Order::user_id.eq(user.id))
            .lock_for_update()
            .first()
            .await?
            .or_abort(404)?;
        if order.status == OrderStatus::Cancelled {
            return Ok(order);
        }
        let order = order.transition(OrderStatus::Cancelled, Some(user.id)).await?;
        let items = OrderItem::query()
            .filter(OrderItem::order_id.eq(order.id))
            .order_by(OrderItem::product_id)
            .get()
            .await?;
        for item in items {
            let mut inventory = Inventory::query()
                .filter(Inventory::product_id.eq(item.product_id))
                .lock_for_update()
                .first()
                .await?
                .or_abort(409)?;
            let quantity = inventory
                .quantity_available
                .checked_add(item.quantity)
                .ok_or_else(|| laravel::abort(409))?;
            update!(inventory {
                quantity_available: quantity
            })
            .await?;
        }
        Ok(order)
    })
    .await?;
    Ok(Json(order))
}
