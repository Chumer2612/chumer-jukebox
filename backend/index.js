const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
require('dotenv').config();

const app = express();
app.use(cors());
app.use(express.json());

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  }
});

// Estado Global
let queue = [];
let currentSong = null;

// Funções Auxiliares
const broadcastState = () => {
  io.emit('state-update', {
    queue,
    currentSong
  });
};

const playNext = () => {
  if (queue.length > 0) {
    currentSong = queue.shift();
  } else {
    currentSong = null;
  }
  broadcastState();
};

// Rotas API

// Adicionar Música à fila
app.post('/api/queue', (req, res) => {
  const { song, requestedBy } = req.body;
  
  if (!song || !requestedBy) {
    return res.status(400).json({ error: 'Faltam dados da música ou de quem pediu.' });
  }

  // Verifica limite de tempo (11 minutos = 660 segundos)
  if (song.durationSeconds > 660) {
    return res.status(400).json({ error: 'A música excede o limite máximo de 11 minutos.' });
  }

  const queueItem = {
    ...song,
    id: Date.now().toString(), // ID único na fila
    requestedBy,
    requestedAt: new Date()
  };

  queue.push(queueItem);
  
  if (!currentSong) {
    playNext();
  } else {
    broadcastState();
  }

  res.status(200).json({ message: 'Adicionado com sucesso', queueItem });
});

// Pular Música
app.post('/api/skip', (req, res) => {
  playNext();
  res.status(200).json({ message: 'Música pulada' });
});

// Obter Estado
app.get('/api/state', (req, res) => {
  res.status(200).json({ queue, currentSong });
});

// Buscar (Mock Temporário para as APIs reais)
app.get('/api/search', async (req, res) => {
  const { q } = req.query;
  if (!q) return res.status(400).json({ error: 'Query is required' });

  // TODO: Implementar busca real no Youtube/Spotify
  // Retornando mock
  const results = [
    {
      sourceId: 'dQw4w9WgXcQ',
      source: 'youtube',
      title: `Resultado para: ${q} (YouTube)`,
      artist: 'Artista Fictício',
      thumbnail: 'https://img.youtube.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
      durationSeconds: 212
    },
    {
      sourceId: 'dummy-spotify',
      source: 'spotify',
      title: `Resultado para: ${q} (Spotify)`,
      artist: 'Artista Fictício',
      thumbnail: 'https://placehold.co/150',
      durationSeconds: 180
    }
  ];

  res.status(200).json({ results });
});

// Socket.IO
io.on('connection', (socket) => {
  console.log('Novo cliente conectado:', socket.id);
  
  // Envia o estado atual assim que conecta
  socket.emit('state-update', { queue, currentSong });

  socket.on('disconnect', () => {
    console.log('Cliente desconectado:', socket.id);
  });
});

// Porta
// Regra Global 'Portas da VPS': usar casa dos 4000
const PORT = process.env.PORT || 4000;
server.listen(PORT, () => {
  console.log(`Backend rodando na porta ${PORT}`);
});
