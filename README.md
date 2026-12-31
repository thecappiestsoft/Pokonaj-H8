# Pokonaj H8 – struktura projektu

🌐 **Opis, zrzuty ekranu i wskazówki dla nauczycieli:** [Pokonaj H8 na CappySoft.pl](https://cappysoft.pl/2026/11/24/pokonaj-h8/)

Aplikacja działa bez serwera i bez kroku budowania: wystarczy otworzyć `index.html`
w przeglądarce (również z `file://`). Nie używa modułów ES – wszystkie pliki JS
rejestrują się w globalnej przestrzeni nazw `window.PH8` (patrz `js/core/namespace.js`).

> **Kolejność `<script>` w `index.html` ma znaczenie.** Nowy plik dodaj w odpowiedniej
> sekcji (dane → usługi → komponenty → aplikacja → gry), a `js/app.js` zostaw na końcu.

## Gdzie co poprawiać

| Chcę zmienić… | Plik(i) |
|---|---|
| Szkielet strony (nagłówek, stopka, kontenery) | `index.html` |
| Kolory, fonty, odstępy (zmienne CSS, motyw jasny/ciemny) | `css/variables.css` |
| Reset przeglądarki | `css/reset.css` |
| Układ aplikacji (body, header, kolumny) | `css/layout.css` |
| Przyciski, karty, modale, toasty, ikony | `css/components.css` |
| Wygląd ekranów i poszczególnych gier | `css/screens.css` |
| Widok mobilny / tablet | `css/responsive.css` |
| Skórki „komunikatora” (desktop / phone / retro) | `css/skins.css` |
| Ikona karty przeglądarki | `assets/favicon.svg` |
| **Teksty interfejsu (PL/EN)** | `data/ui-strings.js` |
| Opisy, zasady i czasy 7 trybów gry | `data/games.js` |
| Poziomy XP i odznaki | `data/achievements.js` |
| Treści konkretnych gier (wypowiedzi, scenariusze, zagadki…) | `data/<gra>.js` |
| Ikony SVG używane w UI | `js/components/Icons.js` |
| Zapis w LocalStorage | `js/core/StorageManager.js` |
| Ustawienia (motyw, język, dźwięk, kontrast) | `js/core/SettingsManager.js` |
| Dźwięki (Web Audio) | `js/core/AudioManager.js` |
| Punktacja i XP | `js/core/ScoreManager.js` |
| Postęp i ukończone tryby | `js/core/ProgressManager.js` |
| Warunki zdobywania odznak | `js/core/AchievementManager.js` |
| Tłumaczenia – mechanizm | `js/core/I18n.js` |
| Cykl życia gry (start, pauza, wyniki) | `js/core/GameManager.js` |
| Ekrany poza grą (start, menu, instrukcja, ustawienia, pomoc) | `js/core/Views.js` |
| Routing widoków, nagłówek z przełącznikami | `js/core/AppController.js` |
| Tryb nauczyciela | `js/teacher/TeacherMode.js` |
| Logika konkretnej gry | `js/games/<gra>/<gra>.js` |
| Punkt startowy aplikacji | `js/app.js` |
| Pokój klasowy: co i jak głosuje klasa | `js/core/RoomManager.js`, `css/room.css` |
| Połączenie telefonów z komputerem | `js/kapi-room.js` (kopia modułu CappyRoom, nie zmieniać tutaj) |

## Gry: logika ↔ treść

| Gra | Logika | Treść |
|---|---|---|
| Hejt Detector | `js/games/hejt-detector/` | `data/hejt-detector.js` |
| Social Media Challenge | `js/games/social-media-challenge/` | `data/social-media-scenarios.js` |
| Twoja Decyzja | `js/games/twoja-decyzja/` | `data/decision-stories.js` |
| Detektywi Internetu | `js/games/detektywi-internetu/` | `data/detective-cases.js` |
| Escape Room | `js/games/escape-room/` | `data/escape-room.js` |
| Misja: STOP HATE | `js/games/misja-stop-hate/` | `data/campaign-missions.js` |
| Bitwa na Argumenty | `js/games/bitwa-na-argumenty/` | `data/debate-topics.js` |

Kod jest 1:1 z wersji jednoplikowej `pokonaj-h8-single.html` – zmieniono tylko sposób
dołączania plików (`<link>` / `<script src>` zamiast kodu inline).

## Pokój klasowy (dodatek)

Prowadzący otwiera pokój („Klasa z telefonami”), klasa dołącza kodem albo QR i anonimowo odpowiada na pytania z gry. Wynik pokazuje prowadzący, a odpowiedź w grze klasa wybiera po rozmowie. Bez pokoju wszystkie gry działają tak jak wcześniej, także offline.

| Gra | Pokój | Dlaczego |
|---|---|---|
| Hejt Detector | tak | każdy klasyfikuje sam, zanim usłyszy innych |
| Social Media Challenge | tak | szczera odpowiedź na pytanie o własne zachowanie bez podnoszenia ręki |
| Twoja Decyzja | tak | jak wyżej; klasa rozmawia o powodach |
| Bitwa na Argumenty | tylko teza | głos przed debatą i po niej; drużyn i mówców nikt nie ocenia głosowaniem |
| Detektywi Internetu | nie | sedno to wspólne ustalanie faktów przy jednym ekranie |
| Escape Room | nie | współpraca drużyny, telefony by ją rozbiły |
| Misja: STOP HATE | nie | zadania twórcze i rozmowa, nie wybór odpowiedzi |

Zasady: uczniowie niczego nie piszą; nikt nie widzi, kto jak zagłosował; wynik jest widoczny od 5 głosów; w pytaniach o zachowanie i poglądy grupy mniejsze niż 3 osoby są ukryte, a reszta zaokrąglona do 5%. Pokój wymaga internetu i otwartej karty prowadzącego. Serwery pośredniczące nie widzą treści, widzą adresy IP.

Testy: `node tools/room-test.js` (potrzebny Chrome albo Edge).

## Program na Windows, macOS i Linux

Gotowe wersje, które działają bez internetu i przeglądarki, są w [wydaniach](https://github.com/thecappiestsoft/Pokonaj-H8/releases/latest). Nie mają płatnego podpisu, więc przy pierwszym uruchomieniu system pokaże ostrzeżenie.

Buduje je GitHub Actions z folderu [`desktop/`](desktop): podnieś wersję w `desktop/package.json`, scal zmianę i dodaj tag z tym samym numerem, np. `v1.0.1`. Paczki trafią do szkicu wydania.
