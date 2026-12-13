---
title: The AI-designed solar e-ink board is now a clock on my desk
description: Part two of the experiment. Four layers, a factory that spun nine parts around, bring-up in a day, three cases and a clock that goes grey in the sun. It works, and the AI got several things wrong along the way.
date: 2026-12-12
updated: 2026-12-13
tags: [ai, pcb, e-ink, firmware, 3d-printing]
project: solar-e-ink
cover: ../../assets/solar-e-ink-build/assembled-front.jpg
coverAlt: A white 3D-printed frame on a small stand, holding an e-paper screen that shows 19:29, Sâmbătă 12 Dec, 25.0 °C and 27 %.
---

A month ago I [asked an AI to design a solar e-ink board](/articles/solar-e-ink-board-with-an-ai/). That story ended on a proper mid-season cliffhanger: a schematic I liked, a two-layer routing I wouldn't dare send to a factory, and absolutely nothing proven in hardware.

This is the second half. The board got routed again, manufactured and assembled. It was tested block by block, got its firmware and a case, and it now sits on my desk and tells the time. Which, for a clock, is a pretty decent career.

The AI was Claude again, running in Claude Code. It worked for another 17 and a half hours, spread over seven days, and I typed about 240 prompts.

So, here's the short version. It's a real, working device: it wakes up once a minute, redraws only the pixels that changed, and sips 3 µA in between. The AI brought up every block of the board in a single day, and it found and fixed things I wouldn't have thought to look for. It was also plainly, confidently wrong several times. It "proved" solar charging with a signal that means nothing. It designed a case that couldn't be assembled. It removed a part I had asked for. And it shipped a bug that its own tests couldn't see.

Since then, the clock has also learned English, how to be set up from a phone, how to switch itself off for shipping, how to gossip about my room to Home Assistant, how not to go grey in the sun, and how to keep a diary.

Everything is on GitHub: [dantudose/Solar-E-Ink-nRF54](https://github.com/dantudose/Solar-E-Ink-nRF54). Now, let me show you how it all came together.

## What's on the Board

![Block diagram of the board: solar panel and USB-C feed a harvester and the battery; a wake timer switches the 3.3 V rail of the nRF54L15, which connects to the e-paper display and the FRAM over SPI, to the sensor, the clock and the regulator over I2C, and to a USB-UART bridge](../../assets/solar-e-ink-build/hardware-diagram.svg "The board as built, schematic revision I. Red lines are supply rails, thick lines are buses, and thin lines are signals with their processor pins. The small tags show which rail a block runs from.")

There are three supplies that matter. The battery rail is always on, and only four things get to live there: the harvester, the wake timer, the clock and the buttons. Together they draw about 3 µA, the electrical equivalent of holding your breath. Everything else, processor included, hangs off a 3.3 V rail that the wake timer switches on for less than two seconds a minute. The USB bridge runs from the cable alone, and while a cable is plugged in, the 3.3 V rail stays on.

Three things can wake the board up: the timer's own 60 seconds, a button, and the clock's alarm. Two buses do the rest. SPI goes to the display and the FRAM, and I2C to the sensor, the clock and the regulator.

The AI drew the schematic, but the architecture came out of my prompts, and I'm taking credit for these:

- **The power gating** is the old board's: a wake timer that cuts the supply, and a buck-boost regulator behind it. I kept both and asked for the ESP32 to be swapped for an nRF54L15.
- **The harvester.** The old board fed the panel to the battery through a diode, which is about as sophisticated as a garden hose. I asked for an SPV1050, which tracks the panel's best operating point and keeps charging in dim light, and for USB to charge through the same chip.
- **The clock.** The old design had none. I asked for a real-time clock, and later for its alarm to be able to wake the board: "I might not use it ever, but it is good to have just in case." Famous last words: that alarm now starts every single update, right on the minute.
- **The FRAM.** I wanted partial refreshes after a cold boot, so the last frame has to survive without power. I asked whether a FRAM would fit the power budget. It did, and it moved in on the display's SPI bus.
- **Clean power states.** After the first review I laid down the law: no signal may ever feed a chip that has no supply. The panel switch, the level translators on the serial port and the transistors behind the buttons all come from that one rule.
- **USB instead of a probe.** I asked for a USB-serial bridge whose control lines can kick the chip into its bootloader. You'll see why I care.

## Look Ma, No Hands: It Drives Fusion Now

Last time, the AI couldn't open Fusion 360. It wrote Python programs that generated files, and I was the guy loading them in, a sort of human USB cable. This time Fusion was hooked up to it directly, so it could run scripts inside the open design. I told it to treat the Fusion schematic as the master file and to make every change there.

That changed everything. It read the real schematic and the real board, moved real parts, and checked its own edits by reading the netlist back. Over the six days it made about 475 calls into Fusion.

Before any layout, I asked for yet another audit of the schematic against the datasheets. And it found something that two rounds of review had missed. The real-time clock is picky about how fast its supply rises and falls: a little over 2 V/ms, tops. The switched 3.3 V rail is several times faster than that, at every wake; the AI estimated 15 to 20 V/ms. The fix was to power the clock straight from the battery, with two level shifters on its I2C lines.

Then the clock chip and the BME280 turned out to be out of stock at JLCPCB. We swapped them for an RV-3032 and an SHT41, and I gave up on measuring pressure. My desk isn't exactly known for its weather. That's revision I of the schematic, and it's the one that got built.

## Four Layers and a Radio by the Book

The two-layer routing from the first article had a radio corner I called a disaster, and I stand by that. So this time I asked for four layers, and for some extra tender loving care on the RF path.

It picked the stack-up based on what the radio needs. Nordic's reference layout for the nRF54L15 has 0.1 mm between the top layer and the ground plane under it, and JLCPCB happens to have a 1.0 mm four-layer stack-up with exactly that spacing. Then it copied the reference matching network part by part, at Nordic's coordinates, with Nordic's 0201 land pattern. Copying homework is frowned upon in school, but highly recommended in RF design. I asked for the feed line to curve up to the antenna in a nice arc, and it drew it that way, with a row of ground vias on each side.

![The MCU, its matching network and the curved feed line to the chip antenna](../../assets/solar-e-ink-build/mcu-antenna-rev-i.png "The MCU and radio corner of the board that was built. The six parts of the matching network (L2 to L4, C11 to C13) sit exactly where Nordic put them. The feed line curves up to the antenna between two rows of ground vias. Top-layer tracks are red, bottom-layer tracks are blue; the wide blue shapes are ground under the feed.")

The rest of the board went to Fusion's autorouter, which I started myself (the AI isn't allowed near that button). It left 15 nets open, most of them crammed around the MCU. The AI's first repair attempt went in circles: fixing one track blocked another, like a game of Tetris played by a committee. What finally worked was ripping up everything around the MCU and routing those 28 nets together, with a router it wrote itself that lets the tracks fight over the crowded spots until they settle down.

