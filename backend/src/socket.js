const queueService = require('./services/queue.service');

module.exports = (io) => {
  io.on('connection', (socket) => {
    console.log('Novo cliente conectado:', socket.id);

    // Envia o estado atual assim que conectar
    socket.emit('state-update', {
      queue: queueService.getQueue(),
      currentSong: queueService.getCurrentSong()
    });

    socket.on('disconnect', () => {
      console.log('Cliente desconectado:', socket.id);
    });
  });
};
