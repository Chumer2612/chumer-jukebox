const express = require('express');
const router = express.Router();
const queueService = require('../services/queue.service');
const spotifyService = require('../services/spotify.service');

// O io será injetado no router posteriormente, ou emitiremos eventos de outra forma.
// Para evitar dependências cíclicas, passamos o objeto io para a rota, ou disparamos eventos.
module.exports = (io) => {

  let skipTimeout = null;

  const broadcastState = () => {
    io.emit('state-update', {
      queue: queueService.getQueue(),
      currentSong: queueService.getCurrentSong()
    });
  };

  const playCurrentSong = async () => {
    const song = queueService.getCurrentSong();
    
    // Limpa timeout antigo, se existir
    if (skipTimeout) {
      clearTimeout(skipTimeout);
      skipTimeout = null;
    }

    if (song) {
      song.startedAt = Date.now(); // Grava o momento que começou a tocar

      if (song.source === 'spotify') {
        await spotifyService.playTrack(song.url);
      }
      
      // Agenda a próxima música baseada na duração
      // durationSeconds + 2 segundos de margem
      const durationMs = (song.durationSeconds + 2) * 1000;
      skipTimeout = setTimeout(() => {
        queueService.playNext();
        playCurrentSong();
        broadcastState();
      }, durationMs);
    }
  };

  router.post('/', (req, res) => {
    const { song, requestedBy } = req.body;
    if (!song || !requestedBy) {
      return res.status(400).json({ error: 'Faltam dados da música ou de quem pediu.' });
    }

    queueService.addSong(song, requestedBy);
    
    // Se não há música tocando agora, avança para a recém-adicionada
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
