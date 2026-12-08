# Connect Quick Scan to an AI client

Open **AI → Rebuild with AI → Connect AI**. On first use, review the sharing prompt and select **Connect the agent**. The Windows app starts its bundled server and displays **Desktop connected** when the modeling window pairs. After consent, the connection starts automatically on subsequent launches. **Disconnect** turns it off. Local setup configures installed Codex, Claude Code and Claude Desktop clients. Reopen a client once after its configuration changes.

## ChatGPT workspace enrollment

Open **ChatGPT workspace** in the same dialog. Your workspace administrator must first provision a Secure MCP Tunnel associated with the intended ChatGPT workspace and authorize use of a custom MCP plugin. The app includes the Windows tunnel client. An eligible workspace and its OAuth identity provider supply the following values.

| Field | Value |
|---|---|
| Tunnel ID | The workspace-associated tunnel identifier. |
| Runtime key | A restricted tunnel runtime credential with Tunnels Read + Use. |
| OAuth issuer | The exact HTTPS issuer string published in OpenID Connect discovery. |
| Resource URL | The HTTPS resource identifier configured as the access token audience. |
| Authorized user subject | The operator’s subject claim in access tokens from that issuer. |

Enter these values and choose **Choose project folder and connect**. Quick Scan discovers the issuer’s signing keys. Alternatively, choose **Import OAuth profile instead** and select a JSON file containing four strings named `issuer`, `jwks`, `resource` and `subject`. Both paths ask you to select the directory for opening, saving and exporting files. Windows encrypts the saved enrollment for the current Windows account.

Select **Open ChatGPT plugins**, add a custom MCP server, choose the same tunnel and configure OAuth. Register the callback URI shown by ChatGPT with your issuer. Authorize `quickscan.read` for inspection and both `quickscan.read` and `quickscan.model` for modeling and file operations. The issuer must supply signed JWT access tokens with expiration, issuer, subject, audience and a space-delimited scope. The connector accepts RS256, PS256 and ES256 signatures.

In a ChatGPT conversation, select the plugin and ask it to run `quickscan_connection` and `session_state`. The workspace panel shows tunnel readiness and the time of the latest authenticated request. A paired local desktop alone establishes the local connection. A successful tool response in the chat verifies the full route.

Subsequent launches reuse enrollment. **Reconnect tunnel** retries it. **Forget workspace** removes the saved credentials. The private endpoint and both helper processes are managed by Quick Scan. Model edits are made in the active window. File operations use new filenames within the selected folder.

[OpenAI workspace permissions and plugin registration](https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt) · [OpenAI Secure MCP Tunnel](https://developers.openai.com/api/docs/guides/secure-mcp-tunnels)
