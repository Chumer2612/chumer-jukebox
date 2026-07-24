const express = require('express');
const cors = require('cors');
const spotifyRoutes = require('./routes/spotify.routes');
const searchRoutes = require('./routes/search.routes');
const queueRoutes = require('./routes/queue.routes');

module.exports = (io) => {
  const app = express();
  
  app.use(cors());
  app.use(express.json());

  app.use('/api/spotify', spotifyRoutes);
  app.use('/api/search', searchRoutes);
  app.use('/api/queue', queueRoutes(io));

  return app;
};
