use laravel::event::{Event, listener};
use laravel::workflow::events::{RunCancelled, RunCompleted, RunFailed};
use laravel::workflow::{self, RunId};

use crate::events::ExampleEvent;

#[listener]
pub async fn handle_example(event: Event<ExampleEvent>) {
    tracing::info!(id = event.id, "Example event received");
}

#[listener]
pub async fn fulfilment_completed(event: Event<RunCompleted>) {
    record_fulfilment(&event.workflow, event.run_id, "completed").await;
}

#[listener]
pub async fn fulfilment_failed(event: Event<RunFailed>) {
    record_fulfilment(&event.workflow, event.run_id, "failed").await;
}

#[listener]
pub async fn fulfilment_cancelled(event: Event<RunCancelled>) {
    record_fulfilment(&event.workflow, event.run_id, "cancelled").await;
}

async fn record_fulfilment(name: &str, id: RunId, outcome: &str) {
    if name != "orders.fulfil" {
        return;
    }
    // Keep the outcome even when the run history is unavailable.
    let duration_ms = match workflow::find(id).await {
        Ok(Some(run)) => run
            .finished_at()
            .map(|end| end.as_millisecond() - run.created_at().as_millisecond()),
        _ => None,
    };
    tracing::info!(target: "app::fulfilment", run_id = %id, outcome, duration_ms, "Fulfilment ended");
}
