import React, { useState, useEffect } from 'react';
import { io } from 'socket.io-client';

const BACKEND_URL = `http://${window.location.hostname}:4000`;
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

  if (!currentSong) return null; // Retorna null para ficar totalmente invisível no OBS quando não tiver música

  return (
    <div className="obs-player">
      <div 
        className="glass-panel animate-fade-in" 
        style={{ 
          display: 'flex', 
          alignItems: 'center', 
          gap: '1rem',
          maxWidth: '450px',
          padding: '1rem',
          background: 'rgba(15, 23, 42, 0.85)' // Mais escuro para destacar no OBS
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
