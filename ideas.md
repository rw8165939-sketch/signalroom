# Signal/Room — Design Direction

## Three visual approaches

| Theme Name | Very Brief Intro | Probability |
| --- | --- | --- |
| Analog Afterglow | A warm, late-night community-radio console where physical materials and softly lit displays make listening feel intimate. | 0.07 |
| Broadcast Paper | Editorial station listings, typewriter details, and richly printed ephemera for a tactile music-journal experience. | 0.04 |
| Prism Frequency | A bright, kinetic spectrum of glass panels and clean signal lines, borrowing from contemporary radio dashboards. | 0.09 |

## Chosen approach: Analog Afterglow

### Design Movement

The interface draws from **1970s hi-fi industrial design and contemporary editorial minimalism**. It treats the music player as a tuned radio receiver rather than a generic streaming dashboard.

### Core Principles

1. **Tactile utility:** controls should resemble knobs, sliders, ticker strips, and station labels without becoming decorative pastiche.
2. **Warm contrast:** a deep near-black console lets amber information displays, oxidized-orange accents, and paper-like white labels feel purposeful.
3. **Asymmetric broadcast layout:** the player is composed as a control room with a vertical station rail, an oversized on-air module, and sidecar program listings.
4. **Signal-led hierarchy:** frequency, time, and playback state receive visual priority over conventional card chrome.

### Color Philosophy

The dark graphite base represents the insulated casing of a studio receiver. A **burnt signal orange** is the ownable live-state color, used sparingly for the tuner needle, active listening state, and primary playback action. Warm parchment softens dense song metadata, while a muted sage indicator adds secondary operational feedback without falling into a generic multicolor dashboard palette.

### Layout Paradigm

The desktop page is an **offset control-room composition**: a narrow permanent station rail at left, a two-column main board in the center, and a floating transport deck across the lower edge. On small screens, the rail becomes a compact utility strip and program lists flow below the main on-air module.

### Signature Elements

1. A spectrum/tuner ruler with a glowing needle marks the live state across headers and player transport.
2. A split-flap style “ON AIR” display signals what is playing and anchors the radio identity.
3. Fine halftone grain and thin amber rules give panels the feel of printed broadcast equipment labels.

### Interaction Philosophy

Interactions should feel deliberate and physical. A song starts with a decisive transport control; scrubbing is represented by the tuner rail; secondary actions use calm icon controls. Search results resolve into a program queue rather than a generic content grid.

### Animation

Motion remains understated: the level meter pulses only while audio is playing, the tuner needle eases to a new position over 260ms, and panels enter with a 50ms stagger and a 180ms custom ease-out. No continuous animation is essential to task completion and reduced-motion preferences remove all nonessential movement.

### Typography System

**DM Mono** is used for meters, time, frequency, metadata, and operational language. **Bricolage Grotesque** provides the expressive display hierarchy for artist names and editorial labels. Headings use broad, close tracking at 600–700 weight; metadata stays compact, uppercase, and letter-spaced.

### Brand Essence

**Signal/Room is a private, search-powered listening desk for people who want a radio ritual rather than an algorithmic feed.** Its personality is **attentive, tactile, nocturnal**.

### Brand Voice

Headlines are concise and present-tense; CTAs sound like commands on a studio console; microcopy should make listening feel intentional. Example lines: “Tune into something worth keeping.” and “Search the archive. Stay for the signal.” Generic filler such as “Welcome to our website” and “Get started today” is prohibited.

### Wordmark & Logo

The mark is a bold, text-free **broken-circle signal glyph**: an offset amber ring with a narrow frequency needle cutting through it. The Signal/Room wordmark pairs condensed mono operational lettering with a loose grotesque slash.

### Signature Brand Color

**Signal Orange — #EE6B3A**

## Style Decisions

- Every major viewport includes a functional receiver motif: a tuner ruler, needle, split-flap display, level meter, or labeled hardware strip. Photography is atmosphere, never the sole brand device.
- **ON AIR** is a primary tactile brand object, expressed as a split-flap display with DM Mono operational text and Signal Orange live-state emphasis.
- The header uses the broken-circle amber signal glyph and a clear **Signal/Room** wordmark. “Receiver” remains secondary product/state language only.
