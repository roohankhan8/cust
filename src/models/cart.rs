use laravel::model::model;
use laravel::time::Timestamp;
use serde::{Deserialize, Serialize};

#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize, laravel::Enum)]
#[serde(rename_all = "snake_case")]
pub enum CartStatus {
    Active,
    Converted,
    Abandoned,
}

#[model]
pub struct Cart {
    pub id: i64,
    pub user_id: i64,
    #[default]
    pub status: CartStatus,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

#[model]
pub struct CartItem {
    pub id: i64,
    pub cart_id: i64,
    pub product_id: i64,
    pub quantity: i32,
    pub unit_price_minor: i64,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}
