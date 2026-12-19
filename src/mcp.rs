//! Servidor MCP (stdio, JSON-RPC por linha) para Claude operar o Estúdio.
//! Fala com o servidor local (ESTUDIO_URL, padrão http://127.0.0.1:7878), que repassa
//! os comandos ao estúdio aberto no navegador.

use anyhow::{anyhow, bail, Result};
use base64::Engine;
use serde_json::{json, Value};
use std::io::{BufRead, Write};
use std::time::Duration;

fn base() -> String { std::env::var("ESTUDIO_URL").unwrap_or_else(|_| "http://127.0.0.1:7878".into()) }

fn agente(timeout_s: u64) -> ureq::Agent {
    ureq::Agent::config_builder()
        .http_status_as_error(false)
        .timeout_global(Some(Duration::from_secs(timeout_s)))
        .build()
        .into()
}

fn ler_json(mut r: ureq::http::Response<ureq::Body>) -> Result<Value> {
    let status = r.status().as_u16();
    let v: Value = r.body_mut().with_config().limit(256 * 1024 * 1024).read_json().unwrap_or(json!({}));
    if status >= 400 { bail!("{}", v["erro"].as_str().unwrap_or("erro do servidor")); }
    Ok(v)
}

fn get(caminho: &str) -> Result<Value> { ler_json(agente(30).get(&format!("{}{}", base(), caminho)).call()?) }

fn post(caminho: &str, corpo: &Value, timeout_s: u64) -> Result<Value> {
    ler_json(agente(timeout_s + 5).post(&format!("{}{}", base(), caminho)).send_json(corpo)?)
}

/// Manda um comando ao estúdio aberto e devolve a resposta.
pub fn comando(nome: &str, args: Value, timeout_s: u64) -> Result<Value> {
    let r = post("/api/comando", &json!({ "nome": nome, "args": args, "timeout_s": timeout_s }), timeout_s)?;
    if let Some(e) = r.get("erro").and_then(|e| e.as_str()) { bail!("{e}"); }
    Ok(r)
}

/// Captura um quadro do viewport como PNG.
pub fn capturar_png(args: Value) -> Result<Vec<u8>> {
    let r = comando("capturar", args, 180)?;
    let b64 = r["png"].as_str().ok_or_else(|| anyhow!("o estúdio não devolveu imagem"))?;
    Ok(base64::engine::general_purpose::STANDARD.decode(b64.trim_start_matches("data:image/png;base64,"))?)
}

fn texto(v: &Value) -> Value { json!({ "content": [{ "type": "text", "text": serde_json::to_string_pretty(v).unwrap_or_default() }] }) }

fn imagem(png: &[u8], legenda: &str) -> Value {
    json!({ "content": [
        { "type": "image", "data": base64::engine::general_purpose::STANDARD.encode(png), "mimeType": "image/png" },
        { "type": "text", "text": legenda }
    ] })
}

