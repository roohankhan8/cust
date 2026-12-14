use laravel::mail::{self, Message};
use laravel::queue::{Queueable, job};
use laravel::storage;

use crate::models::{Order, OrderItem, OrderStatus, User};

#[derive(Queueable)]
pub struct SendOrderConfirmation {
    pub order_id: i64,
}

#[job]
impl SendOrderConfirmation {
    pub async fn handle(self) -> laravel::Result<()> {
        let order = Order::find_or_fail(self.order_id).await?;
        if order.status == OrderStatus::Cancelled {
            return Ok(());
        }
        let user = User::find_or_fail(order.user_id).await?;

        mail::to(&user.email)
            .send(
                Message::new()
                    .subject(format!("Order {} received", order.order_number))
                    .text(format!(
                        "We received your order {} for {} {}.",
                        order.order_number, order.currency, order.total_minor
                    )),
            )
            .await?;

        Ok(())
    }
}

#[derive(Queueable)]
pub struct GenerateInvoice {
    pub order_id: i64,
}

#[job]
impl GenerateInvoice {
    pub async fn handle(self) -> laravel::Result<()> {
        let order = Order::find_or_fail(self.order_id).await?;
        let items = OrderItem::query()
            .filter(OrderItem::order_id.eq(order.id))
            .order_by(OrderItem::id)
            .get()
            .await?;
        let mut invoice = format!("Invoice {}\nStatus: {:?}\n\n", order.order_number, order.status);

        for item in items {
            invoice.push_str(&format!(
                "{} ({}) x {}: {} {}\n",
                item.product_name, item.sku, item.quantity, order.currency, item.line_total_minor
            ));
        }

        invoice.push_str(&format!("\nTotal: {} {}\n", order.currency, order.total_minor));
        storage::put(&format!("invoices/{}.txt", order.order_number), invoice).await?;

        Ok(())
    }
}
