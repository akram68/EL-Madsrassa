# À construire depuis la racine du projet, pour inclure database/migrations :
# docker build -f server/Dockerfile .
FROM node:22-alpine

WORKDIR /app/server

COPY server/package*.json ./
RUN npm ci --omit=dev

COPY server/src ./src
COPY server/scripts ./scripts
COPY database/migrations /app/database/migrations

USER node

EXPOSE 3000

# Met la base à jour avant de démarrer l'API
CMD ["sh", "-c", "node scripts/init-db.js && exec node src/index.js"]
