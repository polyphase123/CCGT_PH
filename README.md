# CCGT PH

Run a combined-cycle gas power plant in your browser: https://polyphase123.github.io/CCGT_PH/

One gas turbine, one steam turbine, one shaft, about 270 MW net at 30 °C. Built after one of the four units of the Santa Rita plant in Batangas, Philippines: a Siemens V84.3A single-shaft block with seawater cooling. The simulator's values are model values. The Plant record page shows the real plant. The heat rate is shown live.

Developed by Engr. Franz Xyrlo Tobias, PEE.

## What you can do

- Start, load, trip and stop the unit, by sequencer or by hand.
- Look inside the machines in 3D and follow air, gas, steam and water.
- Open 15 machines, from the condenser to the generator breaker, with named parts and live water levels, valves and dampers.
- Sit in the control room. Every screen is live, and the push buttons and hand switches work.
- Watch the camera move in when somebody works on a fault.
- See the gas coast: FSRU BW Batangas, an LNG carrier, the PHLNG terminal, the Malampaya platform, pipeline and onshore plant, with Santa Rita, San Lorenzo and San Gabriel around you. Choose the LNG share and stop a supplier.
- See the plant's situation today, contract, gas and market, and run six of those days.
- Read the real plant's record from October 2025 to November 2026: output, fuel, heat rate and cost by month, from Meralco's filings to the ERC and its website. Then run the unit like that month.
- Follow the mid-merit gas auction: ERC GAT prices, draft fuel cost caps and a live settlement for the running plant.
- Meet 29 people who walk their rounds. Tap them, send them, or walk as one of them.
- Start 28 faults and 5 emergencies, then send the crew or walk there yourself.
- Follow 11 exercises, or play a three-hour shift in about nine minutes.
- Point at any value or button to read what it means, also in plain words.

It works on laptops, tablets and phones. Nothing to install. Your save stays in your browser.

## Run it on your computer

Download the folder and open `index.html`.

## The model

Real-time physics in `js/model.js`: gas turbine, three-pressure reheat HRSG, steam turbine with clutch, condenser, seawater cooling, generator, Luzon grid, controls and 30 protection channels. Saturated steam follows IAPWS-IF97. Other steam properties are fits.

| Item | Published | This model |
|---|---|---|
| Pressure ratio, V84.3A | 16.6 | 16.5 |
| Gas turbine efficiency | 38 % | 38.6 % |
| Exhaust temperature | 567 °C | 562 °C |
| Net efficiency | 57 to 58 % | 56.8 % |
| Fuel per kWh, HHV, plant at 629 to 801 MW, monthly records | 7,290 to 7,514 Btu | 7,125 to 7,472 Btu |
| Seawater, whole plant | 19 m³/s | 4 x 4.8 m³/s |

The model is simplified. Trip limits and sequence steps are typical values, not the maker's settings. Prices and salaries are invented. Sources and limits are on the Guide page.

## Tests

    node tests/physics.js

`tests/ui.py` and `tests/walk.py` need Python and Playwright.

## Notes

This is an independent project for learning. It is not made, approved or sponsored by Siemens Energy or any plant owner. Company names and product names belong to their owners. Do not use it to operate or design real equipment.

Uses [three.js](https://threejs.org) (MIT) and IBM Plex (SIL OFL). Licences are in `vendor/`.
