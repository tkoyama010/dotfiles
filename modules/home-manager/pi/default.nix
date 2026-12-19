{ pkgs, lib, ... }: {
  home.file = {
    ".pi/agent/themes/default.json".source = ./theme.json;
    ".pi/agent/advisor.json" = {
      source = ./advisor.json;
      force = true;
    };
    ".pi/agent/settings.json" = {
      source = ./settings.json;
      force = true;
    };
    ".pi/agent/extensions/caveman-auto.ts".source = ./caveman-auto.ts;
    ".pi/agent/extensions/vision-handoff-aware.ts".source = ./vision-handoff-aware.ts;
    ".pi/agent/extensions/pi-vision-handoff.json".source = ./pi-vision-handoff.json;
    ".pi/agent/extensions/rtk.ts".source = ./rtk.ts;
    ".pi/agent/extensions/transifex.ts".source = ./transifex.ts;
    ".pi/agent/extensions/tryhackme.ts".source = ./tryhackme.ts;
    ".pi/agent/extensions/slack.ts".source = ./extensions/slack.ts;
    ".pi/agent/extensions/discord.ts".source = ./extensions/discord.ts;
    ".pi/agent/extensions/gmail.ts".source = ./extensions/gmail.ts;
    ".pi/agent/extensions/no-slack-send.ts".source = ./extensions/no-slack-send.ts;
    ".pi/agent/models.json".source = ./models.json;
    ".pi/agent/prompts/commit.md".source = ./prompts/commit.md;
    ".pi/agent/prompts/pr.md".source = ./prompts/pr.md;
    ".pi/agent/prompts/review.md".source = ./prompts/review.md;
    ".pi/agent/skills/structurizr-dsl".source = ./skills/structurizr-dsl;
  };

  # zentui writes to its own config file, so it must stay mutable.
  home.activation.seedZentui = lib.hm.dag.entryAfter [ "writeBoundary" ] ''
    if [ ! -f "$HOME/.pi/agent/zentui.json" ]; then
      ${pkgs.coreutils}/bin/install -Dm644 ${./zentui.json} "$HOME/.pi/agent/zentui.json"
    fi
  '';
}
