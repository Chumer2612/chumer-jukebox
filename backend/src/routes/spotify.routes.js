const express = require('express');
const axios = require('axios');
const router = express.Router();
const spotifyService = require('../services/spotify.service');

// Redireciona para o login do Spotify
router.get('/login', (req, res) => {
  const scopes = [
    'user-modify-playback-state',
    'user-read-playback-state',
    'user-read-currently-playing',
    'app-remote-control',
    'streaming',
    'user-read-email',
    'user-read-private'
  ].join(' ');

  const authUrl = 'https://accounts.spotify.com/authorize?' +
    new URLSearchParams({
      response_type: 'code',
      client_id: process.env.SPOTIFY_CLIENT_ID,
      scope: scopes,
      redirect_uri: process.env.SPOTIFY_REDIRECT_URI,
    }).toString();

  res.redirect(authUrl);
});

// Recebe o callback do Spotify com o código
router.get('/callback', async (req, res) => {
  const code = req.query.code || null;
  if (!code) return res.send('Erro: Nenhum código recebido.');

  try {
    const response = await axios.post('https://accounts.spotify.com/api/token',
      new URLSearchParams({
        code: code,
        redirect_uri: process.env.SPOTIFY_REDIRECT_URI,
        grant_type: 'authorization_code'
      }).toString(),
      {
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'Authorization': 'Basic ' + Buffer.from(process.env.SPOTIFY_CLIENT_ID + ':' + process.env.SPOTIFY_CLIENT_SECRET).toString('base64')
        }
      }
    );

    spotifyService.setTokens(response.data.access_token, response.data.refresh_token, response.data.expires_in);

    // Redireciona de volta para o frontend
    res.redirect(process.env.FRONTEND_URL || 'https://jukebox.chumer.online');
  } catch (error) {
    console.error('Erro no callback do Spotify:', error.response?.data || error.message);
    res.send('Erro ao autenticar com o Spotify.');
  }
});

// Fornece o token válido para o frontend (Web Playback SDK)
router.get('/token', async (req, res) => {
  const token = await spotifyService.getValidSpotifyToken();
  if (token) {
    res.json({ token });
  } else {
    res.status(401).json({ error: 'Spotify não conectado' });
  }
});

// Controla o player (Dá Play em uma música específica)
router.post('/play', async (req, res) => {
  const { device_id, uri } = req.body;
  const token = await spotifyService.getValidSpotifyToken();
  if (!token) return res.status(401).json({ error: 'Não conectado' });

  try {
    await axios.put(
      `https://api.spotify.com/v1/me/player/play?device_id=${device_id}`,
      { uris: [uri] },
      { headers: { 'Authorization': `Bearer ${token}` } }
    );
    res.status(200).json({ success: true });
  } catch (error) {
    console.error('Erro ao dar play no Spotify:', error.response?.data || error.message);
    res.status(500).json({ error: 'Falha ao tocar' });
  }
});

module.exports = router;
