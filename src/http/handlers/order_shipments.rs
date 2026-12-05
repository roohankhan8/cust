use laravel::db;
use laravel::model::update;
use laravel::prelude::*;
use laravel::workflow::{self, Resumed};

use crate::models::{AdminPolicy, Order, OrderStatus, User};
use crate::workflows::shipped;

pub async fn store(
    Authenticated(user): Authenticated<User>,
    Params(order_id): Params<i64>,
) -> laravel::Result<Json<Order>> {
    user.authorize(AdminPolicy::manage_catalog, ()).await?;

    let order = db::transaction(async |_| {
        let mut order = Order::query()
            .filter(Order::id.eq(order_id))
            .lock_for_update()
            .first_or_fail()
            .await?;

        if order.status == OrderStatus::Processing {
            update!(order {
                status: OrderStatus::Shipped
            })
            .await?;
            if workflow::resume(shipped(order_id), ()).await? == Resumed::NotFound {
                return Err(laravel::abort(409));
            }
        } else if order.status != OrderStatus::Shipped {
            return Err(laravel::abort(409));
        }

        Ok(order)
    })
    .await?;

    Ok(Json(order))
}
