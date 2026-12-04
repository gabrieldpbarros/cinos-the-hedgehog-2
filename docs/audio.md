# Áudio

O jogo usa áudio baseado em arquivos. Não há sintetizador, chiptune ou fallback silencioso. Todo som exige um caminho válido no manifesto e um arquivo que o navegador consiga decodificar.

## Implementação

O `AudioManager` (`src/game/audio/AudioManager.js`) cria um `AudioContext`, criado somente depois de uma interação do jogador. Os barramentos continuam separados:

- `sfxBus`: efeitos curtos;
- `musicBus`: trilha de fundo;
- `master`: volume geral e mute.

O contexto é desbloqueado no primeiro `keydown` ou `pointerdown`. Se o navegador não tiver `AudioContext`, não há som; também não há sintetizador de substituição.

## Arquivos obrigatórios

O manifesto fica em `src/game/audio/audioManifest.js`. Toda entrada tem caminho real. Não há entradas `null`. Os arquivos ficam em `public/audio/`:

```js
export const AUDIO_MANIFEST = {
  music: { level1: 'audio/music/music1.mp3' },
  sfx: { ring: 'audio/sfx/ring.mp3' },
};
```

O carregamento começa após o primeiro gesto do jogador. Arquivo ausente, resposta de erro ou falha de decodificação rejeita o carregamento. Sem áudio carregado, o som não é sintetizado. Músicas são tocadas em loop com `AudioBufferSourceNode`; efeitos usam buffers decodificados no mesmo contexto.

## Volume e mute

- O menu de pausa tem um mixer com sliders separados para **Música** e **Efeitos sonoros**, e um ícone de som no canto para mutar ou ligar o som.
- A tecla `M` também alterna o mute enquanto o jogo está pausado.
- O volume da música é persistido em `cinos.musicVolume`, o volume dos efeitos em `cinos.sfxVolume`, e o volume mestre em `cinos.volume`; o mute usa `cinos.muted`. Os valores vão de 0 a 1.
- O mute usa o ganho mestre; os sliders ajustam `musicBus` e `sfxBus` separadamente, sem interromper a reprodução.
- `Esc` abre e fecha a pausa. Enquanto um slider está focado, as setas ajustam o volume e não movem o Sonic.

Proveniencia dos arquivos fica em [audio-credits.md](audio-credits.md).

## Testes

`tests/game-audio.test.js` verifica mute e persistência sem um `AudioContext` real. `tests/audio-manager.test.js` cobre volume, mute, manifesto obrigatório e ciclo básico de música sem sintetizador.