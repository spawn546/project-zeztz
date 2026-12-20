# Rota: animação por referência (sem tentativa e erro)

Origem: RED PROTOCOL, empunhadura do fuzil (19/12/2026). Ajustar pose "no olho", com uma captura de 5 a 10 min
por tentativa, gastou muito e não convergiu. Regra a validar: **movimento e pose saem de referência medida, nunca de chute.**

## Ferramentas
| Ferramenta | O que faz | Onde |
|---|---|---|
| `extrair_pose.py` | MediaPipe Pose (local, Apache 2.0, modelo heavy 30 MB em `motores/pesos/mediapipe`). Vídeo ou foto → pose 3D em metros por quadro (33 pontos) + folha de contato com o esqueleto para auditoria | `ferramentas/mocap/` |
| `diag-arma.js` | Mede no app, por quadro, a inclinação do cano, coronha→ombro, mãos→fuzil, olho→mira. Valida em números, sem render | `projetos/red-protocol/ferramentas/` |
| `empunhar` com `coronha` | Fuzil montado pela coronha no ombro (junta `braco_dir`), cano na linha do alvo; acompanha o tronco girado | `web/js/motor/animacao.js` |
| `postura` com `cabeca` e `rolar` | Inclinar, girar o tronco e baixar a cabeça até a coronha, por chaves | `web/js/motor/animacao.js` |
| Limpeza da axila | Pesos importados: o braço deixa de puxar o peito e a lateral ao subir | `web/js/motor/rig.js` (`limparAxila`) |

## Fluxo
1. Achar a referência certa: **vista de perfil, corpo inteiro, câmera parada, a ação completa no clipe**.
2. `extrair_pose.py` → conferir a folha de contato (pegou a pessoa certa? corpo inteiro?).
3. Medir na referência as grandezas que importam (distâncias, ângulos, tempos) e escrevê-las nos parâmetros.
4. Validar com a ferramenta de diagnóstico em números; só então **uma** captura visual na mesma vista da referência.
5. Render só depois da validação.

## O que se aprendeu com as referências baixadas (Pexels, licença livre; `referencias/movimento/videos`)
| Vídeo | Detecção | Serve para |
|---|---|---|
| 6092114, 6092103 (estande, frontal) | 100% | guarda baixa parada; não tem o movimento de erguer |
| 6207916 (caçador, perfil) | 100% | mira com espingarda para cima; não serve para erguer o fuzil |
| 30241295 (operador tático) | 89%, perde quando a câmera mexe | os 2 s iniciais: caminhada com a arma no ombro (SH050) |
| 34055193, 13884574, 10491772 | 45 a 67% | fracos: câmera de frente, corpo cortado |
| foto do usuário (mira de perfil) | só os braços (corpo cortado) | gabarito de medidas 2D: coronha→empunhadura 0,31 m, apoio 0,36 m à frente, tronco ~18° à frente, cabeça ~24° baixa |

## Lacunas (para resolver antes do próximo movimento complexo)
- Falta clipe de perfil com o gesto completo "guarda baixa → mira". Opções: gravar 5 s com o celular, de perfil, corpo inteiro; ou outra busca.
- Falta o procedural `mocap` (aplicar a pose extraída direto no rig por direção dos membros, no referencial do quadril). Desenho pronto neste arquivo; implementar quando houver um clipe bom.
- O personagem não tem ossos de dedo: as mãos ficam abertas no fuzil. Precisa de pose de mão fechada no rig.
- Detecção em foto com o corpo cortado não dá pose 3D confiável (a origem é o quadril).

## Desenho do procedural `mocap` (pendente)
`{ tipo: 'mocap', alvo, arquivo, de, ate, inicio_s, velocidade, peso, entrada, partes: ['tronco','cabeca','bracos','pernas'], espelhar }`.
Para cada quadro: amostra os pontos no tempo; monta o referencial do quadril (lado = quadril dir − esq no plano, cima = vertical);
expressa cada segmento (ombro→cotovelo, cotovelo→pulso, quadril→ombros, ombros→orelhas, quadril→joelho…) nesse referencial;
leva para o referencial da raiz do personagem e gira cada osso (pai antes do filho) do rumo atual para o rumo alvo.
A arma segue a mão direita e aponta para a mão esquerda; IK fino só na mão de apoio.
