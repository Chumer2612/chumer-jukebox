const axios = require('axios');
const fs = require('fs');
const path = require('path');

const dataDir = path.join(__dirname, '..', '..', 'data');
const tokenPath = path.join(dataDir, 'token.json');

let spotifyTokens = {
  access: null,
  refresh: null,
  expiresAt: 0
};

// Carrega tokens salvos do disco ao iniciar
try {
  if (fs.existsSync(tokenPath)) {
    const data = fs.readFileSync(tokenPath, 'utf8');
    spotifyTokens = JSON.parse(data);
    console.log('Tokens do Spotify carregados do disco com sucesso.');
  }
} catch (e) {
  console.log('Nenhum token salvo válido encontrado:', e.message);
}

const isConfigured = () => {
  return Boolean(process.env.SPOTIFY_CLIENT_ID && process.env.SPOTIFY_CLIENT_SECRET);
};

const getTokens = () => spotifyTokens;

const setTokens = (access, refresh, expiresIn) => {
  spotifyTokens.access = access;
  if (refresh) spotifyTokens.refresh = refresh;
  spotifyTokens.expiresAt = Date.now() + (expiresIn * 1000);

  try {
    fs.mkdirSync(dataDir, { recursive: true });
    fs.writeFileSync(tokenPath, JSON.stringify(spotifyTokens, null, 2), 'utf8');
  } catch (e) {
    console.error('Erro ao salvar token do Spotify no disco:', e.message);
  }
};

const getValidSpotifyToken = async () => {
  if (!spotifyTokens.access && !spotifyTokens.refresh) return null;

  if (!spotifyTokens.access || Date.now() > spotifyTokens.expiresAt - 60000) {
    if (!spotifyTokens.refresh || !isConfigured()) return null;

    try {
      const response = await axios.post(
        'https://accounts.spotify.com/api/token',
        new URLSearchParams({
          grant_type: 'refresh_token',
          refresh_token: spotifyTokens.refresh,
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

      setTokens(response.data.access_token, response.data.refresh_token, response.data.expires_in);
    } catch (e) {
      console.error('Erro ao atualizar token do Spotify:', e.response?.data || e.message);
      return null;
    }
  }

  return spotifyTokens.access;
};

const playTrack = async (uri) => {
  const token = await getValidSpotifyToken();
  if (!token) {
    return {
      ok: false,
      reason: 'NO_TOKEN',
      message: 'Spotify não está conectado. Conecte sua conta no botão do modo Streamer.'
    };
  }

  const attemptPlay = async (deviceId = null) => {
    const url = deviceId
      ? `https://api.spotify.com/v1/me/player/play?device_id=${deviceId}`
      : 'https://api.spotify.com/v1/me/player/play';

    await axios.put(url, { uris: [uri] }, { headers: { 'Authorization': `Bearer ${token}` } });
  };

  try {
    await attemptPlay();
    return { ok: true };
  } catch (e) {
    if (e.response?.data?.error?.reason === 'NO_ACTIVE_DEVICE' || e.response?.status === 404) {
      console.log('Nenhum device ativo. Buscando devices disponíveis...');
      try {
        const devicesRes = await axios.get('https://api.spotify.com/v1/me/player/devices', {
          headers: { 'Authorization': `Bearer ${token}` }
        });

        const devices = devicesRes.data.devices || [];
        if (devices.length > 0) {
          const targetDevice = devices.find(d => d.type === 'Computer') || devices[0];
          console.log(`Tentando tocar no device encontrado: ${targetDevice.name}`);
          await attemptPlay(targetDevice.id);
          return { ok: true };
        }

        console.error('Erro: Nenhum dispositivo aberto no Spotify foi encontrado!');
        return {
          ok: false,
          reason: 'NO_ACTIVE_DEVICE',
          message: 'Nenhum dispositivo Spotify aberto! Abra o Spotify no PC, dê play por 1s e clique em "Tentar novamente".'
        };
      } catch (err) {
        console.error('Erro ao buscar devices ou tentar tocar:', err.response?.data || err.message);
        return {
          ok: false,
          reason: 'API_ERROR',
          message: 'Falha ao iniciar reprodução no Spotify.'
        };
      }
    }

    const apiMsg = e.response?.data?.error?.message || e.message;
    console.error('Erro ao tocar música via Spotify API:', e.response?.data || e.message);
    return {
      ok: false,
      reason: 'API_ERROR',
      message: `Erro do Spotify: ${apiMsg}`
    };
  }
};

const getPlaybackState = async () => {
  const token = await getValidSpotifyToken();
  if (!token) return null;

  try {
    const res = await axios.get('https://api.spotify.com/v1/me/player', {
      headers: { 'Authorization': `Bearer ${token}` }
    });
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
  } catch (e) {
    console.error('Erro ao pausar no Spotify:', e.response?.data || e.message);
    return false;
  }
};

const resumeTrack = async () => {
  const token = await getValidSpotifyToken();
  if (!token) return false;
  try {
    await axios.put('https://api.spotify.com/v1/me/player/play', {}, { headers: { 'Authorization': `Bearer ${token}` } });
    return true;
  } catch (e) {
    console.error('Erro ao retomar no Spotify:', e.response?.data || e.message);
    return false;
  }
};

const previousTrack = async () => {
  const token = await getValidSpotifyToken();
  if (!token) return false;
  try {
    await axios.post('https://api.spotify.com/v1/me/player/previous', {}, { headers: { 'Authorization': `Bearer ${token}` } });
    return true;
  } catch (e) {
    console.error('Erro ao voltar faixa no Spotify:', e.response?.data || e.message);
    return false;
  }
};

const seekTrack = async (positionMs) => {
  const token = await getValidSpotifyToken();
  if (!token) return false;
  const safeMs = Math.max(0, Math.floor(Number(positionMs) || 0));
  try {
    await axios.put(
      `https://api.spotify.com/v1/me/player/seek?position_ms=${safeMs}`,
      {},
      { headers: { 'Authorization': `Bearer ${token}` } }
    );
    return true;
  } catch (e) {
    console.error('Erro ao avançar/voltar posição no Spotify:', e.response?.data || e.message);
    return false;
  }
};

const setVolume = async (volumePercent) => {
  const token = await getValidSpotifyToken();
  if (!token) return false;
  const safeVol = Math.min(100, Math.max(0, Math.round(Number(volumePercent))));
  if (Number.isNaN(safeVol)) return false;
  try {
    await axios.put(
      `https://api.spotify.com/v1/me/player/volume?volume_percent=${safeVol}`,
      {},
      { headers: { 'Authorization': `Bearer ${token}` } }
    );
    return true;
  } catch (e) {
    console.error('Erro ao ajustar volume no Spotify:', e.response?.data || e.message);
    return false;
  }
};

module.exports = {
  isConfigured,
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
