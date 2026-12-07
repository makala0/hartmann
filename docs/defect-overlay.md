# Vykreslování defektů na snímcích stanic

Detail kusu kreslí defekty z tabulky `defects` jako červené obdélníky přes snímek
příslušné stanice. Výpočet je jednoznačný a řídí se konfigurací každé stanice;
nic se neodhaduje podle velikosti hodnot. Stávající data v databázi se nemění.

## Přiřazení ke stanici

Sloupec `defects.station` se rozpozná, jen pokud přesně odpovídá číslu stanice
1–3, volitelně s prefixem `ST`, `S` nebo `Station` (velikost písmen a oddělovač
mezera / `_` / `-` nehrají roli): `1`, `ST1`, `s2`, `Station 3`, `station_3`.
Jiné hodnoty (např. `11`, `ST21`, `CAM1`) se nevykreslí a detail kusu nad snímky
zobrazí upozornění s počtem a hodnotami takových defektů.

## Konfigurace

V `application.properties`, nebo přes proměnné prostředí:

| Vlastnost | Proměnná prostředí | Hodnoty | Výchozí |
| --- | --- | --- | --- |
| `hartmann.defect-overlay.stations.N.units` | `DEFECT_OVERLAY_ST{N}_UNITS` | `PIXELS`, `RATIO` | `PIXELS` |
| `hartmann.defect-overlay.stations.N.anchor` | `DEFECT_OVERLAY_ST{N}_ANCHOR` | `CENTER`, `TOP_LEFT` | `CENTER` |
| `hartmann.defect-overlay.stations.N.mirror-x` | `DEFECT_OVERLAY_ST{N}_MIRROR_X` | `true`, `false` | `false` |
| `hartmann.defect-overlay.stations.N.mirror-y` | `DEFECT_OVERLAY_ST{N}_MIRROR_Y` | `true`, `false` | `false` |

`N` je číslo stanice 1–3.

- `units=PIXELS` – `position_x`, `position_y`, `width`, `height` jsou pixely
  uloženého snímku. `RATIO` – všechny čtyři hodnoty jsou podíl šířky/výšky
  snímku (0–1). Poloha i rozměr se vždy čtou ve stejných jednotkách.
- `anchor=CENTER` – poloha je střed defektu; `TOP_LEFT` – levý horní roh.
- `mirror-x` / `mirror-y` – snímek je vůči souřadnicím kamery zrcadlený
  vodorovně / svisle.

Změna konfigurace vyžaduje jen restart aplikace, ne nový build.

## Kreslení

- Obdélník přesahující okraj se ořízne podle snímku; neposouvá se.
- Defekt celý mimo snímek nebo s neplatnými čísly se nevykreslí (varování
  v konzoli prohlížeče), aby chybná data nevypadala věrohodně.
- Velmi malé defekty se kreslí alespoň jako značka 6 × 6 px kolem svého středu.
- K malému defektu (delší strana pod 4 % kratší strany snímku, např. pod 82 px
  u snímku 2448 × 2048) se navíc kreslí červená šipka s bílým obrysem, aby ho
  operátor rychle našel i ve zmenšeném náhledu. Šipka míří k defektu ze směru
  středu snímku, takže vždy zůstane uvnitř obrázku. Délka a tloušťka šipky se
  řídí velikostí snímku (12 %, resp. 0,8 % kratší strany). Práh je konstanta
  `SMALL_DEFECT_RATIO` ve `frontend/src/utils/defectGeometry.ts`.

## Ověření konfigurace na reálných datech

V detailu kusu je u karty *Obrázky ze stanic* přepínač **Zobrazit data
defektů**. Pod každým snímkem ukáže rozlišení snímku, použité nastavení stanice,
surové hodnoty z databáze a vypočtený obdélník v pixelech.

| Co je vidět | Co nastavit |
| --- | --- |
| Obdélník je posunutý o polovinu své velikosti doprava dolů nebo doleva nahoru | `anchor`: `CENTER` ↔ `TOP_LEFT` |
| Obdélník je vodorovně na opačné straně | `mirror-x=true` |
| Obdélník je svisle na opačné straně | `mirror-y=true` |
| Hodnoty jsou 0–1 a obdélníky jsou v levém horním rohu | `units=RATIO` |
| Poloha sedí jen přibližně a liší se měřítkem | uložený snímek je zmenšený/oříznutý vůči kameře – vyžaduje další úpravu |
