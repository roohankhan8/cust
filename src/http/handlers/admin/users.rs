use laravel::model::update;
use laravel::prelude::*;

use crate::models::{AdminPolicy, User, UserRole};

#[laravel::input]
#[validate(authorize(AdminPolicy::manage_catalog))]
pub struct ChangeUserRole {
    #[validate(required)]
    pub role: UserRole,
}

pub async fn index(Authenticated(user): Authenticated<User>) -> laravel::Result<Json<Vec<User>>> {
    user.authorize(AdminPolicy::manage_catalog, ()).await?;

    Ok(Json(User::query().order_by(User::name).get().await?))
}

pub async fn update_role(
    Authenticated(actor): Authenticated<User>,
    Params(user_id): Params<i64>,
    Valid(form): Valid<ChangeUserRole>,
) -> laravel::Result<Json<User>> {
    actor.authorize(AdminPolicy::manage_catalog, ()).await?;
    if actor.id == user_id && form.role != UserRole::Administrator {
        return Err(laravel::abort(409));
    }

    let mut user = User::find_or_fail(user_id).await?;
    update!(user { role: form.role }).await?;

    Ok(Json(user))
}
