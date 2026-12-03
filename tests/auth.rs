use laravel::model::create;
use laravel::testing::prelude::*;

use app::models::{User, UserRole};

#[laravel::test]
async fn customers_can_register_log_in_view_their_profile_and_log_out(app: Application) -> laravel::Result<()> {
    let registration = app
        .post("/api/register")
        .json(json!({
            "name": "A Customer",
            "email": "CUSTOMER@example.com",
            "password": "correct-horse-battery",
            "password_confirmation": "correct-horse-battery",
            "role": "administrator",
        }))
        .await;

    registration
        .assert_ok()
        .assert_json_path("email", "customer@example.com")
        .assert_json_path("role", "customer")
        .assert_json_missing_path("password");

    app.get("/api/me")
        .with_cookies_from(&registration)
        .await
        .assert_json_path("email", "customer@example.com");

    let user = User::first_where(User::email.eq("customer@example.com"))
        .await?
        .expect("registration should persist the user");
    assert_eq!(user.role, UserRole::Customer);

    let login = app
        .post("/api/login")
        .json(json!({
            "email": "CUSTOMER@example.com",
            "password": "correct-horse-battery",
        }))
        .await;
    login.assert_ok().assert_authenticated_as(&user);

    app.post("/api/logout")
        .with_cookies_from(&login)
        .json(json!({}))
        .await
        .assert_ok()
        .assert_guest();

    Ok(())
}

#[laravel::test]
async fn customers_cannot_register_with_mismatched_passwords(app: Application) -> laravel::Result<()> {
    app.post("/api/register")
        .json(json!({
            "name": "A Customer",
            "email": "customer@example.com",
            "password": "correct-horse-battery",
            "password_confirmation": "different-password",
            "role": "administrator",
        }))
        .await
        .assert_invalid(&["password"]);

    assert!(User::all().await?.is_empty());
    Ok(())
}

#[laravel::test]
async fn customers_can_log_in_with_their_email_case_normalized(app: Application) -> laravel::Result<()> {
    let user = create!(User {
        name: "A Customer",
        email: "customer@example.com",
        password: "correct-horse-battery",
    })
    .await?;

    app.post("/api/login")
        .json(json!({
            "email": "CUSTOMER@example.com",
            "password": "correct-horse-battery",
        }))
        .await
        .assert_ok()
        .assert_authenticated_as(&user);

    Ok(())
}
