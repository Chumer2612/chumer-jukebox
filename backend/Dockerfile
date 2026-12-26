FROM node:22-alpine

WORKDIR /app

COPY package*.json ./
RUN npm install --omit=dev

COPY index.js ./
COPY backend/src ./backend/src
COPY frontend/dist ./frontend/dist

EXPOSE 4000

CMD ["npm", "start"]
