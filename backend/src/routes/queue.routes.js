const express = require('express');
const router = express.Router();
const queueService = require('../services/queue.service');
const spotifyService = require('../services/spotify.service');

// O io será injetado no router posteriormente, ou emitiremos eventos de outra forma.
// Para evitar dependências cíclicas, passamos o objeto io para a rota, ou disparamos eventos.
module.exports = (io) => {

  let stateMonitor = null;
  let lastPlayCommandAt = 0;

  const broadcastState = () => {
    io.emit('state-update', {
      queue: queueService.getQueue(),
      currentSong: queueService.getCurrentSong()
    });
  };

  const playCurrentSong = async () => {
    const song = queueService.getCurrentSong();
    
    if (song) {
      song.startedAt = Date.now();
      song.progressMs = 0;
      song.isPlaying = true;
      lastPlayCommandAt = Date.now();

      if (song.source === 'spotify') {
        await spotifyService.playTrack(song.url);
      }
    }
  };

  const startMonitor = () => {
    if (stateMonitor) return;
    
    stateMonitor = setInterval(async () => {
      const current = queueService.getCurrentSong();
      if (!current || current.source !== 'spotify') return;

      // Não faz checagem de fim de música logo após dar o play, para dar tempo do Spotify atualizar
      if (Date.now() - lastPlayCommandAt < 4000) return;

      const state = await spotifyService.getPlaybackState();
      if (!state) return;

      // Atualiza estado em tempo real
      current.progressMs = state.progress_ms;
      current.isPlaying = state.is_playing;
      current.sampledAt = Date.now(); // Hora em que pegamos a info
      
      let songEnded = false;
      
      // Se a música atual no Spotify for diferente da nossa, ou se parou no início (0ms)
      if (state.item && state.item.id !== current.sourceId) {
        songEnded = true;
      } else if (!state.is_playing && state.progress_ms === 0) {
        songEnded = true;
      }

      if (songEnded) {
        queueService.playNext();
        playCurrentSong();
      }
      
      broadcastState();
    }, 3000);
  };

  // Inicia o monitor em background (roda apenas uma vez)
  startMonitor();

  // Rotas de controle
  router.post('/play', async (req, res) => {
    if (req.body.password !== '@rthuR2612') return res.status(401).send();
    await spotifyService.resumeTrack();
    res.json({ success: true });
  });

  router.post('/pause', async (req, res) => {
    if (req.body.password !== '@rthuR2612') return res.status(401).send();
    await spotifyService.pauseTrack();
    res.json({ success: true });
  });

  router.post('/seek', async (req, res) => {
    if (req.body.password !== '@rthuR2612') return res.status(401).send();
    await spotifyService.seekTrack(req.body.positionMs);
    res.json({ success: true });
  });

  router.post('/volume', async (req, res) => {
    if (req.body.password !== '@rthuR2612') return res.status(401).send();
    await spotifyService.setVolume(req.body.volumePercent);
    res.json({ success: true });
  });

  router.post('/', (req, res) => {
    const { song, requestedBy } = req.body;
    if (!song || !requestedBy) {
      return res.status(400).json({ error: 'Faltam dados da música ou de quem pediu.' });
    }

    queueService.addSong(song, requestedBy);
    
    if (!queueService.getCurrentSong()) {
      queueService.playNext();
      playCurrentSong();
    }
    
    broadcastState();
    res.status(200).json({ success: true });
  });

  router.post('/skip', (req, res) => {
    const { password } = req.body;
    if (password !== '@rthuR2612') {
      return res.status(401).json({ error: 'Senha incorreta ou ausente.' });
    }

    queueService.playNext();
    playCurrentSong();
    broadcastState();
    res.status(200).json({ success: true });
  });

  return router;
};
