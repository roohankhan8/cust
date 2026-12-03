use laravel::auth::Authenticate;
use laravel::http::middleware::Throttle;
use laravel::prelude::*;

use crate::http::handlers::{auth, welcome};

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
    });

    route.fallback(async || laravel::abort(404));
}
