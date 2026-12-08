FROM node:20-slim AS build
WORKDIR /app/web
COPY web/package*.json ./
RUN npm install
COPY web ./
RUN npm run build

FROM node:20-slim
WORKDIR /app/web
ENV NODE_ENV=production
COPY --from=build /app/web/package*.json ./
RUN npm install --omit=dev
COPY --from=build /app/web/.next ./.next
COPY --from=build /app/web/public ./public
COPY --from=build /app/web/next.config.js ./
EXPOSE 3000
CMD ["npm", "run", "start"]
