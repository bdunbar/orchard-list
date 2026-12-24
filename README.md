# Orchard List

Keep a shared shopping checklist in Apple Notes and manage it from a Linux terminal, a private mobile page or a Siri Shortcut. Everyone else can keep using the same note on their phones.

```sh
./orchard add coffee 'oat milk'
./orchard check coffee
./orchard add coffee       # reopens the checked item
./orchard list             # outstanding items as JSON
```

**Experimental.** This project uses Apple's undocumented iCloud web interface via [icloud-md](https://github.com/coddingtonbear/icloud-md). Start with a disposable note. Apple can change the interface or expire the session. The Linux host must be online for remote commands.

## First run

Use Linux with a graphical desktop for sign-in, Node.js 24, npm, Git, Bash, tar and patch. Clone the repository with Git. A source ZIP lacks the pinned submodule metadata.

1. Run `./scripts/build`. It checks out the pinned upstream revision, builds a patched copy in `.engine/` and uses the upstream lockfile. Run `./scripts/test` for the offline tests.
2. In Apple Notes, create a note you own. Give it a title and at least one native checklist item. Open that note on www.icloud.com and copy the address from your browser.
3. Run `./scripts/configure` and supply the address and exact first line. It reads the owner record ID locally. Invitation links and individually received notes are unsupported. See [example configuration](connector/config.example.json).
4. Run `./orchard login` and sign in to Apple in the separate window. The first sign-in may download Chromium. Use one Apple account per Linux user. Verify with `./orchard all` before editing.
5. Try `./orchard add oranges`, `./orchard check oranges` and `./orchard uncheck oranges`. Check the result on your phone. To switch notes, edit ~/.config/orchard-list/config.json and verify the selection again.

## Boundaries

The command checks the record ID and title and requests one note. Apple's saved web session has broader access. Review [security and recovery](SECURITY.md) before using real data.

- Match whole item names ignoring case and surrounding whitespace. Duplicate matches stop an edit. Each argument names one item.
- Changes use version checks and readback. Confirmed conflicts can retry twice if the requested items are unchanged. Check Apple Notes after any uncertain result.
- Complex embeds, deletion, bulk clearing and reordering are outside the public CLI. Some iPhones have shown empty checklist rows after sync. The native paragraph ID change has limited device testing. The experimental local command `./orchard repair-spacing` updates paragraph IDs and cannot remove actual empty items.
- For voice access, follow the [phone setup](mobile/README.md). The optional [Codex skill](skills/shopping-list/SKILL.md) expects the checkout directory on PATH, for example `export PATH="$PWD:$PATH"` from this directory. Copy the skill folder into your personal skills directory if desired.

## Development

The [connector](connector/) contains our TypeScript sources and a small patch. [upstream](upstream) is a pinned Git submodule. Edit connector sources, then rebuild and test. The build replaces generated copies. Never develop in .engine. See [contribution notes](CONTRIBUTING.md) and [changes](CHANGELOG.md).

## License and credits

Orchard List is released under the [MIT License](LICENSE).

Our connector builds on [icloud-md](https://github.com/coddingtonbear/icloud-md) by Adam Coddington. Its code handles iCloud sign-in, note decoding and synchronization. We preserve [the original MIT notice](connector/LICENSE.icloud-md) and pin [the exact upstream revision](https://github.com/coddingtonbear/icloud-md/tree/dc39991c5870b24a540d40f4dd86b5e59795d5a7) in the Git submodule.

This project is independent of Apple and Tailscale.
