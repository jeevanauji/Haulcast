FROM node:22-alpine AS ui
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY build.mjs ./
COPY public public
COPY src src
RUN npm run build
FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt server.py ./
RUN pip install --no-cache-dir -r requirements.txt
COPY --from=ui /app/dist dist
USER 65534
CMD ["sh","-c","gunicorn -w 2 --threads 4 --timeout 60 -b 0.0.0.0:${PORT:-8000} server:application"]
