use laravel::db::AnyTransaction;

pub async fn migrate(tx: &mut AnyTransaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("order_status_changes", |table| {
            table.id();
            table.foreign_id("order_id").constrained();
            table.foreign_id("user_id").nullable().constrained();
            table.string("from_status");
            table.string("to_status");
            table.string("reason");
            table.index(["order_id", "id"]);
            table.timestamps();
        })
        .await
}
