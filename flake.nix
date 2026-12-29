{
  description = "tetsuo-koyama's dotfiles";

  inputs = {
    nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";
    home-manager = {
      url = "github:nix-community/home-manager";
      inputs.nixpkgs.follows = "nixpkgs";
    };
    flake-utils.url = "github:numtide/flake-utils";
  };

  outputs = inputs @ {
    self,
    nixpkgs,
    home-manager,
    flake-utils,
    ...
  }: let
    # Fallback host when the machine's hostname has no directory under ./hosts.
    host = "TetsuonoMacBook-Pro";
    hosts = builtins.filter (h: h != "devcontainer") (builtins.attrNames (builtins.readDir ./hosts));
    # Nixpkgs 26.11 dropped x86_64-darwin, so it is excluded here.
    systems = [
      "aarch64-darwin"
      "aarch64-linux"
      "x86_64-linux"
    ];
    mkHomeConfig = system: profile:
      home-manager.lib.homeManagerConfiguration {
        pkgs = nixpkgs.legacyPackages.${system}.appendOverlays [
          (self: super: {
            istats = super.callPackage ./pkgs/istats {};
            sbx = super.callPackage ./pkgs/sbx {};
          })
        ];
        extraSpecialArgs = {
          inherit system;
          profile = profile;
        };
        modules = [
          {
            nixpkgs.config.allowUnfree = true;
          }
          ./modules/home-manager
        ];
      };
  in
    (flake-utils.lib.eachSystem systems (
      system: let
        pkgs = nixpkgs.legacyPackages.${system};

        # Host-specific profile
        hostProfile = import ./hosts/${host}/profile.nix {inherit system;};

        setupScript = pkgs.writeShellApplication {
          name = "dotfiles-setup";
          runtimeInputs = [pkgs.coreutils];
          text = ''
            echo "Setting up dotfiles..."

            # Clean up conflicting backup files from previous attempts
            rm -f "$HOME/.pi/agent/models.json.backup"

            # Remove nix profile packages that home-manager will manage
            nix profile remove gh 2>/dev/null || true

            export NIX_CONFIG="extra-experimental-features = nix-command flakes"
            host="$(hostname -s 2>/dev/null || true)"
            configs="${toString (builtins.attrNames self.homeConfigurations)}"
            case " $configs " in
              *" $host-${system} "*) ;;
              *) host="${host}" ;;
            esac
            nix run --refresh nixpkgs#home-manager -- switch -b .pre-hm-backup --flake "${self}#$host-${system}"

            nix run ".#install-agent-skills"
            nix run ".#install-repo-skills"

            echo "Dotfiles setup complete!"
          '';
        };
      in {
        devShells.default = pkgs.mkShell {
          buildInputs = with pkgs; [
            git
            gh
            direnv
            uv
            nodejs_22
            curl
            alejandra
            opencode
            pre-commit
          ];

          shellHook = ''
            echo "Development environment loaded"
            echo "Run 'nix flake show' to see available apps"
          '';
        };

        devShells.bitcoin = pkgs.mkShell {
          buildInputs = with pkgs; [
            bitcoind
            lnd
            jq
            curl
            openssl
          ];

          shellHook = ''
            echo "Bitcoin/Lightning regtest shell"
            echo "Run './scripts/regtest.sh up' to start bitcoind + alice + bob"
          '';
        };

        packages.setup = setupScript;
        packages.default = setupScript;
        packages.istats = pkgs.callPackage ./pkgs/istats {};
        packages.sbx = pkgs.callPackage ./pkgs/sbx {};

        apps =
          (import ./apps {inherit pkgs self;})
          // {
            setup = {
              type = "app";
              program = "${setupScript}/bin/dotfiles-setup";
            };
            default = self.outputs.apps.${system}.setup;
          };

        formatter = pkgs.alejandra;
      }
    ))
    // {
      homeConfigurations =
        builtins.listToAttrs
        (nixpkgs.lib.concatMap (host:
            nixpkgs.lib.concatMap (system: let
              profile = import ./hosts/${host}/profile.nix {inherit system;};
            in
              # A profile returns null for systems it does not support.
              nixpkgs.lib.optional (profile != null) {
                name = "${host}-${system}";
                value = mkHomeConfig system profile;
              })
            systems)
          hosts)
        // builtins.listToAttrs
        (map (system: {
            name = "default-${system}";
            value = mkHomeConfig system (import
              # default-* targets the generic devcontainer (Linux, user "vscode");
              # the darwin default keeps the host profile.
              (
                if builtins.match ".*-linux" system != null
                then ./hosts/devcontainer/profile.nix
                else ./hosts/${host}/profile.nix
              )
              {inherit system;});
          })
          systems);
    };
}
