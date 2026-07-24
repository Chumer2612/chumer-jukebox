const express = require('express');
const router = express.Router();
const queueService = require('../services/queue.service');

// O io será injetado no router posteriormente, ou emitiremos eventos de outra forma.
// Para evitar dependências cíclicas, passamos o objeto io para a rota, ou disparamos eventos.
module.exports = (io) => {

  const broadcastState = () => {
    io.emit('state-update', {
      queue: queueService.getQueue(),
      currentSong: queueService.getCurrentSong()
    });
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
    }
    
    broadcastState();
    res.status(200).json({ success: true });
  });

  router.post('/skip', (req, res) => {
    queueService.playNext();
    broadcastState();
    res.status(200).json({ success: true });
  });

  return router;
};
