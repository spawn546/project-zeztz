//! Servidor local do Estúdio: arquivos do projeto, tickets, histórico de ajustes, fila de render
//! (quadros PNG + FFmpeg), ponte de comandos MCP → navegador e recarga ao vivo por WebSocket.

use crate::caminhos::{self, dentro};
use anyhow::Result;
use axum::{
    body::Bytes,
    extract::{ws::{Message, WebSocket, WebSocketUpgrade}, DefaultBodyLimit, Path as Rota, Query, State},
    http::StatusCode,
    response::{IntoResponse, Response},
    routing::{get, post},
    Json, Router,
};
use futures_util::{SinkExt, StreamExt};
use notify::{RecursiveMode, Watcher};
use serde::Deserialize;
use serde_json::{json, Value};
use std::{
    collections::HashMap,
    path::{Path, PathBuf},
    sync::{atomic::{AtomicU64, AtomicUsize, Ordering}, Arc, Mutex},
    time::{Duration, SystemTime, UNIX_EPOCH},
};
use tokio::sync::{broadcast, oneshot};
use tower_http::services::{ServeDir, ServeFile};

pub struct Estado {
    pub raiz: PathBuf,
    pub projeto: PathBuf,
    pub ffmpeg: PathBuf,
    pub eventos: broadcast::Sender<String>,
    pub pendentes: Mutex<HashMap<u64, oneshot::Sender<Value>>>,
    pub seq: AtomicU64,
    pub navegadores: AtomicUsize,
}

type E = Arc<Estado>;

fn agora_ms() -> u128 { SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_millis()).unwrap_or(0) }

fn erro(c: StatusCode, m: impl Into<String>) -> Response { (c, Json(json!({ "erro": m.into() }))).into_response() }

pub async fn servir(porta: u16, projeto: &str) -> Result<()> {
    let raiz = caminhos::raiz();
    let projeto = if Path::new(projeto).is_absolute() { PathBuf::from(projeto) } else { raiz.join(projeto) };
    std::fs::create_dir_all(&projeto)?;
    let (tx, _) = broadcast::channel(256);
    let estado = Arc::new(Estado {
        ffmpeg: caminhos::ffmpeg(&raiz),
        raiz: raiz.clone(),
        projeto: projeto.clone(),
        eventos: tx,
        pendentes: Mutex::new(HashMap::new()),
        seq: AtomicU64::new(1),
        navegadores: AtomicUsize::new(0),
    });
    vigiar(estado.clone())?;

    let web = raiz.join("web");
    let estatico = ServeDir::new(&web).fallback(ServeFile::new(web.join("index.html")));
    let app = Router::new()
        .route("/api/saude", get(saude))
        .route("/api/projeto", get(projeto_info))
        .route("/api/arquivo", get(ler_arquivo).put(escrever_arquivo))
        .route("/api/historico", get(historico))
        .route("/api/tickets", get(listar_tickets).post(criar_ticket))
        .route("/api/tickets/{id}", post(atualizar_ticket))
        .route("/api/tickets/{id}/captura", get(captura_ticket))
        .route("/api/binario", post(salvar_binario))
        .route("/api/render/{job}/quadro/{n}", post(render_quadro))
        .route("/api/render/{job}/finalizar", post(render_finalizar))
        .route("/api/comando", post(comando))
        .route("/api/comando/{id}/resposta", post(resposta_comando))
        .route("/ws", get(ws))
        .fallback_service(estatico)
        .layer(DefaultBodyLimit::max(512 * 1024 * 1024))
        .with_state(estado.clone());

    let end = format!("127.0.0.1:{porta}");
    let ouvinte = tokio::net::TcpListener::bind(&end).await?;
    println!("Estúdio em http://{end}  ·  projeto {}  ·  ffmpeg {}", projeto.display(), estado.ffmpeg.display());
    axum::serve(ouvinte, app).await?;
    Ok(())
}

