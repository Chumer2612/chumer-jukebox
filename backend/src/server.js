require('dotenv').config();
const http = require('http');
const { Server } = require('socket.io');

const PORT = process.env.PORT || 4000;

// Inicializa o Express primeiro, injetando o IO (que será undefined inicialmente, precisamos resolver isso)
const createApp = require('./app');

// Para resolver o ciclo, primeiro criamos o app sem IO, ou criamos o IO depois.
// O ideal é criar o app, depois o server, depois o IO, e injetar o IO nas rotas que precisam.
// Mas como nossas rotas já recebem o IO na inicialização do app, faremos assim:

const express = require('express');
const cors = require('cors');

const app = express();
app.use(cors());
app.use(express.json());

const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST', 'PUT', 'DELETE']
  }
});

require('./socket')(io);

// Configura as rotas agora que temos o IO
app.use('/api/spotify', require('./routes/spotify.routes'));
app.use('/api/search', require('./routes/search.routes'));
app.use('/api/queue', require('./routes/queue.routes')(io));

server.listen(PORT, () => {
  console.log(`🚀 Backend rodando na porta ${PORT}`);
});
