---
title: I went planet hunting in NASA data
description: Eleven thousand stars, a pipeline built to doubt everything, and one stubborn little dip on a star nobody had looked at before. It's probably not my planet, and the reasons why turned out to be the best part.
date: 2026-12-13
tags: [ai, astronomy, tess, exoplanets]
---

A couple of weeks ago I watched a [Cool Worlds video](https://www.youtube.com/watch?v=U-RBNbr5TYA) in which astronomer David Kipping took apart a viral post. Someone had pointed an AI at public data from NASA's TESS satellite and announced a new exoplanet. The video was a polite, thorough demolition: no checks for the usual impostors, no idea what had already been found, and a lot of confidence.

It also made a point that stuck with me. Finding a dip in a star's light is the easy part. The hard part is proving that the dip isn't one of the dozen other things that make dips.

So, of course, I wanted to try it myself. Properly this time. The AI was Claude, running in Claude Code inside VS Code: Opus 5.5 for building the pipeline, and Fable 5.2 for the search in this article. I set one ground rule before anything else. The strongest claim we're ever allowed to make is "planet candidate". Never "planet", never "discovery".

Here's the TL;DR. We built a pipeline that searches TESS light curves and then tries very hard to talk itself out of every signal it finds. We ran it on two months of fresh data. Out of eleven thousand stars, it found exactly one signal that survived everything and that nobody had flagged yet: two clean dips on a star TESS had never looked at before. And then I found out that I can't confirm it with my telescope, that I can't officially report it, and that NASA's own pipeline had spotted it first anyway. Science!

The code, the rules and every result table are on GitHub: [dantudose/tess-planet-hunt](https://github.com/dantudose/tess-planet-hunt).

## Blink and You'll Miss It

Most exoplanets are far too faint to see next to their stars. What we can see is their shadow.

If a planet's orbit happens to be lined up edge-on with us, then once per orbit the planet crosses the face of its star and blocks a tiny bit of its light. That's a transit. The star dims a little, stays dim for a few hours, and then recovers. Then, one orbit later, it does it again. Like clockwork.

![A diagram of a dark planet crossing in front of a star, and below it a graph of the star's brightness that drops into a shallow dip while the planet is in front of the star.](../../assets/tess-s109/transit-explainer.png "A transit: while the planet is in front of the star, the star looks slightly fainter. The size of the dip gives the planet's size, and the time between dips gives its year.")

The dip is small. A Jupiter-sized planet in front of a Sun-like star blocks about 1% of the light. An Earth blocks about 0.008%, or 84 parts per million (ppm). I'll be using ppm a lot from here on, so: 10,000 ppm is 1%.

The size of the dip tells you how big the planet is compared with its star. The time between dips tells you how long its year is. And the shape of the dip, how fast it goes in and out, tells you about the geometry of the orbit. That's a lot of information from a flicker.

## Meet TESS

TESS, the Transiting Exoplanet Survey Satellite, has been doing exactly this since 2018. It stares at one big strip of sky for about 27 days, a "sector", and then moves on to the next one. Sector 109 ran from 5 to 31 October 2026.

For most stars in view, TESS saves a full image every 200 seconds. For about ten thousand selected stars per sector, it also saves a measurement every two minutes. Those two-minute light curves are what I used.

NASA's own pipeline, called SPOC, processes every sector. It cleans up the light curves and runs its own transit search. Every periodic dip above its threshold becomes a TCE, a "threshold crossing event". That's just a detection, nobody has checked it yet. A team at MIT then looks through the TCEs and promotes the convincing ones to TOIs, "TESS Objects of Interest". Those get follow-up from telescopes on the ground, and some of them eventually become confirmed planets.

All of this data is public. Anyone can download it a few weeks after the sector ends. That's the window I was aiming for: fresh data that the professionals haven't finished sifting through yet.

## A Pipeline Full of Doubts

The search itself is the easy bit. The pipeline cleans each light curve, removes the slow wiggles from the star and the spacecraft, and slides a transit-shaped template across every possible period. If the best match stands out clearly from the noise, and shows up at least three times, it's a detection.

Then the real work starts, because most detections aren't planets. The usual suspects:

- **Eclipsing binaries.** Two stars orbiting each other, taking turns blocking each other's light. By far the most common impostor.
- **Blends.** A faint binary star sitting next to the bright one, close enough that TESS can't tell them apart. Its eclipses get diluted into a small, planet-sized dip.
- **The star itself.** Star spots, pulsations and flares all make the light wobble.
- **The spacecraft.** TESS fires small thrusters every few days to dump momentum, and its cameras pick up scattered light from the Earth and the Moon.

So every signal goes through a gauntlet of tests, and each test catches one kind of impostor:

| Test | What it catches |
| --- | --- |
| Odd vs. even dips | A binary seen at half its real period: two different stars, two different depths |
| Secondary eclipse | Something that glows on its own halfway round the orbit, so a star, not a planet |
| Size | A "planet" bigger than about two Jupiters is a star |
| Shape | A V-shaped dip from a grazing eclipse, typical of binaries |
| Star's density | A dip that lasts too long or too short for the star it's supposedly on |
| Dip by dip | One artifact posing as a periodic signal, or depths that change |
| Thruster firings | Dips that line up with spacecraft events |
| Robustness | A dip that grows or shrinks when you change the analysis |
| Pixels | The dip coming from a neighbouring star rather than the target |
| Neighbours | Nearby stars bright enough to fake the dip, from ESA's Gaia catalogue |
| Statistics | TRICERATOPS, a published tool that weighs every scenario and gives a probability that the signal is a false positive |

<figure>
  <img src="/media/tess-s109/binary-eclipse.webp" width="1170" height="754" loading="lazy" alt="Animation: a small orange star orbits a larger pale-yellow star. When it passes in front, a marker on the real TESS light curve below drops into a 12% deep eclipse; when it passes behind, the marker drops into a shallow eclipse of about 2%." />
  <figcaption>A typical impostor from this search, TIC 3839024. The stars are a drawing; the light curve underneath is the real TESS data, folded on the 1.91-day orbit. The deep dip alone could almost pass for a giant planet. But halfway round the orbit there's a second, shallower eclipse: the companion is hidden in turn, which means it shines on its own. Planets don't do that. Case closed.</figcaption>
</figure>

Last but not least, the pipeline checks whether the signal is already known, against the public lists of TOIs and community candidates.

## Practice on the Answer Key

Before believing anything the pipeline says about new stars, I wanted to see it get the answers right on stars where we already know the truth.

First, a handful of famous cases. It had to find WASP-18 b, a hot Jupiter, and π Mensae c, a planet twice the size of Earth, and three of the planets around TOI-700. It had to reject three known impostors: two eclipsing binaries and one blend. It caught its own bugs along the way. It once picked a period four times too long. It once rejected π Men c because of a random noise blip. Each of those got fixed and documented, and the tests were run again.

WASP-18 b is my favourite of the bunch, because it's a trick question. It's a planet about ten times as heavy as Jupiter, on an orbit that takes 22.6 hours, so close to its star that its dayside glows at well over 2,000 °C. That means it has a secondary eclipse, just like the binary above: when it slips behind its star, its glow disappears and the total light drops a little.

<figure>
  <img src="/media/tess-s109/wasp18b-orbit.webp" width="1170" height="806" loading="lazy" alt="Animation: WASP-18 b orbits its star, drawn to scale, glowing brighter as its dayside turns towards us. Below, two panels of the real TESS light curve: at full scale the transit is a 1% dip; zoomed in, a slow wave and a small dip of about 340 parts per million appear halfway round the orbit, when the planet passes behind the star." />
  <figcaption>WASP-18 b, one of our test cases, in two sectors of real TESS data. The transit takes out 1% of the light. Zoom in twenty times and the occultation shows up halfway round the orbit, when the star hides the planet's glowing dayside. The slow wave is real too: the planet's gravity stretches the star, so its brightness changes twice per orbit. A secondary eclipse, but a planetary one.</figcaption>
</figure>

The trick is in the size of that second dip. The pipeline measured 337 ± 28 ppm, close to the published value of about 340, and then checked whether a planet that hot could produce it. It can, so WASP-18 b passed. The binary above has a second dip about fifty times deeper.

Then the big test. I fixed the rules in advance, in writing: on a large set of known objects, it must keep at least 90% of the confirmed planets and let through at most 10% of the known impostors. Then we ran it once and scored it once. No second tries.

It failed. Twice, actually.

The first round, on the known objects in sector 108, let through 8 impostors out of 79: 10.1%, just over the line. We fixed the rules and tested again, this time on 350 stars from two older sectors that the pipeline had never seen. This time only 3.6% of impostors got through, comfortably under the limit. But it kept 49 of 55 real planets: 89.1%. Missed by a single planet.

Was that frustrating? A bit. But that's the whole point of writing the rules down before you look. If I'd moved the line to 89% after seeing the result, the test would have been worthless. So the verdict stands, and with it the consequence I'd agreed to: **nothing this pipeline finds gets reported as a new candidate until it passes**.

## Sector 108: All Signal, No News

The first real search was sector 108, released on 12 November. The pipeline searched 10,798 stars, flagged 552 of them, and after all the vetting labelled 167 signals as candidates.

Of those 167, 139 were already known. The other 28 each had at least one red flag: signs of a binary companion, a high false-positive probability, or tests that couldn't run at all. Not one clean, new signal.

## Sector 109: The New Kids

Sector 109 landed on 3 December. This time I tried something smarter. Of its 11,062 two-minute stars, 2,027 had never been observed at that cadence before. New stars, new chances, right? SPOC had flagged 90 of them, and 81 of those had no TOI yet. Those 81 went through the full pipeline.

It took 24 minutes.

![A bar chart of what the 81 stars turned out to be: 37 eclipsing binaries or other false positives, 34 with no signal above our threshold, 5 star spots or instrument noise, 3 already community candidates, 1 probably a binary at twice the period, 1 probably on a neighbouring star.](../../assets/tess-s109/verdicts.png "What the 81 new stars turned out to be. The \"no signal\" stars are mostly very faint ones where SPOC's detection didn't pass our stricter threshold. Tough crowd.")

Thirty-seven turned out to be binaries or other false positives. Many were faint stars with eclipses of 20% to 80%, the kind of compact binaries that get put on the two-minute list precisely because they're interesting for other reasons. Thirty-four didn't produce a signal strong enough for our threshold. And the three signals that passed every test? All three were already on the community candidate list, from a team that published them in 2025.

Zero for 81. But there was one more door to try.

## Two Dips and a Question Mark

My pipeline only accepts signals with at least three dips. Three equally spaced dips can't be a coincidence. Two can be. SPOC, though, accepts two. And 13 of the 81 stars had a SPOC detection with exactly two dips, which my pipeline had skipped by design.

I kept the three-dip rule, but I agreed to a separate track for those 13, written down before running it. Same code, same tests, only the minimum lowered to two. And whatever comes out of it, it's at most "a two-transit signal, period unconfirmed", never a candidate.

Nine of the 13 gave nothing. Two were binaries. One was already a community candidate. And one was... interesting.

![The full sector 109 light curve of TIC 55440696: a cloud of grey points with two short dips marked in orange on 13 and 26 October, two large gaps in the data, and two dashed blue lines inside the gaps.](../../assets/tess-s109/light-curve.png "TIC 55440696 over all of sector 109. The two orange bands are the transits. The dashed blue lines mark where the in-between transits would be if the period were 6.1 days instead of 12.3. Both land exactly in gaps in the data. Of course they do.")

TIC 55440696 is an orange dwarf, a bit smaller and cooler than the Sun, about 357 light-years away. It has a near twin 6 arcseconds away, TIC 55440697, and the two move together across the sky, so they're very likely a real pair of stars orbiting each other. Sector 109 was the first time TESS had ever looked at them.

On 13 October and again on 26 October, the light dipped by about 0.23% for four and a half hours. Each dip, on its own, stands out about ten times above the noise. They have the same depth (2,260 ± 213 ppm and 2,486 ± 216 ppm), the same duration and the same flat-bottomed shape. No secondary eclipse, no V shape, no sign of a hidden companion in Gaia's data, and nothing coinciding with thruster firings.

![Two panels, one for each transit, showing the brightness dropping by about 2,000 to 2,500 parts per million for about four and a half hours, with a smooth model curve through the averaged points.](../../assets/tess-s109/two-transits.png "The two transits, 12.3 days apart. Grey dots are single two-minute measurements, black dots are 20-minute averages, and the orange line is the fitted transit model. Two peas in a pod.")

If the dip is on TIC 55440696, the object causing it is about 3.8 times the size of the Earth: roughly Neptune-sized. It isn't listed as a TOI or a community candidate, ExoFOP has no follow-up observations of either star, and there's no known planet anywhere near.

The one big catch is the period. Two dips 12.3 days apart could be a planet with a 12.3-day year. Or a 6.1-day year, if the dips in between happened to fall where there's no data. And sector 109 has some big holes: about a third of the measurements were thrown out for quality. The two in-between dates land right in two of those gaps.

## Whose Dip Is It Anyway?

Then there's the twin. TESS pixels are huge, 21 arcseconds across, and the two stars are 6 arcseconds apart. They land in the same pixel. Their light is blended, and from the light curve alone there's no way of telling which star is dipping.

The pixels can help, though. Subtract the image during the transit from the image just before and after, and what's left is the light that went missing. Its position shows where the dip happened.

![Left: an 11 by 11 pixel TESS image with both stars marked inside the same bright pixel. Right: a zoomed sky map in arcseconds showing TIC 55440696 at the centre, TIC 55440697 about 6 arcseconds to the south-west, and the measured position of the missing light about 4 arcseconds north of TIC 55440696.](../../assets/tess-s109/which-star.png "Left: what TESS sees, both stars inside one pixel. Right: the same spot zoomed in. The orange dot is where the light went missing. It sits 4.3 ± 2.9 arcseconds from TIC 55440696 and about 10 arcseconds from its twin. Inconclusive, but leaning one way.")

The missing light sits 4.3 ± 2.9 arcseconds from TIC 55440696, comfortably consistent. It's about 10 arcseconds from the twin, a 3.6-sigma offset, so the twin is disfavoured. SPOC's own pixel analysis leans the same way. TRICERATOPS, on the other hand, can't really choose: it gives 42% for a planet on TIC 55440696, 58% for a planet on the twin, and about 1% for all the binary scenarios combined. That last number is the encouraging one. Whatever this is, it doesn't look like an eclipsing binary.

There's one more thing that bothers me. The transits last a bit too long for a star of that size: from the shape of the dip, the star comes out two and a half to five times less dense than the catalogue says. That could mean the catalogue is off, or the orbit is eccentric, or the dip is on a different star than we think. It's not a dealbreaker, but it is a yellow flag.

If you'd like to see everything the pipeline looked at, here's its [full vetting sheet for TIC 55440696](/media/tess-s109/vetting-sheet-tic55440696.png): every test, every plot, on one page. Fair warning, it's dense.

So there you have it: a clean, planet-shaped signal, on a star nobody has studied, with an uncertain period and an uncertain host. Better than anything else in 11,000 stars. And by my own rules, not a candidate.

## Can I See It From My Backyard?

A third transit would settle the period, so I did the maths for my Seestar S50 Pro. On 7 January the star is up in the evening from Romania, the whole transit falls in full darkness, and it's a new Moon. Perfect conditions.

And no chance whatsoever. The Seestar's pixels are about 2.3 arcseconds, so the two stars blur into one, and the twin's light dilutes the dip to about 0.1%, a single millimagnitude. On top of that, the atmosphere makes stars twinkle, and through a 50 mm lens that twinkling is huge: about 1.7% per 10-second frame. Averaged over the whole transit, the noise comes out around 0.7 millimagnitudes. The dip would show up at about 1.5 sigma on a perfect night, before counting any of the drifts that real-world photometry brings.

To catch this one, you need something like a 40 cm telescope with sharp images. One that can separate the two stars and measure the 0.23% dip on TIC 55440696 alone. My Seestar is great for galaxies, but it brought a knife to a gunfight.

## Return to Sender

OK, so if I can't confirm it, I can at least report it, right? The plan from day one was to submit anything good as a community candidate (a CTOI) on ExoFOP, the platform the TESS follow-up community uses. A CTOI keeps your name and the date, and if the TESS team later promotes it to a TOI, the link is kept.

This signal was the AI's argument for an exception. The detection is SPOC's, not ours; we only vetted it. And two-transit candidates are normal practice. I agreed, and we wrote the exception down.

Then I went to ExoFOP to make an account, and the account wasn't the problem. Its submission guidelines now say:

> ExoFOP will only allow upload of Community Candidates accepted and published in the refereed literature. The URL link to the paper must be provided.

Uploads also need separate approval. And the short route, a Research Note of the American Astronomical Society, is closed as well: RNAAS no longer accepts notes that "use open data and standard, open source, tools to find transits around stars in data obtained by missions such as TESS and Kepler, presenting them as potential planet candidates". Which is a pretty exact description of this project.

So the outlet the whole plan was built around doesn't exist for unpublished candidates like this one. The AI had planned around it for two weeks without ever checking the current rules. That's on it, and a bit on me for not asking.

What happens next, most likely: SPOC has this signal on its list, and the MIT team will look at it in the coming weeks. If it becomes a TOI, it gets follow-up from people with the right telescopes. That's how the system is supposed to work.

## How Good Are We, Really?

One last question nagged at me: could a home-built pipeline find something the professionals' pipeline misses? So I compared our sector 108 search with SPOC's, star for star.

SPOC flagged 623 stars. We flagged only 373 of them, 60%. We're less sensitive, not more. The 220 signals we found that SPOC didn't were mostly junk, rejected by our own tests. Fifteen got some kind of candidate label, and not one of those was clean.

The injection test tells the same story. We hid 399 fake transits in real sector 108 light curves, ran the search exactly as before, and counted how many came back. Here's what it caught around quiet stars:

| Planet size | Orbit of 0.5 to 2 days | 2 to 5 days | 5 to 13 days |
| --- | --- | --- | --- |
| Earth-sized (0.7 to 1.25 Earth radii) | 3% | 3% | 0% |
| Super-Earth (1.25 to 2) | 17% | 6% | 8% |
| Mini-Neptune (2 to 3) | 43% | 27% | 0% |
| Neptune-sized (3 to 4) | 75% | 33% | 27% |
| Bigger (4 to 6) | 83% | 82% | 31% |

Each cell is based on only 6 to 32 injections, so read them as rough numbers, give or take 10 to 20 points. Around noisier or fainter stars it's much worse: the pipeline found none of the planets smaller than twice the Earth. Long orbits suffer the most, because one sector holds only two or three of their transits. Small planets, in short, mostly slip through. Big ones on tight orbits don't, and those are exactly the ones everybody has already found.

That's not a bad pipeline. It's just the honest answer: on the same data, with the same kind of search, a hobbyist won't beat NASA's pipeline. Where automated searches do miss things is single transits from long-period planets, very active young stars, and combining many sectors to find small planets. Those are different searches, and that's where I'd look next.

## The Good

The discipline held, even when I wanted it not to. The rules were written down before every run, the tests were scored once, and the failures were recorded as failures. When a nice signal showed up, the AI argued for an exception out in the open, and wrote down what it was and why.

It tested itself against the answer key. Checking the pipeline on known planets caught it rejecting real ones for five different reasons, from a missing contamination correction to a too-strict test for dips at the edge of data gaps. None of that would have shown up on unknown stars.

It was fast. The 81 new stars and the 13 two-dip ones were done in 24 minutes on my Mac, light-curve fits, pixel analysis, catalogue cross-matches and false-positive probabilities included.

And it was honest about the yield. It said early on to expect few or no candidates per search, and it said it again when the 81 stars came back empty. No hype, no "planet", no "discovery".

## The Bad

It never checked the outlet. The plan ended in "submit a CTOI" for two weeks, and nobody verified that ExoFOP still takes unpublished community candidates. It doesn't.

The pipeline failed its own exam, twice. The second time by a single planet out of 55, but a fail is a fail.

It's less sensitive than SPOC. On the same stars, it found 60% of SPOC's detections, and nothing new that SPOC had missed.

And the best signal isn't ours. SPOC detected it first, our list of 81 stars came from SPOC's detections, and all we added was the checking. Useful, but not a discovery.

## So, Where Does This Leave Me?

With a lot more respect for how planets actually get found.

Spotting a dip is easy, and an AI can now build a serious vetting pipeline around it in a few days. But turning a dip into a planet takes things no amount of code can replace: telescopes big enough to split two stars 6 arcseconds apart, spectrographs to weigh the companion, and a community with rules about what counts. Those rules are there because a flood of AI-assisted "discoveries" is exactly what they're trying to keep out. Having read the result from the inside, I get it.

As for TIC 55440696, I'll keep an eye on ExoFOP. If it becomes a TOI, I'll update this post. And if it turns out to be a binary after all, I'll update it just the same.

## If You Have a Telescope

If you have access to a 40 cm or larger telescope and some transit photometry experience, here's where to look. Predicted mid-transit times for the 12.3-day period, in UTC. The uncertainty grows from about an hour and a quarter in December to an hour and three quarters by late January. The transit itself lasts about four and a half hours.

| Date | Mid-transit (UTC) | Also predicted by the 6.1-day period |
| --- | --- | --- |
| 26 December 2026 | 12:08 | yes |
| 7 January 2027 | 19:05 | yes |
| 20 January 2027 | 02:02 | yes |

If the period is 6.1 days, there are extra transits halfway between these, for example on 1 January at 15:37 UTC.

| Parameter | Value |
| --- | --- |
| Star | TIC 55440696 (RA 03h 54m 16.7s, Dec −09° 53′ 17″), TESS magnitude 10.5 |
| Neighbour | TIC 55440697, 6.1″ away, TESS magnitude 10.3 |
| Observed transits | BJD 2461327.272 and 2461339.561 (± 0.004) |
| Period | 12.289 ± 0.008 days, or 6.145 days |
| Depth | about 2,300 ppm on TIC 55440696 alone, 4.4 hours long |
| Size if on TIC 55440696 | 3.8 ± 0.4 Earth radii |

This article uses TESS data from the Mikulski Archive for Space Telescopes (MAST), processed by the SPOC pipeline at NASA Ames, and star positions from ESA's Gaia mission. The vetting used TRICERATOPS (Giacalone et al. 2021), Transit Least Squares and batman.
