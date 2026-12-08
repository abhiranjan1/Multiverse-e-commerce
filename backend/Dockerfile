FROM node:20-slim AS build
WORKDIR /app
COPY backend/package*.json ./backend/
COPY shared ./shared
WORKDIR /app/backend
RUN npm install
COPY backend ./
RUN npm run build

FROM node:20-slim
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/backend/package*.json ./
RUN npm install --omit=dev
COPY --from=build /app/backend/dist ./dist
COPY --from=build /app/shared ../shared
EXPOSE 4000
CMD ["node", "dist/index.js"]
