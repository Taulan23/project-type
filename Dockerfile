FROM node:18-alpine AS builder

# Install build deps
RUN apk add --no-cache python3 make g++

WORKDIR /app

# Copy package files and install deps
COPY package.json package-lock.json ./
RUN npm ci --production=false

# Copy source
COPY . .

# Build step could go here if needed

# Final image
FROM node:18-alpine

# Use a non-root user
RUN addgroup -g 1001 -S appgroup && adduser -u 1001 -S appuser -G appgroup
RUN apk add --no-cache dumb-init

WORKDIR /app

# Copy only production node_modules from builder
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app .

# Ensure logs dir exists
RUN mkdir -p /app/logs && chown -R appuser:appgroup /app/logs /app

USER appuser

EXPOSE 3000

ENTRYPOINT ["dumb-init", "--"]
CMD ["node", "server-production.js"]
