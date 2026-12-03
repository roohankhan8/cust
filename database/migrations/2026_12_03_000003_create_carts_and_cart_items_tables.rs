use laravel::db::{AnyTransaction, col};

pub async fn migrate(tx: &mut AnyTransaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("carts", |table| {
            table.id();
            table.foreign_id("user_id").constrained().cascade_on_delete();
            table.string("status").default("active");
            table.timestamps();

            table.index(["user_id", "status"]);
        })
        .await?;

    tx.schema()
        .create("cart_items", |table| {
            table.id();
            table.foreign_id("cart_id").constrained().cascade_on_delete();
            table.foreign_id("product_id").constrained();
            table.integer("quantity");
            table.big_integer("unit_price_minor");
            table.timestamps();

            table.unique(["cart_id", "product_id"]);
            table.check("cart_items_quantity_check", col("quantity").ge(1));
        })
        .await
}
