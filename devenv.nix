{ pkgs, lib, config, ... }:

let
  # nixpkgs does not package Bun 1.5 yet. Remove this override once it does.
  bunVersion = "1.5.0";
  bunRelease =
    asset: hash:
    pkgs.fetchurl {
      url = "https://github.com/oven-sh/bun/releases/download/bun-v${bunVersion}/${asset}.zip";
      inherit hash;
    };
  bunSources = {
    "x86_64-linux" = bunRelease "bun-linux-x64-baseline" "sha256-leV+7L4V1FcLA1O60Onu4zZWyKTlM67oZ3ga2+LacB0=";
    "aarch64-linux" = bunRelease "bun-linux-aarch64" "sha256-JPAjC8twdHz0iSAZeiK6TgV9Z2NjgaOnZLanf3Bi8Vk=";
    "aarch64-darwin" = bunRelease "bun-darwin-aarch64" "sha256-8ZTCyXwYzzseVbW+hrzG8x2PthThltomaYbfRAJ+bmc=";
  };
  bunSource =
    bunSources.${pkgs.stdenv.hostPlatform.system}
      or (throw "Unsupported system: ${pkgs.stdenv.hostPlatform.system}");
  bunPackage = pkgs.bun.overrideAttrs (_: {
    version = bunVersion;
    src = bunSource;
  });
  # Nix patches Bun to load glibc from /nix/store. Compiled executables embed this
  # unpatched copy instead, so that they also run on machines without Nix.
  bunCompileRuntime = pkgs.runCommand "bun-compile-runtime-${bunVersion}" { } ''
    ${pkgs.unzip}/bin/unzip -j ${bunSource} '*/bun' -d .
    install -Dm 755 bun $out/bun
  '';

  postgresPackage = pkgs.postgresql_18.withPackages (extensions: [
    extensions.pgvector
  ]);

  localDatabaseEnv =
    "POSTGRES_HOST=localhost POSTGRES_PORT=5432 POSTGRES_DB=meshmind POSTGRES_USER=postgres POSTGRES_PASSWORD=postgres";
in
{
  dotenv.enable = true;

  packages = with pkgs; [
    bunPackage
    nodejs_24 # Runtime for Wrangler
    just
    git
    curl
    postgresPackage
    nixd
    nil
  ];

  env = {
    BUN_COMPILE_RUNTIME = "${bunCompileRuntime}/bun";

    PGDATA = lib.mkForce (config.env.DEVENV_STATE + "/postgres-18");
    POSTGRES_HOST = lib.mkDefault "localhost";
    POSTGRES_PORT = lib.mkDefault "5432";
    POSTGRES_DB = lib.mkDefault "meshmind";
    POSTGRES_USER = lib.mkDefault "postgres";
    POSTGRES_PASSWORD = lib.mkDefault "postgres";

    PORT = lib.mkDefault "8000";
    BACKEND_URL = lib.mkDefault "http://localhost:8000";
    FRONTEND_URL = lib.mkDefault "http://localhost:5173";
    VITE_API_URL = lib.mkDefault "http://localhost:8000";
  };

  services.postgres = {
    enable = true;
    package = postgresPackage;
    port = 5432;
    listen_addresses = "127.0.0.1";

    hbaConf = ''
      local all all trust
      host all all 127.0.0.1/32 trust
      host all all ::1/128 trust
    '';

    initialDatabases = [
      {
        name = "meshmind";
        user = "postgres";
        initialSQL = ''
          CREATE EXTENSION IF NOT EXISTS vector;
        '';
      }
    ];
  };

  processes = {
    db-migrate = {
      exec = "${localDatabaseEnv} bun run --filter=@meshmind/database db:migrate";

      process-compose = {
        depends_on.postgres.condition = "process_healthy";
      };
    };

    api = {
      exec = "${localDatabaseEnv} PORT=8000 BACKEND_URL=http://localhost:8000 FRONTEND_URL=http://localhost:5173 bun run --filter=@meshmind/api dev";

      process-compose = {
        depends_on."db-migrate".condition = "process_completed_successfully";

        readiness_probe = {
          http_get = {
            host = "127.0.0.1";
            port = 8000;
            path = "/health";
          };

          initial_delay_seconds = 2;
          period_seconds = 5;
          timeout_seconds = 2;
          success_threshold = 1;
          failure_threshold = 12;
        };
      };
    };

    web = {
      exec = "cd apps/web && VITE_API_URL=http://localhost:8000 bun run dev -- --host 127.0.0.1 --port 5173";

      process-compose = {
        depends_on.api.condition = "process_healthy";

        readiness_probe = {
          http_get = {
            host = "127.0.0.1";
            port = 5173;
            path = "/";
          };

          initial_delay_seconds = 2;
          period_seconds = 5;
          timeout_seconds = 2;
          success_threshold = 1;
          failure_threshold = 12;
        };
      };
    };
  };
}
