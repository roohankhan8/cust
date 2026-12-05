use laravel::mail::{self, Message};
use laravel::model::update;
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
            let mut order = Order::find_or_fail(self.order_id).await?;
            if order.status == OrderStatus::Confirmed {
                update!(order {
                    status: OrderStatus::Processing
                })
                .await?;
            } else if order.status != OrderStatus::Processing {
                return Err(laravel::abort(409));
            }
            Ok(())
        })
        .await?;

        run.wait_for(shipped(self.order_id)).await?;

        run.step("record shipment", async {
            let mut order = Order::find_or_fail(self.order_id).await?;
            if order.status == OrderStatus::Processing {
                update!(order {
                    status: OrderStatus::Shipped
                })
                .await?;
            } else if order.status != OrderStatus::Shipped {
                return Err(laravel::abort(409));
            }
            Ok(())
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
            let mut order = Order::find_or_fail(self.order_id).await?;
            if order.status == OrderStatus::Shipped {
                update!(order {
                    status: OrderStatus::Delivered
                })
                .await?;
            } else if order.status != OrderStatus::Delivered {
                return Err(laravel::abort(409));
            }
            Ok(())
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