The result didn't look like a board a person would draw, so I asked for tracks at 0, 45 and 90 degrees only. It redrew 38 nets. It also placed all 190 silkscreen labels with a small solver, and lined up related labels in neat groups when I asked nicely.

![The routed four-layer board](../../assets/solar-e-ink-build/board-rev-i.png "The board that was built: 110 nets, 332 vias, parts on the top side only. The two inner layers are a ground plane and a 3.3 V plane, and are not drawn. The outline is the old board's, which is why almost half of it is empty. A real estate agent would call it spacious.")

One caveat remains. Nordic's layout is meant for a 1.6 mm board and mine is 1.0 mm, so the ground under the matching network is closer than in the reference. The antenna hasn't been tuned. It works, but nobody has asked it how well yet.

## Lost in Rotation

JLCPCB rejected the assembly files that Fusion exports. No biggie: the AI wrote the BOM and the placement file in JLCPCB's own format. That's 171 parts, each part number checked against the supplier's description, and every rotation checked against JLCPCB's own footprints. Their preview showed every part sitting the right way round.

Then a human engineer at JLCPCB reviewed the order and sent back a "corrected part placement". For once, the errors came from a person and not from the machine. The AI compared that picture with our file, part by part. Nine parts that had been right were now wrong: two diodes reversed, five chips turned by 180 degrees, and two turned by 90. Among them were the harvester, the regulator, the wake timer and the FRAM. Basically, the whole power path doing a pirouette.

