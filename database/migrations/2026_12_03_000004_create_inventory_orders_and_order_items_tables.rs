use laravel::db::{AnyTransaction, col};

pub async fn migrate(tx: &mut AnyTransaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("inventories", |table| {
            table.id();
            table.foreign_id("product_id").constrained();
            table.integer("quantity_available");
            table.timestamp("updated_at");

            table.unique("product_id");
            table.check("inventories_quantity_available_check", col("quantity_available").ge(0));
        })
        .await?;

    tx.schema()
        .create("orders", |table| {
            table.id();
            table.foreign_id("user_id").constrained();
            table.string("order_number").unique();
            table.string("idempotency_key");
            table.string("status");
            table.big_integer("subtotal_minor");
            table.big_integer("total_minor");
            table.string("currency").length(3);
            table.timestamps();

            table.unique(["user_id", "idempotency_key"]);
            table.index(["user_id", "created_at"]);
            table.check("orders_subtotal_minor_check", col("subtotal_minor").ge(0));
            table.check("orders_total_minor_check", col("total_minor").ge(0));
        })
        .await?;

    tx.schema()
        .create("order_items", |table| {
            table.id();
            table.foreign_id("order_id").constrained().cascade_on_delete();
            table.foreign_id("product_id").constrained();
            table.string("product_name");
            table.string("sku");
            table.integer("quantity");
            table.big_integer("unit_price_minor");
            table.big_integer("line_total_minor");
            table.timestamps();

            table.check("order_items_quantity_check", col("quantity").ge(1));
            table.check("order_items_unit_price_minor_check", col("unit_price_minor").ge(0));
            table.check("order_items_line_total_minor_check", col("line_total_minor").ge(0));
        })
        .await
}
