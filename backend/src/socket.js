const queueService = require('./services/queue.service');

module.exports = (io) => {
  io.on('connection', (socket) => {
    console.log('Novo cliente conectado:', socket.id);

    // Envia o estado completo assim que conectar
    socket.emit('state-update', queueService.getState());

    socket.on('disconnect', () => {
      console.log('Cliente desconectado:', socket.id);
    });
  });
};
