FROM node:18-alpine AS build
WORKDIR /app

# Copy root package.json and install dependencies (for frontend build)
COPY package.json package-lock.json* ./
RUN npm install --legacy-peer-deps

# Copy rest of the files and build frontend
COPY . .
RUN npm run build

FROM node:18-alpine
WORKDIR /app

# Copy server code and built frontend
COPY server/package.json ./server/
RUN cd server && npm install --production --legacy-peer-deps
COPY --from=build /app/server ./server
COPY --from=build /app/dist ./dist

ENV NODE_ENV=production
EXPOSE 4000
CMD ["node", "server/index.js"]
