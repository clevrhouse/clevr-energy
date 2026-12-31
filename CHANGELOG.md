# Changelog

## 0.8.3

- The bar at the bottom now shows today's total solar forecast above tomorrow's, from midnight until the last forecast hour of the day. Point at it to see how much is still to come.

## 0.8.2

- Fixed: with an upgrade entered before Home Assistant had recorded each PV array on its own, the solar payback went blank. All solar now counts for the initial system until those records exist, and a note says so.

## 0.8.1

- Fixed: typing a year in a date field stopped after one to three digits and left dates such as 0202 or 0022. Every date field now waits until you leave it or press Enter. Dates picked in the calendar still apply at once.
- A two-digit year is completed (24 becomes 2024), and an incomplete one is not accepted. A commissioning date such as 0202 saved by an earlier version counts as not entered until you correct it.
- Payback fields keep the keyboard focus when results appear.
- Fixed: a click on **Save assumptions** right after typing in a field could be lost.

## 0.8.0

- **Battery upgrades.** Payback can now track battery capacity added later, the same way as a solar upgrade. Once the battery has a cost and a commissioning date, **+ Add an upgrade** appears: enter what the added capacity cost, its date, how many kWh it added and the total capacity now. Each part shows its savings, recovered cost, remaining cost and break-even, and the figures at the top show both together.
- Battery parts share one meter, so their savings are divided by capacity from the upgrade's date on. That split is an estimate; the battery's total does not change.

## 0.7.1

- Fixed: the Christmas lights on the house no longer cover the PV array labels. They now sit behind the labels and cards. Labels of arrays without power keep a solid background, so nothing shines through the text.

## 0.7.0

- **Savings.** A new tab shows what solar and the battery saved in a month or a year, in your currency, next to the same days a year earlier.
  - The total is split into solar used directly, energy that went through the battery, and export credit. It uses the same rules and tariffs as Payback, so the two always agree.
  - A chart puts this year's days or months beside last year's. Select a line in the table to chart it: savings, solar, each PV array, home use, imported or exported energy. In the year view, select a month to open it.
  - A period in progress is compared with the same days of last year, using completed days only. Days missing from either year are left out of the change, and the screen says so.
  - If one PV array drops clearly behind the others compared with last year, a note points it out. Single months are only judged from April to September, because the low winter sun shifts output between arrays by itself.
- On phones the header drops the logo tile to make room for the new tab.

## 0.6.0

- **Two solar systems.** If you extended your solar later, Payback can track the first installation and the upgrade separately. Once the initial system has a cost and a commissioning date, **+ Add an upgrade** appears: enter what the upgrade cost, its date and the PV arrays it added. Each system shows what it saved, how much of its cost is recovered, what remains and its break-even. The figures at the top show both systems together.
- Each array's production is used as far back as it can be measured. When the Energy dashboard's solar meters clearly measure the same panels as an array and go back further, they supply the earlier days.
- With a single PV array the two systems cannot be measured apart, so you enter the upgrade's share of production instead.
- **Energy from before Home Assistant's records.** When a system is older than the records, the energy missing from them is taken from the inverter's total counter and valued at your tariffs. You can type another value, or 0 to leave it out. This also applies to a single solar system.

## 0.5.2

- **Christmas lights look different from the power lines.** The house now has warm-white fairy lights along the roof edges with icicle strands under the front eaves, and the trees have warm-white lights with red, gold and blue baubles. Only the power lines carry the multicoloured bulbs, so colour on a line always means power flowing. The light string no longer runs down the front corner, where the power lines are.

## 0.5.1

- Fixed: when the computer asks apps to reduce motion, the Christmas bulbs on the power lines were all one colour. They now alternate red, amber, green and blue, standing still as reduced motion asks.

## 0.5.0

- **Christmas season.** From 1 December to 10 January the scene gets decorations:
  - The trees become fir trees. Select a tree to light it up with a garland and a star; select it again to switch it off. Each tree is lit on its own.
  - A string of lights runs along the roof edges and corners of the house. Select it to switch it on or off.
  - The moving dots on the power lines become coloured Christmas bulbs: red, amber, green and blue.
  - Lit bulbs twinkle and stay bright at night. Which lights are on is remembered in the browser.
- New option **Seasonal decorations**: *Automatic* (1 December to 10 January, the default), *Always on* or *Off*.

## 0.4.2

- **Bar details on hover.** Point at a bar in the bottom chart to see that hour (or day, or month) in detail: what went into the home from each PV array, the battery and the grid; the surplus stored in the battery or exported; solar produced per array; and energy imported. Each line has the same colour square as the bar. Hours still to come show the solar forecast and where it comes from.
- Fixed: in the Week, Month and Year views, pointing at a bar highlighted the wrong bar.

