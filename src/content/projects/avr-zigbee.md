---
title: avr-zigbee
description: An open-source Zigbee 3.0 end-device stack for the 8-bit AVR chips with a built-in 802.15.4 radio, written from scratch in plain C.
status: active
started: 2026-12-04
added: 2026-12-05
cover: ../../assets/avr-zigbee/sparrow-panel.jpg
coverAlt: A panel of Sparrow 4.1 boards before they are separated, seen at an angle, with an ATmega128RFA1 chip in the centre.
links:
  - label: Source on GitHub
    href: https://github.com/dantudose/avr-zigbee
  - label: Design notes
    href: https://github.com/dantudose/avr-zigbee/blob/main/docs/ROADMAP.md
---

avr-zigbee is a Zigbee 3.0 sleepy end-device stack for the megaRF family: 8-bit AVR microcontrollers with an IEEE 802.15.4 radio on the same chip. A board with one of these chips can join an ordinary Zigbee hub as a standard device, for example a battery-powered temperature sensor.

It is written from scratch in plain C on avr-libc, with no vendor SDK. The only Zigbee stack these chips ever had was Atmel's closed-source BitCloud, which is no longer distributed for them. The code and its design notes are on GitHub at [dantudose/avr-zigbee](https://github.com/dantudose/avr-zigbee), under the MIT licence.

> This is version 0.1.0. It works end to end on one board and three hubs. It is not production code yet.

## At a glance

| Item | Detail |
| --- | --- |
| Chips | ATmega128RFA1, ATmega64/128/256RFR2, ATmega644/1284/2564RFR2 |
| Role | Zigbee 3.0 sleepy end device |
| Security | Network key, link-key exchange with the trust center, hardware AES |
| Size | About 38 KB of flash and 4.4 KB of RAM for a complete temperature sensor |
| Language | C on avr-libc, built as a PlatformIO library |
| Tested on | ATmega128RFA1 (Sparrow v4.2); the other six chips build but have not run yet |
| Licence | MIT |

![Diagram of the library's layers: the application on top, then the zed skeleton, then the Zigbee core with ZCL, ZDO, APS, NWK, MAC and the cryptography, which runs either on the chip layer for the megaRF chips or on a test harness on a PC.](../../assets/avr-zigbee/layers.svg "The layers of the library. The same core runs on the chip and, for testing, on a PC.")

## What it does

- **Joins a Zigbee 3.0 network:** association, the network key, and the link-key exchange that Zigbee 3.0 hubs require.
- **Answers the hub's interview:** descriptors, binding, attribute reads and writes, reporting configuration, Identify.
- **Reports attributes** to the hub, with minimum and maximum intervals and change thresholds.
- **Sleeps between polls,** timed by a 32.768 kHz crystal, and wakes the radio only when the stack needs it.
- **Keeps the network in EEPROM,** so a reset or a new firmware does not need a new pairing.
- **Rejoins by itself** when the hub is lost or restarted, and follows network key updates.

It does not do routing or coordination, install-code joining, or firmware downloads over the air.

## Hubs

| Hub | Result |
| --- | --- |
| Samsung SmartThings | Works: temperature and battery, with the `SMARTTHINGS_HUMIDITY` build option |
| Home Assistant (ZHA), SONOFF ZBDongle-E | Works: temperature, battery and Identify |
| Zigbee2MQTT, SONOFF ZBDongle-E | Works: temperature, battery and Identify |
| Tuya gateways | Not tried yet |

## Using it

An application describes its device and hands it to the library. The repository's `examples/temperature_sensor` is a complete sensor to start from.

```c
#include "zed.h"
#include "device.h"

static uint32_t task(void)             /* runs whenever the device is awake */
{
    sensor.temperature = read_my_sensor();     /* 0.01 °C; reporting picks up changes */
    return 10000;                      /* sleep up to 10 s before the next call */
}

int main(void)
{
    static const zed_app_t app = {
        .device = &sensor_device,
        .name = "my sensor",
        .task = task,
    };
    zed_run(&app);                     /* joins, sleeps, rejoins; never returns */
}
```

The repository also holds the tools that were used to build it:

- **A sniffer:** firmware that turns a second board into an 802.15.4 packet sniffer, and a Python program that decodes Zigbee traffic live and saves captures for Wireshark.
- **Host tests:** the Zigbee core also builds on a PC, where several hundred checks run in seconds.
- **A build script** that compiles every example for all seven chips.

## Boards

It was developed on the Sparrow, a wireless sensor node I designed around the ATmega128RFA1. A generic board file covers any other megaRF board, and adding a board is one small header file. If you have a board with one of these chips, I would like to hear whether it works.
