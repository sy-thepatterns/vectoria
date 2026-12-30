FROM node:20-bookworm-slim
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY . .
ENV PORT=8787
ENV VECTORIA_HOST=0.0.0.0
EXPOSE 8787
CMD ["npm", "run", "server"]
