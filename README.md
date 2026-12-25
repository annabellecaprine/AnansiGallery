# AnansiGallery

A standalone personal artwork library for organizing, browsing, retrieving and
tracking reusable visual assets — character illustrations, alternate wardrobes,
team portraits and project artwork — without growing AnansiForge or its backups.

Artwork lives as ordinary image files in a user-selected local folder, organized
in nested directories. A lightweight JSON catalogue manifest inside that folder
is the source of truth; each asset may also carry an optional hosted image URL,
its generation prompt, and a reusable generation recipe preset.

**Status:** V1 specification decided (December 25, 2026); storage architecture
under test. The current `index.html` is a throwaway storage spike proving the
File System Access API round-trip — folder pick, manifest write/read, thumbnail,
trash/restore, rotating backup, and reconnect after reload — in Chrome/Edge.
It is not the application.

- Specification: [docs/AnansiGallery-V1.1-Project-Specification.md](docs/AnansiGallery-V1.1-Project-Specification.md)
- Storage spike: `index.html` (serve from HTTPS or `http://localhost`; the
  folder picker does not run from `file://`)

Find the right image. Know what artwork exists. Know what still needs
generating. Preserve the prompt and the lessons learned. Keep the files organized.
