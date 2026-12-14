use laravel::mail;
use laravel::model::create;
use laravel::testing::prelude::*;

use app::models::{Order, OrderStatus, OrderStatusChange, User};
use app::workflows::{FulfilOrder, delivered, shipped};

#[laravel::test]
async fn fulfilment_waits_for_shipment_and_delivery_events(app: Application) -> laravel::Result<()> {
    let mail = mail::fake();
    let user = create!(User {
        name: "Customer",
        email: "fulfilment@example.com",
        password: "password",
    })
    .await?;
    let order = create!(Order {
        user_id: user.id,
        order_number: "01FULFILMENT",
        idempotency_key: "fulfilment-test",
        status: OrderStatus::Confirmed,
        subtotal_minor: 125000,
        total_minor: 125000,
        currency: "PKR",
    })
    .await?;

    let run = app.workflow(FulfilOrder { order_id: order.id }).await;
    run.assert_waiting_for(shipped(order.id));
    assert_eq!(Order::find_or_fail(order.id).await?.status, OrderStatus::Processing);

    run.resume(shipped(order.id), ())
        .await
        .assert_waiting_for(delivered(order.id));
    mail.assert_sent_times::<laravel::mail::Message>(1);

    run.resume(delivered(order.id), ()).await.assert_completed();
    assert_eq!(Order::find_or_fail(order.id).await?.status, OrderStatus::Delivered);

    let history = OrderStatusChange::query()
        .filter(OrderStatusChange::order_id.eq(order.id))
        .order_by(OrderStatusChange::id)
        .get()
        .await?;
    assert_eq!(history.len(), 3);
    assert!(history.iter().all(|entry| entry.user_id.is_none()));
    assert_eq!(
        history
            .iter()
            .map(|entry| (entry.from_status, entry.to_status))
            .collect::<Vec<_>>(),
        [
            (OrderStatus::Confirmed, OrderStatus::Processing),
            (OrderStatus::Processing, OrderStatus::Shipped),
            (OrderStatus::Shipped, OrderStatus::Delivered),
        ]
    );

    Ok(())
}
