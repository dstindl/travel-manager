# Zugangsdienst (Cloudflare Worker)

Geräte gleichen über diesen Dienst mit dem privaten GitHub-Repository ab, ohne selbst einen GitHub-Token zu haben. Neue Geräte kommen per QR-Code oder Link mit Code dazu und lassen sich einzeln abmelden.

## Einrichten

Die App führt durch alle Schritte: Einstellungen › Abgleich und Geräte › Zugangsdienst.

1. Cloudflare: Workers & Pages › Create application › GitHub › dieses Repository
   - Name: `auszeit-zugang`
   - Path (Root directory): `zugang`
   - Build command: leer
   - Deploy command: `npx wrangler deploy`
2. Im Worker unter Settings › Variables and Secrets ein Secret `SETUP_CODE` anlegen. Den Wert erzeugt die App. Alternativ genügt `SETUP_HASH`, der SHA-256-Prüfwert des Codes (in der App unter „Prüfwert kopieren“).
3. Die Adresse des Workers (`https://auszeit-zugang.….workers.dev`) in der App eintragen und verbinden.

## Was der Dienst speichert

In einem Durable Object, nur im eigenen Cloudflare-Konto:

- Repository und GitHub-Token (schickt die App einmal beim Einrichten)
- je Gerät: Hash des Zugangs, verschlüsselter Name, Zeitpunkt der letzten Nutzung
- offene Einladungen: verschlüsselter Inhalt, gelten einmal und höchstens 24 Stunden, nach fünf falschen Codes gelöscht

Reisedaten sind schon in der App verschlüsselt (AES-256-GCM). Weder Cloudflare noch GitHub können sie lesen. Im Code und in diesem Repository stehen keine Geheimnisse.

## Adressen

Aufrufen darf den Dienst nur die App von den Adressen in `ORIGINS` (`wrangler.toml`).

## Ablaufdatum des GitHub-Tokens

GitHub nennt das Ablaufdatum in jeder Antwort. Der Dienst (ab v3) merkt es sich und gibt es verbundenen Geräten mit der Geräteliste. Die App erinnert 30, 14, 7, 3 und 1 Tag vorher und führt durch das Erneuern (Einstellungen › API und Dienste › GitHub-Token). Der Token selbst wird nie an ein Gerät ausgegeben.
