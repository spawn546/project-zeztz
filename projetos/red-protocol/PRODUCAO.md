# RED PROTOCOL: plano de produção

Fonte oficial: `ROTEIRO.md` (prompt do usuário, não editar). Este arquivo é o plano e o checklist.
Regras do usuário: revisar a cada 1 minuto pronto; árbitro crítico (subagente) olha o preview, compara com
as referências e analisa quadro a quadro os trechos de risco; tudo pedido tem que estar na animação.

## Estrutura (igual à Caçada, que funcionou)
- **Mestre única**: `ferramentas/decupagem-red.js` simula o mundo inteiro em quadros absolutos (7200 a 30 fps):
  caminho do Operator, voo de cada drone, impactos, destruição, gema. Cada shot é uma janela da mestre,
  com câmera calculada a partir das posições reais (enquadramento nunca descola da ação).
- **Estado por tempo absoluto**: drone destruído continua destruído, coluna continua quebrada, gema no pedestal
  até o SH18. Reiniciar a timeline dá o mesmo resultado (simulações gravadas em keys).
- Assets: gerados localmente (Operator, rifle, Scout, Sentinel, Colossus) e set por receitas + modelos CC0.

## Minutos (revisão do usuário ao fim de cada um)
| Minuto | Shots | Tempo |
|---|---|---|
| 1 | SH01 a SH05 | 0:00 a 1:02 |
| 2 | SH06 a SH10 | 1:02 a 2:08 |
| 3 | SH11 a SH14 | 2:08 a 3:04 |
| 4 | SH15 a SH19 | 3:04 a 4:00 |

## Fases
1. Assets: Operator (feito, multivista + textura), rifle e drones (gerando), materiais PBR por parte
   (cerâmica branca, grafite, vermelho emissivo), gema, Frajola (converter .blend → GLB).
2. Rig do Operator: esqueleto humanoide do app encaixado na malha gerada, pesos automáticos no Blender
   portátil, GLB com skin; o app precisa importar personagem com esqueleto e ligar ao rig `humanoide`.
3. Arena 140 × 140 m pela planta (posições abaixo), céu de entardecer, lago, vegetação, iluminação.
4. Mestre + shots do minuto 1 → árbitro → revisão do usuário. Depois minutos 2, 3, 4.

## Planta (X leste/oeste, Z norte/sul, norte = -Z)
Portal 0,-55 · Torre destruída -50,-30 · Colunata 40,-12 · Ruínas oeste -25,-10 · Plataforma central e
pedestal 0,0 (arena circular ø36 m) · Lago -42,20 (40 × 27 m) · Ponte quebrada -5,32 · Entrada sul 0,63 ·
Plataforma elevada 40,35.

## Checklist de aprovação (seção 11 do roteiro + detalhes)
- [ ] 4:00 exatos, 9:16, 1080 × 1920, 30 fps, 19 shots com cortes nos tempos exatos
- [ ] Operator fiel à ficha; roupa com movimento secundário (capuz, correias); poeira nas botas; peso; sem deslize de pé
- [ ] Rifle cinético (sem energia): flash de boca, fumaça breve, recuo independente, cápsulas ejetadas
- [ ] Scout (rápido, errático), Sentinel (placas que abrem, órbita), Colossus (lento, inércia); sem humanoides
- [ ] Impacto: faíscas, fragmentos metálicos, partículas vermelhas, explosão de fluido azul viscoso com gravidade,
      colisão e ondulação no lago; intensidade varia
- [ ] Arena: ruínas + tecnologia, portal circular gigante, painéis luminosos, cabos, estruturas suspensas, vegetação
- [ ] Paleta entardecer: céu laranja → rosa → roxo → azul escuro; luz solar baixa
- [ ] Luz: emissivos vermelhos, azuis/violetas, reflexos no lago e metais, sombras, AO, volumétrica, fachos na poeira
- [ ] Lago: transparência, ondulação, reflexos do portal, respingos; grama, flores, árvores avermelhadas; vegetação
      reage ao vento e ao personagem
- [ ] Red Core: cristal translúcido irregular, emissão, partículas orbitando, pulsação, reflexo no pedestal;
      drones visualmente ligados à gema
- [ ] SH14: coluna fraturada com corpos rígidos, poeira, fragmentos que ficam no cenário, caminho livre
- [ ] SH18: onda de luz pelo pedestal; SH19: todos os drones param juntos, pausa no ar, caem; final com a gema
- [ ] Câmeras variadas: body cam, sobre o ombro, macro, tracking, aérea, baixa, órbita, POV de drone
- [ ] Pós: bloom controlado, motion blur moderado, DOF, color grading, névoa volumétrica, vinheta sutil
- [ ] Easter egg: Frajola (gato) escondido no cenário
- [ ] Legível em celular; vertical como direção (elementos na área segura)

