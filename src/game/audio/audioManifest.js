// Caminhos relativos a public/. Todo som exige um arquivo valido.
// Nao ha fallback sintetizado nem entradas null.
export const AUDIO_MANIFEST = {
  music: {
    menu: 'audio/music/music1.mp3',
    level1: 'audio/music/music1.mp3',
    level2: 'audio/music/music2.mp3',
    boss: 'audio/music/music2.mp3',
    win: 'audio/sfx/SonicWins.wav',
    lose: 'audio/sfx/ShinobiDefeat.wav',
  },
  sfx: {
    ring: 'audio/sfx/Ring.wav',
    jump: 'audio/sfx/Jump.wav',
    land: 'audio/sfx/Land.wav',
    brake: 'audio/sfx/Brake.wav',
    stomp: 'audio/sfx/Destroy.wav',
    hit: 'audio/sfx/LoseRings.wav',
    camera: 'audio/sfx/Camera.wav',
    pause: 'audio/sfx/MenuBleep.wav',
    resume: 'audio/sfx/MenuAccept.wav',
    win: 'audio/sfx/SonicWins.wav',
    lose: 'audio/sfx/ShinobiDefeat.wav',
    click: 'audio/sfx/Click.wav',
  },
};
