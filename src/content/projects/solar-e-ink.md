---
title: Solar E-Ink
description: A solar-powered e-paper desk clock built around the nRF54L15. It switches itself off between updates and redraws only what changed.
status: active
started: 2026-11-12
added: 2026-12-12
cover: ../../assets/solar-e-ink-build/project-cover.jpg
coverAlt: A white 3D-printed frame on a small stand, holding an e-paper screen that shows the time, the date, the temperature and the humidity.
links:
  - label: Source on GitHub
    href: https://github.com/dantudose/Solar-E-Ink-nRF54
  - label: Schematic (PDF)
    href: https://github.com/dantudose/Solar-E-Ink-nRF54/blob/main/Hardware/solar_eink_rev_i_schematic.pdf
---

Solar E-Ink is a desk clock with an e-paper screen on the front and a solar panel for a back. It shows the time, the date, the temperature and the humidity.

The board is off almost all the time. Once a minute a real-time clock wakes it, it redraws only the pixels that changed, and it cuts its own power again about 1.8 seconds later. In between it draws about 3 µA from the battery.

The schematic, the board, the firmware and the case were designed with an AI and reviewed, corrected and built by me. The two articles in the log below tell that story. The design files and the firmware are on GitHub at [dantudose/Solar-E-Ink-nRF54](https://github.com/dantudose/Solar-E-Ink-nRF54), under the GPL v3.

![The back of the device on its stand: the solar panel fills the whole back of the case.](../../assets/solar-e-ink-build/assembled-back.jpg)
![A rendering of the inside of the case with the solar panel removed, showing the board, the battery and the two bars that hold the board down.](../../assets/solar-e-ink-build/render-inside.jpg "The solar panel is the back of the case. Behind it: the board, the battery in its cut-out, and two printed bars that keep the board down.")

## At a glance

| Subsystem | Spec |
| --- | --- |
| Processor | Nordic nRF54L15, with a 2.4 GHz chip antenna |
| Display | Waveshare 4.2" e-paper, 400 × 300, black and white |
| Power | SPV1050 harvester charging a single Li-Po cell from a 5 V solar panel or from USB-C |
| Power gating | TPL5111 wake timer switching an RT6160A 3.3 V buck-boost regulator |
| Wake sources | RV-3032 real-time clock alarm, the wake timer, three buttons |
| Frame memory | MB85RS256B FRAM, which keeps the last frame while the power is off |
| Sensor | SHT41 temperature and humidity |
| USB | CP2102N serial bridge: console and firmware updates through a bootloader |
| Board | Four layers, 1.0 mm, 171 parts, assembled by JLCPCB |
| Software | Zephyr, built with the nRF Connect SDK |

The battery rail is always on and feeds only the harvester, the wake timer, the clock and the buttons. Everything else, the processor included, hangs on the 3.3 V rail that the wake timer switches. The display and the FRAM share an SPI bus, so the firmware can load the last frame, compare it with the new one, and drive only the pixels that differ.

![Block diagram of the board: solar panel and USB-C feed a harvester and the battery; a wake timer switches the 3.3 V rail of the nRF54L15, which connects to the e-paper display and the FRAM over SPI, to the sensor, the clock and the regulator over I2C, and to a USB-UART bridge.](../../assets/solar-e-ink-build/hardware-diagram.svg "Hardware block diagram.")

## Measured

| | |
| --- | --- |
| Current between updates | about 3 µA |
| One update on battery | about 1.8 s powered |
| Charging | 10 mA into the battery with a bright LED lamp 10 cm from the panel |

## Project areas

- **[Hardware](https://github.com/dantudose/Solar-E-Ink-nRF54/tree/main/Hardware)** — schematic and four-layer board in EAGLE 9 format, PDFs, the BOM and the JLCPCB assembly files.
- **[Software](https://github.com/dantudose/Solar-E-Ink-nRF54/tree/main/Software)** — Zephyr firmware: the clock, the bring-up tests, and the tool that updates it over USB-C.
- **[Mechanical](https://github.com/dantudose/Solar-E-Ink-nRF54/tree/main/Mechanical)** — the 3D-printed case, its magnetic stand and the hold-down bar, as STEP and STL.
- **[Images](https://github.com/dantudose/Solar-E-Ink-nRF54/tree/main/Images)** — photos, renders, board plots and the firmware's screens.
