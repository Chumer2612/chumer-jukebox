import React, { useState, useEffect } from 'react';
import { io } from 'socket.io-client';
import YouTube from 'react-youtube';

let BACKEND_URL = `http://${window.location.hostname}:4000`;
if (window.location.hostname.includes('chumer.online')) {
  BACKEND_URL = 'https://api.jukebox.chumer.online';
}
const socket = io(BACKEND_URL);

export default function Player() {
  const [currentSong, setCurrentSong] = useState(null);

  useEffect(() => {
    socket.on('state-update', (state) => {
      setCurrentSong(state.currentSong);
    });

    return () => {
      socket.off('state-update');
    };
  }, []);

  const handleVideoEnd = async () => {
    // Quando o vídeo acabar, chama o endpoint /skip do backend para ir para a próxima
    try {
      await fetch(`${BACKEND_URL}/api/skip`, { method: 'POST' });
    } catch (err) {
      console.error(err);
    }
  };

  if (!currentSong) return null;

  return (
    <div className="obs-player">
      {/* O Player invisível ou minimizado */}
      <div style={{ position: 'absolute', opacity: 0.01, pointerEvents: 'none' }}>
        {currentSong.source === 'youtube' && (
          <YouTube 
            videoId={currentSong.sourceId} 
            opts={{ playerVars: { autoplay: 1, controls: 0 } }} 
            onEnd={handleVideoEnd}
            onError={handleVideoEnd} // Pula se der erro de direitos autorais
          />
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
