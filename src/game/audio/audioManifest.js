// Caminhos relativos a public/. Enquanto o valor for null, o AudioManager usa o
// sintetizador existente (GameAudio). Para usar MP3, coloque o arquivo em
// public/audio/... e troque null pelo caminho, por exemplo:
//
//   level1: 'audio/music/level1.mp3',
//   ring: 'audio/sfx/ring.mp3',
//
// O carregamento só começa depois da primeira interação do jogador.
export const AUDIO_MANIFEST = {
  music: {
    menu: null,
    level1: 'src/game/audio/music/music1.mp3',
    level2: 'src/game/audio/music/music2.mp3',
    boss: null,
    win: 'src/game/audio/sfx/SonicWins.wav',
    lose: 'src/game/audio/sfx/ShinobiDefeat.wav',
  },
  sfx: {
    ring: 'src/game/audio/sfx/Ring.wav',
    jump: 'src/game/audio/sfx/Jump.wav',
    land: 'src/game/audio/sfx/Land.wav',
    brake: null,
    stomp: 'src/game/audio/sfx/Destroy.wav',
    hit: 'src/game/audio/sfx/LoseRings.wav',
    camera: null,
    pause: 'src/game/audio/sfx/MenuBleep.wav',
    resume: 'src/game/audio/sfx/MenuAccept.wav',
    win: 'src/game/audio/sfx/SonicWins.mp3',
    lose: 'src/game/audio/sfx/ShinobiDefeat.mp3',
    click: 'src/game/audio/sfx/Click.wav',
  },
};
