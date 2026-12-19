//! Project Zeztz: servidor local, CLI e servidor MCP do estúdio 3D.
//!
//! Uso:
//!   estudio servir [--porta 7878] [--projeto projetos/exemplo]
//!   estudio mcp                      (MCP por stdio; fala com o servidor em ESTUDIO_URL)
//!   estudio comando <nome> [json]    (manda um comando para o estúdio aberto no navegador)
//!   estudio capturar <arquivo.png> [quadro] [largura]

mod caminhos;
mod mcp;
mod servidor;
mod sistema;

use anyhow::{bail, Result};

fn main() -> Result<()> {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let sub = args.first().map(String::as_str).unwrap_or("servir");
    match sub {
        "servir" => {
            let mut porta: u16 = 7878;
            let mut projeto = String::from("projetos/exemplo");
            let mut i = 1;
            while i < args.len() {
                match args[i].as_str() {
                    "--porta" => { porta = args.get(i + 1).and_then(|p| p.parse().ok()).unwrap_or(porta); i += 1; }
                    "--projeto" => { if let Some(p) = args.get(i + 1) { projeto = p.clone(); } i += 1; }
                    outro => bail!("opção desconhecida: {outro}"),
                }
                i += 1;
            }
            let rt = tokio::runtime::Runtime::new()?;
            rt.block_on(servidor::servir(porta, &projeto))
        }
        "mcp" => mcp::rodar(),
        "comando" => {
            let nome = args.get(1).ok_or_else(|| anyhow::anyhow!("falta o nome do comando"))?;
            let corpo: serde_json::Value = match args.get(2) { Some(s) => serde_json::from_str(s)?, None => serde_json::json!({}) };
            let r = mcp::comando(nome, corpo, 120)?;
            println!("{}", serde_json::to_string_pretty(&r)?);
            Ok(())
        }
        "capturar" => {
            let saida = args.get(1).ok_or_else(|| anyhow::anyhow!("falta o arquivo de saída"))?;
            let mut a = serde_json::json!({});
            if let Some(q) = args.get(2) { a["quadro"] = q.parse::<f64>()?.into(); }
            if let Some(l) = args.get(3) { a["largura"] = l.parse::<u32>()?.into(); }
            let png = mcp::capturar_png(a)?;
            std::fs::write(saida, png)?;
            println!("{saida}");
            Ok(())
        }
        "ajuda" | "--help" | "-h" => {
            println!("estudio servir | mcp | comando <nome> [json] | capturar <arquivo.png> [quadro] [largura]");
            Ok(())
        }
        outro => bail!("subcomando desconhecido: {outro} (use: servir, mcp, comando, capturar)"),
    }
}
