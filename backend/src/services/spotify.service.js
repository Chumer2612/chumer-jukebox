const axios = require('axios');
const fs = require('fs');
const path = require('path');

const tokenPath = path.join(__dirname, '..', '..', 'data', 'token.json');

let spotifyTokens = {
  access: null,
  refresh: null,
  expiresAt: 0
};

// Tenta carregar tokens do disco ao iniciar
try {
  if (fs.existsSync(tokenPath)) {
    const data = fs.readFileSync(tokenPath, 'utf8');
    spotifyTokens = JSON.parse(data);
    console.log('Tokens carregados do disco com sucesso.');
  }
} catch (e) {
  console.log('Nenhum token salvo encontrado.');
}

const getTokens = () => spotifyTokens;

const setTokens = (access, refresh, expiresIn) => {
  spotifyTokens.access = access;
  if (refresh) spotifyTokens.refresh = refresh;
  spotifyTokens.expiresAt = Date.now() + (expiresIn * 1000);
  
  // Salva no disco
  try {
    fs.writeFileSync(tokenPath, JSON.stringify(spotifyTokens), 'utf8');
  } catch (e) {
    console.error('Erro ao salvar token no disco:', e.message);
  }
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
  
  const attemptPlay = async (deviceId = null) => {
    const url = deviceId 
      ? `https://api.spotify.com/v1/me/player/play?device_id=${deviceId}`
      : `https://api.spotify.com/v1/me/player/play`;
      
    await axios.put(url, { uris: [uri] }, { headers: { 'Authorization': `Bearer ${token}` } });
  };

  try {
    // 1ª Tentativa: Toca no device ativo
    await attemptPlay();
    return true;
  } catch (e) {
    if (e.response?.data?.error?.reason === 'NO_ACTIVE_DEVICE' || e.response?.status === 404) {
      console.log('Nenhum device ativo. Buscando devices disponíveis...');
      try {
        const devicesRes = await axios.get('https://api.spotify.com/v1/me/player/devices', {
          headers: { 'Authorization': `Bearer ${token}` }
        });
        
        const devices = devicesRes.data.devices;
        if (devices && devices.length > 0) {
          // Pega o PC preferencialmente, senão o primeiro
          const targetDevice = devices.find(d => d.type === 'Computer') || devices[0];
          console.log(`Tentando tocar no device encontrado: ${targetDevice.name}`);
          
          await attemptPlay(targetDevice.id);
          return true;
        } else {
          console.error('Erro: Nenhum dispositivo aberto no Spotify foi encontrado!');
          return false;
        }
      } catch (err) {
        console.error('Erro ao buscar devices ou tentar tocar:', err.response?.data || err.message);
        return false;
      }
    } else {
      console.error('Erro ao tocar música via Spotify API:', e.response?.data || e.message);
      return false;
    }
  }
};

const getPlaybackState = async () => {
  const token = await getValidSpotifyToken();
  if (!token) return null;
  
  try {
    const res = await axios.get('https://api.spotify.com/v1/me/player', {
      headers: { 'Authorization': `Bearer ${token}` }
    });
    // Se não tiver nada tocando e o app estiver fechado, retorna 204 No Content
    if (res.status === 204 || !res.data) return null;
    return res.data;
  } catch (err) {
    console.error('Erro ao buscar estado do player:', err.response?.data || err.message);
    return null;
  }
};

const pauseTrack = async () => {
  const token = await getValidSpotifyToken();
  if (!token) return false;
  try {
    await axios.put('https://api.spotify.com/v1/me/player/pause', {}, { headers: { 'Authorization': `Bearer ${token}` } });
    return true;
  } catch (e) { return false; }
};

const resumeTrack = async () => {
  const token = await getValidSpotifyToken();
  if (!token) return false;
  try {
    await axios.put('https://api.spotify.com/v1/me/player/play', {}, { headers: { 'Authorization': `Bearer ${token}` } });
    return true;
  } catch (e) { return false; }
};

const previousTrack = async () => {
  const token = await getValidSpotifyToken();
  if (!token) return false;
  try {
    await axios.post('https://api.spotify.com/v1/me/player/previous', {}, { headers: { 'Authorization': `Bearer ${token}` } });
    return true;
  } catch (e) { return false; }
};

const seekTrack = async (positionMs) => {
  const token = await getValidSpotifyToken();
  if (!token) return false;
  try {
    await axios.put(`https://api.spotify.com/v1/me/player/seek?position_ms=${positionMs}`, {}, { headers: { 'Authorization': `Bearer ${token}` } });
    return true;
  } catch (e) { return false; }
};

const setVolume = async (volumePercent) => {
  const token = await getValidSpotifyToken();
  if (!token) return false;
  try {
    await axios.put(`https://api.spotify.com/v1/me/player/volume?volume_percent=${volumePercent}`, {}, { headers: { 'Authorization': `Bearer ${token}` } });
    return true;
  } catch (e) { return false; }
};

module.exports = {
  getTokens,
  setTokens,
  getValidSpotifyToken,
  playTrack,
  getPlaybackState,
  pauseTrack,
  resumeTrack,
  previousTrack,
  seekTrack,
  setVolume
};
