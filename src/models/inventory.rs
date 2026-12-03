use laravel::model::model;
use laravel::time::Timestamp;

#[model]
pub struct Inventory {
    pub id: i64,
    pub product_id: i64,
    pub quantity_available: i32,
    pub updated_at: Timestamp,
}
