use laravel::prelude::*;
use serde_json::json;

use crate::http::handlers::{categories, products};

pub fn routes(route: &mut Router) {
    route.get("/ready", ready);
    route.get("/version", async || Json(json!({ "laravel": laravel::VERSION })));
    route.get("/categories", categories::index);
    route.get("/products", products::index);
    route.get("/products/{id}", products::show);
}

async fn ready() -> laravel::Result<Json<serde_json::Value>> {
    // Check the latest required table so a live server with an unmigrated database stays out of rotation.
    crate::models::OrderStatusChange::query()
        .first()
        .await
        .map_err(|_| laravel::abort(503))?;
    Ok(Json(json!({ "ready": true })))
}