/// Observa a pasta do projeto e avisa os navegadores (recarga ao vivo quando Claude edita um arquivo).
fn vigiar(e: E) -> Result<()> {
    let base = e.projeto.clone();
    let tx = e.eventos.clone();
    let mut w = notify::recommended_watcher(move |r: notify::Result<notify::Event>| {
        if let Ok(ev) = r {
            if !matches!(ev.kind, notify::EventKind::Modify(_) | notify::EventKind::Create(_) | notify::EventKind::Remove(_)) { return; }
            for p in ev.paths {
                let Ok(rel) = p.strip_prefix(&base) else { continue };
                let rel = rel.to_string_lossy().replace('\\', "/");
                if rel.starts_with(".historico") || rel.starts_with("saidas") || rel.ends_with(".tmp") { continue; }
                let _ = tx.send(json!({ "tipo": "arquivo", "caminho": rel }).to_string());
            }
        }
    })?;
    w.watch(&e.projeto, RecursiveMode::Recursive)?;
    std::mem::forget(w); // vive enquanto o servidor viver
    Ok(())
}

async fn saude(State(e): State<E>) -> Json<Value> {
    Json(json!({ "ok": true, "navegadores": e.navegadores.load(Ordering::SeqCst), "projeto": e.projeto.display().to_string(), "ffmpeg": e.ffmpeg.exists() || e.ffmpeg == Path::new("ffmpeg") }))
}

fn listar(base: &Path, pasta: &Path, saida: &mut Vec<String>) {
    let Ok(ls) = std::fs::read_dir(pasta) else { return };
    for x in ls.flatten() {
        let p = x.path();
        let nome = x.file_name().to_string_lossy().to_string();
        if nome.starts_with('.') || nome == "saidas" { continue; }
        if p.is_dir() { listar(base, &p, saida); } else if let Ok(r) = p.strip_prefix(base) {
            saida.push(r.to_string_lossy().replace('\\', "/"));
        }
    }
}

async fn projeto_info(State(e): State<E>) -> Response {
    let manifesto: Value = std::fs::read_to_string(e.projeto.join("projeto.json")).ok().and_then(|s| serde_json::from_str(&s).ok()).unwrap_or(json!({}));
    let mut arquivos = vec![];
    listar(&e.projeto, &e.projeto, &mut arquivos);
    arquivos.sort();
    Json(json!({ "manifesto": manifesto, "arquivos": arquivos })).into_response()
}

#[derive(Deserialize)]
struct Cam { caminho: String }

async fn ler_arquivo(State(e): State<E>, Query(q): Query<Cam>) -> Response {
    let Some(p) = dentro(&e.projeto, &q.caminho) else { return erro(StatusCode::BAD_REQUEST, "caminho inválido") };
    match tokio::fs::read(&p).await {
        Ok(b) => {
            let ext = q.caminho.rsplit('.').next().unwrap_or("").to_ascii_lowercase();
            let tipo = match ext.as_str() { "json" => "application/json", "png" => "image/png", "jpg" | "jpeg" => "image/jpeg", "mp3" => "audio/mpeg", "wav" => "audio/wav", "ogg" => "audio/ogg", "m4a" | "aac" => "audio/aac", "flac" => "audio/flac", "mp4" => "video/mp4", "webm" => "video/webm", _ => "application/octet-stream" };
            ([("content-type", tipo), ("cache-control", "no-store")], b).into_response()
        }
        Err(_) => erro(StatusCode::NOT_FOUND, "arquivo não existe"),
    }
}

/// Grava um arquivo do projeto guardando a versão anterior em .historico (desfazer e comparação).
async fn escrever_arquivo(State(e): State<E>, Query(q): Query<Cam>, corpo: Bytes) -> Response {
    let Some(p) = dentro(&e.projeto, &q.caminho) else { return erro(StatusCode::BAD_REQUEST, "caminho inválido") };
    if q.caminho.ends_with(".json") && serde_json::from_slice::<Value>(&corpo).is_err() {
        return erro(StatusCode::BAD_REQUEST, "JSON inválido");
    }
    if p.exists() {
        if let Some(h) = dentro(&e.projeto, &format!(".historico/{}.{}", q.caminho, agora_ms())) {
            if let Some(pai) = h.parent() { let _ = tokio::fs::create_dir_all(pai).await; }
            let _ = tokio::fs::copy(&p, &h).await;
        }
    }
    if let Some(pai) = p.parent() { let _ = tokio::fs::create_dir_all(pai).await; }
    let tmp = p.with_extension("tmp");
    if let Err(x) = tokio::fs::write(&tmp, &corpo).await { return erro(StatusCode::INTERNAL_SERVER_ERROR, x.to_string()); }
    if let Err(x) = tokio::fs::rename(&tmp, &p).await { return erro(StatusCode::INTERNAL_SERVER_ERROR, x.to_string()); }
    Json(json!({ "ok": true, "caminho": q.caminho })).into_response()
}

