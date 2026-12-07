use laravel::db;
use laravel::model::{create, update};
use laravel::prelude::*;

use crate::models::{AdminPolicy, Inventory, Product, User};

pub async fn index(Authenticated(user): Authenticated<User>) -> laravel::Result<Json<Vec<Inventory>>> {
    user.authorize(AdminPolicy::manage_catalog, ()).await?;

    Ok(Json(Inventory::query().order_by(Inventory::product_id).get().await?))
}

#[laravel::input(fills = Inventory)]
#[validate(authorize(AdminPolicy::manage_catalog))]
pub struct SetInventory {
    #[validate(required, min_value(0))]
    pub quantity_available: i32,
}

pub async fn update(
    Authenticated(user): Authenticated<User>,
    Params(product_id): Params<i64>,
    Valid(form): Valid<SetInventory>,
) -> laravel::Result<Json<Inventory>> {
    user.authorize(AdminPolicy::manage_catalog, ()).await?;

    let inventory = db::transaction(async |_| {
        Product::query()
            .filter(Product::id.eq(product_id))
            .lock_for_update()
            .first_or_fail()
            .await?;

        match Inventory::query()
            .filter(Inventory::product_id.eq(product_id))
            .lock_for_update()
            .first()
            .await?
        {
            Some(mut inventory) => {
                update!(inventory {
                    quantity_available: form.quantity_available
                })
                .await?;
                Ok(inventory)
            }
            None => Ok(create!(Inventory {
                product_id,
                quantity_available: form.quantity_available,
            })
            .await?),
        }
    })
    .await?;

    Ok(Json(inventory))
}
