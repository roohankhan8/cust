use laravel::prelude::*;
use serde_json::json;

use crate::http::handlers::{categories, products};

pub fn routes(route: &mut Router) {
    route.get("/version", async || Json(json!({ "laravel": laravel::VERSION })));
    route.get("/categories", categories::index);
    route.get("/products", products::index);
    route.get("/products/{id}", products::show);
}
