# Melinda UI application: Viewer

Review tool for Melinda logs.

## Workflow status

![Workflow status badge for branch main](https://github.com/NatLibFi/melinda-ui-viewer/actions/workflows/melinda-node-tests-and-webhook.yml/badge.svg?branch=main)
![Workflow status badge for branch test](https://github.com/NatLibFi/melinda-ui-viewer/actions/workflows/melinda-node-tests-and-webhook.yml/badge.svg?branch=test)

## Run locally with stub data

    npm run dev:stub

Starts a stub Melinda API (a match log and a merge log made from `tests/fixtures/matchLog.json`) and the viewer on
http://localhost:8080 (`HTTP_PORT` to change), with the local melinda-ui-commons checkout
(`../ui-update/melinda-ui-commons`, `DEV_COMMONS` to change). Log in as **tester / tester**. Development only.

## Font Awesome icons

The melinda-ui-commons components use Font Awesome Pro 6.7.2 icons (mostly Light), and the application loads Font
Awesome itself:

- `FONT_AWESOME_KIT`: a Font Awesome Pro kit id. The layout loads `https://kit.fontawesome.com/<kit id>.js`.
- `FONT_AWESOME_LOCATION`: without a kit, a local Font Awesome Pro web folder (the one with `css/all.css` and
  `webfonts/`) served at `/fontawesome`. Use it for local development and environments without kit access.

The Pro files are licensed: never commit them to this repository. With neither variable set the app starts, logs a
warning and shows no Font Awesome icons (the free version has no Light icons, so it is not used as a fallback).

## License and copyright

Copyright (C) 2023-2026 University of Helsinki (The National Library of Finland)

This project's source code is licensed under the terms of **MIT** or any later version.
