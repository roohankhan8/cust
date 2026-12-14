use laravel::db;
use laravel::mail::{self, Message};
use laravel::queue::Queueable;
use laravel::workflow::{Run, Token, workflow};

use crate::models::{Order, OrderStatus, User};

#[derive(Queueable)]
pub struct FulfilOrder {
    pub order_id: i64,
}

#[workflow(name = "orders.fulfil")]
impl FulfilOrder {
    pub async fn handle(self, run: &Run) -> laravel::Result<()> {
        run.step("request fulfilment", async {
            advance(self.order_id, OrderStatus::Processing).await
        })
        .await?;

        run.wait_for(shipped(self.order_id)).await?;

        run.step("record shipment", async {
            advance(self.order_id, OrderStatus::Shipped).await
        })
        .await?;

        run.step("send shipment notification", async {
            let order = Order::find_or_fail(self.order_id).await?;
            let user = User::find_or_fail(order.user_id).await?;
            mail::to(&user.email)
                .send(
                    Message::new()
                        .subject(format!("Order {} shipped", order.order_number))
                        .text(format!("Your order {} has shipped.", order.order_number)),
                )
                .await?;
            Ok(())
        })
        .await?;

        run.wait_for(delivered(self.order_id)).await?;

        run.step("mark order delivered", async {
            advance(self.order_id, OrderStatus::Delivered).await
        })
        .await?;

        Ok(())
    }
}

pub fn shipped(order_id: i64) -> Token<()> {
    Token::new(format!("orders.{order_id}.shipped"))
}

pub fn delivered(order_id: i64) -> Token<()> {
    Token::new(format!("orders.{order_id}.delivered"))
}

async fn advance(order_id: i64, next: OrderStatus) -> laravel::Result<()> {
    db::transaction(async |_| {
        let order = Order::query()
            .filter(Order::id.eq(order_id))
            .lock_for_update()
            .first_or_fail()
            .await?;
        if order.status != next {
            order.transition(next, None).await?;
        }
        Ok(())
    })
    .await
}
