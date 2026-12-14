use laravel::model::{create, model, update};
use laravel::time::Timestamp;
use serde::{Deserialize, Serialize};

#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize, laravel::Enum)]
#[serde(rename_all = "snake_case")]
pub enum OrderStatus {
    Pending,
    Confirmed,
    Processing,
    Shipped,
    Delivered,
    Cancelled,
}

#[model]
pub struct Order {
    pub id: i64,
    pub user_id: i64,
    pub order_number: String,
    #[serde(skip_serializing)]
    pub idempotency_key: String,
    pub status: OrderStatus,
    pub subtotal_minor: i64,
    pub total_minor: i64,
    pub currency: String,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

#[model]
pub struct OrderStatusChange {
    pub id: i64,
    pub order_id: i64,
    pub user_id: Option<i64>,
    pub from_status: OrderStatus,
    pub to_status: OrderStatus,
    pub reason: String,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

impl Order {
    /// Call with the order locked in the same transaction as the associated stock or workflow changes.
    pub(crate) async fn transition(self, next: OrderStatus, actor: Option<i64>) -> laravel::Result<Self> {
        use OrderStatus::*;
        let reason = match (self.status, next) {
            (Pending, Confirmed) => "Administrator confirmed order",
            (Pending, Cancelled) => "Customer cancelled order",
            (Confirmed, Processing) => "Fulfilment started",
            (Processing, Shipped) => "Shipment recorded",
            (Shipped, Delivered) => "Delivery recorded",
            _ => return Err(laravel::abort(409)),
        };
        let mut order = self;
        create!(OrderStatusChange {
            order_id: order.id,
            user_id: actor,
            from_status: order.status,
            to_status: next,
            reason: reason,
        })
        .await?;
        update!(order { status: next }).await?;
        Ok(order)
    }
}

#[model]
pub struct OrderItem {
    pub id: i64,
    pub order_id: i64,
    pub product_id: i64,
    pub product_name: String,
    pub sku: String,
    pub quantity: i32,
    pub unit_price_minor: i64,
    pub line_total_minor: i64,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}
