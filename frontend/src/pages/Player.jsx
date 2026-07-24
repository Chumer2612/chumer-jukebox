import React, { useState, useEffect, useRef } from 'react';
import { io } from 'socket.io-client';
import YouTube from 'react-youtube';

let BACKEND_URL = `http://${window.location.hostname}:4000`;
if (window.location.hostname.includes('chumer.online')) {
  BACKEND_URL = 'https://api.jukebox.chumer.online';
}
const socket = io(BACKEND_URL);

export default function Player() {
  const [currentSong, setCurrentSong] = useState(null);
  const [spotifyDeviceId, setSpotifyDeviceId] = useState(null);
  const playerRef = useRef(null); // Instância do Player do Spotify

  // Função para pular para a próxima música
  const playNext = async () => {
    try {
      await fetch(`${BACKEND_URL}/api/skip`, { method: 'POST' });
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    socket.on('state-update', (state) => {
      setCurrentSong(state.currentSong);
    });

    return () => socket.off('state-update');
  }, []);

  // Inicializa o Spotify SDK
  useEffect(() => {
    const initSpotify = async () => {
      try {
        const res = await fetch(`${BACKEND_URL}/api/spotify/token`);
        const data = await res.json();
        if (!data.token) return;

        const script = document.createElement('script');
        script.src = 'https://sdk.scdn.co/spotify-player.js';
        script.async = true;
        document.body.appendChild(script);

        window.onSpotifyWebPlaybackSDKReady = () => {
          const player = new window.Spotify.Player({
            name: 'Chumer Jukebox OBS',
            getOAuthToken: cb => { cb(data.token); },
            volume: 1.0
          });

          player.addListener('ready', ({ device_id }) => {
            console.log('Spotify pronto no device:', device_id);
            setSpotifyDeviceId(device_id);
          });

          player.addListener('not_ready', ({ device_id }) => {
            console.log('Device ID ficou offline', device_id);
          });

          player.addListener('player_state_changed', (state) => {
            if (!state) return;
            // Se pausou e a track está no final (posição 0 e não está tocando depois de ter tocado)
            // A API de state changed do Spotify é meio chata para detectar fim exato, 
            // mas o state.paused e state.position === 0 ou próximo a duration indica fim.
            if (state.paused && state.position === 0 && state.restrictions.disallow_resuming_reasons && state.restrictions.disallow_resuming_reasons.length > 0) {
              // Música terminou
              playNext();
            }
          });

          player.connect();
          playerRef.current = player;
        };
      } catch (err) {
        console.error('Erro ao inicializar Spotify:', err);
      }
    };

    initSpotify();
  }, []);

  // Quando o currentSong mudar, tocar a música na respectiva plataforma
  useEffect(() => {
    if (!currentSong) {
      if (playerRef.current) playerRef.current.pause();
      return;
    }

    if (currentSong.source === 'spotify' && spotifyDeviceId) {
      fetch(`${BACKEND_URL}/api/spotify/play`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ device_id: spotifyDeviceId, uri: currentSong.sourceId })
      }).catch(console.error);
    }

    if (currentSong.source === 'soundcloud') {
      const initSC = () => {
        if (!window.SC) return;
        const iframeElement = document.getElementById('sc-widget');
        if (iframeElement) {
          const widget = window.SC.Widget(iframeElement);
          widget.bind(window.SC.Widget.Events.FINISH, () => {
             playNext();
          });
        }
      };
      
      if (!window.SC) {
        const scScript = document.createElement('script');
        scScript.src = 'https://w.soundcloud.com/player/api.js';
        scScript.onload = initSC;
        document.body.appendChild(scScript);
      } else {
        setTimeout(initSC, 500);
      }
    }
  }, [currentSong, spotifyDeviceId]);

  if (!currentSong) return null;

  return (
    <div className="obs-player">
      {/* Player do YouTube (Invisível) */}
      <div style={{ position: 'absolute', opacity: 0.01, pointerEvents: 'none' }}>
        {currentSong.source === 'youtube' && (
          <YouTube 
            videoId={currentSong.sourceId} 
            opts={{ playerVars: { autoplay: 1, controls: 0 } }} 
            onEnd={playNext}
            onError={playNext}
          />
        )}
      </div>

      {/* Player do SoundCloud (Invisível) */}
      <div style={{ position: 'absolute', opacity: 0.01, pointerEvents: 'none' }}>
        {currentSong.source === 'soundcloud' && (
          <iframe 
            id="sc-widget"
            width="100%" 
            height="166" 
            scrolling="no" 
            frameBorder="no" 
            allow="autoplay" 
            src={`https://w.soundcloud.com/player/?url=${encodeURIComponent(currentSong.sourceId)}&auto_play=true`}
          ></iframe>
        )}
      </div>

      <div 
        className="glass-panel animate-fade-in" 
        style={{ 
          display: 'flex', 
          alignItems: 'center', 
          gap: '1rem',
          maxWidth: '450px',
          padding: '1rem',
          background: 'rgba(15, 23, 42, 0.85)',
          boxShadow: '0 8px 32px 0 rgba(0,0,0,0.8)'
        }}
      >
        <img 
          src={currentSong.thumbnail} 
          alt="Capa" 
          style={{ width: '80px', height: '80px', borderRadius: '8px', objectFit: 'cover' }} 
        />
        <div style={{ flex: 1, overflow: 'hidden' }}>
          <div style={{ color: 'var(--primary)', fontSize: '0.75rem', fontWeight: 'bold', textTransform: 'uppercase', marginBottom: '0.25rem' }}>
            Tocando Agora
          </div>
          <div style={{ color: 'var(--text-color)', fontSize: '1.25rem', fontWeight: 'bold', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {currentSong.title}
          </div>
          <div style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
            Pedido por: {currentSong.requestedBy}
          </div>
        </div>
      </div>
    </div>
  );
}
