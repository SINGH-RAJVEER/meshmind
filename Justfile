set shell := ["bash", "-lc"]
set dotenv-load
set export

alias i := install
alias tc := type-check

@default:
    just --list

install:
    bun install

dev:
    devenv up

build:
    bun run build

lint:
    bun run lint

format:
    bun run format

test:
    bun run test

type-check:
    bun run type-check

clean:
    bun run clean

api-dev:
    cd apps/api && bun run dev

api-build:
    cd apps/api && bun run build

api-build-jit:
    cd apps/api && bun run build:jit

api-start:
    cd apps/api && bun run start

web-dev:
    cd apps/web && bun run dev

web-build:
    cd apps/web && bun run build

web-preview:
    cd apps/web && bun run preview

db-generate:
    bun run --filter=@meshmind/database db:generate

db-migrate:
    bun run --filter=@meshmind/database db:migrate

db-push:
    bun run --filter=@meshmind/database db:push

db-studio:
    bun run --filter=@meshmind/database db:studio
