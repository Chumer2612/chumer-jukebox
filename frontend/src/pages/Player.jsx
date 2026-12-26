import React, { useState, useEffect } from 'react';
import { io } from 'socket.io-client';
import { BACKEND_URL } from '../config';

const socket = io(BACKEND_URL, {
  transports: ['websocket'],
  reconnectionDelay: 2000,
  reconnectionAttempts: 10
});

export default function Player() {
  const [currentSong, setCurrentSong] = useState(null);
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    document.body.style.background = 'transparent';
    document.body.style.backgroundColor = 'transparent';

    socket.on('state-update', (state) => {
      setCurrentSong((prev) => {
        if (!state.currentSong) {
          setIsVisible(false);
          return null;
        }
        if (!prev || prev.sourceId !== state.currentSong.sourceId) {
          setIsVisible(true);
        }
        return state.currentSong;
      });
    });

    return () => {
      socket.off('state-update');
      document.body.style.background = '';
      document.body.style.backgroundColor = '';
    };
  }, []);

  useEffect(() => {
    let hideTimeout;
    let reminderInterval;

    if (isVisible) {
      hideTimeout = setTimeout(() => {
        setIsVisible(false);
      }, 12000);
    } else if (currentSong) {
      reminderInterval = setTimeout(() => {
        setIsVisible(true);
      }, 120000);
    }

    return () => {
      clearTimeout(hideTimeout);
      clearTimeout(reminderInterval);
    };
  }, [isVisible, currentSong]);

  if (!currentSong) return null;

  return (
    <div style={{
      display: 'flex',
      alignItems: 'center',
      gap: '20px',
      background: 'rgba(20, 20, 20, 0.82)',
      padding: '15px 25px',
      borderRadius: '16px',
      border: '1px solid rgba(255, 255, 255, 0.1)',
      backdropFilter: 'blur(10px)',
      boxShadow: '0 8px 32px rgba(0, 0, 0, 0.5)',
      width: 'fit-content',
      maxWidth: '520px',
      fontFamily: 'sans-serif',
      transition: 'all 0.6s cubic-bezier(0.68, -0.55, 0.265, 1.55)',
      transform: isVisible ? 'translateX(0)' : 'translateX(-120%)',
      opacity: isVisible ? 1 : 0,
      position: 'absolute',
      top: '20px',
      left: '20px'
    }}>
      {currentSong.thumbnail && (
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
      )}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '5px', minWidth: 0 }}>
        <h3 style={{ margin: 0, color: '#fff', fontSize: '1.2rem', fontWeight: 'bold', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {currentSong.title}
        </h3>
        <p style={{ margin: 0, color: '#aaa', fontSize: '1rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {currentSong.artist}
        </p>
        <span style={{
          marginTop: '5px',
          display: 'inline-block',
          background: '#1db954',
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
