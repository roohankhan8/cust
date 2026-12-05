use laravel::auth::Authenticate;
use laravel::http::middleware::Throttle;
use laravel::prelude::*;

use crate::http::handlers::{admin, auth, cart, order_deliveries, order_shipments, orders, welcome};

pub fn routes(route: &mut Router) {
    route.get("/", welcome::show);

    route.prefix("/api").group(|route| {
        route
            .post("/register", auth::register)
            .middleware(Throttle::per_minute(10).bucket("registration"));
        route
            .post("/login", auth::login)
            .middleware(Throttle::per_minute(30).bucket("login"));
        route.middleware(Authenticate).group(|route| {
            route.post("/logout", auth::logout);
            route.get("/me", auth::me);
        });

        route.middleware(Authenticate).group(|route| {
            route.get("/cart", cart::index);
            route.post("/cart/items", cart::store);
            route.patch("/cart/items/{id}", cart::update);
            route.delete("/cart/items/{id}", cart::destroy);
            route.post("/checkout", orders::store);
        });

        route.prefix("/admin").middleware(Authenticate).group(|route| {
            route.post("/orders/{order_id}/confirmation", orders::confirm);
            route.post("/orders/{order_id}/shipment", order_shipments::store);
            route.post("/orders/{order_id}/delivery", order_deliveries::store);
            route.get("/categories", admin::categories::index);
            route.post("/categories", admin::categories::store);
            route.patch("/categories/{category}", admin::categories::update);
            route.get("/products", admin::products::index);
            route.post("/products", admin::products::store);
            route.get("/products/{product}", admin::products::show);
            route.patch("/products/{product}", admin::products::update);
            route.delete("/products/{product}", admin::products::destroy);
            route.patch("/inventory/{product_id}", admin::inventory::update);
        });
    });

    route.fallback(async || laravel::abort(404));
}
