# Manual match workflow

The active first-release workflow deliberately avoids a live-score provider.

1. In **Admin → Games**, the administrator chooses Premier League or Champions League, enters both team names in English and reviewed Amharic, uploads both team logos, and enters the kickoff date and time in 24-hour format.
2. **Publish game** creates the private fixture and publishes its score challenge in one visible action. The public page immediately shows the match and begins the countdown.
   - Public tabs refresh immediately when an administrator publishes, edits, deactivates, deletes or completes a game. They also refresh when the visitor returns to the tab and every 15 seconds as a fallback.
   - Preview-mode games are stored locally and shared between admin and public tabs. During local development, the normal `/` public URL uses those published preview games only when PostgreSQL has no public games; production remains database-only.
   - **Edit game** updates the teams, competition, logos, kickoff date and kickoff time while keeping the same game and sponsor assignments. Editing is available only before kickoff and before the first prediction. No match-promotion banner is generated or sent by the system.
   - **Deactivate game** removes a published or locked game from the public page without erasing its history. Use this when predictions may already exist or when the challenge should no longer accept entries.
   - **Delete game** permanently removes an unused game. To protect participant and sponsor records, deletion is refused after predictions, sponsor assignments, results or winner activity exist. Deactivate such a game instead.
3. The public form disables itself at kickoff. The API and PostgreSQL also reject every request at or after the server-controlled deadline, so changing a phone or browser clock cannot create a late entry.
4. After full time, the administrator opens that game, enters the official score and selects **Find winner**. Result scoring is transactional. Exact predictions receive three points and the winner is the earliest exact submission, with prediction ID as the deterministic tie-breaker.
5. The administrator sees the winner name, phone and predicted score. The phone is available only in the protected workspace.
6. **Prepare winner announcement banner** exposes the generated Facebook-ready Amharic artwork after the media worker finishes it. Every sponsor assigned for that match day appears along its bottom edge.
7. **Share to Telegram** explicitly queues the ready banner for connected admin chats. Winner selection alone does not send Telegram content.
8. As soon as the official result is saved, the completed game leaves the public fixture feed. The next published fixture is shown; if none exists, the public page tells visitors to check the Facebook page.

Prize delivery and Facebook posting remain outside the system. The administrator calls the winner and posts the received artwork manually.