![JLCPCB's placement picture with nine parts marked](../../assets/solar-e-ink-build/placement-corrections.png "JLCPCB's corrected placement, with the AI's corrections to the corrections. An orange box is a part to fix, and the green dot shows where its pin 1 or cathode has to be. Number 10 is the MCU, which was missing from the picture altogether.")

It drew the picture above and drafted the reply, and I sent it. The second picture from JLCPCB had all nine right, but the MCU was still missing, which took one more message.

I don't even want to imagine debugging a batch of boards with the regulator turned half a turn. Footprints without a pin-1 mark on the silkscreen invite this kind of "help", although, to be fair, the two QFN chips had their dots and got turned anyway.

![The assembled board](../../assets/solar-e-ink-build/assembled-board.jpg "One of the assembled boards, fresh out of the oven. The cut-out at the bottom left is for the battery, and the island at the top left carries the temperature and humidity sensor.")

## It's Alive! Bring-up in a Day

The boards worked, and bring-up took a single day.

The AI built its test firmware with the nRF Connect SDK from the command line and programmed it through the pogo pads. Now, I don't enjoy holding a pogo probe against a board with one hand while praying with the other, so the next thing it built was a USB bootloader. MCUboot now starts in serial recovery when the USB bridge's control lines ask nicely, and a small Python tool does the rest. After that everything went through the USB-C port, and the probe has been gathering dust ever since. By Saturday evening it had flashed the board 42 times.

Then it went through the board, one block at a time:

| Block | Result |
| --- | --- |
| Supply rails, serial port in both directions | Work |
| Sensor, clock and regulator on I2C | All answer; the regulator reports 3.300 V |
| 32 MHz crystal | 11 to 15 ppm fast |
| 32.768 kHz crystal | 90 ppm fast; 50 ppm at the largest internal load capacitance |
| FRAM | All 32,768 bytes written, read back and restored |
| Display | Shows a test picture; a full refresh takes 1.57 s |
| Battery measurement | Within 50 mV of my multimeter |
| Power-down and wake by the timer, the buttons and the clock alarm | All three work on battery |
| Radio | 498 Bluetooth packets from 21 devices in a 6-second scan |
| Current between wakes | 3 µA, measured with my meter |

The 32.768 kHz crystal is a real finding. It needs more load capacitance than the chip can provide, so the next revision needs a different crystal.

One test needed some thinking. On battery, the board cuts its own power after every wake, and the USB serial port is dead without USB. A device that switches itself off is hard to interview. So the test firmware kept a diary in the FRAM, and showed a wake counter and the battery voltage on the display.

![The board on the bench with the display attached, showing 001 and 4.01](../../assets/solar-e-ink-build/bring-up.jpg "The power-down test. The display shows the number of wakes since USB was unplugged and the battery voltage: wake 1, at 4.01 V. Not the most exciting screen, but a very honest one."){.narrow}

## Trust, but Verify (With a Multimeter)

This is where the first serious mistake happened.

To check the harvester, the firmware sampled the chip's "charging" status line at every wake. Three wakes, three times 100 %. The AI happily reported that solar harvesting worked.

Thing is, I had covered the panel completely for the third wake. The line still said "charging". By that measure, the board charges best in a drawer.

To its credit, it didn't argue. It withdrew the conclusion, owned up to what it had assumed without checking, and worked out that on battery the line is active whenever the converter runs, lit or dark. But the test had never had a control, and it never asked what I was doing at each step.

Its second attempt was a voltage trend: one battery reading per minute for half an hour, with the panel lit. The trend was flat, so it concluded that less than 1 or 2 mA was reaching the battery. Wrong again. A Li-Po's voltage barely budges when you add a few milliamp-hours.

What settled it was a good old multimeter in series with the battery: 10 mA flowing in, with a bright LED lamp 10 cm from the panel. Solar charging works. It just took my meter to prove it. Hardware is hard, and the oldest tool on the bench is sometimes the smartest one in the room.

## Groundhog Minute: a Cold Boot Every 60 Seconds

On battery, the board doesn't sleep. A timer chip switches the 3.3 V rail off, and the clock chip's alarm switches it back on at the next minute. So every update is a cold boot: wake up, read the time, the sensor and the battery, draw the screen, update the panel, power down. Repeat forever, Bill Murray style.

The old board did a full refresh every minute, and that black-and-white flash on my desk was the thing I wanted gone. A partial refresh needs the previous picture, though, and the display controller forgets it the moment the power goes. That's what the FRAM is for: it holds the last frame, all 15,000 bytes of it, so the firmware can tell the panel what it's showing and drive only the pixels that differ. If nothing changed, the panel isn't touched at all.

For the screen itself, I asked it to port the clock face of the old board's firmware, an Arduino project. It rewrote the drawing code in plain C for Zephyr, and compared its output with the original pixel by pixel.

### Who You Gonna Call? Ghosting

The first version looked like this after a few minutes.

![The e-paper screen with grey remains of earlier digits behind the time](../../assets/solar-e-ink-build/ghosting.jpg "The first partial-refresh version. Pixels that should have gone back to white stayed grey. Spooky.")

Getting from there to a clean screen took most of an afternoon, and I was the test instrument: unplug, wait a few minutes, look, report. Rinse, repeat.

The cause was the way each update ended. The old board's notes said the panel must be discharged before its power is cut, so the firmware forced a discharge right after the partial update. That cut the black-to-white transition short. Without the discharge, the screen was clean on USB and went grey on battery, while the board was off. What works is the panel's own partial update, then a half-second pause, then a separate discharge cycle with an empty waveform.

Then it tried to make that faster, and changed two settings at once. The grey came back, and it took more battery runs to figure out which setting was to blame. Of course, it was the discharge speed, the one it had called safe.

The settled sequence takes 1.5 s, almost as long as a full refresh. So the partial refresh saves no energy whatsoever. What it buys is a screen that no longer flashes: an afternoon of work, for the privilege of not being blinked at.

### Here Comes the Sun

Then the sun came out. A few minutes after a full refresh, the whole background had gone grey and speckled, and it got worse every minute. Only the pixels that had just changed were still white.

![The clock showing 12:20 in direct sunlight. The background is grey and speckled; a white bar runs through the 2, and the inside of the 0 is lighter.](../../assets/solar-e-ink-build/grey-in-the-sun.jpg "12:20 on a sunny Sunday, eight minutes after the last full refresh. The white bar inside the 2 is where the 1 of 12:19 was. Turns out pixels can get a tan.")

The AI had changed the firmware that morning, so naturally I asked whether it had broken the discharge. It said it hadn't touched it, and this time it didn't stop at saying so. It offered two controls, and I picked yesterday's firmware. It went back on the clock and greyed just the same. A card over half the screen kept the light off one half, and both halves greyed, so it wasn't the light either. That left the heat. The sensor inside the case read 30 °C, the warmest the clock had ever been, and most of the earlier testing had been done at night, like a proper vampire.

To find which part of the minute update adds the grey, it ran the discharge step twenty times in a row, then twenty-six complete updates in a row, and asked me to have a look after each. Neither added any. Its next suspect was the fast full refresh, which tricks the panel into thinking it's 110 °C so that it finishes sooner.

That's when I mentioned that my old ESP32 board, with the same panel, never goes grey. It read the old firmware and found the answer right there: the old board redraws the whole screen with that same fast refresh every minute. The clock redraws only the pixels that change and leaves the rest alone for half an hour. At night they stay put. In the sun, they wander off.

So at 28 °C and above, measured inside the case, every minute is a full refresh again, just like on the old board. Below that, the updates stay partial. The flash I spent an afternoon getting rid of is back, but only on warm days. A trip outside in the cold confirmed the other half: no flashing, and no grey.

The menus got a smaller fix of the same kind. Opening the details page, setup or the settings now starts with a full refresh, because the QR code was coming out on top of a ghost of the clock face.

### Half a Second of Nothing

Each wake had 0.48 s in it before the firmware even started. The AI's first theory was that the bootloader waits for the 32 kHz crystal to settle. It patched one byte of the bootloader to skip that wait, and nothing changed, except the bootloader.

So it did what it should have done in the first place: it measured. It wrote a small test and timed the start-up with a hardware timer. Turns out the system timer was clocked from that crystal, and the chip waited 487.5 ms for it at every cold start, bootloader or not. The fix was to run the timer from the internal oscillator. That meant changing eight bytes of the installed bootloader, in place, over USB, with a rehearsal and a backup first, because bricking a board over eight bytes would be embarrassing. From reset to the firmware's first output now takes 48 ms instead of 475.

### Buttons, Menus and Other Niceties

The minute alarm keeps the updates on the minute: the board's own counter stood at 1,159 alarm wakes when I last read it. The three buttons on top of the case wake it too. The first press only shows what each button does, as labels on the screen right under the buttons, so no manual required. From there you get to a details page, setup and graphs (more on both below). There's a screen for an empty battery, and every screen comes in Romanian or English: the language is one of the settings.

![Six screens of the firmware: the clock face, the face with button labels, an unset clock, the battery-empty screen, the details page and the settings](../../assets/solar-e-ink-build/ui-screens.png "The firmware's screens, drawn on the computer by the firmware's own drawing code. They are shown in English here; the interface also comes in Romanian, as in the photos.")

### A Bug Only the Battery Could See

On the day I assembled the device, I tried to set the time with the buttons, and nothing happened. After I had also changed the time zone, the clock was two hours ahead.

The AI first blamed the wake timer and started rewriting the settings. I pointed at the time zone, and that led it to the real culprit. The line that writes the time to the clock chip was sitting inside a logging statement, and logging is only active while the USB console is on. On USB, where it had tested the settings page, everything worked beautifully. On battery, the time zone was saved and the time was not. The clock knew where it was, but not when.

The fix was one line. It also added a console command that switches the logging off, so that the next button feature gets tested the way it will actually run.

Updating the finished device is easy, at least. One command builds the firmware, uploads it through the USB-C port in about 15 seconds and sets the clock from my computer.

## Third Time's the Case

The case started from the old one. Back in November, the AI modelled all 171 parts from their datasheet dimensions, so that the board in Fusion was a real 3D object, and added the display with its folded flex cable, the battery and the solar panel. Then it changed the old case to fit: a new USB opening, a bit more room for the battery, and a pocket for the flex fold.

I also asked for a stand, held by magnets. The one rule was child safety, so no magnet may ever be reachable: the ones in the stand are sealed inside the print, and the ones in the case are closed in by the solar panel.

![A rendering of the device on its stand, seen from the front](../../assets/solar-e-ink-build/render-front.jpg "The device as modelled in Fusion. The solar panel is the whole back, and the stand stays below the panel's edge so that it doesn't throw any shade.")
![A rendering of the device from behind, with the solar panel](../../assets/solar-e-ink-build/render-back.jpg)

The stand took several rounds, all about taste and fit: too bulky, too long, slot too tight, magnets too weak. For the magnets, it actually calculated the pull instead of guessing, and doubled them up in the stand.

The case went worse. The model said the board fitted. The printed case begged to differ: there was 0.1 mm of clearance, and I had to force the board in. Oh, and the solar panel slid out sideways. Revision 2 widened the pocket, closed one end of the panel's groove, deepened the two lips that hold the panel, and added a slim bar that pins the board down.

I printed revision 2 and couldn't assemble it at all. As a sculpture, it was fine. The deeper lips had made the opening narrower than the board. The plan was to tilt the board in under one lip, and with a few tenths of a millimetre to spare, that works great in CAD and not at all in the hand. The panel couldn't slide into its closed groove either, because it has two wires soldered to its back. And the bar's dovetail keys were too fine for my printer.

The AI answered with four brand-new ways to build the case. I asked for less: remove the two hooks on the USB side, put a second bar there, and make each lip 0.2 mm shorter so the panel can be pushed in. That's revision 3, and it's the case in the photos.

![A rendering of the inside of the case with the solar panel removed](../../assets/solar-e-ink-build/render-inside.jpg "Inside, with the solar panel taken off: the board, the battery in its cut-out, and the two bars along the short edges that keep the board down.")

![The back of the finished device](../../assets/solar-e-ink-build/assembled-back.jpg "The finished device from behind. Yes, the whole back is the solar panel.")

## Out of the Box

A clock that has to be set with three buttons is a clock that will show the wrong time. So I asked for a proper out-of-box experience: a QR code on the screen, a web page on the phone, and the phone sets the clock.

The page uses Web Bluetooth, which lets a web page talk to a nearby device once you pick it from a list. Chrome on Android has it, and so do Chrome and Edge on a computer. No browser on an iPhone does: they all run on Apple's engine, which has never implemented it (thanks, Apple). On an iPhone the page points to Bluefy, a free browser that does, and any clock can still be set by hand.

![On the left, the clock's setup screen: a QR code, a 4-digit code and the page's address, with Manual and Done above the buttons. On the right, the setup page on a phone, showing the time, the time zone Europe/Bucharest, EU summer time, the code, the language and a Connect button.](../../assets/solar-e-ink-build/phone-setup.png "A clock that is not set shows the setup screen. Its QR code opens the page on the right, with the clock's name and code already filled in.")

The QR code carries the clock's Bluetooth name and a 4-digit code that's also on its screen. The clock only takes settings that come with that code, so a neighbour can't prank your clock from the next flat. The page reads the phone's time and time zone, works out whether the zone follows EU, US or no summer time, and sends all of it, with the language, in one tiny message of ten bytes (eleven, since Home Assistant joined the party). The radio is on only while the setup screen is open, unless the clock is asked to talk to Home Assistant, but more on that below.

The AI tested the clock's side before any phone came near it. It wrote a small Bluetooth client for my Mac that sends exactly the bytes the page sends. macOS refused to run it twice, because a command-line program may not use Bluetooth, so the client ended up as a tiny app. After that, the clock refused a wrong code, took the right one, and set itself to the Mac's time to the second.

The first time I scanned the code with my phone I got a 404: the page wasn't online yet. Minor detail. The second time it worked. Then I opened the settings by hand, changed nothing and pressed Done, and the clock went back to the minute it had shown when the menu opened. Twice. A time machine, just a very short-range one. This flaw had been sitting in the AI's notes for a day. Now Done leaves a running clock alone unless the time was actually changed.

All of this comes at a price. The firmware grew from 83 to about 200 KB, and every wake starts 32 ms later, because the bootloader checks the bigger image each time. That's about 2 % of a wake, and I can live with it.

### Ship Mode

A clock in a box shouldn't spend its battery telling the box what time it is. Ship mode switches it off. Off on the Info page does it and keeps the time; a console command also clears the time and settings, so that a new owner starts at the setup screen. Either way, the e-paper keeps a picture on the screen for free.

![The screen of a switched-off clock: a power symbol, "Clock off", "It keeps the time" and "Press any button to switch it on".](../../assets/solar-e-ink-build/ship-mode.png "What a switched-off clock shows. Keeping it on the screen is free of charge, literally."){.narrow}

It can't switch off completely, though. The wake timer powers the board every 60 seconds no matter what the firmware does, because its interval is set by a resistor. So in ship mode, every timer wake switches off again within about a tenth of a second, like slapping the snooze button. A button press, on the other hand, has to switch the clock on, even a press too short to be seen at start-up. The firmware tells the two apart by timing: at every wake it reads the clock chip to a hundredth of a second, and a wake that doesn't come 60 seconds after the last one must have been a button. On battery it switched off sixteen times in a row, then came back on when I pressed a button. The estimate is 10 to 15 µA instead of about 200 µA, but I haven't measured it yet.

A truly silent ship mode needs one pin of the wake timer moved from the battery to ground, which puts the timer in one-shot mode. That went into [the notes for the next board revision](https://github.com/dantudose/Solar-E-Ink-nRF54/blob/main/Hardware/next_revision.md).

## Clock Phone Home

A clock with a thermometer in it is just a sensor that hasn't been told yet, so I asked for a real IoT device, over Bluetooth or Zigbee. The AI suggested starting with Bluetooth, in the BTHome format: the sensor simply shouts its readings in Bluetooth advertisements, with no pairing and no connection, and Home Assistant finds it all by itself. Zigbee could wait until the clock needs to receive things too. It would mean a newer SDK, and a network to rejoin at every one of the clock's cold starts.

I have three gateways that could listen, and the AI checked all three before writing a single line of code. Home Assistant, on a Raspberry Pi at work, reads BTHome out of the box. My Samsung SmartThings hub at home can't hear Bluetooth broadcasts at all; the workaround people use is a second Raspberry Pi that passes them on. The generic Tuya gateway only talks to Tuya's own devices. One out of three, and of course it's the one at the office.

At every minute update, the clock now sends out the temperature, the humidity, the battery level and voltage, and whether USB is plugged in. It does so while the display refreshes: about 15 packets in the second and a half that the refresh takes anyway. The first version still made every wake 22 ms longer, because starting Bluetooth held up the main program before the refresh began. The AI moved the start into a background thread that only runs while the main one waits for the display. Now only a wake with nothing to redraw, which is rare, pays about 18 ms.

The broadcast isn't encrypted, so anyone walking past can read my room's temperature. That's why it's off out of the box. It got its own row in the settings, which didn't fit: the page had to move to a smaller font to take a fifth row, and the smaller font had no Romanian letters, so "Română" came out as "Romn" until the AI added the three letters it was missing. When the broadcast is on, a little Bluetooth sign sits next to the battery. The setup page has a checkbox for it too. The QR code tells the page how the clock is set, so setting the time from a phone again doesn't quietly switch the broadcast off.

![On the left, the clock face with a small Bluetooth sign left of the battery percentage. On the right, the settings page with a fifth row, Bluetooth, set to On.](../../assets/solar-e-ink-build/home-assistant.png "With the broadcast on, a Bluetooth sign appears next to the battery. The switch is the last row of the settings.")

To check the readings, the AI wrote one more small Mac app, which decodes BTHome the way Home Assistant does. Every value matched the clock's own log, to the hundredth of a degree. Then it tested the switch through the buttons, sent one press too many and set my clock to English. It noticed, and put it back. Points for honesty.

Two things aren't tested yet: Home Assistant itself, and the setup page's checkbox with a real clock on the other end. So far, the checkbox has only talked to a pretend clock in a browser. The AI's Mac app, rebuilt to send the new message, got stuck behind what looks like a macOS permission prompt, and clicking that is my job.

## Dear Diary: a Week in the FRAM

The FRAM chip on the board holds 32 KB, and it had exactly one job: remembering the last frame while the power is off, so that the next update can be a partial refresh. So one evening I asked the AI how much of it we were actually using. The frame takes 15,000 bytes and the settings another 76, which left about 17 KB doing nothing. Well, almost nothing: the bring-up test firmware had parked its own data in the top 8 KB.

Free memory next to a thermometer is basically an invitation. I asked for a log of the temperature, the humidity, the battery and everything else worth logging, once every 5 minutes, in a circular buffer that nobody else gets to overwrite. And for nice plots on the screen at the push of a button. The third button was the obvious volunteer: it used to force a full refresh, which the firmware now does on its own whenever it's needed.

Each reading takes 8 bytes: the time, the temperature to a tenth of a degree, the humidity to half a percent, the battery voltage to 10 mV, and two flags, one for USB power and one for an empty battery. 2,048 of them fill 16 KB, a little over seven days, and then the oldest make room. "Everything else worth logging" turned out to be a short list. The charging line is left out on purpose: it's the one that said "charging" from inside a drawer, and it doesn't get a second chance.

I had asked for it to be done carefully, and for once that word was taken literally. Every part of the FRAM now has its address in one file, and the build stops if two of them overlap. The bring-up firmware moved its data into the frame area, which the clock redraws anyway. A new reading is written before the header that counts it, and the header is kept in two copies, so pulling the plug at the worst possible moment costs at most the newest reading. Setting the clock moves the whole log along with it, so no reading ends up in the future.

Before going anywhere near the board, the AI tested all of that on my computer against a pretend FRAM: wrapping past 2,048 entries, a power cut between the two writes, a header torn off after 9 bytes, clock corrections in both directions. Then it filled the real log with a made-up week, clicked through the graphs from the console, and moved the clock back an hour and forward again. The log followed, and came back exactly.

The graphs show the temperature, the humidity or the battery over the last 24 hours or the last 7 days. One button switches the period, the other the reading, and on the battery graph the time on USB power is shaded. Each graph gets a full refresh, about 1.75 s, so the lines come out crisp, and after 30 seconds the clock goes back to its face.

![Four graph screens: the temperature over 24 hours and over 7 days, the humidity over 7 days, and the battery over 24 hours with a shaded stretch on USB power](../../assets/solar-e-ink-build/graphs.png "The graphs, drawn by the firmware's own code from the made-up week the AI used for testing. The real week started on Sunday evening and will be complete next Sunday. Rome wasn't logged in a day.")

My only complaint was the layout. I asked for the plots to use the whole display, and the AI obliged by writing the scale numbers inside the plot, on little white boxes, right on top of the curve. Technically, that is the whole display. I asked for clean plots, and the numbers moved back out, into a column only as wide as the widest of them, with the plot running from there to the edge of the screen.

The cost, by the AI's estimate, is 1 to 2 ms on a wake that already lasts about 1.85 s. That's an estimate, not a measurement, so it goes on the list.

## The Good

Bring-up. Writing a test for every block of a new board, plus all the tooling around it, is exactly the kind of work that eats my evenings. It took the AI hours, and the tests were good ones.

Measuring when a theory failed. The half-second boot delay wasn't found by reasoning. It was found with a timer, after the reasoning had been wrong.

Reading. The clock chip's supply limits, the display controller's waveform tables and the wake timer's fine print all came out of datasheets I would have skimmed. Let's be honest, I would have skimmed them.

Checking other people's work. Nine wrongly turned parts in a factory's picture is a tedious thing to spot, and it found all nine.

Testing what I couldn't see. The Bluetooth path was proven with a stand-in for the phone before the page even existed, so my phone worked at the first real try (the 404 doesn't count).

Asking before building. It found out that two of my three gateways couldn't read the clock before it wrote a line of the broadcast.

Controls, this time. Asked whether its change had greyed the screen, it put the previous firmware back to find out, and a card over half the screen ruled out the light.

Taking "carefully" seriously. Asked for a log that survives anything, it pulled the plug on a pretend FRAM at the worst possible moments before it touched the real one.

## The Bad

It concluded too early. The solar test had no control, and the voltage trend couldn't show what it claimed to show. Both times it was confident, and both times my meter said otherwise.

It designed the case for the model, not for my hands. Every clearance in revision 2 was checked, and nobody could have put it together.

It removed a part I had asked for. The clock was meant to have a small backup capacitor. When the clock moved to the battery supply, the capacitor went away as a side effect, and I found out almost three weeks later, with the boards on my desk. They lose the time whenever the battery is disconnected.

It tested where it was comfortable. The settings page was verified on USB, with simulated button presses. The first real use was on battery.

It guessed before it read. The answer to the grey was in my old board's firmware all along, and it only looked there after my hint.

It left a known flaw in place. That the settings wound the clock back was in its own notes, and it stayed there until it happened to me.

Its taste needs supervision. Asked to make the plots use the whole display, it wrote the scale on top of the curve.

And it still needs a human in the loop for anything physical. I held the probe, read the meter, looked at the grey pixels, took the clock out into the cold and ran the printer. I was, in effect, the peripheral.

## What's Left

A next board revision already has [a list](https://github.com/dantudose/Solar-E-Ink-nRF54/blob/main/Hardware/next_revision.md): the wake timer in one-shot mode, the backup capacitor, a crystal that matches the chip, pin-1 marks on the silkscreen, and maybe a proper USB charger, because USB charges through the same harvester as the panel and manages only 8 or 9 mA.

Some things simply haven't been measured yet: the energy of one wake, the current in ship mode, how long a charge lasts in the dark, and what the panel delivers behind a window in winter. And the menus have a limit I haven't fixed: on battery, the wake timer's datasheet says it cuts the power 60 seconds after a button press, whatever the firmware happens to be doing.

The 28 °C threshold is a guess from one sunny day. The display controller has its own temperature sensor, which in the sun is probably the better judge.

The graphs have only drawn a made-up week so far; the first real one is due next Sunday. And what the log costs per wake is still an estimate.

Home Assistant hasn't seen the clock yet. When it has, the broadcast could be encrypted: BTHome supports it, with a key that Home Assistant is given once.

Still, there's a clock on my desk. I didn't draw its schematic, place its parts or write its firmware. I did have to check all three.

## Talk Is Cheap, Show Me the Tokens

As before, the accounting comes last. These figures cover the work after the first article, from 14 November to 13 December, and were counted the same way. They include writing this article, its updates and this rewrite, which the AI also drafted.

| Day | What happened | AI working time | Model requests | Generated tokens | New input tokens | Cached re-reads |
| --- | --- | --- | --- | --- | --- | --- |
| 22 Nov | Audit, revisions H and I, placement, RF section, routing preparation | 251 min | 837 | 1.15 M | 5.09 M | 318 M |
| 24 Nov | Routing repair, silkscreen, JLCPCB files, 3D models, case and stand | 202 min | 582 | 0.88 M | 2.77 M | 297 M |
| 25 and 26 Nov | JLCPCB's placement review | 10 min | 44 | 61 k | 1.73 M | 25 M |
| 11 Dec | Bring-up, USB bootloader, clock firmware, bootloader patch, case revision 2 | 246 min | 419 | 1.12 M | 2.26 M | 226 M |
| 12 Dec | Hold-down bars, case revision 3, the time-setting bug | 57 min | 73 | 278 k | 1.30 M | 24 M |
| 12 and 13 Dec | This article, its pictures and renders, the GitHub repository, the project page | 67 min | 220 | 345 k | 1.00 M | 105 M |
| 13 Dec | English interface, phone setup over Bluetooth, the setup page, ship mode | 54 min | 152 | 233 k | 1.67 M | 115 M |
| 13 Dec | The Home Assistant broadcast, its switch and its sign; two updates to this article | 59 min | 172 | 203 k | 0.40 M | 66 M |
| 13 Dec | Full refreshes for the menus, the grey in the sun; an update and this rewrite of the article | 50 min | 155 | 193 k | 0.48 M | 38 M |
| 13 Dec | A week of readings in the FRAM, the graphs; this update | 33 min | 103 | 171 k | 0.47 M | 25 M |
| Other | Pictures for the first article, one question | 21 min | 50 | 104 k | 0.83 M | 15 M |
| **Total** | | **1,050 min (17.5 h)** | **2,807** | **4.74 M** | **18.01 M** | **1,253 M** |

The work in November ran mostly on Claude Opus 5.5, and the work in December on Fable 5.2, except everything from the phone setup on, which ran on Opus 5.5 again. Helper agents made 339 of the requests. The conversation got so long that it had to be summarized eleven times to fit.

Together with the first article, the whole project comes to 3,651 model requests, 6.70 million generated tokens and 25.2 hours of AI working time. In that time it made about 490 calls into Fusion, built the firmware 78 times and flashed the board 73 times.

So how many American pesos is that? At Anthropic's published API prices, the work in this article comes to about 589: 328 on Fable 5.2 and 261 on Opus 5.5. Add the 245 the first article ate, and the whole project comes to about $830.

Most of that isn't the writing. The generated tokens cost 140 of the 589. Re-reading the ever-growing conversation from the cache cost 250, and putting it into the cache another 199. Turns out a long memory doesn't come cheap.
