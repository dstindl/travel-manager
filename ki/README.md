# Zusatz-KI (Cloudflare Worker mit Workers AI)

Claude bleibt die KI der App. Nur wenn Claude nicht erreichbar oder das Guthaben leer ist, liest ein kostenloses Modell (Gemma 4) Buchungen, Belege, Ortslisten und Übersetzungen. Websuche, Preise und der Chat brauchen weiter Claude.

- Zutritt haben nur Geräte, die der Zugangsdienst `auszeit-zugang` kennt. Geprüft wird das über eine Service-Bindung.
- Der Dienst speichert nichts und kennt keine Geheimnisse.
- Im kostenlosen Cloudflare-Tarif gilt ein Tageskontingent (10.000 Neurons, Stand Dezember 2026). Ist es verbraucht, lehnt Cloudflare ab. Kosten entstehen nicht.

Die App findet den Dienst selbst: Sie ersetzt in der Adresse des Zugangsdienstes `auszeit-zugang` durch `auszeit-ki`. Ein- und ausschalten unter Einstellungen › API und Dienste › Zusatz-KI.

Einrichten: Worker mit dem Namen `auszeit-ki` aus diesem Ordner veröffentlichen (`npx wrangler deploy`). Die Bindungen stehen in `wrangler.toml`.
