# Builds the React client and the TypeScript API, then runs the API, which also serves the client.
FROM node:22-alpine AS build
WORKDIR /app
COPY backend/package*.json backend/
COPY frontend/package*.json frontend/
RUN npm --prefix backend ci && npm --prefix frontend ci
COPY backend backend
COPY frontend frontend
RUN npm --prefix backend run build && npm --prefix frontend run build

FROM node:22-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY backend/package*.json backend/
RUN npm --prefix backend ci --omit=dev && npm cache clean --force
COPY --from=build /app/backend/dist backend/dist
COPY --from=build /app/frontend/dist frontend/dist
RUN mkdir -p backend/uploads && chown -R node:node backend/uploads
USER node
EXPOSE 5000
HEALTHCHECK --interval=30s --timeout=5s CMD wget -qO- http://localhost:5000/api/health || exit 1
CMD ["node", "backend/dist/server.js"]
