let queue = [];
let currentSong = null;

const getQueue = () => queue;
const getCurrentSong = () => currentSong;

const addSong = (song, requestedBy) => {
  const newSong = {
    ...song,
    sourceId: song.id, // Preserva o ID original do Spotify para comparar depois
    id: Date.now() + Math.random().toString(36).substring(7),
    requestedBy
  };
  queue.push(newSong);
  return newSong;
};

const playNext = () => {
  if (queue.length > 0) {
    currentSong = queue.shift();
  } else {
    currentSong = null;
  }
  return currentSong;
};

const clearQueue = () => {
  queue = [];
};

module.exports = {
  getQueue,
  getCurrentSong,
  addSong,
  playNext,
  clearQueue
};
