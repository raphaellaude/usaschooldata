ARG NODE_VERSION=22
FROM node:${NODE_VERSION}-slim as base

WORKDIR /app

RUN npm install -g pnpm@12.26.0

ENV NODE_ENV="production"

FROM base as build
ARG VITE_DATA_DIRECTORY

RUN apt-get update -qq && \
    apt-get install --no-install-recommends -y build-essential node-gyp pkg-config python-is-python3 ca-certificates

COPY --link package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile --prod=false

RUN echo "VITE_DATA_DIRECTORY=$VITE_DATA_DIRECTORY" > .env.production

COPY --link . .

RUN pnpm run build

RUN pnpm prune --prod

FROM base

COPY --from=build /app /app

EXPOSE 5173
CMD [ "pnpm", "run", "start" ]
