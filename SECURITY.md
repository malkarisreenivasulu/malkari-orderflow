# Data and security boundaries

A local-first browser workspace and embeddable chart SDK. No authentication, broker execution, credential store, analytics, automatic persistence or external data connection is included.

- Imports validate complete recordings/workspaces before replacement. Bounds reduce accidental overload but are not a guarantee of malicious-input immunity or maximum performance on every device.
- Imported labels use textContent/HTML escaping. The application does not execute imported HTML, model output or trading instructions.
- No automatic uploads. Explicit JSON/PNG exports contain data; workspace exports include full retained events beyond the replay cursor and user drawings. Review before sharing.
- Reload discards imported data/settings/drawings. Sensitive text in source labels/gap reasons is not anonymized merely because schema validation passed.
- Quote staleness and gaps remain explicit; undocumented loss cannot be reliably inferred from this generic format.
- A live adapter must keep secrets out of browser bundles and implement provider-specific ordering, sequence and licensing rules. None are bundled.
- Software licensing does not license market data. Public examples must be synthetic or redistribution-permitted. Never commit account identifiers, API keys, private statements or licensed exchange payloads.
- The source secret scan is heuristic, not proof that arbitrary data is safe to publish.

Report vulnerabilities privately through GitHub private reporting if enabled. Do not disclose credentials or private recordings in public issues.
