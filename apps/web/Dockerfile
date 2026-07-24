FROM node:20-alpine

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .

# We'll use dev mode for simplicity right now as per the requirements or we can build it.
# Usually, we'd run npm run build, then npm start. For MVP, this structure allows flexibility.
RUN npm run build

EXPOSE 3000

CMD ["npm", "start"]
