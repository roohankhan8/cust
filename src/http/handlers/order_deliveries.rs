use laravel::prelude::*;
use laravel::workflow::{self, Resumed};

use crate::models::{AdminPolicy, Order, OrderStatus, User};
use crate::workflows::delivered;

pub async fn store(
    Authenticated(user): Authenticated<User>,
    Params(order_id): Params<i64>,
) -> laravel::Result<Json<Order>> {
    user.authorize(AdminPolicy::manage_catalog, ()).await?;

    let order = Order::query().filter(Order::id.eq(order_id)).first_or_fail().await?;
    if order.status == OrderStatus::Shipped && workflow::resume(delivered(order_id), ()).await? == Resumed::NotFound {
        return Err(laravel::abort(409));
    }
    if order.status != OrderStatus::Shipped && order.status != OrderStatus::Delivered {
        return Err(laravel::abort(409));
    }

    Ok(Json(order))
}
