# Contributing to VYRE DFS Toolkit

A small fictional example is the quickest way to help.

## Report a problem

Open an issue with the platform, NBA Classic slate date, Node.js version, command, expected result and actual result. Include a minimal made-up CSV or box score. Omit real entries, account details, access tokens, paid feeds and personal information.

For a rule correction, include a public source, its effective date and the roster layout on each side of the change. For a new CSV layout, show how the header and two synthetic rows should round-trip.

## Send a change

1. Make a branch from main. Keep the library offline and free of runtime dependencies.
2. Add a regression test and the smallest fixture that exposes the behavior.
3. Run `node --test --test-concurrency=1` and the relevant commands from the README.
4. Explain the change and any effect on older slates in the pull request. Preserve ID strings and duplicate roster columns.

Contribute only material you can share under the project's [MIT license](LICENSE).
