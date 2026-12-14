<p align="center"><img src=".github/social-preview.png" alt="MAYU ET AL. — friends radio, in sync" width="720"></p>

<p align="center">
  <a href="https://mayabachrach.github.io/radio/"><b>▶ Listen now</b></a> ·
  <a href="https://mayabachrach.github.io/radio/studio/">Music desk</a> ·
  <a href="https://github.com/MayaBachrach/radio/releases">Desktop app</a>
</p>

**MAYU ET AL.** is a tiny radio station for a group of friends. There is no streaming server: every player reads the same schedule (`station.json`) and works out from the clock which song is on and how far into it we are, so everyone hears the same moment.

## Listen

| Where | How |
|---|---|
| **Web** | Open <https://mayabachrach.github.io/radio/> and press Play. |
| **Phone** | Open the site, then *Share → Add to Home Screen* (iPhone) or *Install app* (Android). |
| **Chrome** | Download the `MAYU-Chrome.zip` from the latest [release](https://github.com/MayaBachrach/radio/releases), unzip, open `chrome://extensions`, turn on Developer mode, *Load unpacked*, pick the folder. Music keeps playing after you close the popup. |
| **Desktop** | Download the Windows installer (or the Mac/Linux build) from the latest [release](https://github.com/MayaBachrach/radio/releases). Closing the window keeps the radio playing in the tray. |

## Get your playlist on air

1. Open the [music desk](https://mayabachrach.github.io/radio/studio/), pick a day and hour (Israel time) and paste a Spotify playlist link.
2. It opens a pre-filled GitHub issue — press **Submit new issue**.
3. Collaborators go straight through; anyone else waits for Maya to comment `/approve`.
4. A GitHub Action imports up to 20 songs, adds them to the schedule and redeploys the site. Listeners pick up the change within a minute.

> GitHub Pages and this repository's issues are public. Only publish recordings you have the right to host and broadcast.

## Project layout

```
index.html          the player (website + phone app)
studio/             music desk and upload page
station.json        the schedule: playlists, tracks and weekly time slots
sw.js               offline cache for the phone app
worker/             Cloudflare upload service (see worker/README.md)
extension/          shared player UI + audio engine, also the Chrome extension
desktop/            Electron wrapper → Windows / Mac / Linux installers
tools/              Python: import a Spotify playlist, publish MP3s, handle airtime issues
media/              published MP3s
tests/              unit tests and browser smoke tests
```

## Develop

```bash
python -m http.server 8000             # website at http://localhost:8000
python -m unittest discover -s tests   # scheduling / request tests
cd desktop && npm install && npm start # desktop app
cd desktop && npm run dist             # build installers into desktop/dist
```

Publishing a local folder of MP3s you have rights to:

```bash
python tools/publish_playlist.py --source "/path/to/Playlist" --name "Maya" --confirm-rights [--push]
```

Design credit: inspired by the Winamp *Classified* skin by Sven Kistner (classic version by Zarko Jovic and GuidoD, edited by Wildrose-Wally).
