FROM node:20-slim AS build
WORKDIR /app/backend
COPY backend/package*.json ./
COPY backend/prisma ./prisma
RUN npm install
COPY backend ./
RUN npm run build

FROM node:20-slim
WORKDIR /app/backend
ENV NODE_ENV=production
COPY --from=build /app/backend/package*.json ./
COPY --from=build /app/backend/prisma ./prisma
RUN npm install --omit=dev
COPY --from=build /app/backend/dist ./dist
EXPOSE 8080
CMD ["node", "dist/index.js"]