fn ferramentas() -> Value {
    let obj = |props: Value, req: &[&str]| json!({ "type": "object", "properties": props, "required": req });
    json!([
        { "name": "estudio_estado", "description": "Estado do Estúdio: projeto, arquivos (receitas, shots, rigs, luzes, presets) e se há um estúdio aberto no navegador.", "inputSchema": obj(json!({}), &[]) },
        { "name": "estudio_ler", "description": "Lê um arquivo do projeto (caminho relativo, ex.: biblioteca/pino.json, episodios/EP01/SH010.json).", "inputSchema": obj(json!({ "caminho": { "type": "string" } }), &["caminho"]) },
        { "name": "estudio_escrever", "description": "Grava um arquivo do projeto (o anterior vai para o histórico). O estúdio aberto recarrega na hora.", "inputSchema": obj(json!({ "caminho": { "type": "string" }, "conteudo": { "type": "string", "description": "Texto completo; JSON precisa ser válido." } }), &["caminho", "conteudo"]) },
        { "name": "estudio_tickets", "description": "Lista os tickets da bandeja (pedidos de correção do usuário, com objeto, material, textura, ponto UV, quadro e câmera).", "inputSchema": obj(json!({ "status": { "type": "string", "description": "Filtra: aberto, aplicando, aguardando, aprovado, recusado." } }), &[]) },
        { "name": "estudio_ticket_atualizar", "description": "Muda status e resposta de um ticket. Use 'aplicando' ao começar e 'aguardando' quando a correção estiver pronta para o usuário aprovar.", "inputSchema": obj(json!({ "id": { "type": "integer" }, "status": { "type": "string" }, "resposta": { "type": "string" } }), &["id"]) },
        { "name": "estudio_ticket_captura", "description": "Imagem que o usuário capturou ao abrir o ticket, com o ponto marcado.", "inputSchema": obj(json!({ "id": { "type": "integer" } }), &["id"]) },
        { "name": "estudio_capturar", "description": "Renderiza e devolve um quadro do viewport para você ver o resultado.", "inputSchema": obj(json!({
            "quadro": { "type": "number" }, "largura": { "type": "integer" },
            "modo": { "type": "string", "description": "sombreado, clay, wireframe, normais, uv, ossos" },
            "isolar": { "type": "string", "description": "tudo, cenario, objeto, luzes" },
            "objeto": { "type": "string", "description": "Nome do objeto para isolar ou enquadrar." },
            "motor": { "type": "string", "description": "raster ou path" }, "amostras": { "type": "integer" }
        }), &[]) },
        { "name": "estudio_sons", "description": "Biblioteca de sons da aplicação (CC0, em sons/). Sem filtro devolve o resumo por grupo; com filtro devolve os sons (id, duração, tags). Use os ids no campo som de shot.sons.eventos.", "inputSchema": obj(json!({
            "categoria": { "type": "string", "description": "passo, impacto, servo, whoosh, ambiente, roupa, objeto, motor, scifi, explosao, interface" },
            "busca": { "type": "string", "description": "Texto em id ou tags, ex.: metal, robo, concreto, loop." }
        }), &[]) },
        { "name": "estudio_espelho", "description": "Espelho da interface do estúdio aberto: estado (área, shot, quadro, seleção, avisos), a árvore em texto de todos os controles visíveis com referências (e1, e2...) e, se imagem não for false, a tela inteira com as referências marcadas. Use para ver a interface como o usuário vê, sem navegador; depois aja com estudio_interagir.", "inputSchema": obj(json!({
            "imagem": { "type": "boolean", "description": "false: só texto (modelos sem visão ou para economizar)." },
            "marcar": { "type": "boolean", "description": "Marca as referências na imagem (padrão true)." },
            "escala": { "type": "number", "description": "Escala da imagem (padrão 1)." }
        }), &[]) },
        { "name": "estudio_interagir", "description": "Age na interface por uma referência do último estudio_espelho e devolve o que apareceu e sumiu, o estado e a árvore nova. Ações: clicar (em tela/canvas use x e y de 0 a 1), duplo, digitar {valor, enter}, escolher {valor: texto ou valor da opção}, marcar {valor: true/false}, rolar {valor: px}, arrastar {x, y, x2, y2}, tecla {tecla: 'ctrl+z', sem ref vai para a página}, passar (mostra a dica), recarregar (recarrega a página depois de mudar o código).", "inputSchema": obj(json!({
            "ref": { "type": "string" }, "acao": { "type": "string" }, "valor": {}, "tecla": { "type": "string" },
            "x": { "type": "number" }, "y": { "type": "number" }, "x2": { "type": "number" }, "y2": { "type": "number" },
            "enter": { "type": "boolean" }, "esperar_ms": { "type": "integer" }, "arvore": { "type": "boolean", "description": "false: não devolve a árvore inteira, só as mudanças." }
        }), &[]) },
        { "name": "estudio_comando", "description": "Comando direto ao estúdio aberto: estado_cena, selecionar {objeto}, isolar {modo}, modo_visual {modo}, ir_quadro {quadro}, abrir {caminho}, validar {asset}, testar_rig {asset, pose}, camera {lente_mm, foco_m, abertura, dof, ver}, adicionar_luz {tipo, pos, alvo, cor, intensidade}, analisar_sons {}, aplicar_sons {sons}, medir_estalos {de, ate, limite, limite_camera} (trancos na animação: rode depois de mexer em movimento), renderizar_shot {passo, resolucao}, exportar_glb {}, recarregar {}. Siga a seção Som das instruções para analisar_sons e aplicar_sons.", "inputSchema": obj(json!({ "nome": { "type": "string" }, "args": { "type": "object" } }), &["nome"]) }
    ])
}

