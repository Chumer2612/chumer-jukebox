const axios = require('axios');

let spotifyTokens = {
  access: null,
  refresh: null,
  expiresAt: 0
};

const getTokens = () => spotifyTokens;

const setTokens = (access, refresh, expiresIn) => {
  spotifyTokens.access = access;
  if (refresh) spotifyTokens.refresh = refresh;
  spotifyTokens.expiresAt = Date.now() + (expiresIn * 1000);
};

const getValidSpotifyToken = async () => {
  if (!spotifyTokens.access) return null;
  
  if (Date.now() > spotifyTokens.expiresAt - 60000) {
    if (!spotifyTokens.refresh) return null;
    
    try {
      const response = await axios.post('https://accounts.spotify.com/api/token', 
        new URLSearchParams({
          grant_type: 'refresh_token',
          refresh_token: spotifyTokens.refresh,
        }).toString(),
        {
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            'Authorization': 'Basic ' + Buffer.from(process.env.SPOTIFY_CLIENT_ID + ':' + process.env.SPOTIFY_CLIENT_SECRET).toString('base64')
          }
        }
      );
      
      setTokens(response.data.access_token, response.data.refresh_token, response.data.expires_in);
    } catch (e) {
      console.error('Erro ao atualizar token do Spotify', e.response?.data || e.message);
      return null;
    }
  }
  return spotifyTokens.access;
};

const playTrack = async (uri) => {
  const token = await getValidSpotifyToken();
  if (!token) return false;
  
  try {
    await axios.put(
      `https://api.spotify.com/v1/me/player/play`,
      { uris: [uri] },
      { headers: { 'Authorization': `Bearer ${token}` } }
    );
    return true;
  } catch (e) {
    console.error('Erro ao tocar música via Spotify API:', e.response?.data || e.message);
    return false;
  }
};

module.exports = {
  getTokens,
  setTokens,
  getValidSpotifyToken,
  playTrack
};
