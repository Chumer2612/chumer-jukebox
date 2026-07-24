const express = require('express');
const axios = require('axios');
const router = express.Router();
const spotifyService = require('../services/spotify.service');

router.get('/', async (req, res) => {
  const { q } = req.query;
  if (!q) return res.status(400).json({ error: 'Query is required' });

  try {
    const results = [];

    // Busca apenas no Spotify
    const token = await spotifyService.getValidSpotifyToken();
    if (token) {
      try {
        const spotRes = await axios.get(
          `https://api.spotify.com/v1/search?q=${encodeURIComponent(q)}&type=track&limit=10`,
          { headers: { 'Authorization': `Bearer ${token}` } }
        );
        const tracks = spotRes.data.tracks.items.map(t => ({
          id: t.id,
          title: t.name,
          artist: t.artists.map(a => a.name).join(', '),
          durationSeconds: Math.floor(t.duration_ms / 1000),
          thumbnail: t.album.images[0]?.url,
          source: 'spotify',
          url: t.uri // Usamos a URI para o Player oficial do Spotify
        }));
        results.push(...tracks);
      } catch (e) {
        console.error('Erro ao buscar no Spotify:', e.response?.data || e.message);
      }
    }

    res.json({ results });
  } catch (error) {
    console.error('Erro na pesquisa:', error);
    res.status(500).json({ error: 'Erro ao buscar músicas' });
  }
});

module.exports = router;
