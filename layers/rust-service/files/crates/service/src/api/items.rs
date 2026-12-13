//! The item routes: each handler, its operation id (the name a generated
//! client calls) and the errors it can return.

use aide::axum::ApiRouter;
use aide::axum::routing::{delete_with, get_with, put_with};
use app_core::Title;
use axum::Json;
use axum::extract::rejection::{PathRejection, QueryRejection};
use axum::extract::{Path, Query, State};

use super::AppState;
use super::responses::{Created, JsonBody, internal, invalid, not_found};
use crate::dto::{
    ApiError, Item, ItemList, ItemPath, ListQuery, NewItem, StatusChanged, StatusUpdate,
};

pub fn routes() -> ApiRouter<AppState> {
    ApiRouter::new()
        .api_route(
            "/api/items",
            get_with(list, |op| {
                op.id("listItems")
                    .summary("List items, optionally by status, with counts over all items")
                    .with(invalid)
                    .with(internal)
            })
            .post_with(add, |op| {
                op.id("addItem")
                    .summary("Add an open item")
                    .with(invalid)
                    .with(internal)
            }),
        )
        .api_route(
            "/api/items/{id}/status",
            put_with(set_status, |op| {
                op.id("setItemStatus")
                    .summary("Set an item's status; `changed` is false when it already had it")
                    .with(not_found)
                    .with(invalid)
                    .with(internal)
            }),
        )
        .api_route(
            "/api/items/{id}",
            delete_with(remove, |op| {
                op.id("removeItem")
                    .summary("Remove an item; its id is not used again")
                    .with(not_found)
                    .with(invalid)
                    .with(internal)
            }),
        )
}

async fn list(
    State(state): State<AppState>,
    query: Result<Query<ListQuery>, QueryRejection>,
) -> Result<Json<ItemList>, ApiError> {
    let status = query?.0.status.map(Into::into);
    let (items, summary) = state.blocking(move |store| store.list(status)).await?;
    Ok(Json(ItemList {
        items: items.into_iter().map(Into::into).collect(),
        summary: summary.into(),
    }))
}

async fn add(
    State(state): State<AppState>,
    JsonBody(body): JsonBody<NewItem>,
) -> Result<Created<Item>, ApiError> {
    let title = Title::parse(&body.title)?;
    let item = state.blocking(move |store| store.add(title)).await?;
    Ok(Created(item.into()))
}

async fn set_status(
    State(state): State<AppState>,
    path: Result<Path<ItemPath>, PathRejection>,
    JsonBody(body): JsonBody<StatusUpdate>,
) -> Result<Json<StatusChanged>, ApiError> {
    let id = path?.0.id();
    let status = body.status.into();
    let set = state
        .blocking(move |store| store.set_status(id, status))
        .await?;
    Ok(Json(StatusChanged {
        item: set.item.into(),
        changed: set.changed,
    }))
}

async fn remove(
    State(state): State<AppState>,
    path: Result<Path<ItemPath>, PathRejection>,
) -> Result<Json<Item>, ApiError> {
    let id = path?.0.id();
    let item = state.blocking(move |store| store.remove(id)).await?;
    Ok(Json(item.into()))
}
