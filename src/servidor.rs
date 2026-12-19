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
use tower_http::set_header::SetResponseHeaderLayer;

pub struct Estado {
    pub raiz: PathBuf,
    /// projeto aberto; troca pela tela de boas-vindas (POST /api/projetos/abrir)
    pub projeto: std::sync::RwLock<PathBuf>,
    pub vigia: Mutex<Option<notify::RecommendedWatcher>>,
    pub gerador: crate::sistema::Gerador,
    pub monitor: Mutex<crate::sistema::Monitor>,
    pub ffmpeg: PathBuf,
    pub eventos: broadcast::Sender<String>,
    pub pendentes: Mutex<HashMap<u64, oneshot::Sender<Value>>>,
    pub seq: AtomicU64,
    pub navegadores: AtomicUsize,
    /// codificador de vídeo da placa NVIDIA (NVENC) disponível? detectado uma vez, em segundo plano
    pub nvenc: tokio::sync::OnceCell<bool>,
}

/// Testa o NVENC com um clipe minúsculo: o ffmpeg-static lista h264_nvenc mesmo sem placa NVIDIA,
/// então só uma codificação real diz se a GPU aceita.
async fn tem_nvenc(e: &Estado) -> bool {
    *e.nvenc.get_or_init(|| async {
        let r = tokio::process::Command::new(&e.ffmpeg)
            .args(["-hide_banner", "-loglevel", "error", "-f", "lavfi", "-i", "color=black:s=256x256:d=0.2", "-c:v", "h264_nvenc", "-f", "null", "-"])
            .output().await;
        matches!(r, Ok(o) if o.status.success())
    }).await
}

impl Estado {
    /// pasta do projeto aberto agora
    pub fn proj(&self) -> PathBuf { self.projeto.read().unwrap().clone() }
}

pub type E = Arc<Estado>;

fn agora_ms() -> u128 { SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_millis()).unwrap_or(0) }

pub fn erro(c: StatusCode, m: impl Into<String>) -> Response { (c, Json(json!({ "erro": m.into() }))).into_response() }

pub async fn servir(porta: u16, projeto: &str) -> Result<()> {
    let raiz = caminhos::raiz();
    let projeto = if Path::new(projeto).is_absolute() { PathBuf::from(projeto) } else { raiz.join(projeto) };
    std::fs::create_dir_all(&projeto)?;
    let (tx, _) = broadcast::channel(256);
    let estado = Arc::new(Estado {
        ffmpeg: caminhos::ffmpeg(&raiz),
        raiz: raiz.clone(),
        projeto: std::sync::RwLock::new(projeto.clone()),
        vigia: Mutex::new(None),
        gerador: Default::default(),
        monitor: Mutex::new(Default::default()),
        eventos: tx,
        pendentes: Mutex::new(HashMap::new()),
        seq: AtomicU64::new(1),
        navegadores: AtomicUsize::new(0),
        nvenc: tokio::sync::OnceCell::new(),
    });
    vigiar(estado.clone())?;
    { let e = estado.clone(); tokio::spawn(async move { let ok = tem_nvenc(&e).await; println!("vídeo: {}", if ok { "NVENC (placa NVIDIA)" } else { "libx264 (CPU, todos os núcleos)" }); }); }

    let web = raiz.join("web");
    // no-cache: o navegador revalida JS/CSS a cada carga (ETag/Last-Modified), então código novo
    // aparece num reload comum, sem precisar de recarga forçada
    let estatico = tower::ServiceBuilder::new()
        .layer(SetResponseHeaderLayer::overriding(axum::http::header::CACHE_CONTROL, axum::http::HeaderValue::from_static("no-cache")))
        .service(ServeDir::new(&web).fallback(ServeFile::new(web.join("index.html"))));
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
        .route("/api/sons", get(catalogo_sons))
        .nest_service("/sons", ServeDir::new(raiz.join("sons")))
        .nest_service("/texturas", ServeDir::new(raiz.join("texturas")))
        .route("/api/comando", post(comando))
        .route("/api/espelho", get(espelho_json).post(interagir_http))
        .route("/api/espelho.png", get(espelho_png))
        .route("/api/comando/{id}/resposta", post(resposta_comando))
        .route("/api/projetos", get(crate::sistema::listar_projetos))
        .route("/api/projetos/abrir", post(crate::sistema::abrir_projeto))
        .route("/api/projetos/novo", post(crate::sistema::novo_projeto))
        .route("/api/projetos/capa", get(crate::sistema::capa_projeto))
        .route("/api/sistema/escolher-pasta", get(crate::sistema::escolher_pasta))
        .route("/api/sistema/desempenho", get(crate::sistema::desempenho))
        .route("/api/sistema/encerrar", post(crate::sistema::encerrar))
        .route("/api/gerador", get(crate::sistema::gerador_estado).post(crate::sistema::gerar))
        .route("/api/gerador/cancelar", post(crate::sistema::cancelar))
        .route("/api/gerador/modelos", get(crate::sistema::gerados))
        .route("/api/gerador/converter", post(crate::sistema::converter))
        .route("/ws", get(ws))
        .fallback_service(estatico)
        .layer(DefaultBodyLimit::max(512 * 1024 * 1024))
        .with_state(estado.clone());

    let end = format!("127.0.0.1:{porta}");
    let ouvinte = tokio::net::TcpListener::bind(&end).await?;
    println!("Project Zeztz em http://{end}  ·  projeto {}  ·  ffmpeg {}", projeto.display(), estado.ffmpeg.display());
    axum::serve(ouvinte, app).await?;
    Ok(())
}

