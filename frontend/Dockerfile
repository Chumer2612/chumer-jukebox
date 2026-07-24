# Estágio 1: Build
FROM node:18-alpine AS builder

WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .
RUN npm run build

# Estágio 2: Nginx (Servindo o App)
FROM nginx:alpine
COPY --from=builder /app/dist /usr/share/nginx/html
# Remove o conf padrão e coloca o nosso
RUN rm /etc/nginx/conf.d/default.conf
COPY nginx.conf /etc/nginx/conf.d/

EXPOSE 4001
CMD ["nginx", "-g", "daemon off;"]