fn chamar(nome: &str, a: &Value) -> Result<Value> {
    let s = |k: &str| a.get(k).and_then(|v| v.as_str()).unwrap_or("").to_string();
    Ok(match nome {
        "estudio_estado" => {
            let saude = get("/api/saude")?;
            let proj = get("/api/projeto")?;
            texto(&json!({ "saude": saude, "projeto": proj }))
        }
        "estudio_ler" => {
            let mut r = agente(30).get(&format!("{}/api/arquivo", base())).query("caminho", s("caminho")).call()?;
            if r.status().as_u16() >= 400 { bail!("arquivo não encontrado: {}", s("caminho")); }
            let t = r.body_mut().with_config().limit(64 * 1024 * 1024).read_to_string()?;
            json!({ "content": [{ "type": "text", "text": t }] })
        }
        "estudio_escrever" => {
            let r = agente(30).put(&format!("{}/api/arquivo", base())).query("caminho", s("caminho")).send(s("conteudo"))?;
            texto(&ler_json(r)?)
        }
        "estudio_tickets" => {
            let mut v = get("/api/tickets")?;
            let f = s("status");
            if let (false, Some(arr)) = (f.is_empty(), v.as_array_mut()) { arr.retain(|t| t["status"] == f.as_str()); }
            texto(&v)
        }
        "estudio_ticket_atualizar" => {
            let id = a["id"].as_u64().ok_or_else(|| anyhow!("falta id"))?;
            let mut m = json!({});
            for k in ["status", "resposta"] { if let Some(v) = a.get(k) { m[k] = v.clone(); } }
            texto(&post(&format!("/api/tickets/{id}"), &m, 30)?)
        }
        "estudio_ticket_captura" => {
            let id = a["id"].as_u64().ok_or_else(|| anyhow!("falta id"))?;
            let mut r = agente(30).get(&format!("{}/api/tickets/{id}/captura", base())).call()?;
            if r.status().as_u16() >= 400 { bail!("ticket {id} não tem captura"); }
            let png = r.body_mut().with_config().limit(64 * 1024 * 1024).read_to_vec()?;
            imagem(&png, &format!("Captura do ticket {id}"))
        }
        "estudio_capturar" => {
            let png = capturar_png(a.clone())?;
            imagem(&png, "Quadro capturado do estúdio")
        }
        "estudio_sons" => {
            let cat = get("/api/sons")?;
            let todos = cat["sons"].as_array().cloned().unwrap_or_default();
            let (c, b) = (s("categoria"), s("busca").to_lowercase());
            if c.is_empty() && b.is_empty() {
                let mut grupos: std::collections::BTreeMap<String, (usize, Value)> = Default::default();
                for x in &todos { let g = x["grupo"].as_str().unwrap_or("").to_string(); let e = grupos.entry(g).or_insert((0, x["tags"].clone())); e.0 += 1; }
                texto(&json!({ "total": todos.len(), "grupos": grupos.into_iter().map(|(g, (n, t))| json!({ "grupo": g, "variacoes": n, "tags": t })).collect::<Vec<_>>() }))
            } else {
                let lista: Vec<Value> = todos.into_iter().filter(|x| (c.is_empty() || x["categoria"] == c.as_str())
                    && (b.is_empty() || x["id"].as_str().unwrap_or("").contains(&b) || x["tags"].as_array().is_some_and(|t| t.iter().any(|y| y.as_str().is_some_and(|y| y.contains(&b))))))
                    .map(|x| json!({ "id": x["id"], "duracao": x["duracao"], "tags": x["tags"] })).collect();
                texto(&json!({ "sons": lista }))
            }
        }
        "estudio_espelho" => {
            let mut r = comando("espelho", a.clone(), 120)?;
            let arvore = r["arvore"].as_str().unwrap_or("").to_string();
            let png = r.get("png").and_then(|p| p.as_str()).map(|b| base64::engine::general_purpose::STANDARD.decode(b.trim_start_matches("data:image/png;base64,")));
            r.as_object_mut().map(|o| { o.remove("png"); o.remove("arvore"); });
            let cab = format!("Estado: {}\n\n{}", serde_json::to_string(&r).unwrap_or_default(), arvore);
            match png { Some(Ok(p)) => imagem(&p, &cab), _ => json!({ "content": [{ "type": "text", "text": cab }] }) }
        }
        "estudio_interagir" => {
            let mut r = comando("interagir", a.clone(), 120)?;
            let arvore = r.get("arvore").and_then(|v| v.as_str()).unwrap_or("").to_string();
            r.as_object_mut().map(|o| o.remove("arvore"));
            json!({ "content": [{ "type": "text", "text": format!("{}\n\n{}", serde_json::to_string_pretty(&r).unwrap_or_default(), arvore) }] })
        }
        "estudio_comando" => {
            let r = comando(&s("nome"), a.get("args").cloned().unwrap_or(json!({})), 600)?;
            if let Some(b64) = r.get("png").and_then(|p| p.as_str()) {
                let png = base64::engine::general_purpose::STANDARD.decode(b64.trim_start_matches("data:image/png;base64,"))?;
                let mut sem = r.clone();
                sem.as_object_mut().map(|o| o.remove("png"));
                imagem(&png, &serde_json::to_string(&sem).unwrap_or_default())
            } else { texto(&r) }
        }
        outro => bail!("ferramenta desconhecida: {outro}"),
    })
}

