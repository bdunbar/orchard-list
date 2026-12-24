# Security and recovery

Use a dedicated trusted Linux user. The saved Apple session is account-wide. Anyone who can read it may be able to act as you. The CLI limits ordinary operations to one configured note. Do not grant untrusted callers shell access.

Keep ~/.config/orchard-list/ private. It contains the note identifier, browser state, session and orchard-backups. Each attempted update first saves a local snapshot with owner-only permissions. Snapshots are unencrypted and have no automatic expiration. Review backups locally, compare to the current shared note, and restore individual items manually. Avoid replacing another person's newer edits.

Keep ~/.local/share/orchard-list/ and QR codes private. Phone keys are stored in browser local storage and, if configured, Shortcuts. A leaked key should be rotated. Use a dedicated HTTPS origin with restricted tailnet access. Keep the HTTP listener on loopback. Do not reuse an origin shared with other apps.

On sign-in errors, run ./orchard login locally. If a response is lost, verify the actual list before retrying. To disable remote access, stop the phone service and remove its Serve route. Sign out or revoke Apple sessions if compromised.

Never attach private note links, real note data, authentication headers, QR images, browser profiles, HAR files or unredacted logs to reports. Report security issues privately to maintainers.
