const express = require('express');
const router = express.Router();
const spotifyService = require('../services/spotify.service');

router.get('/', async (req, res) => {
  const q = String(req.query.q || '').trim();
  if (!q) return res.status(400).json({ error: 'Digite o nome de uma música para buscar.' });

  const result = await spotifyService.searchTracks(q);
  if (!result.ok) {
    return res.status(result.status || 500).json({ error: result.error });
  }

  res.json({ results: result.results });
});

module.exports = router;
