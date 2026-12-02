use laravel::db::AnyTransaction;

pub async fn migrate(tx: &mut AnyTransaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("products", |table| {
            table.id();
            table.foreign_id("category_id").constrained();
            table.string("name");
            table.string("slug").unique();
            table.text("description").nullable();
            table.big_integer("price_minor");
            table.string("sku").unique();
            table.boolean("is_active").default(true);
            table.timestamps();

            table.index(["category_id", "is_active"]);
        })
        .await
}