pub fn rodar() -> Result<()> {
    let entrada = std::io::stdin();
    let mut saida = std::io::stdout();
    for linha in entrada.lock().lines() {
        let linha = linha?;
        if linha.trim().is_empty() { continue; }
        let Ok(msg) = serde_json::from_str::<Value>(&linha) else { continue };
        let Some(id) = msg.get("id").cloned() else { continue }; // notificação: não responde
        let metodo = msg["method"].as_str().unwrap_or("");
        let resposta = match metodo {
            "initialize" => json!({ "jsonrpc": "2.0", "id": id, "result": {
                "protocolVersion": msg["params"]["protocolVersion"].as_str().unwrap_or("2025-06-18"),
                "capabilities": { "tools": {} },
                "serverInfo": { "name": "estudio", "version": env!("CARGO_PKG_VERSION") },
                "instructions": include_str!("../docs/INSTRUCOES.md")
            } }),
            "ping" => json!({ "jsonrpc": "2.0", "id": id, "result": {} }),
            "tools/list" => json!({ "jsonrpc": "2.0", "id": id, "result": { "tools": ferramentas() } }),
            "tools/call" => {
                let nome = msg["params"]["name"].as_str().unwrap_or("");
                let args = msg["params"].get("arguments").cloned().unwrap_or(json!({}));
                match chamar(nome, &args) {
                    Ok(r) => json!({ "jsonrpc": "2.0", "id": id, "result": r }),
                    Err(e) => json!({ "jsonrpc": "2.0", "id": id, "result": { "isError": true, "content": [{ "type": "text", "text": e.to_string() }] } }),
                }
            }
            _ => json!({ "jsonrpc": "2.0", "id": id, "error": { "code": -32601, "message": format!("método não suportado: {metodo}") } }),
        };
        writeln!(saida, "{}", resposta)?;
        saida.flush()?;
    }
    Ok(())
}
