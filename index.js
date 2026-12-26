const path = require('path');
const dotenv = require('dotenv');

// Carrega .env da raiz (padrão do painel Pterodactyl/Pelican) e fallback para backend/.env
dotenv.config({ path: path.join(__dirname, '.env') });
dotenv.config({ path: path.join(__dirname, 'backend', '.env') });

require('./backend/src/server');
