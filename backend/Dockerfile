FROM node:18-alpine

WORKDIR /app

COPY package*.json ./
RUN npm install

COPY . .

# Expõe a porta 4000 (Regra Global)
EXPOSE 4000

CMD ["node", "index.js"]