async fn historico(State(e): State<E>, Query(q): Query<Cam>) -> Response {
    let Some(p) = dentro(&e.projeto, &format!(".historico/{}", q.caminho)) else { return erro(StatusCode::BAD_REQUEST, "caminho inválido") };
    let (Some(pasta), Some(nome)) = (p.parent(), p.file_name()) else { return Json(json!([])).into_response() };
    let prefixo = format!("{}.", nome.to_string_lossy());
    let mut v: Vec<Value> = vec![];
    if let Ok(ls) = std::fs::read_dir(pasta) {
        for x in ls.flatten() {
            let n = x.file_name().to_string_lossy().to_string();
            if let Some(ms) = n.strip_prefix(&prefixo) { v.push(json!({ "versao": ms, "caminho": format!(".historico/{}.{}", q.caminho, ms) })); }
        }
    }
    v.sort_by(|a, b| b["versao"].as_str().cmp(&a["versao"].as_str()));
    Json(json!(v)).into_response()
}

fn pasta_tickets(e: &Estado) -> PathBuf { e.projeto.join("tickets") }

fn ler_tickets(e: &Estado) -> Vec<Value> {
    let mut v = vec![];
    if let Ok(ls) = std::fs::read_dir(pasta_tickets(e)) {
        for x in ls.flatten() {
            if x.path().extension().map(|s| s == "json").unwrap_or(false) {
                if let Some(t) = std::fs::read_to_string(x.path()).ok().and_then(|s| serde_json::from_str::<Value>(&s).ok()) { v.push(t); }
            }
        }
    }
    v.sort_by_key(|t| t["id"].as_u64().unwrap_or(0));
    v
}

async fn listar_tickets(State(e): State<E>) -> Json<Value> { Json(json!(ler_tickets(&e))) }

/// Cria um ticket da bandeja. `captura` (PNG em base64) vai para tickets/<id>.png.
async fn criar_ticket(State(e): State<E>, Json(mut t): Json<Value>) -> Response {
    use base64::Engine;
    let id = ler_tickets(&e).iter().filter_map(|t| t["id"].as_u64()).max().unwrap_or(0) + 1;
    let pasta = pasta_tickets(&e);
    let _ = std::fs::create_dir_all(&pasta);
    if let Some(b64) = t.get("captura").and_then(|c| c.as_str()).map(|s| s.trim_start_matches("data:image/png;base64,").to_string()) {
        if let Ok(png) = base64::engine::general_purpose::STANDARD.decode(b64) { let _ = std::fs::write(pasta.join(format!("{id}.png")), png); }
        t["captura"] = json!(format!("tickets/{id}.png"));
    }
    t["id"] = json!(id);
    if t.get("status").is_none() { t["status"] = json!("aberto"); }
    t["criado_em"] = json!(agora_ms() as u64);
    if let Err(x) = std::fs::write(pasta.join(format!("{id}.json")), serde_json::to_vec_pretty(&t).unwrap_or_default()) {
        return erro(StatusCode::INTERNAL_SERVER_ERROR, x.to_string());
    }
    let _ = e.eventos.send(json!({ "tipo": "ticket", "id": id }).to_string());
    Json(t).into_response()
}

