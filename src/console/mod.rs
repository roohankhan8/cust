mod inspire;

use laravel::console::command;
use laravel::queue;
use laravel::schedule::{self, Schedule};

#[schedule::tasks]
fn schedule(schedule: &mut Schedule) {
    schedule.command("inspire").hourly();
    schedule.command("store:queue-depth").every_five_minutes();
    schedule.command("workflow:recover").every_five_minutes();
}

/// Record the current backlog of the configured default queue.
#[command("store:queue-depth")]
async fn queue_depth() -> laravel::Result<()> {
    let config = &laravel::config().queue;
    let connection = &config.default;
    let name = config.connections[connection].queue();
    match queue::manager().sizes(connection, name).await? {
        Some(sizes) => tracing::info!(
            target: "app::queue_depth",
            pending = sizes.pending,
            delayed = sizes.delayed,
            reserved = sizes.reserved,
            approximate = sizes.approximate,
            "Queue sampled"
        ),
        None => tracing::warn!(target: "app::queue_depth", "Queue depth unavailable"),
    }
    Ok(())
}