## Vídeos de referência de movimento (pedido do usuário, 19/12)
Buscar vídeos (de preferência livres: Pexels, Pixabay, Mixkit) para cada ação do Operator e usar em duas
frentes: extrair o movimento (GVHMR ou similar, vídeo → esqueleto → rig) e dar ao árbitro uma comparação real.
Ações: parado com respiro e cabeça inclinando (SH03), erguer o fuzil à prontidão (SH04), caminhada tática com
arma baixa (SH05), giro rápido para a ameaça (SH07), disparos com recuo e giro (SH08, SH11, SH16), corrida e
troca de direção (SH12, SH13), entrar na água rasa (SH12), abaixar o fuzil e estender a mão (SH17, SH18).
Baixar só com aprovação do usuário (arquivo, origem e tamanho).
Body cam e tiros (SH08, SH11, SH16): usar filmagens reais de fuzis parecidos disparando em primeira pessoa
(estande, helmet cam) como referência de recuo, subida do cano, flash de boca, fumaça, ejeção de cápsulas e
balanço da câmera presa ao corpo. Medir quadro a quadro (amplitude e tempo de volta do recuo, cadência) e
copiar os números para a animação e para a câmera.

## Truques de câmera para o cenário parecer maior e mais denso (arena v2, 2026-12-19)
- Primeiro plano oclusor: pedra, grama alta ou tronco cortado pela borda do quadro, a menos de 3 m da lente. Dá a escala.
- Camadas de profundidade: primeiro plano (pedra/água), meio (fortaleza, árvore), fundo (portal, agulha), silhuetas lá longe (6 prédios e torres em escala 2–2,8 a 90–140 m, apagados pela névoa).
- Câmera baixa (1–2 m) com lente grande-angular (20–24 mm) olhando por cima da água: o reflexo dobra a densidade da imagem.
- Perspectiva atmosférica: névoa roxa (#7a5a90, densidade 0,0024) clareia o que está longe e separa os planos.
- Estruturas maiores que o quadro: agulha e feixe saem pelo topo, arcos do portal saem pelas laterais. O olho completa e imagina mais.
- Céu como cenário: planeta, naves e feixe vermelho ocupam o terço de cima que no 9:16 seria vazio.
- Para planos de ação: lente longa (85–135 mm) comprime o fundo e junta as estruturas.

## Esboço do minuto 1 (SH010 a SH050), antes de animar
Cenário por blocos: só o que cada câmera vê precisa estar denso. Arena central = blocos `arena_exterior` + `arena_subsolo`
(gerar-arena-central.mjs), testáveis sozinhos no episódio TESTE.

```
                 N (-Z)
      portal 0,-58 ── sentinel parado vigiando (6,14,-40)
            │
   escadaria norte
     ┌──────┴──────┐
     │ arco partido│   arena alta (6 m), ø36
     │  ● gema     │   scouts circulando a 14-22 m
     └──┬──────┬───┘
   boca do      rampa leste (x 12,5)
   subsolo (0,18)
        │  caminho de pedra
   OPERATOR (-3,2 , 27,5) de frente para o norte
        │
   ponte quebrada (-5,32) sobre a ravina
                 S (+Z)
```

| Shot | Quadros (30 fps) | Câmera | O que acontece |
|---|---|---|---|
| SH010 | 0–419 (14 s) | drone alto, 24 mm, desce em arco do sudoeste (−90,95,120) até (−22,26,46) | revela portal, ruínas, arena, lago, luzes; 3 scouts pequenos circulando; termina mirando o vão entre as ruínas |
| SH020 | 420–749 (11 s) | drone em mergulho, 18 mm: vem do norte, passa pelo arco partido entre as pedras suspensas, por cima da gema, desce pela muralha sul | um scout cruza rente à lente (q 640); termina perto do chão nas botas |
| SH030 | 750–1109 (12 s) | baixa, 35 mm, à frente do Operator: sobe das botas ao visor | Operator imóvel; brisa; no fim inclina a cabeça (q ~1040) |
| SH040 | 1110–1469 (12 s) | macro, 85 mm com DOF, percorre o fuzil | ergue o fuzil da guarda baixa à prontidão (q ~1220–1280) |
| SH050 | 1470–1859 (13 s) | sobre o ombro direito, 28 mm, acompanha | anda pelo caminho de pedra até a boca do subsolo e passa sob o lintel (estrutura destruída) |
