# Boung Soung Above Khnorng Phsar (បួងសួងលើខ្នងផ្សារ)

An original 30-second Cambodian cinematic fusion score created for **Hanuman at Khnorng Phsar** (`~/khnorng`), inspired by **Vanthan**'s acclaimed **ASEAN Music Showcase 2021** live set featuring Laura Mam ([YouTube reference](https://www.youtube.com/watch?v=DD9aTxqQDQ4)):
- *បួងសួង (Boung Soung — Invitation of the Spirits)* (`~89.5 BPM` half-time / `179 BPM` double-time)
- *យល់សប្ដិ យល់សូង (Yulsop Yulsong — Dream)*
- *Walk With Me*

> **Project integrity:** Zero existing files inside `~/khnorng` were edited. Everything lives solely inside `~/khnorng/vanthan_music/`.

## Generated Files

| File | Specs | Purpose |
|---|---|---|
| `score_vanthan.wav` | 48 kHz, 16-bit stereo, 30.000 s (5.5 MB) | Lossless studio master (drop-in match for `assets/score.wav`) |
| `score_vanthan.mp3` | 48 kHz, 224 kbps stereo, 30.000 s (822 KB) | Web/film build audio (drop-in match for `assets/score.mp3`) |
| `score_vanthan.py` | Pure Python (`numpy` + `scipy`) | Reproducible synthesis & mastering script |
| `stems/01_khmer_leads_khloy_tro.wav` | 48 kHz stereo | Khloy bamboo flute + Tro Sau bowed fiddle |
| `stems/02_khmer_plucked_mallets_chapei_khim_roneat.wav` | 48 kHz stereo | Chapei Dang Veng + Khim hammered dulcimer + Roneat Ek |
| `stems/03_percussion_gongs_sub_bass.wav` | 48 kHz stereo | Skor Thom + Samphor + Chhing + Kong Vong + modern 808 sub |
| `stems/04_acoustic_chords_air_space.wav` | 48 kHz stereo | Live acoustic chords + highland mist pad + mountain wind + stereo space |

## Musical Design & Khmer Instrument Palette

- **Tempo & Sync:** **89.96 BPM** (`179.9 BPM` double-time, matching *Boung Soung* AMS 2021), locked to the exact launch (`1.588s`) and summit touchdown (`28.266s`) markers from `src/path.js` and `src/dancer.js` across 10 bars (40 beats).
- **Scale & Harmony:** D Khmer Pentatonic Minor (`D–F–G–A–C`) woven over modern Vanthan-style modal harmony (`Dm9 → Bbmaj7 → C6/9 → Am7 → Fmaj7/Gm7 → Am7/Csus4 → Dm9 → Bbmaj7 → Gm9/C9sus4 → Bbmaj7/A7sus4 → Dm(add9)`).
- **Traditional Khmer Instruments (Physical Waveguide / Modal / Formant DSP):**
  - **Chapei Dang Veng (ចាប៉ីដងវែង):** Block-vectorized Karplus-Strong plucked lute with horn-pick comb filtering, bridge buzz, hardwood body formants, drone string, and authentic upward Khmer pitch slides.
  - **Khim (ឃឹម):** Vanthan's signature first instrument — paired detuned Karplus-Strong steel string courses with bamboo hammer sparkle and alternating-mallet tremolos.
  - **Roneat Ek (រនាតឯក):** Lead Pinpeat bamboo xylophone in classic staggered octave pairs and cascading Pinpeat rolls.
  - **Khloy (ខ្លុយ):** Breathy Khmer bamboo duct flute with dynamic breath-pressure harmonics, upward pitch scoops, *kbach* grace flicks, and delayed natural vibrato.
  - **Tro Sau (ទ្រសោ):** Two-string bowed Khmer fiddle with coconut/wood formant resonance, legato portamento slides, and expressive bow-pressure phrasing.
  - **Kong Vong Thom (គងវង់ធំ):** Ceremonial bossed bronze gong circle with slow beating bronze shimmer.
  - **Chhing (ឈឹង):** Alternating open ringing *"chhing"* and damped crisp *"chheup"* bronze finger cymbals.
  - **Skor Thom (ស្គរធំ) & Samphor (សំភោរ):** Ceremonial barrel drums + horizontal hand drum (*teung*, *ting*, *tup* articulations) fused with warm modern sub-bass/808 glides and live acoustic guitar strums.

## Choreography Sync Map

| Time | Bar | Hanuman Choreography (`src/dancer.js` / `src/path.js`) | Musical Arrangement |
|---|---|---|---|
| `0.00–1.59s` | Intro | Poised on start rock (`watch` → `load`) | Sacred *Boung Soung* opening: Kong Vong gong bloom, Khim shimmer cascade, solo Khloy call, Chhing count & Samphor roll |
| `1.59–4.26s` | Bar 0 | Launch (`1.56s`), tuck flip & valley open | Skor Thom + 808 launch impact; hypnotic **Chapei Dang Veng** spotlight riff + octave **Roneat Ek** |
| `4.26–6.92s` | Bar 1 | Steep dive down the sunlit ridge | Harmony opens to `Bbmaj7`; **Khloy** enters warmly over sparkling **Khim** arpeggios |
| `6.92–12.26s` | Bars 2–3 | Low Pass #1 (`6.91s` `bankL`) → heroic climb | Full driving Khmer-fusion pocket; **Tro Sau** enters at `9.59s` with soulful upward slide |
| `12.26–14.93s` | Bar 4 | High soaring crest & front hero close-up (`13.6–14.4s`) | *Yulsop Yulsong* Dream Breakdown: drums strip to Kong Vong + Chhing + intimate **Tro Sau / Khloy** call-and-response |
| `14.93–17.60s` | Bar 5 | Mid-air 360° barrel-roll `spin` (`15.59s`) | Dazzling **Roneat Ek** upward Pinpeat cascade + **Khim** tremolo swell + accelerating **Skor Thom / Samphor** fill |
| `17.60–22.93s` | Bars 6–7 | Low Pass #2 skimming the ridge trail | Full Vanthan climax drop: entire Khmer ensemble + deep 808 glides; **Tro Sau** & **Khloy** trade soaring phrases |
| `22.93–28.27s` | Bars 8–9 | Final skyward ascent (`165m`) & summit `tuck` flip (`25.6s`) | **Tro Sau + Khloy** unite in luminous harmony + continuous **Khim** tremolos → dramatic breath-hold at `28.1s` |
| `28.27–30.00s` | Bar 10 | Touchdown on far summit rock (`28.266s`) → final stance | Monumental **Skor Thom + Kong Vong** triad + Chapei tonic ring + descending **Khim** blessing + lingering **Khloy** fade |

## Re-rendering or Swapping Into `~/khnorng` (Manual)

Re-render anytime after tweaking mix or notes:
```bash
python3 ~/khnorng/vanthan_music/score_vanthan.py
~/khnorng/ffmpeg -y -i ~/khnorng/vanthan_music/score_vanthan.wav -c:a libmp3lame -b:a 224k -ar 48000 ~/khnorng/vanthan_music/score_vanthan.mp3
```

When you are ready to test this score in your `~/khnorng` build (backing up your original first):
```bash
cp ~/khnorng/assets/score.wav ~/khnorng/assets/score.orig.wav
cp ~/khnorng/assets/score.mp3 ~/khnorng/assets/score.orig.mp3
cp ~/khnorng/vanthan_music/score_vanthan.wav ~/khnorng/assets/score.wav
cp ~/khnorng/vanthan_music/score_vanthan.mp3 ~/khnorng/assets/score.mp3
```
