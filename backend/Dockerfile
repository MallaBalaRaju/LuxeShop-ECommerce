FROM node:20-alpine

# Create app directory with non-root ownership
WORKDIR /usr/src/app

# Install production dependencies
COPY --chown=node:node package*.json ./
RUN npm ci --omit=dev

# Bundle app source
COPY --chown=node:node . .

# Run as non-root user (matches k8s runAsUser: 1000)
USER node

# Expose backend port
EXPOSE 5000

# Start script
CMD ["node", "server.js"]
