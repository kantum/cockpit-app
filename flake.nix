{
  description = "Cockpit durot : app NSH Android et Mac";

  inputs = {
    nixpkgs.url = "github:nixos/nixpkgs?ref=nixos-unstable";
  };

  outputs = {
    self,
    nixpkgs,
  }: let
    # nixpkgs a retiré x86_64-darwin ; la CI et les Mac visés sont arm64.
    allSystems = [
      "x86_64-linux"
      "aarch64-linux"
      "aarch64-darwin"
    ];
    # NSH est distribué en archives précompilées sur GitHub : seule source de
    # version (devShell et CI).
    nshVersion = "0.9.0";
    sources = {
      x86_64-linux = {
        url = "https://github.com/longbridge/nsh/releases/download/v${nshVersion}/nsh-linux-x86_64.tar.gz";
        hash = "sha256-1v2HvtZHKZuvvoHamx9dZaA15MivQgojfChcvWMs0gA=";
      };
      aarch64-linux = {
        url = "https://github.com/longbridge/nsh/releases/download/v${nshVersion}/nsh-linux-arm64.tar.gz";
        hash = "sha256-W5s9h+fXEEE76mOzpQ8WkG2jedL1GAqQMankIq5URaA=";
      };
      aarch64-darwin = {
        url = "https://github.com/longbridge/nsh/releases/download/v${nshVersion}/nsh-macos-arm64.tar.gz";
        hash = "sha256-7tVM5b3K/uM/zJnWMgO1v8rkeMuAXHLfNci2WqJ6mRM=";
      };
    };
    # `nsh component add` déplie un runtime à côté du binaire nsh : le store
    # Nix étant en lecture seule, les composants sont dépliés à la construction
    # dans la distribution, depuis les mêmes archives (assets de la release
    # v${nshVersion}). Pour en ajouter un : `nix hash file --sri
    # nsh-<nom>.tar.gz` puis son nom dans nshComponentsFor.
    componentSources = {
      web = {
        url = "https://github.com/longbridge/nsh/releases/download/v${nshVersion}/nsh-web.tar.gz";
        hash = "sha256-JbC5QHmcIhxwtUoeRxaAj84tHIRPhCFtRvO92o7Psy8=";
      };
      android = {
        url = "https://github.com/longbridge/nsh/releases/download/v${nshVersion}/nsh-android.tar.gz";
        hash = "sha256-fr6aToTKMPGpzS6Smxi4DVA3yqtaPOqwMULFI/pJK1Y=";
      };
      macos-linker = {
        url = "https://github.com/longbridge/nsh/releases/download/v${nshVersion}/nsh-macos-linker.tar.gz";
        hash = "sha256-aQC3/pQi7EMgfh5PLu/yyYIUbp/TbAk5v61cB3+ORyw=";
      };
    };
    # Composants dépliés dans la distribution nsh (devShell et CI). Le linker
    # macOS ne sert qu'à `nsh package --target macos`.
    nshComponentsFor = system:
      ["web" "android"]
      ++ nixpkgs.lib.optional (nixpkgs.lib.hasSuffix "darwin" system) "macos-linker";
    forAllSystems = f:
      nixpkgs.lib.genAttrs allSystems (system:
        f {
          inherit system;
          pkgs = import nixpkgs {inherit system;};
        });
  in {
    packages = forAllSystems ({system, pkgs, ...}: let
      nsh = pkgs.stdenvNoCC.mkDerivation {
        pname = "nsh";
        version = nshVersion;
        src = pkgs.fetchurl {inherit (sources.${system}) url hash;};
        componentArchives =
          map (name: pkgs.fetchurl {inherit (componentSources.${name}) url hash;}) (nshComponentsFor system);
        sourceRoot = "nsh";
        dontStrip = true;
        dontFixup = true;
        installPhase = ''
          runHook preInstall
          mkdir -p "$out"
          cp -R . "$out/"
          for archive in $componentArchives; do
            tar xzf "$archive" -C "$out" --strip-components=1
          done
          runHook postInstall
        '';
      };
    in {
      inherit nsh;
      default = nsh;
    });
    devShells = forAllSystems ({system, pkgs, ...}: {
      default = pkgs.mkShell {
        packages = [
          self.packages.${system}.nsh
          pkgs.jq
          pkgs.biome
          # Déploiement du Worker web (site statique) depuis le poste et la CI.
          pkgs.wrangler
        ];
      };
    });
  };
}
