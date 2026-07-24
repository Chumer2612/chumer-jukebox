require('dotenv').config();
const http = require('http');
const { Server } = require('socket.io');

const PORT = process.env.PORT || 4000;

// Cria o servidor HTTP puro primeiro
const server = http.createServer();

// Inicializa o Socket.io
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST', 'PUT', 'DELETE']
  }
});

// Importa a lógica dos sockets e injeta o IO
require('./socket')(io);

// Inicializa o Express injetando o IO para as rotas que precisarem
const createApp = require('./app');
const app = createApp(io);

// Repassa as requisições HTTP para o Express
server.on('request', app);

server.listen(PORT, () => {
  console.log(`🚀 Backend rodando na porta ${PORT}`);
});
