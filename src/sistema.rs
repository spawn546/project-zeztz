//! Funções do aplicativo fora do projeto aberto: tela de boas-vindas (listar, abrir e criar projetos),
//! seletor de pasta nativo do Windows, monitor de desempenho (o que está roubando CPU, RAM e placa)
//! e o gerador 3D local (Hunyuan3D 2mini em Python, opcional, instalado em motores/).

use crate::servidor::{erro, vigiar, E};
use axum::{
    extract::{Query, State},
    http::StatusCode,
    response::{IntoResponse, Response},
    Json,
};
use serde::Deserialize;
use serde_json::{json, Value};
use std::{
    path::{Path, PathBuf},
    sync::Mutex,
    time::{SystemTime, UNIX_EPOCH},
};
use tokio::io::{AsyncBufReadExt, AsyncReadExt};

fn agora_s() -> u64 { SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0) }

// ───────────────────────────── projetos ─────────────────────────────

fn pasta_projetos(e: &E) -> PathBuf { e.raiz.join("projetos") }

fn resumo_projeto(p: &Path) -> Option<Value> {
    let m: Value = serde_json::from_str(&std::fs::read_to_string(p.join("projeto.json")).ok()?).ok()?;
    let mut shots = 0usize;
    let mut capa: Option<String> = None;
    if let Ok(eps) = std::fs::read_dir(p.join("episodios")) {
        for ep in eps.flatten().filter(|x| x.path().is_dir()) {
            if let Ok(ls) = std::fs::read_dir(ep.path()) { shots += ls.flatten().filter(|x| x.path().extension().is_some_and(|e| e == "json")).count(); }
        }
    }
    for c in ["capa.png", "capa.jpg", "referencias/capa.png"] { if p.join(c).exists() { capa = Some(c.into()); break; } }
    if capa.is_none() {
        if let Ok(ls) = std::fs::read_dir(p.join("referencias")) {
            let mut v: Vec<String> = ls.flatten().map(|x| x.file_name().to_string_lossy().to_string())
                .filter(|n| { let n = n.to_ascii_lowercase(); n.ends_with(".png") || n.ends_with(".jpg") || n.ends_with(".jpeg") }).collect();
            v.sort();
            capa = v.first().map(|n| format!("referencias/{n}"));
        }
    }
    let modificado = std::fs::metadata(p.join("projeto.json")).and_then(|m| m.modified()).ok()
        .and_then(|t| t.duration_since(UNIX_EPOCH).ok()).map(|d| d.as_secs()).unwrap_or(0);
    Some(json!({
        "pasta": p.file_name()?.to_string_lossy(),
        "nome": m["nome"].as_str().unwrap_or(""),
        "descricao": m["descricao"].as_str().unwrap_or(""),
        "fps": m["fps"], "resolucao": m["resolucao"], "episodios": m["episodios"].as_array().map(|a| a.len()).unwrap_or(0),
        "shots": shots, "capa": capa, "modificado": modificado,
    }))
}

pub async fn listar_projetos(State(e): State<E>) -> Response {
    let atual = e.proj();
    let mut v = vec![];
    if let Ok(ls) = std::fs::read_dir(pasta_projetos(&e)) {
        for x in ls.flatten().filter(|x| x.path().is_dir()) {
            if let Some(mut r) = resumo_projeto(&x.path()) {
                r["aberto"] = json!(x.path() == atual);
                v.push(r);
            }
        }
    }
    v.sort_by_key(|r| std::cmp::Reverse(r["modificado"].as_u64().unwrap_or(0)));
    Json(json!({ "projetos": v, "aberto": atual.file_name().map(|n| n.to_string_lossy().to_string()) })).into_response()
}

