# Clevr Energy · Sky House

**An animated energy dashboard for Home Assistant and Victron solar systems.**

Sky House draws your home as a small isometric scene: the sun moves across the sky at its real position, the weather changes the sky, and animated flows show where every watt goes, from your solar panels to the battery, the house and the grid. Underneath, a chart shows the whole day, week, month or year, with the solar forecast for the hours still to come.

It runs as a sidebar panel in Home Assistant, with an optional dashboard card. It is free to use.

<p align="center"><img src="docs/images/day-timelapse.webp" alt="A day in Sky House: night, sunrise, midday, sunset and night again, with the chart playing along" width="100%"></p>

> [!IMPORTANT]
> Sky House needs the **Clevr Victron** integration (`clevr_victron`), which reads your Victron GX. It is part of the [Clevr Energy Display](https://victron.display.solar/); its source code is in **[clevrhouse/solar-panel](https://github.com/clevrhouse/solar-panel)**. Copy its [`clevr_victron`](https://github.com/clevrhouse/solar-panel/tree/main/Guition-4inch-panel/home-assistant/custom_components/clevr_victron) folder into `custom_components`, the same way as `clevr_energy`. See [Installation](#installation).

> [!NOTE]
> Sky House is an independent project. It is not an official Victron Energy product. The screenshots on this page use sample data.

## Contents

- [Features](#features)
- [Requirements](#requirements)
- [Installation](#installation)
- [Setup](#setup)
- [Using Sky House](#using-sky-house)
- [Dashboard card](#dashboard-card)
- [Where the numbers come from](#where-the-numbers-come-from)
- [Troubleshooting](#troubleshooting)
- [Changelog](#changelog)

## Features

<p align="center"><img src="docs/images/hero.webp" alt="Sky House: a flat-roof house with roof and wall solar arrays, live energy cards and the day chart" width="100%"></p>

- **Live scene of your home.** Solar, home, battery and grid power with animated flows, from the live Victron GX feed.
- **Your PV arrays where they really are.** Up to six arrays on the roof, the walls, a ground mount or carport, a fence, or the back of the house. Each array has its own shade of yellow, its own flow and its own detail view.
- **Real sun and sky.** The sun follows its true azimuth and elevation, with sunrise and sunset marks. The sky follows the time of day and your weather entity: clouds, rain, fog and snow, including a snowy roof.
- **Battery at a glance.** State of charge, stored kWh of your capacity, the ESS reserve marker, and when the battery will be full or reach its reserve.
- **Grid in detail.** Import or export now, each phase on three-phase systems, and exported vs. imported energy for today, this week, this month or this year. A grid outage is shown clearly.
- **Day chart with forecast.** Hour by hour: solar used at home (split by array), battery, grid, and what was stored or exported. The rest of the day shows the solar forecast. Tomorrow's forecast is one tap away.
- **Week, month and year views**, and any past day replayed hour by hour.
- **Statistics box.** Solar, self-sufficiency, self-consumption, imported, exported and grid balance in your currency, compact until you open it.
- **Savings, year against year.** What solar and the battery saved this month or this year, next to the same days last year, with every array compared too.
- **Battery history and payback.** Charge and discharge history. Payback for your solar and your battery, tracked separately, each with its own cost and break-even date.
- **Christmas season.** From 1 December to 10 January: fir trees you light up one by one, warm-white fairy and icicle lights on the house, and coloured bulbs on the power lines.
- **Fast.** The last data is kept in the browser, so the panel draws at once and refreshes in the background.
- **Local.** Sky House reads only from your Home Assistant. It needs no cloud account of its own.

## Requirements

| What | Notes |
| --- | --- |
| **Home Assistant 2025.4 or newer** | Developed and tested on 2026.6. |
| **A Victron GX device** | Cerbo GX, Ekrano GX or another Venus OS device, with MQTT enabled and connected to the broker Home Assistant uses. |
| **Clevr Victron (`clevr_victron`)** | **Required.** The Home Assistant integration of the [Clevr Energy Display](https://victron.display.solar/). Source code: [clevrhouse/solar-panel](https://github.com/clevrhouse/solar-panel). Install it as described [below](#1-install-clevr-victron) and finish its GX discovery. Sky House reads its live snapshot, its sensors and its device plan. For the battery's state of charge in replays, use clevr_victron 2.2.0 or later. |
| Home Assistant **Energy dashboard** *(recommended)* | Configure grid, solar and battery there. Sky House uses the same long-term statistics for its charts and totals. |
| A **weather** integration *(optional)* | For clouds, rain, fog and snow in the sky. Any `weather.*` entity works. |
| A **solar forecast** *(optional)* | Victron Remote Monitoring, Forecast.Solar, Solcast or Open-Meteo Solar Forecast, preferably the one linked in the Energy dashboard. |

Sky House is built for Victron systems read through Clevr Victron: single- or three-phase, with or without AC-coupled PV inverters such as a Fronius, and with one or more MPPT solar chargers. Other power and energy sensors (for example a non-Victron inverter or a Shelly) can be added to a PV array.

## Installation

Sky House needs two folders in your Home Assistant `custom_components` folder: `clevr_victron` and `clevr_energy`.

```
config/
└── custom_components/
    ├── clevr_victron/    ← from clevrhouse/solar-panel
    └── clevr_energy/     ← from this repository
```

### 1. Install Clevr Victron

1. Enable **MQTT** on your Victron GX and connect it to the MQTT broker that Home Assistant uses.
2. Download [clevrhouse/solar-panel](https://github.com/clevrhouse/solar-panel) (**Code → Download ZIP**).
3. Copy the folder [`Guition-4inch-panel/home-assistant/custom_components/clevr_victron`](https://github.com/clevrhouse/solar-panel/tree/main/Guition-4inch-panel/home-assistant/custom_components/clevr_victron) into the `custom_components` folder of your Home Assistant configuration directory. Create that folder if it does not exist yet.
4. Restart Home Assistant, add **Clevr Victron Panel** under **Settings → Devices & services → Add integration**, and let it find your GX devices.

More about the Clevr Energy Display and Clevr Victron: [victron.display.solar](https://victron.display.solar/).

### 2. Install Sky House

#### With HACS (custom repository)

1. In Home Assistant, open **HACS**, then the **⋮** menu → **Custom repositories**.
2. Paste the URL of this repository, choose the type **Integration**, and select **Add**.
3. Search HACS for **Clevr Energy · Sky House**, open it, and select **Download**.
4. Restart Home Assistant.

#### Manually

1. Download this repository (**Code → Download ZIP**) or the archive from the latest release.
2. Copy the folder `custom_components/clevr_energy` into the `custom_components` folder of your Home Assistant configuration directory, next to `clevr_victron`.
3. Restart Home Assistant.

### Upgrading

Install the new version the same way, then restart Home Assistant and reload the browser page. Your settings, PV arrays and payback inputs are kept. Each release serves its files from its own versioned folder, so browsers never mix old and new files. If you use the [dashboard card](#dashboard-card), update its resource URL to the new version number.

## Setup

### 1. Add the integration

Open **Settings → Devices & services → Add integration** and choose **Clevr Energy · Sky House**. With one Clevr Victron installation, it is added immediately. With several GX installations, choose the one to show.

A **Clevr Energy** item appears in the sidebar.

### 2. Add your PV arrays

On the integration page (**Settings → Devices & services → Clevr Energy · Sky House**), choose **Add PV array** for each group of panels, up to six.

<p align="center"><img src="docs/images/setup-add-pv-array.png" alt="The Add a PV array dialog: name, place on the house, Victron GX devices and other sensors" width="420"></p>

| Field | What to enter |
| --- | --- |
| **Name** | Shown on the scene, in the charts and in the totals, for example *Roof*, *East roof* or *Carport*. |
| **Place on the house** | **Roof**, **Left wall**, **Right wall**, **Back of the house**, **Ground mount / carport** or **Fence**. Each place holds one array. |
| **Victron GX devices** | The PV inverters (such as a Fronius) and MPPT solar chargers that Clevr Victron found on your GX. Tick every device that belongs to this array. A device can belong to one array only. |
| **Other power sensors** | Optional. Any other power sensor of this array, such as a non-Victron inverter or a Shelly. It is added to the live reading. |
| **Other energy sensors** | Optional. Total energy sensors (kWh) of this array, for the charts and daily totals. GX devices bring their own. |

Edit or delete an array later from the **⋮** menu next to it on the integration page.

> [!TIP]
> Without any PV array, Sky House detects a layout automatically: an AC-coupled inverter such as a Fronius on the roof, and the Victron MPPTs on the left wall. As soon as you add one array, only the arrays you added are shown, so add all of them.

The back of the house is not visible in the drawing. An array placed there is shown as a label, with its power arriving over the roof. Live power is measured per GX device, so two strings on the same MPPT cannot be shown as separate arrays.

### 3. Options (optional)

Select the **gear icon** on the integration page to change how Sky House looks and where it reads from.

<p align="center"><img src="docs/images/setup-options.png" alt="The Sky House display options dialog" width="420"></p>

| Option | Effect |
| --- | --- |
| **Roof shape** | **Pitched roof** (a gable house with one roof face in view) or **Flat roof** (a flat-roof house with tilted panel rows). |
| **Weather entity** | The weather shown in the sky. Leave empty to use the first available weather entity. Its cloud cover sets how cloudy the sky looks. |
| **Battery SOC history sensor** | Leave empty to use the Clevr Victron battery SOC sensor. Choose another battery sensor with long-term statistics if it holds older history. |
| **Grid connection sensor** | Leave empty to use Clevr Victron. Otherwise choose a sensor that reads 1/on while the grid is connected and 0/off when it is lost. |
| **Solar forecast** | Shown as faint bars for the rest of today. **Automatic** uses the forecast linked in the Energy dashboard, then Victron Remote Monitoring, then other solar forecast integrations. |
| **Seasonal decorations** | **Automatic** shows the Christmas decorations from 1 December to 10 January. **Always on** or **Off** overrides the date. |
| **Show weather and date preview controls** | Adds controls to preview any weather and the solstice or equinox sun path. Useful for demos. |

## Using Sky House

### The scene

<p align="center"><img src="docs/images/pitched-six-arrays.webp" alt="A pitched-roof house with six PV arrays: roof, both walls, back of the house, a ground mount and a fence" width="100%"></p>

The cards show what is happening now:

| | |
| --- | --- |
| <img src="docs/images/solar-card.png" alt="Solar card with the total and each array" width="400"> | **Solar.** Total PV power, with each array's power and share beside it. Each array on the house also has a label with its live power. |
| <img src="docs/images/grid-card.png" alt="Grid card with phases and today's exported and imported energy" width="220"> | **Grid.** Import (+) or export (−), each phase on three-phase systems, and today's exported (green) and imported (light red) energy. Tap the totals to switch between today, this week, this month and this year. |
| <img src="docs/images/battery-card.png" alt="Battery card with state of charge, reserve marker and forecast" width="220"> | **Battery.** State of charge and stored energy, the reserve marker from your ESS minimum, charging or discharging power, and when it will be full or reach its reserve. |

The **Home** sign on the house shows consumption. Select any part of the scene (the sun, an array, the inverter, the house, the grid or the battery) to open its details. The **Components** button lists them all. The weather chip in the header shows the current condition and temperature. Select it to open Home Assistant's own forecast.

The sky follows the clock and the weather:

| | | |
| --- | --- | --- |
| <img src="docs/images/dusk.webp" alt="Dusk"> | <img src="docs/images/night.webp" alt="Night"> | <img src="docs/images/snow.webp" alt="Snow"> |
| Dusk | Night | Snow |

If the grid goes down, Sky House shows it on the grid card, on the power line and in the header:

<p align="center"><img src="docs/images/grid-outage.webp" alt="Grid outage: the grid card shows OFF and the house runs on the battery" width="80%"></p>

### The chart

The bar at the bottom shows today hour by hour. Bars above the line are what the home used: solar (in each array's colour), battery and grid. Bars below the line are what was stored in the battery or exported. Dashed bars are the solar forecast for the hours to come.

<p align="center"><img src="docs/images/chart-highlight.png" alt="Bottom chart with the Wall array highlighted" width="100%"></p>

- **Point at a bar** to see that hour, day or month in detail: what went into the home from each array, the battery and the grid, what was stored or exported, solar produced per array and energy imported. Each line has the bar's colour square. Hours still to come show the solar forecast.
- **Point at a legend key** (an array, Battery, Grid or Forecast) to highlight that part in every bar. On a touch screen, tap it to keep it highlighted.
- **Select or drag in the chart** to see the scene at that hour. **▶** plays the day; **↺** replays it from midnight. **Live** (or **Now**) returns to the present.
- **‹ date ›** opens any past day. Select the date to pick one from a calendar.
- **Today: … kWh forecast** is the forecast for the whole day. It shows from midnight until no more sun is expected.
- **Tomorrow: … kWh forecast ›** jumps to tomorrow's forecast. It is most useful in the evening.
- **Day / Week / Month / Year** shows longer periods. Select a bar to open that day or month.

<p align="center"><img src="docs/images/chart-hover.png" alt="Pointing at the 10:00 bar shows where that hour's energy came from and went" width="100%"></p>

<p align="center"><img src="docs/images/chart-month.png" alt="Month view of the chart" width="100%"></p>

A replayed hour shows the scene as it was, including the battery's state of charge:

<p align="center"><img src="docs/images/replay.webp" alt="Replaying 10:00 of the current day" width="80%"></p>

### The statistics box

The box in the top right shows the period's solar energy and self-sufficiency. Its button opens the full summary: every array, self-sufficiency, self-consumption, imported, exported and the grid balance in your currency. While it is open, pointing at an hour in the chart shows that hour's figures. Your browser remembers whether you left it open.

| Compact | Open |
| --- | --- |
| <img src="docs/images/stats-box-compact.png" alt="Statistics box, compact" width="380"> | <img src="docs/images/stats-box.png" alt="Statistics box, open" width="380"> |

### Details, battery history and payback

| | |
| --- | --- |
| <img src="docs/images/solar-drawer.webp" alt="Total solar production drawer"> | **Total solar production.** Today's energy per array, the forecast still to come, and production hour by hour. |
| <img src="docs/images/battery-history.webp" alt="Battery history"> | **Battery** (header). Energy charged and discharged by day, month, year, all years or a custom range, from Home Assistant's long-term statistics. |
| <img src="docs/images/payback.webp" alt="Payback with separate solar and battery cards"> | **Payback** (header). Solar and battery are tracked separately; pick one from the two cards at the top. **Solar** is compared with having no panels: solar used in the home saves the import price, solar exported or stored in the battery earns the export credit. **Battery** is compared with the same system without it: imports avoided, minus lost export credit and the cost of grid charging. Nothing is counted twice. Enter each one's cost and commissioning date and your tariffs; **Save assumptions** keeps them in Home Assistant (administrator only). |

#### Savings compared with last year

**Savings** (header) shows what solar and the battery saved in a month or a year, compared with having neither. The total is split into solar used directly, energy that went through the battery, and export credit, valued at the Payback tariff of each day.

<p align="center"><img src="docs/images/savings.png" alt="Savings in 2026 next to 2025: total saved, a chart by month and a table with solar, each array, home use, import and export" width="640"></p>

- The chart puts each day or month beside the same one a year earlier. Select a line in the table to chart it, and a month in the year view to open it.
- A period in progress counts completed days only and is compared with the same days of last year. Days that are missing from either year are left out of the change.
- If one PV array falls clearly behind the others compared with last year, a note points it out. Dirt, shade or a fault can be the reason. Single months are judged from April to September only.

#### Solar installed in two steps

If you added panels or an inverter later, track both parts on their own. In Payback, select **Solar** and enter the cost and commissioning date of the first system. **+ Add an upgrade** then appears. Enter what the upgrade cost, its date, and which PV arrays it added. Each system gets its own savings, recovered cost and break-even, and the figures at the top show both together. Leave the battery out of the upgrade's cost, because it has its own payback.

<p align="center"><img src="docs/images/payback-upgrade.png" alt="Payback for an initial solar system and a later upgrade, each with its own cost, date and break-even" width="640"></p>

- Each day's own use, export and storage are divided between the two systems in proportion to what each produced that day.
- If a system is older than Home Assistant's records, the energy it made before them is read from the inverter's total counter and valued at your tariffs, using the same mix of own use and export as the recorded days. Type another value to replace it, or 0 to leave it out.
- With only one PV array, enter the upgrade's share of production instead.

#### Battery capacity added later

The battery has the same **+ Add an upgrade** button once its cost and commissioning date are entered. Enter what the added capacity cost, its date, how many kWh it added and the total capacity now. Both parts charge and discharge through one meter, so from the upgrade's date on the savings are divided by capacity: adding 5 kWh to reach 15 kWh gives the upgrade a third. That split is an estimate; the battery's total savings stay the same.

#### Tariffs that change over the years

Electricity prices change, so Payback takes a list of **tariff periods**. Each has an import tariff, an export credit and an optional price for grid charging (empty means the same as import). When your prices change, select **+ New tariff period**: the current period ends (yesterday by default, change the date as needed) and a new one starts with the same prices for you to edit. Tariffs are shared by solar and battery. Each period shows the saving it produced for the section you are viewing.

Every recorded day is valued at the prices in force on that day. The break-even estimate applies your current prices to the last 365 days of recorded energy (or to the average so far, with less than a year). The **Grid balance** in the statistics box also uses the tariff of each day.

Until the battery cost and tariffs are entered, the battery card shows **Set up payback →**. Until either solar or battery payback is set up, the **Payback** tab has a small yellow dot, so it is easy to find.

Money is shown in your Home Assistant currency. To use another, such as EUR or USD, pick it under **Currency** in Payback.

<p align="center"><img src="docs/images/payback-tariffs.png" alt="Tariff periods in Payback" width="640"></p>

**Where your solar went** splits the solar payback into solar used in the home, exported to the grid and stored in the battery, with what each earned.

<p align="center"><img src="docs/images/payback-solar.png" alt="Where your solar went, in the solar payback" width="640"></p>

### Christmas season

From 1 December to 10 January the trees become fir trees and the power lines carry coloured bulbs instead of moving dots. Select a tree to light it up with warm-white lights, baubles and a star, or select the light string along the house edges to switch on its fairy lights and icicles. Each tree and the house are switched on their own, and the lights glow at night. The decorations are warm white, so the coloured bulbs on the power lines always mean power flowing. Your browser remembers which ones are on. To show the decorations all year or never, change **Seasonal decorations** in the [options](#3-options-optional).

<p align="center"><img src="docs/images/christmas.webp" alt="Sky House at night in December: the house outlined with warm-white fairy and icicle lights and two lit Christmas trees" width="100%"></p>

### On a phone

<p align="center"><img src="docs/images/phone.webp" alt="Sky House on a phone" width="300"></p>

On narrow screens the cards become tiles under the scene, and the chart and statistics follow below.

## Dashboard card

The sidebar panel is added automatically. To show Sky House on one of your dashboards as well:

1. Open **Settings → Dashboards → ⋮ → Resources** and add a **JavaScript module** with the URL:
   ```
   /clevr_energy_static/0.8.3/clevr-sky-house.js
   ```
   Use the version number of the release you installed. Update it after each upgrade.
2. Add a **Manual** card to a dashboard:
   ```yaml
   type: custom:clevr-sky-house-card
   ```

A full-width panel view or a wide section gives the scene the most room.

## Where the numbers come from

| Reading | Source |
| --- | --- |
| Live power | The Clevr Victron live snapshot from the GX, with Clevr Victron's sensors as a fallback. |
| PV arrays | The GX devices and sensors chosen for each array. When an array holds every PV inverter (or every MPPT) and nothing else, its live power comes from the same GX aggregate as the total, so the flows balance. |
| Hourly and daily energy | Home Assistant long-term statistics: the grid, solar and battery sources of the Energy dashboard, then Clevr Victron's counters. |
| Battery capacity and reserve | Clevr Victron's battery capacity setting and the GX's ESS minimum state of charge. |
| Battery state of charge in replays | Five-minute statistics of the Clevr Victron battery SOC sensor, or the sensor chosen in the options. |
| Sun and weather | `sun.sun` for the sun position, and the chosen weather entity for the sky. Replays show the current weather. |
| Solar forecast | The forecast linked in the Energy dashboard, else Victron Remote Monitoring, else another installed solar forecast integration. |

Signs follow the GX: positive grid power is import, and positive battery power is charging. The split of solar into the home, the battery and the grid in each hour is calculated from the energy counters, so it is an estimate.

## Troubleshooting

**"Set up Clevr Victron Panel and finish its GX discovery before adding Sky House."**
Copy [`clevr_victron`](https://github.com/clevrhouse/solar-panel/tree/main/Guition-4inch-panel/home-assistant/custom_components/clevr_victron) from [clevrhouse/solar-panel](https://github.com/clevrhouse/solar-panel) into `custom_components`, restart, add **Clevr Victron Panel** and let it find your GX, then add Sky House again. See [Install Clevr Victron](#1-install-clevr-victron).

**No live numbers after a restart.**
The GX can take a few minutes to publish again after Home Assistant or the broker restarts. The header shows *No GX data for N min* until it does.

**The chart or totals stay empty.**
Configure grid, solar and battery in the **Energy dashboard** and give the Recorder time to collect an hour of statistics. Long-term statistics start when a sensor is first recorded.

**Arrays not split in the chart.**
Each array needs an energy counter (kWh). GX devices have one; for other sensors, add an energy sensor to the array.

**The panel looks out of date after an upgrade.**
Restart Home Assistant after copying the new files, then reload the page. If you use the dashboard card, update its resource URL to the new version.

## Changelog

See [CHANGELOG.md](CHANGELOG.md).
