FROM node:24-alpine
RUN apk add --no-cache su-exec
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3210 DATA_DIR=/app/data
WORKDIR /app
COPY --chown=node:node package.json server.mjs ./
COPY --chown=node:node lib ./lib
COPY --chown=node:node public ./public
COPY docker-entrypoint.sh /usr/local/bin/form-entrypoint
RUN mkdir -p /app/data && chown node:node /app/data
RUN chmod 755 /usr/local/bin/form-entrypoint
ENTRYPOINT ["/usr/local/bin/form-entrypoint"]
EXPOSE 3210
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server.mjs"]
