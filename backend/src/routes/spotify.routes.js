const express = require('express');
const axios = require('axios');
const router = express.Router();
const spotifyService = require('../services/spotify.service');

const getRedirectUri = (req) => {
  if (process.env.SPOTIFY_REDIRECT_URI) {
    return process.env.SPOTIFY_REDIRECT_URI;
  }
  return `${req.protocol}://${req.get('host')}/api/spotify/callback`;
};

// Redireciona para o login OAuth do Spotify
router.get('/login', (req, res) => {
  if (!spotifyService.isConfigured()) {
    return res.status(503).send(
      'SPOTIFY_CLIENT_ID e SPOTIFY_CLIENT_SECRET não estão configurados no arquivo .env do servidor.'
    );
  }

  const scopes = [
    'user-modify-playback-state',
    'user-read-playback-state',
    'user-read-currently-playing',
    'user-read-email',
    'user-read-private'
  ].join(' ');

  const authUrl = 'https://accounts.spotify.com/authorize?' +
    new URLSearchParams({
      response_type: 'code',
      client_id: process.env.SPOTIFY_CLIENT_ID,
      scope: scopes,
      redirect_uri: getRedirectUri(req),
    }).toString();

  res.redirect(authUrl);
});

// Callback do OAuth do Spotify
router.get('/callback', async (req, res) => {
  if (req.query.error) {
    return res.status(400).send(`Autorização cancelada ou negada pelo Spotify: ${req.query.error}`);
  }

  const code = req.query.code || null;
  if (!code) return res.status(400).send('Erro: Nenhum código de autorização recebido.');

  try {
    const response = await axios.post(
      'https://accounts.spotify.com/api/token',
      new URLSearchParams({
        code,
        redirect_uri: getRedirectUri(req),
        grant_type: 'authorization_code'
      }).toString(),
      {
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'Authorization': 'Basic ' + Buffer.from(
            `${process.env.SPOTIFY_CLIENT_ID}:${process.env.SPOTIFY_CLIENT_SECRET}`
          ).toString('base64')
        }
      }
    );

    spotifyService.setTokens(
      response.data.access_token,
      response.data.refresh_token,
      response.data.expires_in
    );

    res.redirect(process.env.FRONTEND_URL || '/');
  } catch (error) {
    console.error('Erro no callback do Spotify:', error.response?.data || error.message);
    res.status(500).send('Erro ao autenticar com o Spotify. Verifique se a SPOTIFY_REDIRECT_URI no .env bate exatamente com a do Spotify Developer Dashboard.');
  }
});

// Retorna apenas o status de conexão (sem expor o token de acesso)
router.get('/status', async (req, res) => {
  const token = await spotifyService.getValidSpotifyToken();
  res.json({
    connected: Boolean(token),
    configured: spotifyService.isConfigured()
  });
});

module.exports = router;
