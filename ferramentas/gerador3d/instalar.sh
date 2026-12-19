#!/usr/bin/env bash
# Instala o gerador 3D local (opcional, sob demanda) em motores/:
#   uv + Python 3.11 + torch CUDA 12.8 (RTX série 50) + Hunyuan3D-2 (forma) + pesos 2mini
#   Blender portátil (converter .blend/.fbx para GLB e exportar rigs)
# Uso: bash ferramentas/gerador3d/instalar.sh   (refazer é seguro: pula o que já existe)
set -euo pipefail
RAIZ="$(cd "$(dirname "$0")/../.." && pwd)"
M="$RAIZ/motores"
mkdir -p "$M"
cd "$M"
passo() { echo; echo "== $(date +%H:%M:%S) $*"; }

passo "uv"
if [ ! -x "$M/uv/uv.exe" ]; then
  curl -sSL -o uv.zip https://github.com/astral-sh/uv/releases/latest/download/uv-x86_64-pc-windows-msvc.zip
  mkdir -p uv && unzip -oq uv.zip -d uv && rm uv.zip
fi
UV="$M/uv/uv.exe"
export UV_PYTHON_INSTALL_DIR="$M/python" UV_CACHE_DIR="$M/cache-uv" HF_HOME="$M/hf"

passo "Python 3.11 e ambiente"
[ -d "$M/venv" ] || "$UV" venv --python 3.11 "$M/venv"
PY="$M/venv/Scripts/python.exe"

passo "torch cu128"
"$UV" pip install --python "$PY" torch==2.7.1 torchvision==0.22.1 --index-url https://download.pytorch.org/whl/cu128

passo "Hunyuan3D-2"
[ -d "$M/Hunyuan3D-2" ] || git clone --depth 1 https://github.com/Tencent-Hunyuan/Hunyuan3D-2.git "$M/Hunyuan3D-2"
"$UV" pip install --python "$PY" "diffusers>=0.30" "transformers>=4.48,<5" accelerate einops omegaconf trimesh pymeshlab pygltflib opencv-python-headless "rembg[gpu]" onnxruntime-gpu scikit-image safetensors huggingface_hub tqdm psutil xatlas
"$UV" pip install --python "$PY" --no-deps -e "$M/Hunyuan3D-2"

passo "pesos Hunyuan3D-2mini (forma)"
# pasta comum, sem links simbólicos (o Windows recusa symlink sem modo desenvolvedor)
"$UV" pip install --python "$PY" hf_xet
MW="$(cygpath -m "$M")"
"$PY" - <<PY
from huggingface_hub import snapshot_download
snapshot_download("tencent/Hunyuan3D-2mini", local_dir=r"$MW/pesos/tencent/Hunyuan3D-2mini", allow_patterns=["hunyuan3d-dit-v2-mini-turbo/config.yaml", "hunyuan3d-dit-v2-mini-turbo/*.safetensors", "hunyuan3d-vae-v2-mini-turbo/config.yaml", "hunyuan3d-vae-v2-mini-turbo/*.safetensors", "*.json"])
snapshot_download("tencent/Hunyuan3D-2mv", local_dir=r"$MW/pesos/tencent/Hunyuan3D-2mv", allow_patterns=["hunyuan3d-dit-v2-mv-turbo/config.yaml", "hunyuan3d-dit-v2-mv-turbo/*.safetensors", "*.json"])
snapshot_download("tencent/Hunyuan3D-2", local_dir=r"$MW/pesos/tencent/Hunyuan3D-2", allow_patterns=["hunyuan3d-vae-v2-0-turbo/config.yaml", "hunyuan3d-vae-v2-0-turbo/*.safetensors"])
print("ok")
PY

passo "modelo de remover fundo (u2net)"
U2NET_HOME="$(cygpath -m "$M")/u2net" "$PY" -c "from rembg import new_session; new_session('u2net'); print('ok')"

passo "Blender portátil"
if [ ! -d "$M/blender" ]; then
  V=4.2.9
  curl -sSL -o blender.zip "https://download.blender.org/release/Blender4.2/blender-$V-windows-x64.zip"
  unzip -q blender.zip && rm blender.zip && mv "blender-$V-windows-x64" blender
fi

passo "pronto"
"$PY" -c "import torch;print('torch',torch.__version__,'cuda',torch.cuda.is_available(),torch.cuda.get_device_name(0))"
