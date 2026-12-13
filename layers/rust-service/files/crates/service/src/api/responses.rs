//! Responses besides a plain 200: every error as one `ApiError` body with
//! the status its code stands for, and 201 Created. Each operation lists the
//! errors it can return with the transforms here. `JsonBody` reads a request
//! body and refuses a bad one as INVALID like any other value.

use aide::generate::GenContext;
use aide::openapi::{Operation, Response, StatusCode as DocStatus};
use aide::transform::TransformOperation;
use aide::{OperationInput, OperationOutput};
use app_core::TitleError;
use axum::Json;
use axum::extract::rejection::{JsonRejection, PathRejection, QueryRejection};
use axum::extract::{FromRequest, Request};
use axum::http::{Method, StatusCode, Uri};
use axum::response::{IntoResponse, Response as HttpResponse};
use schemars::JsonSchema;
use serde::Serialize;
use tokio::task::JoinError;

use crate::dto::{ApiError, ErrorCode};
use crate::store::StoreError;

impl ErrorCode {
    const fn status(self) -> StatusCode {
        match self {
            Self::Invalid => StatusCode::UNPROCESSABLE_ENTITY,
            Self::NotFound => StatusCode::NOT_FOUND,
            Self::MethodNotAllowed => StatusCode::METHOD_NOT_ALLOWED,
            Self::ForbiddenHost => StatusCode::FORBIDDEN,
            Self::Internal => StatusCode::INTERNAL_SERVER_ERROR,
        }
    }
}

impl ApiError {
    fn new(code: ErrorCode, message: impl Into<String>) -> Self {
        Self {
            code,
            message: message.into(),
        }
    }
}

impl IntoResponse for ApiError {
    fn into_response(self) -> HttpResponse {
        (self.code.status(), Json(self)).into_response()
    }
}

/// The body's schema; the statuses come from each operation's transforms.
impl OperationOutput for ApiError {
    type Inner = Self;

    fn operation_response(ctx: &mut GenContext, operation: &mut Operation) -> Option<Response> {
        Json::<Self>::operation_response(ctx, operation)
    }
}

pub fn invalid(operation: TransformOperation<'_>) -> TransformOperation<'_> {
    operation.response_with::<422, ApiError, _>(|response| {
        response.description("INVALID: a value the API refuses")
    })
}

pub fn not_found(operation: TransformOperation<'_>) -> TransformOperation<'_> {
    operation.response_with::<404, ApiError, _>(|response| {
        response.description("NOT_FOUND: no item has the id")
    })
}

pub fn internal(operation: TransformOperation<'_>) -> TransformOperation<'_> {
    operation.response_with::<500, ApiError, _>(|response| {
        response.description("INTERNAL: the server failed; its log has the cause")
    })
}

/// A store failure other than a missing item is logged here, where its
/// detail stays; the caller gets INTERNAL.
impl From<StoreError> for ApiError {
    fn from(error: StoreError) -> Self {
        if let StoreError::NotFound(error) = error {
            return Self::new(ErrorCode::NotFound, error.to_string());
        }
        tracing::error!(%error, "store call failed");
        Self::new(ErrorCode::Internal, "the database failed")
    }
}

impl From<JoinError> for ApiError {
    fn from(error: JoinError) -> Self {
        tracing::error!(%error, "store call panicked");
        Self::new(ErrorCode::Internal, "the database call panicked")
    }
}

impl From<TitleError> for ApiError {
    fn from(error: TitleError) -> Self {
        Self::new(ErrorCode::Invalid, error.to_string())
    }
}

impl From<JsonRejection> for ApiError {
    fn from(rejection: JsonRejection) -> Self {
        Self::new(ErrorCode::Invalid, rejection.body_text())
    }
}

impl From<QueryRejection> for ApiError {
    fn from(rejection: QueryRejection) -> Self {
        Self::new(ErrorCode::Invalid, rejection.body_text())
    }
}

impl From<PathRejection> for ApiError {
    fn from(rejection: PathRejection) -> Self {
        Self::new(ErrorCode::Invalid, rejection.body_text())
    }
}

/// Any `/api/...` path without a route.
pub async fn no_route(uri: Uri) -> ApiError {
    ApiError::new(ErrorCode::NotFound, format!("no API route {}", uri.path()))
}

/// An API path with a route, but not for this method; axum adds `Allow`.
pub async fn wrong_method(method: Method, uri: Uri) -> ApiError {
    let message = format!("no API route {method} {}", uri.path());
    ApiError::new(ErrorCode::MethodNotAllowed, message)
}

/// A request whose `Host` header, if any, is not one the server answers to.
pub fn forbidden_host(host: Option<&str>) -> ApiError {
    let message = match host {
        Some(host) => format!("this server does not answer to the host {host:?}"),
        None => "the request has no readable Host header".to_owned(),
    };
    ApiError::new(ErrorCode::ForbiddenHost, message)
}

/// A 201 with the created resource as JSON.
pub struct Created<T>(pub T);

impl<T: Serialize> IntoResponse for Created<T> {
    fn into_response(self) -> HttpResponse {
        (StatusCode::CREATED, Json(self.0)).into_response()
    }
}

impl<T: JsonSchema> OperationOutput for Created<T> {
    type Inner = T;

    fn operation_response(ctx: &mut GenContext, operation: &mut Operation) -> Option<Response> {
        Json::<T>::operation_response(ctx, operation)
    }

    fn inferred_responses(
        ctx: &mut GenContext,
        operation: &mut Operation,
    ) -> Vec<(Option<DocStatus>, Response)> {
        Self::operation_response(ctx, operation)
            .map(|response| (Some(DocStatus::Code(201)), response))
            .into_iter()
            .collect()
    }
}

/// A JSON request body. Unlike `Json`, whose rejections are plain text with
/// 400, 413, 415 or 422, any bad body is an INVALID `ApiError`, and the
/// document lists only the 422 each operation declares.
pub struct JsonBody<T>(pub T);

impl<T, S> FromRequest<S> for JsonBody<T>
where
    Json<T>: FromRequest<S, Rejection = JsonRejection>,
    S: Send + Sync,
{
    type Rejection = ApiError;

    async fn from_request(request: Request, state: &S) -> Result<Self, Self::Rejection> {
        let Json(body) = Json::<T>::from_request(request, state).await?;
        Ok(Self(body))
    }
}

impl<T: JsonSchema> OperationInput for JsonBody<T> {
    fn operation_input(ctx: &mut GenContext, operation: &mut Operation) {
        Json::<T>::operation_input(ctx, operation);
    }
}