fn pasta_valida(n: &str) -> bool { !n.is_empty() && n.len() < 64 && n.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_') }

#[derive(Deserialize)]
pub struct AbrirP { pasta: String }

pub async fn abrir_projeto(State(e): State<E>, Json(a): Json<AbrirP>) -> Response {
    if !pasta_valida(&a.pasta) { return erro(StatusCode::BAD_REQUEST, "nome de pasta inválido") }
    let p = pasta_projetos(&e).join(&a.pasta);
    if !p.join("projeto.json").exists() { return erro(StatusCode::NOT_FOUND, "projeto não existe") }
    *e.projeto.write().unwrap() = p.clone();
    if let Err(x) = vigiar(e.clone()) { return erro(StatusCode::INTERNAL_SERVER_ERROR, format!("não vigiou o projeto: {x}")) }
    let _ = e.eventos.send(json!({ "tipo": "projeto", "pasta": a.pasta }).to_string());
    Json(json!({ "ok": true, "pasta": a.pasta, "caminho": p.display().to_string() })).into_response()
}

#[derive(Deserialize)]
pub struct NovoP { nome: String, #[serde(default)] vertical: bool, fps: Option<u32> }

/// Cria um projeto vazio: projeto.json, EP01 com um shot vazio e as pastas padrão.
pub async fn novo_projeto(State(e): State<E>, Json(n): Json<NovoP>) -> Response {
    let nome = n.nome.trim();
    if nome.is_empty() { return erro(StatusCode::BAD_REQUEST, "dê um nome ao projeto") }
    let mut pasta: String = nome.to_lowercase().chars().map(|c| match c {
        'á' | 'à' | 'â' | 'ã' => 'a', 'é' | 'ê' => 'e', 'í' => 'i', 'ó' | 'ô' | 'õ' => 'o', 'ú' => 'u', 'ç' => 'c',
        c if c.is_ascii_alphanumeric() => c, _ => '-' }).collect();
    pasta = pasta.split('-').filter(|s| !s.is_empty()).collect::<Vec<_>>().join("-");
    if !pasta_valida(&pasta) { return erro(StatusCode::BAD_REQUEST, "use letras e números no nome") }
    let p = pasta_projetos(&e).join(&pasta);
    if p.exists() { return erro(StatusCode::CONFLICT, format!("já existe um projeto na pasta {pasta}")) }
    let fps = n.fps.unwrap_or(24);
    let res = if n.vertical { json!([1080, 1920]) } else { json!([1920, 1080]) };
    let manifesto = json!({ "nome": nome, "versao_estudio": "0.1.0", "unidades": "metros", "eixo_cima": "Y", "fps": fps, "resolucao": res,
        "tonemapping": "AgX", "exposicao": 1, "episodios": ["EP01"] });
    let shot = json!({ "id": "SH010", "episodio": "EP01", "quadros": [0, fps * 5 - 1], "assets": [], "trilhas": [], "camera": { "lente_mm": 35 } });
    let r = (|| -> std::io::Result<()> {
        for d in ["biblioteca/personagens", "biblioteca/cenarios", "biblioteca/props", "episodios/EP01", "referencias", "audio"] { std::fs::create_dir_all(p.join(d))?; }
        std::fs::write(p.join("projeto.json"), serde_json::to_vec_pretty(&manifesto)?)?;
        std::fs::write(p.join("episodios/EP01/SH010.json"), serde_json::to_vec_pretty(&shot)?)?;
        Ok(())
    })();
    if let Err(x) = r { return erro(StatusCode::INTERNAL_SERVER_ERROR, x.to_string()) }
    Json(json!({ "ok": true, "pasta": pasta })).into_response()
}

/// Capa do projeto (para a tela de boas-vindas), sem precisar abrir o projeto.
#[derive(Deserialize)]
pub struct CapaQ { pasta: String, arquivo: String }

pub async fn capa_projeto(State(e): State<E>, Query(q): Query<CapaQ>) -> Response {
    if !pasta_valida(&q.pasta) { return erro(StatusCode::BAD_REQUEST, "pasta inválida") }
    let Some(p) = crate::caminhos::dentro(&pasta_projetos(&e).join(&q.pasta), &q.arquivo) else { return erro(StatusCode::BAD_REQUEST, "arquivo inválido") };
    match tokio::fs::read(&p).await {
        Ok(b) => {
            let t = if q.arquivo.to_ascii_lowercase().ends_with(".png") { "image/png" } else { "image/jpeg" };
            ([("content-type", t), ("cache-control", "max-age=60")], b).into_response()
        }
        Err(_) => erro(StatusCode::NOT_FOUND, "sem capa"),
    }
}

// ───────────────────────────── seletor de pasta ─────────────────────────────

#[derive(Deserialize)]
pub struct PastaQ { inicial: Option<String>, titulo: Option<String> }

/// Janela nativa do Windows para escolher uma pasta (IFileOpenDialog). Bloqueia até o usuário escolher.
pub async fn escolher_pasta(Query(q): Query<PastaQ>) -> Response {
    let r = tokio::task::spawn_blocking(move || {
        let mut d = rfd::FileDialog::new().set_title(q.titulo.as_deref().unwrap_or("Escolha a pasta"));
        if let Some(i) = q.inicial.as_deref().filter(|i| Path::new(i).is_dir()) { d = d.set_directory(i); }
        d.pick_folder()
    }).await;
    match r {
        Ok(Some(p)) => Json(json!({ "pasta": p.display().to_string() })).into_response(),
        Ok(None) => Json(json!({ "cancelado": true })).into_response(),
        Err(x) => erro(StatusCode::INTERNAL_SERVER_ERROR, x.to_string()),
    }
}

// ───────────────────────────── desempenho ─────────────────────────────

/// Processos que nunca podem ser encerrados por aqui: o próprio Windows, o estúdio, o navegador que mostra
/// o estúdio e o Claude (que opera o estúdio).
const PROTEGIDOS: &[&str] = &["system", "idle", "registry", "smss", "csrss", "wininit", "winlogon", "services", "lsass", "svchost", "dwm",
    "explorer", "fontdrvhost", "memory compression", "memcompression", "sihost", "ctfmon", "audiodg", "searchhost", "startmenuexperiencehost",
    "shellexperiencehost", "runtimebroker", "taskhostw", "securityhealthservice", "msmpeng", "nissrv", "conhost", "spoolsv", "wudfhost",
    "lsaiso", "secure system", "nvcontainer", "nvdisplay.container", "estudio", "claude", "chrome", "msedge", "powershell", "pwsh", "bash",
    "windowsterminal", "openconsole", "node", "python", "textinputhost", "dllhost", "wmiprvse", "smartscreen", "uv"];

/// Programas que costumam pesar e podem ser fechados sem prejuízo para gerar ou renderizar.
const PESADOS: &[(&str, &str)] = &[
    ("steam", "loja de jogos"), ("steamwebhelper", "loja de jogos"), ("epicgameslauncher", "loja de jogos"), ("battle.net", "loja de jogos"),
    ("eadesktop", "loja de jogos"), ("riotclientservices", "loja de jogos"), ("galaxyclient", "loja de jogos"), ("ubisoftconnect", "loja de jogos"),
    ("discord", "chat"), ("spotify", "música"), ("teams", "chat"), ("ms-teams", "chat"), ("slack", "chat"), ("whatsapp", "chat"), ("telegram", "chat"),
    ("obs64", "gravação"), ("onedrive", "sincronização"), ("googledrivefs", "sincronização"), ("dropbox", "sincronização"),
    ("wallpaper64", "papel de parede animado"), ("wallpaper32", "papel de parede animado"), ("lively", "papel de parede animado"),
    ("photoshop", "Adobe"), ("afterfx", "Adobe"), ("premiere pro", "Adobe"), ("adobe premiere pro", "Adobe"), ("creative cloud", "Adobe"),
    ("blender", "3D"), ("unity", "motor de jogo"), ("unrealeditor", "motor de jogo"), ("vlc", "vídeo"), ("mpc-hc64", "vídeo"),
    ("firefox", "navegador"), ("opera", "navegador"), ("brave", "navegador"), ("ollama", "IA local"), ("llama-server", "IA local"),
    ("lm studio", "IA local"), ("comfyui", "IA local"), ("docker desktop", "containers"), ("vmmem", "máquina virtual / WSL"), ("vmmemwsl", "máquina virtual / WSL"),
];

pub struct Monitor { sys: sysinfo::System, gpu_cache: (u64, std::collections::HashMap<u32, (f64, f64)>) }
impl Default for Monitor { fn default() -> Self { Monitor { sys: sysinfo::System::new(), gpu_cache: (0, Default::default()) } } }

fn base_nome(n: &str) -> String { n.to_lowercase().trim_end_matches(".exe").to_string() }

/// Uso da placa por processo pelas classes WMI de desempenho da GPU (nomes em inglês em qualquer idioma do Windows).
fn gpu_por_processo() -> std::collections::HashMap<u32, (f64, f64)> {
    let script = "$ErrorActionPreference='SilentlyContinue';$u=Get-CimInstance Win32_PerfFormattedData_GPUPerformanceCounters_GPUEngine|?{$_.UtilizationPercentage -gt 0}|%{\"U $($_.Name) $($_.UtilizationPercentage)\"};$m=Get-CimInstance Win32_PerfFormattedData_GPUPerformanceCounters_GPUProcessMemory|?{$_.DedicatedUsage -gt 0}|%{\"M $($_.Name) $($_.DedicatedUsage)\"};$u;$m";
    let mut mapa: std::collections::HashMap<u32, (f64, f64)> = Default::default();
    let Ok(o) = std::process::Command::new("powershell").args(["-NoProfile", "-NonInteractive", "-Command", script]).creation_flags_sem_janela().output() else { return mapa };
    for l in String::from_utf8_lossy(&o.stdout).lines() {
        let mut it = l.split_whitespace();
        let (Some(t), Some(nome), Some(v)) = (it.next(), it.next(), it.next()) else { continue };
        let Some(pid) = nome.split("pid_").nth(1).and_then(|s| s.split('_').next()).and_then(|s| s.parse::<u32>().ok()) else { continue };
        let v: f64 = v.parse().unwrap_or(0.0);
        let e = mapa.entry(pid).or_insert((0.0, 0.0));
        if t == "U" { e.0 += v } else { e.1 += v / 1048576.0 }
    }
    mapa
}

trait SemJanela { fn creation_flags_sem_janela(&mut self) -> &mut Self; }
impl SemJanela for std::process::Command {
    fn creation_flags_sem_janela(&mut self) -> &mut Self {
        #[cfg(windows)] { use std::os::windows::process::CommandExt; self.creation_flags(0x0800_0000); }
        self
    }
}

fn nvidia_smi() -> Value {
    let Ok(o) = std::process::Command::new("nvidia-smi").args(["--query-gpu=name,utilization.gpu,memory.used,memory.total,temperature.gpu,power.draw", "--format=csv,noheader,nounits"]).creation_flags_sem_janela().output() else { return Value::Null };
    let s = String::from_utf8_lossy(&o.stdout);
    let c: Vec<&str> = s.lines().next().unwrap_or("").split(',').map(|x| x.trim()).collect();
    if c.len() < 5 { return Value::Null }
    let n = |i: usize| c.get(i).and_then(|x| x.parse::<f64>().ok());
    json!({ "nome": c[0], "uso": n(1), "vram_usada_mb": n(2), "vram_total_mb": n(3), "temperatura": n(4), "watts": n(5) })
}

pub async fn desempenho(State(e): State<E>) -> Response {
    let e2 = e.clone();
    let r = tokio::task::spawn_blocking(move || {
        let mut m = e2.monitor.lock().unwrap();
        // CPU por processo precisa de duas leituras: a primeira chamada mede por 400 ms
        let primeira = m.sys.processes().is_empty();
        m.sys.refresh_cpu_usage();
        m.sys.refresh_processes(sysinfo::ProcessesToUpdate::All, true);
        if primeira { std::thread::sleep(std::time::Duration::from_millis(400)); m.sys.refresh_cpu_usage(); m.sys.refresh_processes(sysinfo::ProcessesToUpdate::All, true); }
        m.sys.refresh_memory();
        if agora_s().saturating_sub(m.gpu_cache.0) >= 3 { m.gpu_cache = (agora_s(), gpu_por_processo()); }
        let nucleos = m.sys.cpus().len().max(1) as f64;
        let eu = std::process::id();
        // agrupa por nome (Chrome tem dezenas de processos)
        let mut grupos: std::collections::HashMap<String, (Vec<u32>, f64, f64, f64, f64)> = Default::default();
        for (pid, p) in m.sys.processes() {
            let nome = p.name().to_string_lossy().to_string();
            let g = grupos.entry(nome).or_insert((vec![], 0.0, 0.0, 0.0, 0.0));
            g.0.push(pid.as_u32());
            g.1 += p.cpu_usage() as f64 / nucleos;
            g.2 += p.memory() as f64 / 1048576.0;
            if let Some((gu, gv)) = m.gpu_cache.1.get(&pid.as_u32()) { g.3 += gu; g.4 += gv; }
        }
        let mut lista: Vec<Value> = grupos.into_iter().map(|(nome, (pids, cpu, ram, gpu, vram))| {
            let b = base_nome(&nome);
            let protegido = pids.contains(&eu) || PROTEGIDOS.iter().any(|x| b == *x || b.starts_with(&format!("{x}.")));
            let tipo = PESADOS.iter().find(|(k, _)| b == *k || b.starts_with(k)).map(|(_, t)| *t);
            let peso = cpu * 1.0 + gpu * 1.5 + vram / 80.0 + ram / 400.0;
            json!({ "nome": nome, "pids": pids, "processos": pids.len(), "cpu": (cpu * 10.0).round() / 10.0, "ram_mb": ram.round(), "gpu": (gpu * 10.0).round() / 10.0,
                "vram_mb": vram.round(), "protegido": protegido, "tipo": tipo, "peso": peso,
                "pode_fechar": !protegido && (tipo.is_some() || peso > 6.0) })
        }).filter(|v| v["peso"].as_f64().unwrap_or(0.0) > 0.4 || v["tipo"].is_string()).collect();
        lista.sort_by(|a, b| b["peso"].as_f64().partial_cmp(&a["peso"].as_f64()).unwrap_or(std::cmp::Ordering::Equal));
        lista.truncate(40);
        json!({
            "cpu": (m.sys.global_cpu_usage() as f64 * 10.0).round() / 10.0, "nucleos": nucleos,
            "ram_usada_mb": (m.sys.used_memory() as f64 / 1048576.0).round(), "ram_total_mb": (m.sys.total_memory() as f64 / 1048576.0).round(),
            "gpu": nvidia_smi(), "processos": lista,
        })
    }).await;
    match r { Ok(v) => Json(v).into_response(), Err(x) => erro(StatusCode::INTERNAL_SERVER_ERROR, x.to_string()) }
}

#[derive(Deserialize)]
pub struct Encerrar { nome: String }

/// Encerra todos os processos com esse nome (nunca os protegidos).
pub async fn encerrar(State(e): State<E>, Json(a): Json<Encerrar>) -> Response {
    let b = base_nome(&a.nome);
    if PROTEGIDOS.iter().any(|x| b == *x || b.starts_with(&format!("{x}."))) { return erro(StatusCode::FORBIDDEN, format!("{} é protegido: o estúdio ou o Windows dependem dele", a.nome)) }
    let mut m = e.monitor.lock().unwrap();
    m.sys.refresh_processes(sysinfo::ProcessesToUpdate::All, true);
    let eu = std::process::id();
    let mut n = 0;
    for (pid, p) in m.sys.processes() {
        if pid.as_u32() != eu && p.name().to_string_lossy().eq_ignore_ascii_case(&a.nome) && p.kill() { n += 1; }
    }
    Json(json!({ "ok": n > 0, "encerrados": n })).into_response()
}

// ───────────────────────────── gerador 3D ─────────────────────────────

#[derive(Default)]
pub struct Gerador { pub estado: Mutex<Value>, pub pid: Mutex<Option<u32>> }

fn motores(e: &E) -> PathBuf { e.raiz.join("motores") }
fn python(e: &E) -> PathBuf { motores(e).join("venv/Scripts/python.exe") }

fn pesos_ok(e: &E) -> bool {
    let b = motores(e).join("pesos/tencent/Hunyuan3D-2mini");
    b.join("hunyuan3d-dit-v2-mini-turbo/config.yaml").exists() && b.join("hunyuan3d-vae-v2-mini-turbo/config.yaml").exists()
}

pub async fn gerador_estado(State(e): State<E>) -> Response {
    let instalado = python(&e).exists() && pesos_ok(&e);
    let blender = motores(&e).join("blender/blender.exe").exists();
    let est = e.gerador.estado.lock().unwrap().clone();
    Json(json!({ "instalado": instalado, "blender": blender, "python": python(&e).exists(), "pesos": pesos_ok(&e), "trabalho": est })).into_response()
}

#[derive(Deserialize)]
pub struct Pedido {
    /// imagem em base64 (PNG/JPG) ou caminho dentro do projeto
    imagem_b64: Option<String>,
    imagem: Option<String>,
    nome: String,
    #[serde(default)] categoria: Option<String>,
    passos: Option<u32>, octree: Option<u32>, semente: Option<u64>, faces: Option<u32>,
    #[serde(default = "verdadeiro")] remover_fundo: bool,
    #[serde(default = "verdadeiro")] cor: bool,
    /// vistas extras em base64 para o modo multivista (Hunyuan3D-2mv): esquerda, costas, direita
    #[serde(default)] vistas: std::collections::HashMap<String, String>,
    /// separa a malha em N partes por cor (cada uma vira um material trocável); 0 = não separa
    #[serde(default)] partes: u32,
}
fn verdadeiro() -> bool { true }

fn publicar(e: &E, v: Value) {
    *e.gerador.estado.lock().unwrap() = v.clone();
    let _ = e.eventos.send(json!({ "tipo": "gerador", "estado": v }).to_string());
}

pub async fn gerar(State(e): State<E>, Json(p): Json<Pedido>) -> Response {
    use base64::Engine;
    if e.gerador.pid.lock().unwrap().is_some() { return erro(StatusCode::CONFLICT, "já existe uma geração rodando") }
    if !python(&e).exists() || !pesos_ok(&e) { return erro(StatusCode::PRECONDITION_FAILED, "gerador não instalado: rode bash ferramentas/gerador3d/instalar.sh") }
    let nome: String = p.nome.trim().to_lowercase().chars().map(|c| if c.is_ascii_alphanumeric() { c } else { '-' }).collect();
    let nome = nome.trim_matches('-').to_string();
    if nome.is_empty() { return erro(StatusCode::BAD_REQUEST, "dê um nome ao modelo") }
    let cat = p.categoria.as_deref().filter(|c| ["personagens", "props", "cenarios"].contains(c)).unwrap_or("props");
    let rel = format!("biblioteca/gerados/{nome}");
    let saida = e.proj().join(&rel);
    if let Err(x) = std::fs::create_dir_all(&saida) { return erro(StatusCode::INTERNAL_SERVER_ERROR, x.to_string()) }
    let entrada = saida.join("entrada.png");
    if let Some(b) = p.imagem_b64.as_deref() {
        let b = b.split_once("base64,").map(|x| x.1).unwrap_or(b);
        match base64::engine::general_purpose::STANDARD.decode(b) { Ok(bytes) => { let _ = std::fs::write(&entrada, bytes); } Err(_) => return erro(StatusCode::BAD_REQUEST, "imagem base64 inválida") }
    } else if let Some(c) = p.imagem.as_deref().and_then(|c| crate::caminhos::dentro(&e.proj(), c)).filter(|c| c.exists()) {
        let _ = std::fs::copy(c, &entrada);
    } else { return erro(StatusCode::BAD_REQUEST, "mande imagem_b64 ou imagem (caminho no projeto)") }
    let mut extras = Vec::new();
    for (k, b) in &p.vistas {
        if !["esquerda", "costas", "direita"].contains(&k.as_str()) { return erro(StatusCode::BAD_REQUEST, format!("vista desconhecida: {k} (use esquerda, costas, direita)")) }
        let b = b.split_once("base64,").map(|x| x.1).unwrap_or(b);
        let arq = saida.join(format!("{k}.png"));
        match base64::engine::general_purpose::STANDARD.decode(b) { Ok(bytes) => { let _ = std::fs::write(&arq, bytes); } Err(_) => return erro(StatusCode::BAD_REQUEST, format!("vista {k}: base64 inválido")) }
        extras.push((k.clone(), arq));
    }
    if !extras.is_empty() && !motores(&e).join("pesos/tencent/Hunyuan3D-2mv/hunyuan3d-dit-v2-mv-turbo/config.yaml").exists() {
        return erro(StatusCode::PRECONDITION_FAILED, "modo multivista precisa dos pesos Hunyuan3D-2mv: rode bash ferramentas/gerador3d/instalar.sh")
    }

    let script = e.raiz.join("ferramentas/gerador3d/gerar.py");
    let mut cmd = tokio::process::Command::new(python(&e));
    cmd.arg("-u").arg(&script).arg("--imagem").arg(&entrada).arg("--saida").arg(&saida).arg("--nome").arg(&nome)
        .arg("--passos").arg(p.passos.unwrap_or(8).to_string()).arg("--octree").arg(p.octree.unwrap_or(256).to_string())
        .arg("--semente").arg(p.semente.unwrap_or(1234).to_string()).arg("--faces").arg(p.faces.unwrap_or(40000).to_string());
    if !p.remover_fundo { cmd.arg("--sem-remover-fundo"); }
    if !p.cor { cmd.arg("--sem-cor"); }
    for (k, arq) in &extras { cmd.arg(format!("--{k}")).arg(arq); }
    if p.partes > 0 { cmd.arg("--partes").arg(p.partes.min(12).to_string()); }
    cmd.env("HF_HOME", motores(&e).join("hf")).env("HY3DGEN_MODELS", motores(&e).join("pesos")).env("HF_HUB_OFFLINE", "1").env("PYTHONIOENCODING", "utf-8")
        .env("U2NET_HOME", motores(&e).join("u2net")).current_dir(motores(&e).join("Hunyuan3D-2"))
        .stdout(std::process::Stdio::piped()).stderr(std::process::Stdio::piped()).kill_on_drop(false);
    #[cfg(windows)] { cmd.creation_flags(0x0800_0000); }
    let mut filho = match cmd.spawn() { Ok(c) => c, Err(x) => return erro(StatusCode::INTERNAL_SERVER_ERROR, format!("não iniciou o Python: {x}")) };
    *e.gerador.pid.lock().unwrap() = filho.id();
    let inicio = agora_s();
    let base = json!({ "nome": nome, "categoria": cat, "pasta": rel, "inicio": inicio, "fase": "iniciando", "progresso": 0.0, "rodando": true, "log": [] });
    publicar(&e, base.clone());

    let stdout = filho.stdout.take().unwrap();
    let mut stderr = filho.stderr.take().unwrap();
    let e2 = e.clone();
    tokio::spawn(async move {
        let estado = std::sync::Arc::new(Mutex::new(base));
        // stderr: barras do tqdm (separadas por \r) viram progresso da fase atual; o resto vai para o log
        let (e3, est3) = (e2.clone(), estado.clone());
        let leitor_err = tokio::spawn(async move {
            let mut buf = vec![0u8; 4096];
            let mut resto = String::new();
            while let Ok(n) = stderr.read(&mut buf).await {
                if n == 0 { break }
                resto.push_str(&String::from_utf8_lossy(&buf[..n]));
                while let Some(i) = resto.find(['\r', '\n']) {
                    let linha: String = resto.drain(..=i).collect();
                    let linha = linha.trim();
                    if linha.is_empty() { continue }
                    let mut s = est3.lock().unwrap();
                    if let Some(pc) = linha.split('%').next().and_then(|a| a.rsplit([' ', ':']).next()).and_then(|x| x.trim().parse::<f64>().ok()).filter(|_| linha.contains("%|")) {
                        s["sub"] = json!(pc / 100.0);
                    } else if let Some(l) = s["log"].as_array_mut() { l.push(json!(linha.chars().take(300).collect::<String>())); if l.len() > 60 { l.remove(0); } }
                    let v = s.clone(); drop(s); publicar(&e3, v);
                }
            }
        });
        let mut linhas = tokio::io::BufReader::new(stdout).lines();
        while let Ok(Some(l)) = linhas.next_line().await {
            let Ok(msg) = serde_json::from_str::<Value>(&l) else { continue };
            let mut s = estado.lock().unwrap();
            if let Some(o) = msg.as_object() { for (k, v) in o { s[k] = v.clone(); } }
            s["sub"] = json!(0.0);
            let v = s.clone(); drop(s); publicar(&e2, v);
        }
        let _ = leitor_err.await;
        let fim = filho.wait().await;
        *e2.gerador.pid.lock().unwrap() = None;
        let mut s = estado.lock().unwrap().clone();
        s["rodando"] = json!(false);
        s["duracao_s"] = json!(agora_s().saturating_sub(inicio));
        let ok = fim.map(|c| c.success()).unwrap_or(false);
        if !ok && s["fase"] != "pronto" { s["fase"] = json!("falhou"); }
        publicar(&e2, s);
    });
    Json(json!({ "ok": true, "pasta": rel })).into_response()
}

pub async fn cancelar(State(e): State<E>) -> Response {
    let pid = *e.gerador.pid.lock().unwrap();
    let Some(pid) = pid else { return Json(json!({ "ok": false, "motivo": "nada rodando" })).into_response() };
    let mut m = e.monitor.lock().unwrap();
    m.sys.refresh_processes(sysinfo::ProcessesToUpdate::All, true);
    let ok = m.sys.process(sysinfo::Pid::from_u32(pid)).map(|p| p.kill()).unwrap_or(false);
    Json(json!({ "ok": ok })).into_response()
}

/// Modelos já gerados no projeto aberto (biblioteca/gerados/*/meta.json).
pub async fn gerados(State(e): State<E>) -> Response {
    let mut v = vec![];
    if let Ok(ls) = std::fs::read_dir(e.proj().join("biblioteca/gerados")) {
        for x in ls.flatten().filter(|x| x.path().is_dir()) {
            if let Some(m) = std::fs::read_to_string(x.path().join("meta.json")).ok().and_then(|s| serde_json::from_str::<Value>(&s).ok()) { v.push(m); }
        }
    }
    v.sort_by_key(|m| std::cmp::Reverse(m["criado"].as_u64().unwrap_or(0)));
    Json(json!(v)).into_response()
}

/// Converte .blend/.fbx/.obj (caminho absoluto ou do projeto) em GLB com o Blender portátil.
#[derive(Deserialize)]
pub struct Converter { origem: String, destino: String }

pub async fn converter(State(e): State<E>, Json(c): Json<Converter>) -> Response {
    let blender = motores(&e).join("blender/blender.exe");
    if !blender.exists() { return erro(StatusCode::PRECONDITION_FAILED, "Blender portátil não instalado (ferramentas/gerador3d/instalar.sh)") }
    let origem = if Path::new(&c.origem).is_absolute() { PathBuf::from(&c.origem) } else { match crate::caminhos::dentro(&e.proj(), &c.origem) { Some(p) => p, None => return erro(StatusCode::BAD_REQUEST, "origem inválida") } };
    let Some(destino) = crate::caminhos::dentro(&e.proj(), &c.destino) else { return erro(StatusCode::BAD_REQUEST, "destino inválido") };
    if let Some(p) = destino.parent() { let _ = std::fs::create_dir_all(p); }
    let script = e.raiz.join("ferramentas/gerador3d/converter.py");
    let mut cmd = tokio::process::Command::new(&blender);
    cmd.arg("-b");
    if origem.extension().is_some_and(|x| x == "blend") { cmd.arg(&origem); }
    cmd.arg("--python").arg(&script).arg("--").arg(&origem).arg(&destino);
    #[cfg(windows)] { cmd.creation_flags(0x0800_0000); }
    match cmd.output().await {
        Ok(o) => {
            let log = String::from_utf8_lossy(&o.stdout).lines().filter(|l| l.starts_with("ZEZTZ")).map(String::from).collect::<Vec<_>>();
            if destino.exists() { Json(json!({ "ok": true, "destino": c.destino, "log": log })).into_response() }
            else { erro(StatusCode::INTERNAL_SERVER_ERROR, format!("Blender não gerou o GLB: {}", String::from_utf8_lossy(&o.stderr).chars().rev().take(800).collect::<String>().chars().rev().collect::<String>())) }
        }
        Err(x) => erro(StatusCode::INTERNAL_SERVER_ERROR, x.to_string()),
    }
}
