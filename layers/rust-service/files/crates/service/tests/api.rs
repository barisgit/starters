//! The HTTP app driven in process: each operation, its errors, the static
//! UI beside the API, and the committed `OpenAPI` document.

use std::fs;
use std::path::Path;
use std::sync::Arc;

use app_service::api;
use app_service::store::Store;
use axum::Router;
use axum::body::{Body, to_bytes};
use axum::http::{HeaderMap, Request, StatusCode, header};
use serde_json::{Value, json};
use tower::ServiceExt;

fn app() -> Router {
    let store = Store::in_memory().expect("a database");
    api::app(Arc::new(store), None).expect("the app")
}

/// Sends one request; returns the status and the body, as JSON when it is.
async fn send(app: &Router, method: &str, uri: &str, body: Option<Value>) -> (StatusCode, Value) {
    let request = Request::builder().method(method).uri(uri);
    let request = match body {
        Some(body) => request
            .header(header::CONTENT_TYPE, "application/json")
            .body(Body::from(body.to_string())),
        None => request.body(Body::empty()),
    };
    let (status, _, body) = respond(app, request.expect("a request")).await;
    (status, body)
}

/// Sends a body-less GET with this `Host` header, or none.
async fn get_from(app: &Router, host: Option<&str>, uri: &str) -> (StatusCode, Value) {
    let request = Request::get(uri);
    let request = match host {
        Some(host) => request.header(header::HOST, host),
        None => request,
    };
    let (status, _, body) = respond(app, request.body(Body::empty()).expect("a request")).await;
    (status, body)
}

async fn respond(app: &Router, request: Request<Body>) -> (StatusCode, HeaderMap, Value) {
    let response = app.clone().oneshot(request).await.expect("a response");
    let (parts, body) = response.into_parts();
    let bytes = to_bytes(body, usize::MAX).await.expect("the body");
    let body = serde_json::from_slice(&bytes)
        .unwrap_or_else(|_| Value::String(String::from_utf8_lossy(&bytes).into_owned()));
    (parts.status, parts.headers, body)
}

#[tokio::test]
async fn an_item_goes_through_every_operation() {
    let app = app();
    let (status, added) = send(&app, "POST", "/api/items", Some(json!({"title": " Tea "}))).await;
    let open = json!({"id": 1, "title": "Tea", "status": "open"});
    assert_eq!((status, added), (StatusCode::CREATED, open.clone()));

    let done = json!({"id": 1, "title": "Tea", "status": "done"});
    let body = Some(json!({"status": "done"}));
    let (status, first) = send(&app, "PUT", "/api/items/1/status", body.clone()).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(first, json!({"item": done, "changed": true}));
    let (_, again) = send(&app, "PUT", "/api/items/1/status", body).await;
    assert_eq!(again, json!({"item": done, "changed": false}));

    let reopen = Some(json!({"status": "open"}));
    let (_, reopened) = send(&app, "PUT", "/api/items/1/status", reopen).await;
    assert_eq!(reopened, json!({"item": open, "changed": true}));

    let (status, removed) = send(&app, "DELETE", "/api/items/1", None).await;
    assert_eq!((status, removed), (StatusCode::OK, open));
    let (_, listed) = send(&app, "GET", "/api/items", None).await;
    assert_eq!(
        listed,
        json!({"items": [], "summary": {"open": 0, "done": 0}})
    );
}

#[tokio::test]
async fn the_filter_narrows_the_items_but_not_the_summary() {
    let app = app();
    for title in ["Buy milk", "Write the guide", "Call the plumber"] {
        send(&app, "POST", "/api/items", Some(json!({"title": title}))).await;
    }
    let done = Some(json!({"status": "done"}));
    send(&app, "PUT", "/api/items/2/status", done).await;
    let (status, open) = send(&app, "GET", "/api/items?status=open", None).await;
    assert_eq!(status, StatusCode::OK);
    insta::assert_json_snapshot!(open);
}

#[tokio::test]
async fn a_missing_item_is_not_found() {
    let app = app();
    let expected = json!({"code": "NOT_FOUND", "message": "no item with id 7"});
    let done = Some(json!({"status": "done"}));
    let (status, body) = send(&app, "PUT", "/api/items/7/status", done).await;
    assert_eq!((status, &body), (StatusCode::NOT_FOUND, &expected));
    let (status, body) = send(&app, "DELETE", "/api/items/7", None).await;
    assert_eq!((status, body), (StatusCode::NOT_FOUND, expected));
}

#[tokio::test]
async fn a_refused_value_is_invalid() {
    let app = app();
    let (status, body) = send(&app, "POST", "/api/items", Some(json!({"title": "  "}))).await;
    assert_eq!(status, StatusCode::UNPROCESSABLE_ENTITY);
    assert_eq!(
        body,
        json!({"code": "INVALID", "message": "title is empty"})
    );

    let cases = [
        ("POST", "/api/items", Some(json!({"name": "Tea"}))),
        ("POST", "/api/items", None),
        ("GET", "/api/items?status=later", None),
        (
            "PUT",
            "/api/items/1/status",
            Some(json!({"status": "later"})),
        ),
        (
            "PUT",
            "/api/items/one/status",
            Some(json!({"status": "done"})),
        ),
        ("DELETE", "/api/items/-1", None),
    ];
    for (method, uri, body) in cases {
        let (status, body) = send(&app, method, uri, body).await;
        assert_eq!(status, StatusCode::UNPROCESSABLE_ENTITY, "{method} {uri}");
        assert_eq!(body["code"], "INVALID", "{method} {uri}: {body}");
    }
    let (_, listed) = send(&app, "GET", "/api/items", None).await;
    assert_eq!(listed["items"], json!([]));
}

