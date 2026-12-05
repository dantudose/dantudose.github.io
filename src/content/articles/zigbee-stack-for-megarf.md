---
title: Fifteen years later, my sensor nodes speak Zigbee
description: I built these wireless nodes during my PhD and never had an open Zigbee stack to run on them. An AI wrote one from scratch, and it joined a real hub in under two hours.
date: 2026-12-05
tags: [ai, zigbee, opensource]
project: avr-zigbee
---

More than fifteen years ago, as part of my PhD research, I designed a small wireless sensor node and named it Sparrow. It is built around the ATmega128RFA1, an 8-bit AVR microcontroller with a 2.4 GHz IEEE 802.15.4 radio on the same chip.

![A small green circuit board labelled Sparrow 4.1, with a square microcontroller in the middle and a row of tiny sensors along one edge. It is plugged into a larger green board labelled Sparrow Nest, which has a USB cable attached.](../../assets/avr-zigbee/sparrow.jpg "An original Sparrow, version 4.1, with its sensors, sitting on its USB programming dock. The boards in this article are a later revision, 4.2: the same chip, no sensors, and a single AA battery.")

That radio is the one Zigbee uses. So in principle a Sparrow could join any Zigbee hub and show up next to the light bulbs and the door sensors. In practice it never did, because there was never an open-source Zigbee stack for this chip. Atmel had one, BitCloud, but it was closed source, it shipped as binary libraries, and it is no longer distributed for this family. My nodes spoke their own protocols to each other and to nothing else.

When AI coding tools arrived, this became my test question: can one of them write a Zigbee stack from scratch, one that actually works with a real hub?

The first time I tried was last year. After a few unsuccessful attempts, I gave up. I tried again now, a year and a half later, and it worked almost immediately. One hour and 49 minutes after my first prompt, a Sparrow was listed in my SmartThings app as a sensor.

