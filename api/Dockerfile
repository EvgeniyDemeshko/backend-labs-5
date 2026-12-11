FROM node:24-alpine
WORKDIR /home/app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build
EXPOSE 3000
CMD ["sh", "-c", "node dist/seed.js && node dist/main.js"]
