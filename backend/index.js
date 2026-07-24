const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
require('dotenv').config();
const axios = require('axios');

const app = express();
app.use(cors());
app.use(express.json());

const SoundCloud = require('soundcloud-scraper');
const scClient = new SoundCloud.Client();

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

// Spotify Auth State Global (já que é single-tenant para o Streamer)
let spotifyTokens = {
  access: null,
  refresh: null,
  expiresAt: 0
};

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

// =======================
// AUTENTICAÇÃO SPOTIFY
// =======================

const getSpotifyHeaders = () => {
  const auth = Buffer.from(`${process.env.SPOTIFY_CLIENT_ID}:${process.env.SPOTIFY_CLIENT_SECRET}`).toString('base64');
  return {
    headers: {
      'Authorization': `Basic ${auth}`,
      'Content-Type': 'application/x-www-form-urlencoded'
    }
  };
};

app.get('/api/spotify/login', (req, res) => {
  const scope = 'streaming user-read-email user-read-private user-modify-playback-state';
  const url = `https://accounts.spotify.com/authorize?response_type=code&client_id=${process.env.SPOTIFY_CLIENT_ID}&scope=${encodeURIComponent(scope)}&redirect_uri=${encodeURIComponent(process.env.SPOTIFY_REDIRECT_URI)}`;
  res.redirect(url);
});

app.get('/api/spotify/callback', async (req, res) => {
  const code = req.query.code;
  if (!code) return res.send('Erro: Nenhum código recebido.');

  try {
    const params = new URLSearchParams({
      code,
      redirect_uri: process.env.SPOTIFY_REDIRECT_URI,
      grant_type: 'authorization_code'
    });

    const response = await axios.post('https://accounts.spotify.com/api/token', params.toString(), getSpotifyHeaders());
    
    spotifyTokens.access = response.data.access_token;
    spotifyTokens.refresh = response.data.refresh_token;
    spotifyTokens.expiresAt = Date.now() + (response.data.expires_in * 1000);

    // Redireciona de volta pro painel depois de logar
    // Usa uma URL relativa ao referer ou chumbada (ideal usar URL base do front)
    res.send('<h1>Spotify Conectado com Sucesso!</h1><p>Você já pode fechar esta janela e voltar ao painel ou OBS.</p>');
  } catch (error) {
    console.error('Spotify Callback Error:', error.response ? error.response.data : error.message);
    res.send('Erro ao autenticar com o Spotify.');
  }
});

const getValidSpotifyToken = async () => {
  if (!spotifyTokens.access) return null;
  if (Date.now() > spotifyTokens.expiresAt - 60000) { // Renova 1 min antes de expirar
    try {
      const params = new URLSearchParams({
        grant_type: 'refresh_token',
        refresh_token: spotifyTokens.refresh
      });
      const response = await axios.post('https://accounts.spotify.com/api/token', params.toString(), getSpotifyHeaders());
      spotifyTokens.access = response.data.access_token;
      if (response.data.refresh_token) {
        spotifyTokens.refresh = response.data.refresh_token;
      }
      spotifyTokens.expiresAt = Date.now() + (response.data.expires_in * 1000);
    } catch (e) {
      console.error('Erro ao atualizar token do Spotify', e);
      return null;
    }
  }
  return spotifyTokens.access;
};

app.get('/api/spotify/token', async (req, res) => {
  const token = await getValidSpotifyToken();
  if (token) {
    res.json({ token });
  } else {
    res.status(401).json({ error: 'Spotify não conectado' });
  }
});

app.post('/api/spotify/play', async (req, res) => {
  const { device_id, uri } = req.body;
  const token = await getValidSpotifyToken();
  if (!token) return res.status(401).json({ error: 'Não conectado' });

  try {
    await axios.put(
      `https://api.spotify.com/v1/me/player/play?device_id=${device_id}`,
      { uris: [uri] },
      { headers: { 'Authorization': `Bearer ${token}` } }
    );
    res.status(200).json({ success: true });
  } catch (error) {
    console.error('Erro ao dar play no Spotify:', error.response ? error.response.data : error.message);
    res.status(500).json({ error: 'Falha ao tocar' });
  }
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
    }
    
    // Busca no Spotify (Se autenticado)
    const spotifyToken = await getValidSpotifyToken();
    if (spotifyToken) {
      try {
        const spResponse = await axios.get(`https://api.spotify.com/v1/search?q=${encodeURIComponent(q)}&type=track&limit=5`, {
          headers: { 'Authorization': `Bearer ${spotifyToken}` }
        });
        
        const spData = spResponse.data;
        if (spData.tracks && spData.tracks.items) {
          for (const track of spData.tracks.items) {
            results.push({
              sourceId: track.uri,
              source: 'spotify',
              title: track.name,
              artist: track.artists.map(a => a.name).join(', '),
              thumbnail: track.album.images.length > 0 ? track.album.images[0].url : 'https://placehold.co/150',
              durationSeconds: Math.floor(track.duration_ms / 1000)
            });
          }
        }
      } catch (e) {
        console.error('Erro ao buscar no Spotify', e.message);
      }
    } else {
      results.push({
        sourceId: 'dummy-spotify',
        source: 'spotify',
        title: `[MOCK] O Streamer precisa fazer login no Spotify`,
        artist: 'Artista Fictício',
        thumbnail: 'https://placehold.co/150',
        durationSeconds: 180
      });
      // Mocks se não tiver chave (para não quebrar a interface)
      if (!process.env.YOUTUBE_API_KEY) {
        results.push({
          sourceId: 'dQw4w9WgXcQ',
          source: 'youtube',
          title: `[MOCK] Configure a YOUTUBE_API_KEY`,
          artist: 'Artista Fictício',
          thumbnail: 'https://img.youtube.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
          durationSeconds: 212
        });
      }
    }

    // Busca no SoundCloud
    try {
      let scResultsList = await scClient.search(q, 'track');
      if (!Array.isArray(scResultsList)) scResultsList = [];
      // Pega os top 5
      const scTop = scResultsList.slice(0, 5);
      for (const track of scTop) {
        results.push({
          sourceId: track.url, // URL completa da música para o widget
          source: 'soundcloud',
          title: track.title,
          artist: track.author.name,
          thumbnail: track.thumbnail || 'https://placehold.co/150',
          durationSeconds: Math.floor(track.duration / 1000)
        });
      }
    } catch (e) {
      console.error('Erro ao buscar no SoundCloud', e.message);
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
