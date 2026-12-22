FROM node:22-alpine AS construction
WORKDIR /appli
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build && npm prune --omit=dev

FROM node:22-alpine
WORKDIR /appli
ENV NODE_ENV=production PORT=8080
COPY --from=construction /appli/node_modules ./node_modules
COPY --from=construction /appli/package.json ./
COPY --from=construction /appli/dist ./dist
COPY --from=construction /appli/dist-serveur ./dist-serveur
COPY migrations ./migrations
USER node
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s CMD ["node", "-e", "fetch('http://127.0.0.1:'+process.env.PORT+'/sante').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
CMD ["node", "dist-serveur/main.js"]