## 0.4.1

- **Solar payback.** Payback now tracks your solar and your battery separately, each with its own installed cost, commissioning date, savings and break-even. Two cards at the top show how much of each is recovered; select one to see its details. Tariffs and currency are shared by both.
- Solar is compared with having no panels: solar used in the home is valued at the import price, solar exported at the export credit, and solar stored in the battery also at the export credit. What the battery adds on top is counted only in the battery payback, so the two savings add up without counting any kWh twice. **Where your solar went** shows the split.
- Solar production comes from the solar meters in the Energy dashboard, or from the PV arrays' energy sensors when no solar meter is set.
- The break-even projection uses the last 365 days at current prices when a year of data is recorded, so summer and winter both count. With less than a year, it uses the average so far.
- The weather chip shows a moon at night when Home Assistant's icons are not available.

## 0.4.0

- **Tariff periods.** Payback now takes a list of tariff periods instead of one import price and one export credit. **+ New tariff period** ends the current period (yesterday by default; change the date as needed) and starts a new one with the same prices to edit. Each period has an import tariff, an export credit and an optional grid-charging price, and shows the battery saving it produced. Remove a period with ×.
- Payback values every recorded day at the tariff in force on that day. The break-even projection uses the current (latest) tariff on the average daily energy recorded so far.
- The **Grid balance** in the statistics box uses the tariff of each hour's or day's date.
- **Currency.** Choose the currency for Payback and the grid balance: the Home Assistant currency by default, or EUR, USD, GBP and others.
- Existing settings carry over: the previous import tariff, export credit and grid-charging price become the first, current period.
- Until the battery cost and tariffs are entered, the battery card shows **Set up payback →** and the **Payback** tab in the header has a small yellow dot. Both disappear once payback can be calculated.

## 0.3.5

- Phones: the header no longer runs off the screen on narrow phones (360–400 px). Below 440 px the Components button shows as an icon, with its name kept for screen readers.

## 0.3.4

- The bottom bar now always stays compact: chart, legend, playback and date controls. Clicking it no longer makes it taller, so it never covers the Grid and Victron cards (this replaces the sliding cards of 0.3.3).
- New statistics box at the top right of the scene. Compact by default, it shows the period (Today, a replayed day, or the week, month or year) with its solar total and self-sufficiency. Its small button expands it to the totals line and the full summary: every PV array, self-sufficiency, self-consumption, imported, exported and grid balance. The choice is remembered in the browser. On phones the box sits under the bottom bar.

## 0.3.3

- Opening the bottom bar no longer covers the Grid and Victron cards on wide screens: both slide up so they end just above the open bar, and the Grid card also moves left past the electricity pole, clear of a low morning or evening sun. Closing the bar slides them back. The battery leader line and the cards' tap areas move with them.

## 0.3.2

- Faster bottom chart. Today's hourly bars now appear as soon as their statistics arrive, about 2 seconds on a first visit, instead of waiting for the battery and grid totals back to the first day and the solar forecast. Those fill in when they are ready.
- On later visits the chart, grid totals and forecast appear instantly from a copy kept in the browser, then refresh in the background. The copy is used only for the same day and time zone.
- While today's history loads for the first time, the chart shows faint placeholder bars instead of an empty box.

## 0.3.1

- Chart legend highlighting: hover a key under the bottom chart (each PV array or Solar, Battery, Grid, Forecast) and that part lights up in every bar, while the rest dims, in the day view and in the week, month and year views. Battery covers both discharge (above the line) and charge (below); Grid covers both import and export. On touch screens, tap a key to keep it highlighted and tap it again to clear.

## 0.3.0

- **Configurable PV arrays.** Add up to six PV arrays with **Add PV array** on the Sky House integration page. Each has a name, a place on the house (roof, left wall, right wall, back of the house, ground mount / carport, fence) and the Victron GX devices and/or any other power and energy sensors that measure it. Edit or delete an array from its menu on the integration page.
- The scene draws a fixed block of panels at each place in use, with its own label, flow animation and drawer. The back of the house is shown as a label. The Solar card, chart bars, legend, daily totals and the Total solar production drawer show every array in its own solar shade.
- **Roof shape** option: pitched roof (the former "Generic house") or flat roof (the former "Flat-roof house with wall array"). Existing choices carry over.
- Installations without PV array entries keep the automatic roof (Fronius) and wall (MPPT) detection.

## 0.2.10

