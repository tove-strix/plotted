# Plotted.

Webapp für Filme, Serien und Bücher: Startseite, Meine Liste (Watchlist/Leseliste mit Historie, Bewertung und Rezension), Mein Bereich.

- Läuft komplett im Browser, keine Installation nötig.
- Daten (Liste, Bewertungen, Favoriten) bleiben lokal auf dem Gerät.
- Film- und Seriendaten von TMDB (eigener kostenloser API-Schlüssel nötig, wird in der App unter Einstellungen eingetragen und nur lokal gespeichert). Buchdaten von Google Books und Open Library. Diese App nutzt die TMDB-API, ist aber nicht von TMDB unterstützt oder zertifiziert.

## Auf dem iPhone installieren
Seite in Safari öffnen → Teilen → „Zum Home-Bildschirm“.

## Konten (Supabase)
1. Supabase-Projekt anlegen, im SQL Editor `supabase.sql` ausführen.
2. TMDB-Schlüssel per SQL in `app_config` eintragen (siehe letzte Zeile in `supabase.sql`).
3. Project URL und anon/publishable key in `config.js` eintragen.
4. Unter Authentication → URL Configuration die Site URL auf die GitHub-Pages-Adresse setzen.

Jede Person sieht nur ihre eigenen Listen. Daten werden zwischen Geräten abgeglichen.
