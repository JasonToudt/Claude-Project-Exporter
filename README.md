# Claude Project Knowledge Exporter

Export the knowledge files from your Claude.ai projects into ZIP archives, one per project. You run it from your browser's developer console, in your own logged-in claude.ai session. It has no dependencies, needs no install, and sends nothing to any third-party server.

> **Unofficial.** This tool is not affiliated with or endorsed by Anthropic. It relies on claude.ai's undocumented internal API, which can change without notice and break the tool.

## What it does

- Exports the knowledge files from one or more Claude projects you have access to.
- Lets you choose projects by name, by UUID, or by opening the project page.
- Produces one `.zip` per project, holding the files, a manifest, and the project instructions when the API returns them.

## Requirements

- A Chromium-based browser (Chrome, Edge, Brave) or Firefox.
- An active claude.ai login with access to the projects you want to export.
- Permission for claude.ai to download multiple files.

## Usage

1. Open [claude.ai](https://claude.ai) and make sure you're logged in.
   - To export one project without typing anything, open that project first. Its URL looks like `https://claude.ai/project/<uuid>`.
2. Open the developer console:
   - Windows/Linux: `F12` or `Ctrl+Shift+J`, then the **Console** tab.
   - macOS: `Cmd+Option+J`.
3. Open `export-claude-projects.js`, copy all of it, paste it into the console, and press **Enter**.
   - If the browser blocks the paste, type `allow pasting`, press Enter, then paste again. Chrome and Firefox both ask for this the first time.
4. A prompt appears. Enter one of the following:

   | Input | Result |
   |---|---|
   | `My Project` | Exports that project, matched by name (case-insensitive) |
   | `Project A, Project B` | Exports several projects, separated by commas |
   | `00000000-0000-0000-0000-000000000000` | Exports a project by UUID |
   | `Project A, 00000000-...` | Accepts names and UUIDs mixed together |
   | *(blank)* | Exports the project whose page you're on |

5. If the browser asks whether claude.ai may download multiple files, click **Allow**.
6. Your ZIPs land in your Downloads folder. A summary table in the console shows the result for each project.

### Finding a project UUID

Open the project in claude.ai. The UUID is the last part of the URL:

```
https://claude.ai/project/00000000-0000-0000-0000-000000000000
                          └──────────── project UUID ────────────┘
```

UUIDs are safer than names when a project name has unusual characters or two projects have similar names.

## Output

Each project produces one ZIP named after the project:

```
My Project.zip
└── My Project/
    ├── _project_instructions.md   # project instructions, if the API returns them
    ├── _manifest.json             # export metadata: project/org IDs, file list, dates, sizes
    ├── notes.md
    ├── query.sql
    └── report.pdf.txt             # extracted text of an uploaded PDF (see Limitations)
```

Characters that aren't allowed in filenames (`\ / : * ? " < > |`) are replaced with `_`. For example, a project named `Ops | Data` becomes `Ops _ Data.zip`. When two files share a name, the second gets ` (1)` added before its extension.

## Limitations

- **Binary files come back as extracted text.** The API returns the text Claude pulled from uploaded PDFs, Word, Excel, PowerPoint, and image files, not the original files. These are saved with `.txt` added to the name (for example `report.pdf.txt`). Keep your originals somewhere else.
- **Projects must all be in one organization.** The script checks your last active organization first, then any others you belong to, and exports from the first organization containing a matching project. If your projects are spread across organizations, run the script once per organization.
- **ZIPs are not compressed.** Files are stored as-is to avoid external libraries, which claude.ai's content security policy blocks. Expect archives about the same size as their contents.
- **Project instructions may not be included.** The script reads them from a field it expects in the project's API response. If that field is missing or empty, it skips the instructions file and continues.
- **Conversations are not exported.** This tool covers project knowledge files only.
- **It can break without warning.** Because it uses an undocumented API, any change Anthropic makes may stop it working. Treat it as an export tool, not a backup system.

## Troubleshooting

| Symptom | Likely cause / fix |
|---|---|
| `No projects given and not on a project page.` | You left the prompt blank while not on a project page. Open a project, or enter names or UUIDs. |
| `Not found: "..."` | The name doesn't match exactly. The console prints every project name it can see; copy the exact name or use the UUID. |
| `None of the target projects were found in any accessible org.` | Check that you're logged into the right account and can still open the project. |
| `401` / `403` errors | Your session expired or you've lost access. Reload claude.ai, log in again, and rerun. |
| Some ZIPs didn't download | The browser blocked multiple downloads. Allow downloads for claude.ai in site settings, then rerun. |
| Every request fails or returns HTML | The internal API has probably changed, and the script needs updating. |

## Security and privacy

- **Read code before pasting it into your console.** Pasting scripts into a logged-in session is a common way attackers take over accounts (self-XSS). This script only reads your project data and makes requests to `claude.ai` alone. Check that yourself before running it, and only use copies from a source you trust.
- **Everything happens in your browser.** Requests go to claude.ai using your existing session, and the ZIPs are built locally. Nothing is uploaded anywhere.
- **Handle exports like the source data.** If your project files contain sensitive or regulated information, the ZIPs contain it too, unencrypted, in your Downloads folder. Store or delete them accordingly.
