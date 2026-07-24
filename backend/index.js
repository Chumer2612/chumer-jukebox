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

// Buscar Músicas
app.get('/api/search', async (req, res) => {
  const { q } = req.query;
  if (!q) return res.status(400).json({ error: 'Query is required' });

  try {
    const results = [];

    // Busca no YouTube (se houver API Key)
    if (process.env.YOUTUBE_API_KEY) {
      const ytResponse = await fetch(
        `https://www.googleapis.com/youtube/v3/search?part=snippet&maxResults=5&q=${encodeURIComponent(q + ' music')}&type=video&videoCategoryId=10&key=${process.env.YOUTUBE_API_KEY}`
      );
      const ytData = await ytResponse.json();

      if (ytData.items) {
        for (const item of ytData.items) {
          results.push({
            sourceId: item.id.videoId,
            source: 'youtube',
            title: item.snippet.title,
            artist: item.snippet.channelTitle,
            thumbnail: item.snippet.thumbnails.high.url,
            // A duração requer outra chamada à API (videos), mas para não gastar muita cota na busca, 
            // podemos fixar um valor temporário, ou pegar depois. Para simplificar, deixamos 0 na busca.
            durationSeconds: 0 
          });
        }
      }
    } else {
      // Mock se não tiver chave (para não quebrar a interface)
      results.push({
        sourceId: 'dQw4w9WgXcQ',
        source: 'youtube',
        title: `[MOCK] Configure a YOUTUBE_API_KEY`,
        artist: 'Artista Fictício',
        thumbnail: 'https://img.youtube.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
        durationSeconds: 212
      });
    }

    res.status(200).json({ results });
  } catch (error) {
    console.error('Search error:', error);
    res.status(500).json({ error: 'Erro ao buscar músicas' });
  }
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