async fn atualizar_ticket(State(e): State<E>, Rota(id): Rota<u64>, Json(mudancas): Json<Value>) -> Response {
    let p = pasta_tickets(&e).join(format!("{id}.json"));
    let Some(mut t) = std::fs::read_to_string(&p).ok().and_then(|s| serde_json::from_str::<Value>(&s).ok()) else { return erro(StatusCode::NOT_FOUND, "ticket não existe") };
    if let (Some(o), Some(m)) = (t.as_object_mut(), mudancas.as_object()) {
        for (k, v) in m { if k != "id" { o.insert(k.clone(), v.clone()); } }
        let hist = o.entry("historico").or_insert(json!([]));
        if let Some(h) = hist.as_array_mut() { h.push(json!({ "em": agora_ms() as u64, "mudou": mudancas })); }
    }
    let _ = std::fs::write(&p, serde_json::to_vec_pretty(&t).unwrap_or_default());
    let _ = e.eventos.send(json!({ "tipo": "ticket", "id": id }).to_string());
    Json(t).into_response()
}

async fn captura_ticket(State(e): State<E>, Rota(id): Rota<u64>) -> Response {
    match tokio::fs::read(pasta_tickets(&e).join(format!("{id}.png"))).await {
        Ok(b) => ([("content-type", "image/png")], b).into_response(),
        Err(_) => erro(StatusCode::NOT_FOUND, "sem captura"),
    }
}

/// Exports binários (GLB, pacote) vão para saidas/.
async fn salvar_binario(State(e): State<E>, Query(q): Query<Cam>, corpo: Bytes) -> Response {
    let Some(p) = dentro(&e.projeto.join("saidas"), &q.caminho) else { return erro(StatusCode::BAD_REQUEST, "caminho inválido") };
    if let Some(pai) = p.parent() { let _ = tokio::fs::create_dir_all(pai).await; }
    match tokio::fs::write(&p, &corpo).await {
        Ok(_) => Json(json!({ "ok": true, "arquivo": p.display().to_string(), "bytes": corpo.len() })).into_response(),
        Err(x) => erro(StatusCode::INTERNAL_SERVER_ERROR, x.to_string()),
    }
}

