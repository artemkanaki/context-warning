# context-warning

A Claude Code mod that warns you when your context gets large, before answer quality drops.

- **Line above the prompt:** yellow from 150k tokens, red from 250k. It can't be dismissed and goes away once context shrinks (after `/compact` or `/clear`).
- **One-time notification** each time context crosses a threshold. It fires again only after context drops back below that threshold.
- Never blocks anything.

![](./docs/screenshots/demo.png)

## Install

```sh
git clone https://github.com/artemkanaki/context-warning
cd context-warning
./install.sh
```

This copies only the files the mod needs into `~/.claude/skills/context-warning`. Restart Claude Code.

To try it for a single session instead:

```sh
claude --plugin-dir ./context-warning
```

## Configure

Pass your own thresholds to the installer, then restart Claude Code:

```sh
./install.sh --warning 100000 --error 200000
```

## Develop

```sh
claude plugin validate .
claude plugin test .
```

## License

MIT
