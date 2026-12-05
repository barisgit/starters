## Languages

The interface is in English and Slovenian; the switcher at the top of every
page changes it in place and a cookie keeps the choice. Copy lives in
`packages/i18n/src/locales/<locale>/<namespace>.json`; `bun run check` fails
while a key is missing from any locale. `bun run test:e2e` includes a journey
in Slovenian.
