use laravel::testing::prelude::*;

#[laravel::test]
async fn readiness_checks_the_migrated_database(app: Application) {
    app.get("/api/ready")
        .await
        .assert_ok()
        .assert_json(json!({ "ready": true }));
}

#[laravel::test]
async fn the_api_reports_laravels_version(app: Application) {
    app.get("/api/version")
        .await
        .assert_ok()
        .assert_json(json!({ "laravel": laravel::VERSION }));
}
