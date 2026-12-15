# --- Etape 1 : compilation Angular ---
FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
# npm install plutot que npm ci : le lockfile actuel ne liste pas @emnapi/* (deps optionnelles)
RUN npm install --no-audit --no-fund
COPY . .
RUN npx ng build --configuration production

# --- Etape 2 : service des fichiers statiques ---
FROM nginx:1.27-alpine
# Gabarit : ${MMT_API} et ${MMT_API_HOTE} sont remplacés au démarrage du conteneur.
COPY nginx/default.conf.template /etc/nginx/templates/default.conf.template
ENV MMT_API=https://host.docker.internal MMT_API_HOTE=localhost NGINX_ENVSUBST_FILTER=^MMT_
COPY --from=build /app/dist/mymarketerteam/browser /usr/share/nginx/html
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=5s --retries=3 CMD wget -qO- http://127.0.0.1/sante >/dev/null || exit 1
