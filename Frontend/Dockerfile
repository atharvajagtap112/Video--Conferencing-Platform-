FROM node:20-alpine AS build
WORKDIR /src
COPY package.json package-lock.json ./
# The lockfile was made on Windows, so npm skips rollup's Linux binary (npm bug #4828): add the matching one.
RUN npm ci && npm install --no-save "@rollup/rollup-linux-x64-musl@$(node -p "require('rollup/package.json').version")"
COPY . .
# Vite bakes these into the bundle; the browser calls the backend directly
ARG VITE_API_BASE_URL=http://localhost:8080
ARG VITE_WS_URL=http://localhost:8080/ws
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL VITE_WS_URL=$VITE_WS_URL
RUN npm run build

FROM nginx:alpine
COPY --from=build /src/dist /usr/share/nginx/html
# Single-page app: unknown paths (e.g. /room/abc) serve index.html
RUN printf 'server {\n  listen 80;\n  root /usr/share/nginx/html;\n  location / { try_files $uri /index.html; }\n}\n' > /etc/nginx/conf.d/default.conf
EXPOSE 80