fn nome_seguro(s: &str) -> bool { !s.is_empty() && s.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_') }

async fn render_quadro(State(e): State<E>, Rota((job, n)): Rota<(String, u32)>, corpo: Bytes) -> Response {
    if !nome_seguro(&job) { return erro(StatusCode::BAD_REQUEST, "job inválido") }
    let pasta = e.projeto.join("saidas/render").join(&job);
    let _ = tokio::fs::create_dir_all(&pasta).await;
    match tokio::fs::write(pasta.join(format!("q_{n:05}.png")), &corpo).await {
        Ok(_) => Json(json!({ "ok": true, "quadro": n })).into_response(),
        Err(x) => erro(StatusCode::INTERNAL_SERVER_ERROR, x.to_string()),
    }
}

#[derive(Deserialize)]
struct Finalizar { fps: Option<u32>, formatos: Option<Vec<String>>, audio: Option<String>, audio_inicio: Option<f64>, audio_volume: Option<f64>, nome: Option<String> }

/// Junta os PNGs do job com FFmpeg nos formatos pedidos (mp4, webm, prores).
async fn render_finalizar(State(e): State<E>, Rota(job): Rota<String>, Json(f): Json<Finalizar>) -> Response {
    if !nome_seguro(&job) { return erro(StatusCode::BAD_REQUEST, "job inválido") }
    let pasta = e.projeto.join("saidas/render").join(&job);
    let fps = f.fps.unwrap_or(24).to_string();
    let nome = f.nome.filter(|n| nome_seguro(n)).unwrap_or_else(|| job.clone());
    let audio = f.audio.and_then(|a| dentro(&e.projeto, &a)).filter(|p| p.exists());
    let mut saidas = vec![];
    for fmt in f.formatos.unwrap_or_else(|| vec!["mp4".into()]) {
        let (ext, codec): (&str, Vec<&str>) = match fmt.as_str() {
            "mp4" => ("mp4", vec!["-c:v", "libx264", "-preset", "slow", "-crf", "16", "-pix_fmt", "yuv420p", "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709", "-movflags", "+faststart"]),
            "webm" => ("webm", vec!["-c:v", "libvpx-vp9", "-b:v", "0", "-crf", "28", "-pix_fmt", "yuv420p"]),
            "prores" => ("mov", vec!["-c:v", "prores_ks", "-profile:v", "3", "-pix_fmt", "yuv422p10le"]),
            _ => continue,
        };
        let destino = e.projeto.join("saidas").join(format!("{nome}.{ext}"));
        let mut cmd = tokio::process::Command::new(&e.ffmpeg);
        cmd.arg("-y").arg("-framerate").arg(&fps).arg("-i").arg(pasta.join("q_%05d.png"));
        if let Some(a) = &audio {
            // trilha do shot: começa em audio_inicio s do arquivo, com volume, e completa com silêncio
            // se for mais curta (o vídeo nunca é cortado pelo áudio)
            if let Some(ini) = f.audio_inicio.filter(|x| *x > 0.0) { cmd.arg("-ss").arg(format!("{ini:.3}")); }
            cmd.arg("-i").arg(a).arg("-map").arg("0:v").arg("-map").arg("1:a")
                .arg("-af").arg(format!("volume={:.3},apad", f.audio_volume.unwrap_or(1.0)))
                .arg("-c:a").arg(if ext == "webm" { "libopus" } else { "aac" }).arg("-b:a").arg("192k").arg("-shortest");
        }
        cmd.args(&codec).arg(&destino);
        match cmd.output().await {
            Ok(o) if o.status.success() => saidas.push(json!({ "formato": fmt, "arquivo": destino.display().to_string() })),
            Ok(o) => return erro(StatusCode::INTERNAL_SERVER_ERROR, format!("ffmpeg falhou em {fmt}: {}", String::from_utf8_lossy(&o.stderr).lines().rev().take(4).collect::<Vec<_>>().join(" | "))),
            Err(x) => return erro(StatusCode::INTERNAL_SERVER_ERROR, format!("ffmpeg não abriu: {x}")),
        }
    }
    Json(json!({ "ok": true, "saidas": saidas })).into_response()
}

#[derive(Deserialize)]
struct Comando { nome: String, #[serde(default)] args: Value, timeout_s: Option<u64> }

/// Ponte MCP/CLI → navegador: envia o comando ao estúdio aberto e espera a resposta.
async fn comando(State(e): State<E>, Json(c): Json<Comando>) -> Response {
    if e.navegadores.load(Ordering::SeqCst) == 0 {
        return erro(StatusCode::SERVICE_UNAVAILABLE, "nenhum estúdio aberto no navegador: abra http://127.0.0.1:7878");
    }
    let id = e.seq.fetch_add(1, Ordering::SeqCst);
    let (tx, rx) = oneshot::channel();
    e.pendentes.lock().unwrap().insert(id, tx);
    let _ = e.eventos.send(json!({ "tipo": "comando", "id": id, "nome": c.nome, "args": c.args }).to_string());
    match tokio::time::timeout(Duration::from_secs(c.timeout_s.unwrap_or(60)), rx).await {
        Ok(Ok(v)) => Json(v).into_response(),
        _ => { e.pendentes.lock().unwrap().remove(&id); erro(StatusCode::GATEWAY_TIMEOUT, "o estúdio não respondeu a tempo") }
    }
}

async fn resposta_comando(State(e): State<E>, Rota(id): Rota<u64>, Json(v): Json<Value>) -> Response {
    if let Some(tx) = e.pendentes.lock().unwrap().remove(&id) { let _ = tx.send(v); }
    Json(json!({ "ok": true })).into_response()
}

async fn ws(State(e): State<E>, up: WebSocketUpgrade) -> Response {
    up.on_upgrade(move |s| conexao(e, s))
}

async fn conexao(e: E, sock: WebSocket) {
    e.navegadores.fetch_add(1, Ordering::SeqCst);
    let (mut envio, mut recebe) = sock.split();
    let mut rx = e.eventos.subscribe();
    let ida = tokio::spawn(async move {
        while let Ok(msg) = rx.recv().await {
            if envio.send(Message::Text(msg.into())).await.is_err() { break; }
        }
    });
    while let Some(Ok(m)) = recebe.next().await { if let Message::Close(_) = m { break; } }
    ida.abort();
    e.navegadores.fetch_sub(1, Ordering::SeqCst);
}
