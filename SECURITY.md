# Security policy

## Supported versions

PNGtoSVG is a single-branch project. Security fixes are applied on `master`. There are no versioned releases yet.

| Version | Supported |
| --- | --- |
| `master` | Yes |

## Reporting a vulnerability

Please report suspected vulnerabilities privately:

1. Open a draft advisory at [github.com/Hum2a/PNGtoSVG/security/advisories/new](https://github.com/Hum2a/PNGtoSVG/security/advisories/new), or
2. Contact [Humza Butt (@Hum2a)](https://github.com/Hum2a) on GitHub if you cannot use advisories.

Include what you tried, the effect, and whether the issue is in the Angular app or the Express API. Do not open a public issue for an unfixed vulnerability, and do not include exploit payloads beyond what is needed to reproduce the report.

You should hear back within a few days. If the report is accepted, a fix will land on `master` and the advisory can be published after that.

## Notes for this app

The API accepts uploaded files and writes them under `uploads/` before tracing. Reports about path handling, oversized uploads, or SVG output injected into the page are in scope. The dev server is meant for local use and is not a hardened public deployment.
