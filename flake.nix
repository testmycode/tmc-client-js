{
  description = "Development shell for tmc-client-js";

  inputs = {
    nixpkgs.url = "github:NixOS/nixpkgs/nixpkgs-unstable";
    flake-utils.url = "github:numtide/flake-utils";
  };

  outputs =
    {
      nixpkgs,
      flake-utils,
      ...
    }:
    flake-utils.lib.eachDefaultSystem (
      system:
      let
        # The nixpkgs Node crashes under pnpm on macOS; use the official upstream binaries there.
        # Bump version+hashes together:
        # nix-prefetch-url https://nodejs.org/dist/v<VER>/node-v<VER>-darwin-<ARCH>.tar.xz
        nodeVersion = "26.13.0";
        officialNodeSrcs = {
          aarch64-darwin = {
            url = "https://nodejs.org/dist/v${nodeVersion}/node-v${nodeVersion}-darwin-arm64.tar.xz";
            sha256 = "0vjv96i5ccnnhdy3gp0d8lkassbxph2pj5l1x03w17yzv63k2nvg";
          };
          x86_64-darwin = {
            url = "https://nodejs.org/dist/v${nodeVersion}/node-v${nodeVersion}-darwin-x64.tar.xz";
            sha256 = "1612570xvvnd47j18kgrmaqnw1z2xh7380hcjfmy34hsk2y3dmlb";
          };
        };
        officialNodeOverlay = final: prev:
          prev.lib.optionalAttrs (prev.stdenv.hostPlatform.isDarwin && officialNodeSrcs ? ${system}) {
            nodejs_26 = prev.stdenvNoCC.mkDerivation {
              pname = "nodejs-official";
              version = nodeVersion;
              src = prev.fetchurl officialNodeSrcs.${system};
              dontStrip = true;
              dontFixup = true;
              installPhase = ''
                mkdir -p "$out"
                cp -R ./* "$out/"
              '';
              meta.mainProgram = "node";
            };
          };

        pkgs = import nixpkgs {
          inherit system;
          overlays = [ officialNodeOverlay ];
        };
        lib = pkgs.lib;

        # Must match packageManager in package.json: older pnpm can't parse
        # lockfile.includeResolutionSettings in pnpm-workspace.yaml, and nixpkgs lags behind.
        # Bump version+hashes together:
        # nix-prefetch-url https://registry.npmjs.org/@pnpm/exe.<PLATFORM>/-/exe.<PLATFORM>-<VER>.tgz
        pnpmVersion = "12.17.0";
        pnpmPlatforms = {
          x86_64-linux = { name = "linux-x64"; sha256 = "1m69jc8dmc8i2aj6vj27bnnx2gskjhd6vpw8fj7msxl21z87273c"; };
          aarch64-linux = { name = "linux-arm64"; sha256 = "0l2x24j4163s3c8pyf6xq28sf105216dkxc29pimbaf3m9j04zh1"; };
          x86_64-darwin = { name = "darwin-x64"; sha256 = "00gzhlh62ik76cs7pzlq58vf3iwk3snw7s5ln18synxcjbkil7d5"; };
          aarch64-darwin = { name = "darwin-arm64"; sha256 = "0wm5n2pfqwlw5l6czm58j5y210bjfszdcy5ckzyajjgrjxvir4kz"; };
        };
        pnpm = pkgs.stdenv.mkDerivation {
          pname = "pnpm";
          version = pnpmVersion;
          src = pkgs.fetchurl (
            let platform = pnpmPlatforms.${system}; in
            {
              url = "https://registry.npmjs.org/@pnpm/exe.${platform.name}/-/exe.${platform.name}-${pnpmVersion}.tgz";
              inherit (platform) sha256;
            }
          );
          nativeBuildInputs = [ pkgs.makeWrapper ] ++ lib.optional pkgs.stdenv.hostPlatform.isLinux pkgs.autoPatchelfHook;
          buildInputs = lib.optional pkgs.stdenv.hostPlatform.isLinux pkgs.stdenv.cc.cc.lib;
          installPhase = ''
            runHook preInstall
            install -Dm755 pnpm "$out/bin/pnpm"
            ln -s "$out/bin/pnpm" "$out/bin/pn"
            makeWrapper "$out/bin/pnpm" "$out/bin/pnpx" --add-flag dlx
            runHook postInstall
          '';
          meta.mainProgram = "pnpm";
        };

        mkPackageManagerStub =
          name: hint:
          pkgs.writeShellScriptBin name ''
            echo "error: ${name} is not used in this project." >&2
            echo "Use pnpm instead. ${hint}" >&2
            exit 1
          '';

        packageManagerStubs = [
          (mkPackageManagerStub "npm" "Example: pnpm install, pnpm run <script>.")
          (mkPackageManagerStub "npx" "Example: pnpm exec <pkg>, or pnpm dlx <pkg>.")
          (mkPackageManagerStub "yarn" "Example: pnpm install, pnpm run <script>.")
        ];

        # Ahead of the user's PATH so a host node (nvm) can't shadow the pinned one.
        pathPriorityPackages = packageManagerStubs ++ [ pkgs.nodejs_26 ];
      in
      {
        devShells.default = pkgs.mkShell {
          packages = pathPriorityPackages ++ [
            pnpm
            pkgs.actionlint
            pkgs.git
            pkgs.zizmor
          ];
          shellHook = ''
            export PATH="${lib.makeBinPath pathPriorityPackages}:$PATH"
          '';
        };
      }
    );
}