It took another day to turn that into something less buggy and more reliable, to test it with other gateways, and to package it. The result is [avr-zigbee](https://github.com/dantudose/avr-zigbee), an MIT-licensed Zigbee 3.0 end-device library for the whole megaRF family of chips.

## The attempt that failed

The first attempt never put a frame on the air.

The AI did what a sensible engineer would do first: it looked for an existing stack to port. BitCloud was the realistic candidate, and it could not be downloaded any more. The fallback was FreakZ, an old open-source stack, which has no Zigbee security at all. A modern hub will not talk to a device that cannot decrypt the network key, so that was a dead end too.

What I had at the end was a folder of feasibility notes, a roadmap and a half-finished port that had never been compiled into firmware. That is when I gave up.

## Listen first

This time the AI was Claude (model Opus 5.5), running in Claude Code inside VS Code. My first prompt said that I had a few Sparrow nodes, no Zigbee stack, and a cheap commercial temperature sensor that already worked with my hub. It went out at 22:42 on 4 December.

![Pinout diagram of the Sparrow v4.2: a narrow green board with the microcontroller in the middle, a micro USB connector and a reset button at one end, and two rows of header pins labelled with their digital, analog, serial and power functions.](../../assets/avr-zigbee/sparrow-v42-pinout.png "The Sparrow v4.2, the board this stack was written on: the ATmega128RFA1, a USB serial port, and every pin brought out to two headers.")

Its first move surprised me. It did not start on the stack. It started on a sniffer.

It wrote firmware that turns one Sparrow into an 802.15.4 packet sniffer, and a Python program that decodes the traffic live and saves captures for Wireshark. Then it asked me to pair the commercial sensor with the hub while the sniffer listened.

![Diagram of the test bench: a commercial sensor and a Sparrow running the new stack both talk to the Zigbee hub by radio, a second Sparrow running sniffer firmware hears both links, and both Sparrows connect to a Mac over USB.](../../assets/avr-zigbee/bench.svg "The bench. One Sparrow runs the sniffer and hears everything the hub exchanges, first with the commercial sensor and later with the Sparrow that runs the new stack.")

A Zigbee hub sends the network key to a joining device encrypted with a well-known default key. A sniffer that hears the join can therefore learn the network key and decrypt everything that follows. An hour after my first prompt, the AI had the complete pairing of a working sensor, decrypted, frame by frame: what the hub asks, in what order, how fast, and what it expects back.

That capture became the specification. The AI wrote the cryptography in C and checked it against all 646 encrypted frames in the capture. When it built its own join frames, it compared them byte for byte with the ones the commercial sensor had sent. Zigbee's documents run to thousands of pages, and a sleepy sensor needs only a small part of them. The capture showed exactly which part.

My own role was modest. I plugged boards in, pressed "Add device" in the app, and reported what the app showed. I also managed to give it the wrong schematic files for my own board, twice.

## Two hours to a sensor in the app

The AI split the work into milestones and asked me to pair the node after each one. The times come from the session log.

| After the first prompt | What worked |
| --- | --- |
| 1:01 | The commercial sensor's pairing captured and decrypted |
| 1:16 | AES and the Zigbee cryptography pass their tests on the board, using the chip's hardware AES |
| 1:26 | The Sparrow associates with the hub and receives the network key |
| 1:37 | A complete Zigbee 3.0 join, including the link-key exchange, in 5.6 seconds |
| 1:49 | The hub's interview answered: the node appears in the app |
| 2:08 | Periodic reports: the values in the app update by themselves |
| 2:47 | The network is saved in EEPROM, the node sleeps between polls, and it rejoins by itself after I power-cycle the hub |

A join is a fixed conversation, and the hub is strict about its order and its timing.

![Sequence diagram of a Zigbee 3.0 join. The Sparrow sends a beacon request and gets a beacon, associates and gets a short address, receives the network key, announces itself, exchanges a link key in four messages, answers the hub's interview, and then sends reports.](../../assets/avr-zigbee/join-sequence.svg "What a Zigbee 3.0 hub expects from a new sensor. The node sleeps most of the time, so every message from the hub waits until the node asks for it.")

This is the same join as the sniffer shows it. The addresses are changed and the keys are removed.

```text
28.271  -67dBm  aa:..:01 -> 0x0000   AssocReq cap=0x80 (RFD, battery, sleepy)
28.769  -87dBm  hub -> aa:..:01      AssocRsp short=0x1a2b status=success
29.024  -86dBm  0x0000 -> 0x1a2b     APS-SEC[ZigBeeAlliance09]  TransportKey: network key
29.092  -69dBm  0x1a2b -> 0xfffd     Device_annce
29.665  -67dBm  0x1a2b -> 0x0000     RequestKey: link key
29.939  -87dBm  0x0000 -> 0x1a2b     TransportKey: link key
30.011  -68dBm  0x1a2b -> 0x0000     VerifyKey
33.008  -70dBm  0x1a2b -> 0x0000     VerifyKey (retry)
33.031  -86dBm  0x0000 -> 0x1a2b     ConfirmKey status=0
```

Each step failed in an instructive way before it worked. The first time the Sparrow got the network key, the hub dropped it about three seconds later. The capture showed why: the commercial sensor announces itself 65 ms after receiving the key, and mine had stayed silent. The next version announced itself at once, and the hub kept it.

By 1:40 at night the node measured temperature with the sensor inside the chip, slept between reports, and survived resets on both sides. Shortly after, I went to bed.

## The day after

The first evening produced a demo. The second day produced something I would leave running.

Real hubs do things that no specification describes, and each of these cost a pairing or three.

**The stale leave.** I removed the node in the app while it happened to be offline. The hub queued the "leave" command, kept it, and delivered it to the node's next join, seconds after a successful pairing. The node obeyed and left. It looked exactly like a bug in the new firmware.

**The AI's own bug.** After leaving a network, the stack kept old replies in its retry table. When it joined again it resent them, including an old "I have left" confirmation. The hub took that at face value and kicked the node out. The AI found this in the capture, called it its own bug, fixed it, and added a test that fails without the fix.

**The rejoin nobody answered.** After a power cycle, the hub ignored my node's rejoin requests. By luck the sniffer caught a commercial sensor rejoining at the same moment, and the hub answered that one in 200 ms. The two requests differed only in how they were addressed. With mine changed to match, the hub answered it in 110 ms.

This is the node's own console when it starts up and its hub does not answer: three quick attempts, then one a minute until the hub is back. The addresses are changed here too.

```text
 2.741 stack: restored network: pan 0x1a2b ch15 short 0x3c4d, unique TC link key
 2.741 stack: -> resuming
 3.232 stack: parent doesn't answer, rejoining
 3.338 stack: Rejoin Request (attempt 1) 2
 6.319 stack: Rejoin Request (attempt 2) 2
 9.305 stack: Rejoin Request (attempt 3, from IEEE) 2
69.274 stack: Rejoin Request (attempt 4) 0
69.385 nwk: rejoin response short 0x3c4d status 0
69.435 stack: Device_annce 0
69.435 stack: EdTimeoutReq 0
69.435 stack: -> JOINED
69.491 zcl: report 0x0001/0x0021 = 200
```

**Driver matching.** I asked for a by-the-book Zigbee temperature sensor with its own name, not a copy of the commercial one. SmartThings paired it as a "Zigbee Thing" and showed no readings. Its only generic driver for a temperature sensor also requires a humidity cluster. The library now has a build option that adds an empty one, and SmartThings shows temperature, battery and a blank humidity field.

**A weak radio link.** My hub sits far from my desk. Its frames arrived at −90 dBm, the bottom of the chip's scale, and about a quarter of them were corrupted. The hub offers the network key for only three quarters of a second. On one attempt it took eight tries and 80 seconds before a clean copy got through. The stack now retries a failed join in 2.5 seconds, and polls quickly for five minutes after joining so that the hub's slow questions are not lost.

Through all of this, the sniffer stayed on. Every claim the AI made about what had happened came with a capture I could open.

## Three hubs

SmartThings was the hardest of the three. Then I put a SONOFF Zigbee dongle on a Raspberry Pi and tried the two common open-source setups.

| Hub | Result |
| --- | --- |
| Samsung SmartThings | Works. Temperature and battery, with the humidity build option. |
| Home Assistant (ZHA) | Works. Temperature, battery and Identify. |
| Zigbee2MQTT | Works. Temperature, battery and Identify. |

Each one found something. During the Home Assistant test, the node lost its old hub and went silent for good, a real bug in the rejoin logic that a new test now reproduces. Zigbee2MQTT choked on the empty humidity cluster that SmartThings needs, which is why it became an option. And Zigbee2MQTT could not remove a sleeping node, because the node checks in once a minute and the hub gives up after 15 seconds. The node now announces by itself that it is leaving, and a key on its console keeps it awake for a minute.

On the two open-source hubs the node joined in about two seconds.

## A library, not a project

By the second morning I wanted more than firmware for a board that almost nobody owns. I made the Sparrows myself and sold very few. But the same chip, and its successors, sit on other boards that people still have in drawers.

So the AI separated the code into layers. The Zigbee core is about 3,200 lines of portable C. It also builds on a PC, where the tests run it against a simulated radio. Below it is a thin layer for the chip, and beside it a small file per board. A complete temperature sensor takes about 38 KB of flash and 4.4 KB of RAM.

![Diagram of the library's layers: the application on top, then the zed skeleton, then the Zigbee core with ZCL, ZDO, APS, NWK, MAC and the cryptography, which runs either on the chip layer for the megaRF chips or on a test harness on a PC.](../../assets/avr-zigbee/layers.svg "The layers of the library. The same core runs on the chip and, for testing, on a PC.")

An application describes its device, its clusters and attributes, and hands that to the library. Joining, sleeping and rejoining happen inside `zed_run()`.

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

The library builds for all seven chips in the family: the ATmega128RFA1 and the 64, 128, 256, 644, 1284 and 2564 RFR2 parts. Every example is compiled for every chip on each commit.

Before publishing, I asked whether making the repository public could expose me to anything. The answer was mostly no, with one exception: the build option that copied the commercial sensor, with its brand name and manufacturer code. That was fine as an experiment at home and not something to ship. We removed it, along with every identifier of my own network.

## What it was good at

It built its instruments first. The sniffer and the decoder took the first hour, and everything after that was measured, not guessed.

It tested its own work. The stack has several hundred checks that run on a PC in seconds, and bugs found on hardware became tests.

It said what it had not verified. Its reports began with sentences like "nothing has run on a board yet", and it kept "builds" apart from "works".

It was careful with my data. Before the first push it searched every commit for my network key, and it warned me, unasked, that the history still held my network's identifiers.

## Where it fell short

It spent the whole first evening believing my hub was a Tuya gateway, because I had asked about one in an earlier session. I only corrected it the next day. The protocol does not care, but several of its explanations were about how the wrong vendor behaves.

It wrote real bugs. The retry table and the silent rejoin stall were both its own, and both only showed up against real hubs.

It needed me in the loop for every pairing. I pressed "Add device" more than twenty times in a day.

Its clean-up before publication missed one thing: my node's address, written as a C byte array in a test file. It found the leftover itself a few hours later, but only after it had been pushed to the still-private repository.

And it has not been tuned for battery life yet. On my board the sleep current is higher than it should be, and I have not found out why.

## Where this leaves me

A year and a half ago this experiment ended in a folder of notes. This time it ended with a node on my desk reporting its temperature to three different hubs.

The difference was not that the model knew more about Zigbee. It was how it worked: it built a sniffer, captured a working device, and treated that capture as the truth, checking itself against it at every step. That is how I would want a good engineer to approach an undocumented system.

What strikes me most is how easy it has become. A protocol stack like this one used to be weeks of work for a first join and months for something reliable: reading the specification, writing the security layer, building the tools, and then meeting real hubs one bug at a time. This took an evening and a day, and most of my part was pressing a button in an app.

Is the code ready for production? Probably not. It was written in a day and it has run on one chip of the seven. It is an end device only, with no router or coordinator role. It most definitely has latent bugs, the kind that only more hubs, more boards and more time will find.

But it is a step in the right direction. These chips are old, and they are still perfectly useful: an 8-bit microcontroller with a radio and hardware AES is all that a sensor needs. What they were missing was software. With an open stack, a board designed fifteen years ago can sit on the same network as the devices on sale today, and can still be the basis of a competitive IoT product.

As far as I know, this is the only open Zigbee 3.0 stack for these chips. It is small enough to read, and it is on GitHub at [dantudose/avr-zigbee](https://github.com/dantudose/avr-zigbee). If you have a megaRF board in a drawer, try it, and tell me what breaks.

## The numbers

From the first prompt to the last commit, the work took 22 hours and 44 minutes on the clock, from 22:42 on 4 December to 21:26 on 5 December 2026, with one night in between. The AI was working for about six and a half of those hours.

I typed 97 prompts. The model answered with about 1,060 requests and 1.2 million generated tokens, and its conversation was summarized seven times to fit in its context. The repository holds about 8,500 lines: 4,900 of library code, 700 of examples, 1,500 of Python tools and 1,400 of tests.
