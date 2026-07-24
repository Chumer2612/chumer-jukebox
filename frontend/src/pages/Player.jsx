import React, { useState, useEffect } from 'react';
import { io } from 'socket.io-client';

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

    return () => socket.off('state-update');
  }, []);

  if (!currentSong) {
    return (
      <div style={{ padding: '2rem', textAlign: 'center', color: '#fff', fontFamily: 'sans-serif' }}>
        <h2>Aguardando pedidos...</h2>
      </div>
    );
  }

  return (
    <div style={{
      display: 'flex',
      alignItems: 'center',
      gap: '20px',
      background: 'rgba(20, 20, 20, 0.8)',
      padding: '15px 25px',
      borderRadius: '16px',
      border: '1px solid rgba(255, 255, 255, 0.1)',
      backdropFilter: 'blur(10px)',
      boxShadow: '0 8px 32px rgba(0, 0, 0, 0.5)',
      width: 'fit-content',
      fontFamily: 'sans-serif'
    }}>
      <img
        src={currentSong.thumbnail}
        alt="Capa"
        style={{
          width: '80px',
          height: '80px',
          borderRadius: '10px',
          objectFit: 'cover',
          boxShadow: '0 4px 12px rgba(0,0,0,0.5)'
        }}
      />
      <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
        <h3 style={{ margin: 0, color: '#fff', fontSize: '1.2rem', fontWeight: 'bold' }}>
          {currentSong.title}
        </h3>
        <p style={{ margin: 0, color: '#aaa', fontSize: '1rem' }}>
          {currentSong.artist}
        </p>
        <span style={{
          marginTop: '5px',
          display: 'inline-block',
          background: 'var(--primary)',
          color: '#000',
          padding: '2px 8px',
          borderRadius: '4px',
          fontSize: '0.8rem',
          fontWeight: 'bold',
          width: 'fit-content'
        }}>
          Pedido por: {currentSong.requestedBy}
        </span>
      </div>
    </div>
  );
}
