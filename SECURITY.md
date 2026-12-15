# Security and safe use

## Reporting a vulnerability

Please contact the [repository maintainer](https://github.com/michaltichygoole-ui) privately. If available, use **Security → Report a vulnerability** on the repository. If no private channel is listed, open a public issue requesting a private contact method without including technical details. Include the affected commit, browser or runtime, observed impact and a minimal example using invented locations. Omit real travel records, account details and private keys.

Report stale map data, closed routes or incorrect translations as ordinary issues using a public example. Verify actual service, trail conditions and legal access with the responsible local authority.

## Application boundaries

- Content under `public/` and deployment bundles is public. Keep credentials, private GPX files, personal notes, development configurations and unpublished third-party data out of those directories. Variables substituted into the frontend are visible to visitors.
- Treat files, URL fragments, tile fields and remote data as untrusted. Keep imported names and notes as ordinary text. Restrict navigable URLs to validated web links. Preserve XML escaping on export.
- GPX imports accept tracks and routes, reject DTDs and entity declarations, and limit input to 5 MB and 50,000 points. Project JSON has a separate 5 MB limit and an allowlist of fields. Keep these controls when adding formats.
- Saved maps and caches use origin-level browser storage. A different path beneath the same host does not provide an isolation boundary. See [privacy](PRIVACY.md) before saving sensitive routes.
- Use HTTPS for deployed sites. Run local tests with disposable data and a fresh browser context.

## Maintainers

Install locked dependencies in a clean checkout. Review changed source URLs, licenses, checksums and uncompressed sizes before accepting refresh artifacts. The manifest checks integrity against repository metadata. It cannot authenticate metadata that an attacker also changed. Rebuild unexpected changes from the documented provider.

Use read-only repository access for tests and refresh jobs. Limit deployment permissions to the job that publishes reviewed code. Never run untrusted pull request code with deployment credentials. Keep third-party actions pinned and inspect workflow changes. If a secret is accidentally published, revoke it at the provider before addressing the repository history.
