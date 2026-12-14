use laravel::foundation::ApplicationBuilder;
use laravel::{Application, db, inertia, model};

use crate::http::middleware::{HandleInertiaRequests, example_middleware};
use crate::models::User;
use crate::routes;

pub fn configure() -> ApplicationBuilder {
    Application::configure()
        .booted(async |_| {
            if tracing::enabled!(target: "app::queries", tracing::Level::DEBUG) {
                db::listen(|query| {
                    tracing::debug!(target: "app::queries", duration_ms = query.elapsed.as_secs_f64() * 1000.0, "Query executed");
                });
            }
        })
        .with_migrations(laravel::db::migrations!("database/migrations"))
        .with_schema(laravel::db::schema!("database/schema"))
        .with_auth(|auth, _| {
            auth.session::<model::Users<User>>();
        })
        .with_routing(|routing, _| {
            routing
                .web(routes::web::routes)
                .api(routes::api::routes)
                .channels(routes::channels::routes)
                .health("/up");
        })
        .with_middleware(|middleware, config| {
            if let Some(address) = config.section::<crate::config::services::ReverseProxy>().address {
                middleware.trust_proxies([address.to_string()]);
            }
            middleware.web(|web| {
                web.append(inertia::middleware(HandleInertiaRequests))
                    .append(example_middleware);
            });
        })
}

pub fn create() -> Application {
    configure().create()
}
