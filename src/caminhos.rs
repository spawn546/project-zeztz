//! Caminhos do projeto: tudo fica dentro da pasta do projeto, sem `..` nem caminho absoluto.

use std::path::{Component, Path, PathBuf};

/// Junta `relativo` à `base` recusando qualquer coisa que saia dela.
pub fn dentro(base: &Path, relativo: &str) -> Option<PathBuf> {
    let rel = Path::new(relativo.trim_start_matches(['/', '\\']));
    if rel.as_os_str().is_empty() { return None; }
    for c in rel.components() {
        match c {
            Component::Normal(_) => {}
            Component::CurDir => {}
            _ => return None,
        }
    }
    Some(base.join(rel))
}

/// Raiz do Estúdio: a pasta que tem `web/`. Procura a partir do executável e do diretório atual.
pub fn raiz() -> PathBuf {
    let mut candidatos = vec![];
    if let Ok(atual) = std::env::current_dir() { candidatos.push(atual); }
    if let Ok(exe) = std::env::current_exe() {
        let mut p = exe.clone();
        while p.pop() { candidatos.push(p.clone()); }
    }
    for c in candidatos {
        if c.join("web").join("index.html").exists() { return c; }
    }
    PathBuf::from(".")
}

/// FFmpeg: ESTUDIO_FFMPEG, depois o ffmpeg-static instalado em ferramentas/, depois o PATH.
pub fn ffmpeg(raiz: &Path) -> PathBuf {
    if let Ok(p) = std::env::var("ESTUDIO_FFMPEG") { return PathBuf::from(p); }
    let local = raiz.join("ferramentas/node_modules/ffmpeg-static/ffmpeg.exe");
    if local.exists() { return local; }
    PathBuf::from("ffmpeg")
}

#[cfg(test)]
mod testes {
    use super::*;
    #[test]
    fn recusa_fuga() {
        let b = Path::new("C:/p");
        assert!(dentro(b, "../x").is_none());
        assert!(dentro(b, "a/../../x").is_none());
        assert!(dentro(b, "C:/Windows").is_none());
        assert!(dentro(b, "").is_none());
        assert_eq!(dentro(b, "biblioteca/pino.json").unwrap(), b.join("biblioteca/pino.json"));
        assert_eq!(dentro(b, "/shots/a.json").unwrap(), b.join("shots/a.json"));
    }
}
