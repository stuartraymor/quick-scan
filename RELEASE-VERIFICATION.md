## Connect AI from Quick Scan

Open **AI → Rebuild with AI → Connect AI**. Accept the first-use sharing prompt. The desktop starts its bundled MCP connector, pairs the modeling window and shows the number of available native tools. Once enabled, it reconnects on subsequent launches. **Disconnect** turns sharing off. Codex, Claude Code and Claude Desktop can use the bundled runtime without a separate Node.js installation. Reopen the AI client once after its configuration changes.

For ChatGPT, expand **ChatGPT workspace** in the same dialog. Enter your workspace's tunnel and OAuth settings, or import its OAuth profile, and choose the folder ChatGPT may use for project files. Quick Scan encrypts the enrollment with Windows and starts the private tunnel on future launches. Register the tunnel as an OAuth plugin in your eligible ChatGPT workspace once. The panel displays tunnel readiness, the last authenticated request and the last completed tool. Hosted workspace sign-in requires your own credentials and administrator permissions.

### Windows update

Use the **Update** button in Quick Scan 1.4.12 or download **Quick-Scan-Setup-1.4.13.exe** below. This release includes an unsigned Windows x64 installer, its SHA-256 checksum and the corresponding source archive. The project file format is unchanged.

### Verification

A separate installation of this installer paired and reported 167 native tools. An authenticated local HTTP client discovered all 38 scoped tools and read the installed session. Project save, backup, reopen and CAD-kernel startup passed. The browser consent, reconnect and native MCP workflows passed, along with 128 MCP tests, 69 desktop CommonJS tests and 18 focused tests. The private ChatGPT cloud route requires workspace enrollment and has not been verified from a hosted conversation.

[ChatGPT workspace setup](https://github.com/stuartraymor/quick-scan/blob/v1.4.13/docs/AI_CONNECTION.md) · [OpenAI workspace permissions](https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt)
