const express = require('express');
const axios = require('axios');
const router = express.Router();
const spotifyService = require('../services/spotify.service');

router.get('/', async (req, res) => {
  const q = String(req.query.q || '').trim();
  if (!q) return res.status(400).json({ error: 'Digite o nome de uma música para buscar.' });

  try {
    const token = await spotifyService.getValidSpotifyToken();
    if (!token) {
      return res.status(503).json({
        error: 'O Spotify ainda não foi conectado pelo streamer.'
      });
    }

    const spotRes = await axios.get(
      `https://api.spotify.com/v1/search?q=${encodeURIComponent(q)}&type=track&limit=10`,
      { headers: { 'Authorization': `Bearer ${token}` } }
    );

    const results = (spotRes.data.tracks?.items || []).map((t) => ({
      id: t.id,
      title: t.name,
      artist: t.artists.map((a) => a.name).join(', '),
      durationSeconds: Math.floor(t.duration_ms / 1000),
      thumbnail: t.album.images[0]?.url || '',
      source: 'spotify',
      url: t.uri
    }));

    res.json({ results });
  } catch (error) {
    console.error('Erro ao buscar no Spotify:', error.response?.data || error.message);
    res.status(500).json({ error: 'Erro ao buscar músicas no Spotify.' });
  }
});

module.exports = router;
