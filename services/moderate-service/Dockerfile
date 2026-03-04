FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY . .
RUN mkdir -p /app/cache
ENV NODE_ENV=production
EXPOSE 3100
CMD ["node", "moderate_service.js"]