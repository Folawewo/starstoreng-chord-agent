# Deployment Field Notes

Notes from building, deploying, and testing the **StarStoreNG Order Desk** teammate on Chord (`api.chordhq.xyz`, the Chord web dashboard, and `chat.tsglabs.dev`) with a custom Streamable HTTP MCP server wired to Paystack Test Mode.

---

## 1. Enabling "Allow Approved Apps" Leaves WhatsApp Simulator Disabled

- **What happened:** Following the onboarding steps (`Admin -> Connected apps -> Enable Allow approved apps`), the top-level Chord Connect toggle turned on (`Enabled`), while the **Whatsapp Simulator (`Chord app`)** listed right underneath stayed `Not allowed`. Going straight to `chat.tsglabs.dev` after flipping only the first toggle blocks simulator access.
- **How I found the cause:** Checked the **OAuth apps** list right below the global toggle and saw the per-app switch was still off. That also explained why the invite email had to include a fallback troubleshooting line telling builders to return to Connected Apps and verify the simulator grant.
- **Workaround:** Flipped the **Whatsapp Simulator** toggle from `Not allowed` to `Allowed` before signing into `chat.tsglabs.dev`.
- **What I'd change in Chord:** When a workspace enables **Allow approved apps** for the first time, show an inline prompt asking whether to also allow the built-in **Whatsapp Simulator** (or show a direct link back to that specific toggle on `chat.tsglabs.dev` when authorization is denied).

---

## 2. Skill ZIP Upload Preserves the Outer Folder Prefix, Breaking Documented Reference Paths

- **What happened:** The "Build your first teammate" guide shows zipping a folder (`builder-support/SKILL.md` + `builder-support/references/faq.md`) and writing `Read references/faq.md` inside `SKILL.md`, while warning that the path in the instructions must match the uploaded file. When I uploaded `starstoreng-order-desk.zip`, Chord stored the files with the outer folder prefix intact:
  - `starstoreng-order-desk/SKILL.md`
  - `starstoreng-order-desk/references/catalog_and_pricing.md`
  - `starstoreng-order-desk/references/policies_and_production.md`
  So `references/catalog_and_pricing.md` in `SKILL.md` did not match the stored path.
- **How I found the cause:** Caught the prefixed paths on the **Review teammate** screen before creation and confirmed in the skill draft editor that Chord preserves literal ZIP member paths without stripping a common root directory.
- **Workaround:** Updated the paths in `SKILL.md` to `starstoreng-order-desk/references/...` and published `v2`.
- **What I'd change in Chord:** Strip a single common top-level directory automatically when unpacking uploaded skill ZIPs (since macOS Finder "Compress Folder" and `zip -r folder` always add one), or resolve relative paths in `SKILL.md` relative to the entrypoint's directory. Adding a pre-publish check that flags broken file path references in `SKILL.md` would also prevent silent mismatches.

---

## 3. WhatsApp Simulator Prints Raw Markdown `**bold**` Literally

- **What happened:** In my first live test on `chat.tsglabs.dev`, replies displayed raw Markdown asterisks like `**Skincare Pouches (20 pcs): in stock**` and `**Order Reference: STAR-20261210-FD7169**`. Real WhatsApp uses single asterisks (`*bold*`), and the simulator rendered neither Markdown nor WhatsApp formatting.
- **How I found the cause:** Compared the simulator output against `SKILL.md` (which used Markdown bold examples) and confirmed `chat.tsglabs.dev` renders plain strings verbatim.
- **Workaround:** Published skill `v3` with an explicit rule forbidding Markdown syntax (`**bold**`, `*italic*`, `#` headings, backticks) in customer-facing replies and using plain-text labels and hyphen lists instead. Re-testing on `v3` produced clean WhatsApp messages.
- **What I'd change in Chord:** Support WhatsApp formatting (`*bold*`, `_italic_`) in `chat.tsglabs.dev` alongside an automatic Markdown-to-WhatsApp normalizer in the WhatsApp channel layer so builders do not have to fight LLM Markdown defaults in every skill file.

---

## 4. MCP "Add Server" Header Placeholder Contradicts Docs, and New Teammates Default to MCP Off

- **What happened:** Two friction points showed up when attaching my remote MCP server (`https://starstoreng-chord-agent.vercel.app/mcp`):
  1. In `Admin -> Channels & Tools -> Tools -> Add MCP server`, the **Custom headers** placeholder shows `X-Api-Key: abc123`, even though Chord's MCP API docs state that managed credential headers (`Authorization`, `X-API-Key`) are ignored in `headers` and must go in `auth_token` + `auth_type`.
  2. Even after enabling the MCP server in Admin and confirming `Health: ok - 248 ms` with all 5 tools discovered, my newly created teammate had the server toggled **Off** under teammate `Settings -> MCP servers` and defaulted to `Autonomy: Suggest, I approve`.
- **How I found the cause:** Checked `api.chordhq.xyz/docs/mcp-servers/` before entering the token so I did not put it into Custom headers, and inspected the teammate's gear **Settings** drawer right after creation where the MCP toggle showed `Off`.
- **Workaround:** Put the Bearer token in `Auth type: bearer` + `Auth token`, switched Autonomy to `Act independently`, and explicitly turned the MCP server `On` in teammate Settings.
- **What I'd change in Chord:** Replace `X-Api-Key: abc123` in the Custom headers placeholder with a non-reserved example (like `X-Tenant: acme`) and warn inline if someone enters `Authorization` or `X-API-Key` there. Also add an optional "Attach workspace MCP servers" step right on the teammate creation review screen so builders do not miss the second switch.