/// Observa a pasta do projeto e avisa os navegadores (recarga ao vivo quando Claude edita um arquivo).
pub fn vigiar(e: E) -> Result<()> {
    let base = e.proj();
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
    w.watch(&e.proj(), RecursiveMode::Recursive)?;
    // troca o vigia do projeto anterior (o antigo para ao ser solto)
    *e.vigia.lock().unwrap() = Some(w);
    Ok(())
}

async fn saude(State(e): State<E>) -> Json<Value> {
    let nucleos = std::thread::available_parallelism().map(|n| n.get()).unwrap_or(1);
    Json(json!({ "ok": true, "navegadores": e.navegadores.load(Ordering::SeqCst), "projeto": e.proj().display().to_string(), "ffmpeg": e.ffmpeg.exists() || e.ffmpeg == Path::new("ffmpeg"),
        "aceleracao": { "nvenc": e.nvenc.get().copied(), "nucleos": nucleos } }))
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
    let manifesto: Value = std::fs::read_to_string(e.proj().join("projeto.json")).ok().and_then(|s| serde_json::from_str(&s).ok()).unwrap_or(json!({}));
    let mut arquivos = vec![];
    listar(&e.proj(), &e.proj(), &mut arquivos);
    arquivos.sort();
    Json(json!({ "manifesto": manifesto, "arquivos": arquivos })).into_response()
}

#[derive(Deserialize)]
struct Cam { caminho: String }

