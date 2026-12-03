# Efeitos visuais

## Anel coletado

`RingModel.update` detecta `logic.active === false`, esconde o anel e cria quatro octaedros amarelos. A cada etapa de `collectedAge`, as partículas se afastam e a opacidade cai. O efeito dura `RING.sparkleDuration` (0,24 s). Quando `Ring.finished` fica verdadeiro, o `Level` remove o anel e o `SceneView` chama `dispose`.

## Morte de inimigo

`Level.resolveHazardContact` retorna dois efeitos ao derrotar um inimigo:

- `smoke`: fumaça na posição do inimigo;
- `score`: texto com o valor ganho por `Score.defeatEnemy`.

`Game.update` envia os efeitos para `SceneView.spawnEffect`.

## Fumaça

`SmokePuff` usa nove partículas de icosaedro com material transparente. Elas se afastam, crescem e perdem opacidade em `0,55 s`. Ao terminar, o `SceneView` chama `dispose`.

## Popup de score

`ScorePopup` desenha o texto em um canvas com contorno escuro e preenchimento amarelo. O canvas vira textura de um `Sprite`, que sobe e desaparece em `0,9 s`. A textura e o material são descartados ao final.

## Atualização e descarte

`SceneView` mantém a lista `effects` e chama `updateEffects(dt)` em `sync`. Efeitos concluídos são removidos da lista e têm seus recursos liberados.