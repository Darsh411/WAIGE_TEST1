# ---- Build stage ----
FROM node:22-alpine AS build
WORKDIR /app

# Install deps first (better layer caching)
COPY package*.json ./
RUN npm ci

# Build-time API URL. Vite inlines VITE_* vars into the bundle at build time,
# so this MUST be provided here, not at container runtime.
#   docker build --build-arg VITE_API_BASE_URL=https://api.example.com/api .
ARG VITE_API_BASE_URL
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL

# AI assistant backend URL (also Vite-inlined at build time). The browser reaches
# it directly, so this must be a host-reachable URL, not a compose service name.
ARG VITE_ASSISTANT_API_URL
ENV VITE_ASSISTANT_API_URL=$VITE_ASSISTANT_API_URL

COPY . .
RUN npm run build

# ---- Serve stage ----
FROM nginx:1.27-alpine AS serve

# SPA-aware nginx config (handles React Router deep links)
COPY nginx.conf /etc/nginx/conf.d/default.conf

# Copy the built static assets
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://localhost/ >/dev/null || exit 1
CMD ["nginx", "-g", "daemon off;"]