- Live weather chip in the header: Home Assistant's own weather icon, the condition and the temperature from the weather entity Sky House uses. Tap it to open Home Assistant's weather dialog with the forecast. On narrow screens it shows the icon and temperature only.
- Heavy cloud now hides the sun: above about 70% cloud cover (or in rain, snow and overcast conditions) the sun fades to a faint disc behind the clouds instead of staying bright.

## 0.2.9

- Safari: the time and the "az · el" line above the sun no longer overlap. The label is now drawn as plain SVG text instead of HTML inside the scene, which WebKit was placing wrongly.

## 0.2.8

- The colour legend under the chart (the solar arrays, Battery, Grid, Forecast) stays visible when the bottom bar is compact. Opening the bar adds the "↑ home used · ↓ surplus stored or exported" hint, the totals line and the summary.

## 0.2.7

- The bottom bar is compact until you use it: it shows the controls and the chart. Clicking or tapping anywhere in it opens the legend, the totals line and the summary; clicking anywhere else closes it again. The scene now leaves room only for the compact bar, so it is larger; the opened bar overlays its bottom edge.
- The date navigator (‹ Fri 4 Dec 2026 ›) has the same pill style as the Day / Week / Month / Year selector, with larger arrows and brighter text.
- "Tomorrow: … kWh forecast ›" sits above the Live/Now button, visible whether the bar is open or not.

## 0.2.6

- Day / Week / Month / Year selector in the bottom bar, like Home Assistant's Energy page. Week and month show one bar per day, year one bar per month, in the same colours as the day chart. ‹ › move by that period. Tap a bar to open that day (or, in the year view, that month). Day keeps hourly bars, scrubbing and replay.
- The summary under the chart starts with solar production: the total and each array (e.g. Roof · Fronius and Wall · Victron MPPT), for the day, week, month or year shown.
- "Tomorrow: … kWh forecast ›" is shown all day on today's chart, not only after today's forecast has run out.
- Large totals use MWh from 1000 kWh and no decimals from 100 kWh.

## 0.2.5

- Safari: the battery charge bar, its reserve mark and the "reserve" label stayed in place in Chrome and Edge but drifted outside the card in Safari. WebKit misplaces positioned or transformed elements inside the scene's SVG cards; the bar is now painted with background layers and the label laid out with flexbox, so nothing inside the cards is positioned or transformed.
- The bottom bar no longer jumps when the mouse moves over the chart. The hour description that changes on hover has its own fixed-height line instead of sharing (and sometimes wrapping) the legend row.
- The version is shown under CLEVR ENERGY in the header.

## 0.2.4

- Replay and Now are blue like Play. Now shows the state: an outlined "● Live" with a green pulse while showing live readings, and a solid, softly glowing blue "Now" while previewing, replaying or viewing a forecast.

## 0.2.3

- Exported energy is green and imported energy light red: in the grid card totals, the per-phase bars (export green, import light red), the Grid exchange table (net coloured by sign) and the day summary under the chart.
- Larger text inside the scene's cards. They scale with the scene, so with the Home Assistant sidebar open (about 1180 px wide) the phase rows, the grid totals and the reserve label were about 8 px; they are now about 10–15 px.
- On phones the grid tile spans the full width so both totals fit; Home and Battery sit side by side.

## 0.2.2

- Grid card shows energy exported (left) and imported (right) under the phases. Tap that section to switch between today, this week (from Monday), this month and this year. Phones show the same in the grid tile.
- Grid exchange details list exported, imported and net energy for today, this week, this month, this year and all time.
- Totals come from the daily statistics of the grid counters selected in Home Assistant Energy; today counts completed hours.

## 0.2.1

- Forecast for the coming days: after today's forecast has run out, the chart offers "Tomorrow: 19.6 kWh forecast ›". The › arrow and the date picker now go forward to every day the forecast covers. A forecast day draws all 24 hours as dashed bars, plays like a replay, and the Solar card follows the scrubber with the forecast power. Grid, home and battery read "not forecast".
- Battery card always explains the battery: "Holding at reserve 95%" when idle at the ESS minimum, "Idle · 3.2 kWh above reserve", "Full", or the full/reserve time while it charges or discharges.
- The ESS reserve is easier to see: a thicker yellow mark with a "reserve 95%" label under the charge bar, and a solid yellow line across the battery graphic.
- Grid card shows L1, L2 and L3 import/export bars directly (scene and phones), not only in the Phases drawer.

## 0.2.0

Solar
- Two solar shades, like Home Assistant's Energy dashboard: the AC-coupled inverter (roof, e.g. Fronius) light gold, the MPPT (wall) deep amber. Used in the Solar card, the scene's flows, the hourly chart and the solar details.
- The hourly chart stacks each array's share of the solar energy used in the house.
- Forecast: faint dashed bars show the solar forecast for the rest of today. The source is the forecast linked in the Energy dashboard, otherwise Victron Remote Monitoring, otherwise another solar forecast integration (Forecast.Solar, Solcast, Open-Meteo). It can be chosen in the options.