#[tokio::test]
async fn a_route_without_the_method_is_not_allowed() {
    let request = Request::patch("/api/items").body(Body::empty()).unwrap();
    let (status, headers, body) = respond(&app(), request).await;
    assert_eq!(status, StatusCode::METHOD_NOT_ALLOWED);
    assert_eq!(headers[header::ALLOW], "GET,HEAD,POST");
    assert_eq!(
        body,
        json!({"code": "METHOD_NOT_ALLOWED", "message": "no API route PATCH /api/items"})
    );
}

#[tokio::test]
async fn behind_the_host_check_only_local_and_allowed_hosts_get_answers() {
    let web = tempfile::tempdir().unwrap();
    fs::write(web.path().join("index.html"), "<p>app</p>").unwrap();
    let app = api::app(Arc::new(Store::in_memory().unwrap()), Some(web.path())).unwrap();
    let app = api::checking_host(
        app,
        "192.168.1.5:8090".parse().unwrap(),
        &["nas.local".to_owned()],
    );

    let local = [
        "localhost:8090",
        "LocalHost:8090",
        "127.0.0.1:8090",
        "[::1]:8090",
        "192.168.1.5:8090",
        "NAS.local:8090",
    ];
    for host in local {
        for uri in ["/api/items", "/"] {
            let (status, _) = get_from(&app, Some(host), uri).await;
            assert_eq!(status, StatusCode::OK, "{host} {uri}");
        }
    }
    let foreign = [
        Some("attacker.example:8090"),
        Some("nas.local"),
        Some("other.local:8090"),
        Some("localhost"),
        Some("127.0.0.1:9000"),
        None,
    ];
    for host in foreign {
        for uri in ["/api/items", "/"] {
            let (status, body) = get_from(&app, host, uri).await;
            assert_eq!(status, StatusCode::FORBIDDEN, "{host:?} {uri}");
            assert_eq!(body["code"], "FORBIDDEN_HOST", "{host:?} {uri}: {body}");
        }
    }
    let (_, body) = get_from(&app, Some("attacker.example:8090"), "/").await;
    assert_eq!(
        body["message"],
        r#"this server does not answer to the host "attacker.example:8090""#
    );
}

#[tokio::test]
async fn on_port_80_the_host_check_also_takes_names_without_a_port() {
    let app = api::app(Arc::new(Store::in_memory().unwrap()), None).unwrap();
    let app = api::checking_host(
        app,
        "0.0.0.0:80".parse().unwrap(),
        &["nas.local".to_owned()],
    );
    for host in [
        "nas.local",
        "nas.local:80",
        "localhost",
        "127.0.0.1",
        "[::1]",
    ] {
        let (status, _) = get_from(&app, Some(host), "/api/items").await;
        assert_eq!(status, StatusCode::OK, "{host}");
    }
    for host in ["attacker.example", "nas.local:8090"] {
        let (status, _) = get_from(&app, Some(host), "/api/items").await;
        assert_eq!(status, StatusCode::FORBIDDEN, "{host}");
    }
}

#[tokio::test]
async fn the_ui_gets_every_path_outside_the_api() {
    let web = tempfile::tempdir().unwrap();
    fs::write(web.path().join("index.html"), "<p>app</p>").unwrap();
    fs::write(web.path().join("app.js"), "run()").unwrap();
    let app = api::app(Arc::new(Store::in_memory().unwrap()), Some(web.path())).unwrap();

    for path in ["/", "/items/3"] {
        let (status, body) = send(&app, "GET", path, None).await;
        assert_eq!(
            (status, body),
            (StatusCode::OK, json!("<p>app</p>")),
            "{path}"
        );
    }
    let (_, script) = send(&app, "GET", "/app.js", None).await;
    assert_eq!(script, "run()");
    for path in ["/api/itemz", "/api", "/api/"] {
        let (status, body) = send(&app, "GET", path, None).await;
        assert_eq!(status, StatusCode::NOT_FOUND, "{path}");
        let message = format!("no API route {path}");
        assert_eq!(body, json!({"code": "NOT_FOUND", "message": message}));
    }
    let (_, page) = send(&app, "GET", "/apix", None).await;
    assert_eq!(page, "<p>app</p>");
    let (status, _) = send(&app, "GET", "/api/items", None).await;
    assert_eq!(status, StatusCode::OK);
}

#[tokio::test]
async fn the_served_document_is_the_committed_one() {
    let committed = Path::new(env!("CARGO_MANIFEST_DIR")).join("openapi.json");
    let committed = fs::read_to_string(&committed).unwrap_or_default();
    let current = api::document().unwrap();
    assert!(
        committed == current,
        "crates/service/openapi.json differs from the routes; regenerate it with \
         `cargo run -p app-service -- openapi > crates/service/openapi.json`"
    );
    let (status, served) = send(&app(), "GET", "/api/openapi.json", None).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(served, serde_json::from_str::<Value>(&current).unwrap());
}