async fn ler_arquivo(State(e): State<E>, Query(q): Query<Cam>) -> Response {
    let Some(p) = dentro(&e.proj(), &q.caminho) else { return erro(StatusCode::BAD_REQUEST, "caminho inválido") };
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
    let Some(p) = dentro(&e.proj(), &q.caminho) else { return erro(StatusCode::BAD_REQUEST, "caminho inválido") };
    if q.caminho.ends_with(".json") && serde_json::from_slice::<Value>(&corpo).is_err() {
        return erro(StatusCode::BAD_REQUEST, "JSON inválido");
    }
    if p.exists() {
        if let Some(h) = dentro(&e.proj(), &format!(".historico/{}.{}", q.caminho, agora_ms())) {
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
    let Some(p) = dentro(&e.proj(), &format!(".historico/{}", q.caminho)) else { return erro(StatusCode::BAD_REQUEST, "caminho inválido") };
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

fn pasta_tickets(e: &Estado) -> PathBuf { e.proj().join("tickets") }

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

/// Exports binários (GLB, pacote) vão para saidas/ ou para a pasta escolhida no Render.
#[derive(Deserialize)]
struct CamPasta { caminho: String, pasta: Option<String> }

async fn salvar_binario(State(e): State<E>, Query(q): Query<CamPasta>, corpo: Bytes) -> Response {
    let base = q.pasta.as_deref().map(PathBuf::from).filter(|p| p.is_absolute()).unwrap_or_else(|| e.proj().join("saidas"));
    let Some(p) = dentro(&base, &q.caminho) else { return erro(StatusCode::BAD_REQUEST, "caminho inválido") };
    if let Some(pai) = p.parent() { let _ = tokio::fs::create_dir_all(pai).await; }
    match tokio::fs::write(&p, &corpo).await {
        Ok(_) => Json(json!({ "ok": true, "arquivo": p.display().to_string(), "bytes": corpo.len() })).into_response(),
        Err(x) => erro(StatusCode::INTERNAL_SERVER_ERROR, x.to_string()),
    }
}

fn nome_seguro(s: &str) -> bool { !s.is_empty() && s.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_') }

async fn render_quadro(State(e): State<E>, Rota((job, n)): Rota<(String, u32)>, corpo: Bytes) -> Response {
    if !nome_seguro(&job) { return erro(StatusCode::BAD_REQUEST, "job inválido") }
    let pasta = e.proj().join("saidas/render").join(&job);
    let _ = tokio::fs::create_dir_all(&pasta).await;
    match tokio::fs::write(pasta.join(format!("q_{n:05}.png")), &corpo).await {
        Ok(_) => Json(json!({ "ok": true, "quadro": n })).into_response(),
        Err(x) => erro(StatusCode::INTERNAL_SERVER_ERROR, x.to_string()),
    }
}

#[derive(Deserialize)]
struct Finalizar {
    fps: Option<u32>, formatos: Option<Vec<String>>, nome: Option<String>,
    audio: Option<String>, audio_inicio: Option<f64>, audio_volume: Option<f64>,
    /// eventos sonoros da biblioteca da aplicação (sons/), já em segundos desde o início do vídeo
    #[serde(default)] sons: Vec<SomEvento>,
    /// pasta escolhida pelo usuário para os arquivos finais (absoluta); sem ela, saidas/ do projeto
    pasta: Option<String>,
}

#[derive(Deserialize, Clone)]
struct SomEvento {
    arquivo: String,
    t: f64,
    #[serde(default = "um")] volume: f64,
    /// -1 esquerda, 0 centro, 1 direita (lei de potência constante)
    #[serde(default)] pan: f64,
    /// cama em loop (ambiente, motor): toca de t até t+duracao (ou até o fim), com fades
    #[serde(default)] laco: bool,
    duracao: Option<f64>,
    /// trecho do arquivo: começa em inicio s (eventos curtos e camas)
    inicio: Option<f64>,
}
fn um() -> f64 { 1.0 }

/// Monta a mixagem: trilha do shot + eventos da biblioteca. Devolve (args de entrada, filtro) ou None sem áudio.
fn montar_mix(e: &Estado, f: &Finalizar, dur: f64) -> Option<(Vec<String>, String)> {
    let base_sons = e.raiz.join("sons");
    let mut args: Vec<String> = vec![];
    let mut filtro = String::new();
    let mut saidas: Vec<String> = vec![];
    let mut k = 1; // entrada 0 é o vídeo
    let fmt = "aformat=sample_rates=44100:channel_layouts=stereo";
    if let Some(a) = f.audio.as_ref().and_then(|a| dentro(&e.proj(), a)).filter(|p| p.exists()) {
        if let Some(ini) = f.audio_inicio.filter(|x| *x > 0.0) { args.extend(["-ss".into(), format!("{ini:.3}")]); }
        args.extend(["-i".into(), a.display().to_string()]);
        filtro += &format!("[{k}:a]{fmt},volume={:.3}[trilha];", f.audio_volume.unwrap_or(1.0));
        saidas.push("[trilha]".into()); k += 1;
    }
    let ganhos = |pan: f64, vol: f64| { let a = (pan.clamp(-1.0, 1.0) + 1.0) * std::f64::consts::FRAC_PI_4; (vol * a.cos() * std::f64::consts::SQRT_2, vol * a.sin() * std::f64::consts::SQRT_2) };
    // eventos curtos: uma entrada por arquivo, dividida com asplit
    let mut grupos: Vec<(String, Vec<SomEvento>)> = vec![];
    for ev in f.sons.iter().filter(|x| !x.laco && x.t < dur) {
        match grupos.iter_mut().find(|(a, _)| *a == ev.arquivo) { Some((_, v)) => v.push(ev.clone()), None => grupos.push((ev.arquivo.clone(), vec![ev.clone()])) }
    }
    for (arq, evs) in &grupos {
        let Some(p) = dentro(&base_sons, arq).filter(|p| p.exists()) else { continue };
        args.extend(["-i".into(), p.display().to_string()]);
        let rotulos: String = (0..evs.len()).map(|j| format!("[g{k}_{j}]")).collect();
        filtro += &format!("[{k}:a]{fmt},asplit={}{rotulos};", evs.len());
        for (j, ev) in evs.iter().enumerate() {
            let ms = (ev.t.max(0.0) * 1000.0).round() as u64;
            let (l, r) = ganhos(ev.pan, ev.volume);
            // trecho opcional do arquivo, com fades curtos para não estalar
            let trecho = match (ev.inicio.filter(|x| *x > 0.0), ev.duracao) {
                (None, None) => String::new(),
                (i, d) => { let i = i.unwrap_or(0.0); let mut t = format!("atrim=start={i:.3}"); if let Some(d) = d { t += &format!(":duration={d:.3},afade=t=out:st={:.3}:d=0.08", (d - 0.08).max(0.0)); } format!("{t},asetpts=PTS-STARTPTS,afade=t=in:d=0.02,") }
            };
            filtro += &format!("[g{k}_{j}]{trecho}adelay={ms}|{ms},pan=stereo|c0={l:.3}*c0|c1={r:.3}*c1[e{k}_{j}];");
            saidas.push(format!("[e{k}_{j}]"));
        }
        k += 1;
    }
    // camas em loop
    for ev in f.sons.iter().filter(|x| x.laco && x.t < dur) {
        let Some(p) = dentro(&base_sons, &ev.arquivo).filter(|p| p.exists()) else { continue };
        args.extend(["-stream_loop".into(), "-1".into(), "-i".into(), p.display().to_string()]);
        let d = ev.duracao.unwrap_or(dur - ev.t).min(dur - ev.t).max(0.1);
        let ms = (ev.t.max(0.0) * 1000.0).round() as u64;
        let (l, r) = ganhos(ev.pan, ev.volume);
        let fade = (d * 0.2).min(1.0);
        let ini = ev.inicio.unwrap_or(0.0).max(0.0);
        filtro += &format!("[{k}:a]{fmt},atrim=start={ini:.3}:duration={d:.3},asetpts=PTS-STARTPTS,afade=t=in:d={fade:.3},afade=t=out:st={:.3}:d={fade:.3},adelay={ms}|{ms},pan=stereo|c0={l:.3}*c0|c1={r:.3}*c1[l{k}];", d - fade);
        saidas.push(format!("[l{k}]")); k += 1;
    }
    if saidas.is_empty() { return None; }
    filtro += &format!("{}amix=inputs={}:normalize=0:duration=longest,apad=whole_dur={dur:.3},atrim=0:{dur:.3},alimiter=limit=0.89:level=false[mix]", saidas.join(""), saidas.len());
    Some((args, filtro))
}

/// Junta os PNGs do job com FFmpeg nos formatos pedidos (mp4, webm, prores), com a mixagem de som.
async fn render_finalizar(State(e): State<E>, Rota(job): Rota<String>, Json(f): Json<Finalizar>) -> Response {
    if !nome_seguro(&job) { return erro(StatusCode::BAD_REQUEST, "job inválido") }
    let pasta = e.proj().join("saidas/render").join(&job);
    let fpsn = f.fps.unwrap_or(24).max(1);
    let fps = fpsn.to_string();
    let nome = f.nome.clone().filter(|n| nome_seguro(n)).unwrap_or_else(|| job.clone());
    let quadros = std::fs::read_dir(&pasta).map(|d| d.filter_map(|x| x.ok()).filter(|x| x.file_name().to_string_lossy().ends_with(".png")).count()).unwrap_or(0);
    let dur = quadros as f64 / fpsn as f64;
    let mix = montar_mix(&e, &f, dur);
    let pasta_final = match f.pasta.as_deref().map(str::trim).filter(|p| !p.is_empty()) {
        Some(p) => { let p = PathBuf::from(p); if !p.is_absolute() { return erro(StatusCode::BAD_REQUEST, "pasta de destino precisa ser absoluta"); } if let Err(x) = std::fs::create_dir_all(&p) { return erro(StatusCode::BAD_REQUEST, format!("não criou a pasta de destino: {x}")); } p }
        None => e.proj().join("saidas"),
    };
    let script = pasta.join("mix.txt");
    if let Some((_, filtro)) = &mix { if let Err(x) = std::fs::write(&script, filtro) { return erro(StatusCode::INTERNAL_SERVER_ERROR, format!("não gravou a mixagem: {x}")); } }
    // MP4: NVENC na placa NVIDIA quando existe (QP 17 fixo: mesma qualidade e tamanho do x264 CRF 16
    // medidos por SSIM contra os PNGs, ~15x mais rápido; VBR/CQ subcodifica a chuva e o grão);
    // senão libx264 em todos os núcleos. Os formatos pedidos codificam em paralelo.
    let nvenc = tem_nvenc(&e).await;
    let nucleos = std::thread::available_parallelism().map(|n| n.get()).unwrap_or(4).to_string();
    let bt709 = ["-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709"];
    let mut tarefas = vec![];
    for fmt in f.formatos.clone().unwrap_or_else(|| vec!["mp4".into()]) {
        let (ext, codec): (&str, Vec<String>) = match fmt.as_str() {
            "mp4" if nvenc => ("mp4", ["-c:v", "h264_nvenc", "-preset", "p7", "-tune", "hq", "-rc", "constqp", "-qp", "17", "-profile:v", "high", "-spatial-aq", "1", "-temporal-aq", "1", "-bf", "3", "-pix_fmt", "yuv420p"].iter().chain(&bt709).chain(&["-movflags", "+faststart"]).map(|s| s.to_string()).collect()),
            "mp4" => ("mp4", ["-c:v", "libx264", "-preset", "slow", "-crf", "16", "-threads", "0", "-pix_fmt", "yuv420p"].iter().chain(&bt709).chain(&["-movflags", "+faststart"]).map(|s| s.to_string()).collect()),
            "webm" => ("webm", ["-c:v", "libvpx-vp9", "-b:v", "0", "-crf", "28", "-row-mt", "1", "-threads", nucleos.as_str(), "-deadline", "good", "-cpu-used", "2", "-pix_fmt", "yuv420p"].iter().map(|s| s.to_string()).collect()),
            "prores" => ("mov", ["-c:v", "prores_ks", "-profile:v", "3", "-threads", "0", "-pix_fmt", "yuv422p10le"].iter().map(|s| s.to_string()).collect()),
            _ => continue,
        };
        let destino = pasta_final.join(format!("{nome}.{ext}"));
        let mut cmd = tokio::process::Command::new(&e.ffmpeg);
        cmd.arg("-y").arg("-framerate").arg(&fps).arg("-i").arg(pasta.join("q_%05d.png"));
        if let Some((entradas, _)) = &mix {
            cmd.args(entradas).arg("-filter_complex_script").arg(&script).arg("-map").arg("0:v").arg("-map").arg("[mix]")
                .arg("-c:a").arg(match ext { "webm" => "libopus", "mov" => "pcm_s16le", _ => "aac" }).arg("-b:a").arg("192k");
        }
        cmd.args(&codec).arg(&destino);
        let codificador = if ext == "mp4" && nvenc { "h264_nvenc" } else { codec.get(1).map(|s| s.as_str()).unwrap_or("") }.to_string();
        tarefas.push(async move { (fmt, destino, codificador, cmd.output().await) });
    }
    let mut saidas = vec![];
    for (fmt, destino, codificador, r) in futures_util::future::join_all(tarefas).await {
        match r {
            Ok(o) if o.status.success() => saidas.push(json!({ "formato": fmt, "arquivo": destino.display().to_string(), "codificador": codificador })),
            Ok(o) => return erro(StatusCode::INTERNAL_SERVER_ERROR, format!("ffmpeg falhou em {fmt}: {}", String::from_utf8_lossy(&o.stderr).lines().rev().take(4).collect::<Vec<_>>().join(" | "))),
            Err(x) => return erro(StatusCode::INTERNAL_SERVER_ERROR, format!("ffmpeg não abriu: {x}")),
        }
    }
    Json(json!({ "ok": true, "saidas": saidas, "sons": f.sons.len(), "duracao_s": dur, "nvenc": nvenc })).into_response()
}

/// Catálogo da biblioteca de sons da aplicação (sons/catalogo.json).
async fn catalogo_sons(State(e): State<E>) -> Response {
    match tokio::fs::read(e.raiz.join("sons/catalogo.json")).await {
        Ok(b) => ([("content-type", "application/json")], b).into_response(),
        Err(_) => erro(StatusCode::NOT_FOUND, "biblioteca de sons não montada (rode ferramentas/montar-sons.mjs)"),
    }
}

#[derive(Deserialize)]
struct Comando { nome: String, #[serde(default)] args: Value, timeout_s: Option<u64> }

/// Ponte MCP/CLI → navegador: envia o comando ao estúdio aberto e espera a resposta.
async fn comando(State(e): State<E>, Json(c): Json<Comando>) -> Response {
    match pedir(&e, &c.nome, c.args, c.timeout_s.unwrap_or(60)).await { Ok(v) => Json(v).into_response(), Err(r) => r }
}

/// Envia um comando à página aberta e espera a resposta.
async fn pedir(e: &E, nome: &str, args: Value, timeout_s: u64) -> std::result::Result<Value, Response> {
    if e.navegadores.load(Ordering::SeqCst) == 0 {
        return Err(erro(StatusCode::SERVICE_UNAVAILABLE, "nenhum estúdio aberto no navegador: abra http://127.0.0.1:7878"));
    }
    let id = e.seq.fetch_add(1, Ordering::SeqCst);
    let (tx, rx) = oneshot::channel();
    e.pendentes.lock().unwrap().insert(id, tx);
    let _ = e.eventos.send(json!({ "tipo": "comando", "id": id, "nome": nome, "args": args }).to_string());
    match tokio::time::timeout(Duration::from_secs(timeout_s), rx).await {
        Ok(Ok(v)) => Ok(v),
        _ => { e.pendentes.lock().unwrap().remove(&id); Err(erro(StatusCode::GATEWAY_TIMEOUT, "o estúdio não respondeu a tempo")) }
    }
}

#[derive(Deserialize)]
struct EspelhoQ { imagem: Option<bool>, marcar: Option<bool>, escala: Option<f64> }

/// Espelho por HTTP simples (para modelos sem MCP): GET /api/espelho → JSON com estado e árvore em
/// texto (imagem=1 inclui o PNG em base64); GET /api/espelho.png → só a imagem marcada.
async fn espelho_json(State(e): State<E>, Query(q): Query<EspelhoQ>) -> Response {
    let args = json!({ "imagem": q.imagem.unwrap_or(false), "marcar": q.marcar.unwrap_or(true), "escala": q.escala.unwrap_or(1.0) });
    match pedir(&e, "espelho", args, 120).await { Ok(v) => Json(v).into_response(), Err(r) => r }
}
async fn espelho_png(State(e): State<E>, Query(q): Query<EspelhoQ>) -> Response {
    use base64::Engine;
    let args = json!({ "imagem": true, "marcar": q.marcar.unwrap_or(true), "escala": q.escala.unwrap_or(1.0) });
    match pedir(&e, "espelho", args, 120).await {
        Ok(v) => match v["png"].as_str().map(|b| base64::engine::general_purpose::STANDARD.decode(b.trim_start_matches("data:image/png;base64,"))) {
            Some(Ok(png)) => ([(axum::http::header::CONTENT_TYPE, "image/png")], png).into_response(),
            _ => erro(StatusCode::INTERNAL_SERVER_ERROR, v["aviso_imagem"].as_str().unwrap_or("sem imagem").to_string()),
        },
        Err(r) => r,
    }
}
async fn interagir_http(State(e): State<E>, Json(a): Json<Value>) -> Response {
    match pedir(&e, "interagir", a, 120).await { Ok(v) => Json(v).into_response(), Err(r) => r }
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