Battery
- "Full at 14:20" or "Reserve 95% at 02:10", from the present power, the usable capacity and the ESS minimum SOC. Shown in the battery card, on phones and in the battery drawer.
- The ESS minimum SOC is marked on the battery graphic and on a charge bar in the battery card.

Day view
- Summary under the hourly chart: self-sufficiency, self-consumption, kWh imported and exported, and the grid balance in your currency when import and export prices are set in Payback.
- Replay any day: arrows and a date picker under the clock. Past days play from midnight to midnight with their recorded energy, battery SOC and sun path. The weather shown is today's.

Grid
- Phases: a new drawer with grid import/export and load per phase (L1, L2, L3), the spread between phases and the busiest phase. Opens from Grid exchange, House consumption and Components.
- Grid outage: when the grid is lost the header shows "Grid lost · running on battery · reserve in 3 h 10 m", the grid line turns red and dashed, and the grid card reads OFF. The signal comes from the Clevr Victron snapshot field `gc` when available, else from the optional "Grid connection sensor" in the options.

## 0.1.7

- New replay button next to Play: replays today from midnight up to now, then returns to live readings.
- On today's date, Play stops at the current time and returns to live instead of running into hours with no data. Play from live starts at midnight; play from a scrubbed time continues from there. Previews of other dates still play the whole day.

## 0.1.6

- Battery shows stored energy next to the percentage, for example "9.5 of 10 kWh", in the scene, on phones and in the battery drawer. The capacity is the "Usable battery capacity (kWh)" set in Clevr Victron's options, so the panels and Sky House always use the same value.
- The battery drawer shows the ESS minimum SOC and the energy usable above it.
- When live values are blank, the header says why: no GX data for a while, HA MQTT disconnected, or the Clevr Victron feed not updating. This happens for a few minutes after a Home Assistant restart, until the GX publishes again.

## 0.1.5

- Fixes a blank panel after upgrading. The browser could load the new main file together with old cached copies of the files it imports. Each release now serves all its files under its own versioned path (`/clevr_energy_static/<version>/`). The old `/clevr_energy_assets/` path still works for existing dashboard card resources.
- Previewing a time earlier in the current hour shows the live readings instead of dashes, because that hour has no completed statistics yet.

## 0.1.4

- Solar card shows the total next to each array (name, kW, share of the total), live and at the previewed time. On phones the Solar tile shows the same split and opens the solar details.
- Total solar production details show each array separately: power now (or at the previewed time), energy today and share of today. The hourly chart stacks the arrays in their own colours. Today's per-array energy comes from the Clevr Victron energy snapshot.
- Battery SOC in time previews uses 5-minute statistics, so it works from the sensor's first minutes and follows the scrubber more closely.

## 0.1.3

Requires clevr_victron 2.2.0-dev3 or later for battery SOC in time previews. Everything else works with earlier versions.

Behaviour
- Redraws only when an entity the panel shows changes (live snapshot, sun, weather, mapped power sensors). Unrelated Home Assistant state changes no longer redraw the scene. Battery history and payback are recomputed only when their inputs change.
- Live values all come from the Clevr Victron snapshot while it is fresh, so solar, home, grid and battery balance. Registered sensors are the fallback.
- Time previews show battery SOC from hourly mean statistics of the Clevr Victron battery SOC sensor (unique ID `<portal>_battery_soc`), or another battery sensor chosen in the options.
- The sky uses the weather entity's cloud cover, not only its condition.

Interface
- On narrow screens, or when the Home Assistant sidebar is hidden, the panel shows the Home Assistant menu button.
- While previewing another time, the Live tab reads "↺ Live" and returns to live readings.
- The sun's time and position label no longer hides under the Solar card.
- Solar, grid, battery and home lines dim when no power flows. Array badges dim at night.
- The hourly chart uses one scale above and below zero, so its labels show the real peaks.
- The Fronius inverter detail is reachable from the scene and from Components.
- Components and detail drawers no longer show the battery icon and battery tabs.
- With a drawer open, the time bar shrinks instead of being cut off.

Defaults and options
- New installs default to the generic house. The detailed house is now labelled "Flat-roof house with wall array". Existing choices are kept.
- New options: weather entity and battery SOC history sensor. Leave them empty for automatic selection.
- Array labels come from the GX inventory instead of fixed text.
- Removed fallbacks to installation-specific entity IDs. Payback amounts use the Home Assistant currency throughout.
