# Bun Toolchain

MeshMind uses the tools built into Bun 1.5 instead of separate packages for type checking, linting, and formatting.

## Checks

```bash
bun run type-check
bun run lint
bun run lint:fix
bun run format
bun run format:check
bun test
```

Lint and format options live in `bunfig.toml`. The `typescript` package is installed only for editor support.

## Compiled API

`bun run build` compiles the API ahead of time into `apps/api/dist/meshmind-api`. The executable includes the Bun runtime and needs neither Bun nor `node_modules` on the target machine.

```bash
just api-build
just api-start
```

- Type errors fail the build.
- The executable only runs on the platform it was built on.
- Build inside the devenv shell or with an official Bun release. Bun from nixpkgs is patched, so executables built with it alone only run where the same Nix store paths exist. The shell sets `BUN_COMPILE_RUNTIME` to an unpatched copy to avoid this.
- It reads `.env` from its working directory. `just api-start` runs it from the repository root.
- Database migrations are not included. Run `just db-migrate` first.

Bun marks ahead-of-time compilation as experimental. Run the test suite as compiled code before deploying:

```bash
bun run test:aot
```

`just api-build-jit` is the fallback. It writes `apps/api/dist/meshmind-api-jit`, a stable executable that uses the JIT.

Development uses `bun --watch` with the JIT. The web app still builds with Vite, because Solid needs its own JSX compiler.
