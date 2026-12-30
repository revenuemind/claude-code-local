# READY: install Revenue Mind Video Studio on Windows

Version 1.7. Tested on a clean copy on Linux. Version 1.1 was installed on a real Windows computer. That install found a package version that broke every recording. It is fixed here, and the check in step 4 now transcribes a short recording, so the same kind of fault cannot hide.

Everything lives in one folder: `Desktop\Revenue Mind Video Studio`. The folder can be moved later. After a move, run step 3 again.

## What it needs

| What | Version | Size |
|---|---|---|
| Windows 10 or 11, 64 bit | | about 6 GB free in total |
| Node.js | 22.19 or newer | |
| FFmpeg | 6 or newer | |
| Python | 3.12 (3.10 to 3.13 work) | |
| Git | any | |
| Claude Code, **signed in** | any recent | writes the scripts on the owner's plan |
| Packages of the app | exact versions in `package-lock.json` | 0.9 GB |
| HyperFrames 0.10.75 and its Chrome | set by the app | 0.3 GB |
| faster-whisper 1.2.1, ctranslate2 4.9.5, av 15.1.0 (not 16 or newer) | `rm/python/requirements.txt` | 0.4 GB |
| nvidia-cublas-cu12 12.8.4.1, nvidia-cudnn-cu12 9.10.2.21 (only with an NVIDIA card) | `rm/python/requirements-gpu.txt` | 1.6 GB |
| Narration voice, optional: BlueV3 (`rm\python\requirements-voice.txt`) | `npm run rm:voice`, Python 3.12 or 3.13 | 1 GB |
| Hebrew speech model `ivrit-ai/whisper-large-v3-turbo-ct2` | downloaded in step 3 into `data\models` | 1.6 GB |

With little free space the installer leaves out the graphics card files first and says so. If it stops for space, delete nothing: report it.

## Install

PowerShell, one step at a time. Do not run it as administrator.

**1. Programs.** Check each one first and install only what is missing:

```powershell
node --version; ffmpeg -version | Select-Object -First 1; py -3.12 --version; git --version; claude --version
winget install --id OpenJS.NodeJS.LTS -e --accept-source-agreements --accept-package-agreements
winget install --id Gyan.FFmpeg -e --accept-source-agreements --accept-package-agreements
winget install --id Python.Python.3.12 -e --accept-source-agreements --accept-package-agreements
```

**Claude Code has to be signed in before the studio can write a script.** An old sign-in expires. Run `claude`, and if it asks to sign in, the owner does that (`/login`). Without it the studio opens and builds videos, but a new topic stops with "Claude is signed out".

Open a new PowerShell window after installing, so the new programs are found.

**2. The code**, into the folder that already exists on the Desktop and is empty:

```powershell
cd "$([Environment]::GetFolderPath('Desktop'))\Revenue Mind Video Studio"
git clone --branch rm-video-studio --single-branch https://github.com/revenuemind/claude-code-local.git .
```

**3. Everything else.** It takes a while, mostly downloads. It can be run again at any time and continues from where it stopped:

```powershell
node scripts/rm/setup.mjs
```

It installs the packages, the frame browser and the speech recognition inside the folder, writes `.env.local` with a new random key, builds the dashboard, puts an "RM Video Studio" icon on the Desktop and starts the studio when Windows starts. To leave out the automatic start, add `--no-startup`.

**4. Check, with a real test video:**

```powershell
npm run rm:check -- --video
```

It has to end with `RESULT: ready`. Lines that say `later` are not a fault. The line "Speech recognition test" has to say `OK`, and it also says whether the graphics card or the processor did the work. The video is `data\test-video.mp4`: open it and look that the Hebrew reads right to left, no text is cut, and there is music.

**5. Check the speech recognition** on the words of a real recording (any Hebrew voice file):

```powershell
.\.venv\Scripts\python.exe -X utf8 rm\python\transcribe.py "C:\path\to\recording.m4a" he
```

Step 4 already tested the program itself. This one shows how well it hears the owner. The answer says `"device": "cuda"` when the graphics card is used and `"cpu"` when not. Both are fine.

**6. Open the studio:**

```powershell
npm run rm:open
```

The browser opens on the dashboard, already signed in. From now on the Desktop icon does the same.

**7. One video from a topic, end to end:** write a topic on the first page, press the gold button, and wait for the script. This proves that Claude Code answers from inside the studio. If it says Claude is signed out, open `claude` once, sign in, and press "try again".

## Phone

The owner's own steps, not the installer's: install Tailscale on the computer (`winget install --id Tailscale.Tailscale -e`) and on the phone, and sign in on both with the same account. Then open Settings in the studio, press "open phone access" and scan the code. Only the owner's devices can reach it.

## Posting calendar

Nothing leaves the computer until the owner turns posting on in the calendar, and it is off after every install and every update from an older version. **Never turn it on, connect a network, or press "post now" while installing or testing.** To try it, add a practice account on the networks screen: it goes through every step and sends nothing.

The computer has to be on and online at posting time. A video that is up to an hour late goes out when the computer is back. Anything later waits for the owner. Windows sleep counts as off.

## Daily videos

The first morning after this version is installed, at 05:00, the studio starts to prepare three videos and leaves them on the "Daily videos" page for the owner's yes. It is on by default, because the owner asked for it. The videos come with narration, so **until the voice below is installed the run waits for it and says so on the page**. It looks again every ten minutes. The owner can choose "no voice" there instead. One video at a time, on the owner's Claude plan, no credits, and nothing is published. If the computer was off at 05:00, it starts when the computer is on, until 21:00. It stops by itself when less than 1.5 GB is free, when Claude is signed out or at its limit, and when six videos already wait.

To see it work with the real Claude right after installing: open `http://localhost:3090/daily` and press "Make them now". The page shows what it is doing. Approve, schedule and turn down nothing there: those presses are the owner's.

## Styles and gifts

Every video has a style. **Classic** is the look the studio always had, and it stays the default after an update. **3D** ("תלת ממד") is a second template: the screen above the presenter is a space with depth, a camera moves through it and between scenes, and every word is marked at the moment it is said. It works with an avatar and without one, and it costs nothing more. It takes about twice as long to build. The owner picks the default in Settings, and can change it for one video on its page.

**Gifts** ("מתנות לצופים", in Settings): the owner writes what the gift is, the word viewers write in the comments, and up to three lines on what is inside. From then on every script that the studio writes ends with that gift, and with a few gifts they take turns, in the daily videos too. A script that the owner pasted ends with it only when it says the word. The list is empty after installing: **add nothing there while installing.** The studio shows the gift and does not send it. Sending is set up outside the studio, and until it works the owner should not publish a video that promises it.

## Versions for the networks

After every finished video the studio also makes, on this computer and for free:

- A text for each network, and a thread for X.
- 7 or so vertical pictures (1080x1350) for a carousel, and the same pictures as one PDF for LinkedIn. A carousel is posted by hand.
- A second opening: the same video with its strongest moment in front.

It takes about half a minute. A video from an older version has the button **להכין גרסאות** (Make versions) on its page. Approving a video saves all of these beside it in `Ready to publish`. Videos take turns between the two openings, and the views screen says which one works better once five videos of each kind have numbers.

## Views

The screen **צפיות** (Views) shows only numbers that a network gave or that the owner typed. Before anything is posted it is empty and says what is missing. YouTube, Instagram, Facebook and Vimeo give numbers for free once connected; an account that was connected before version 1.5 has to be connected once more, because reading numbers is another permission. X charges $0.005 for every post it reads, so it is read only on a press that shows the price. Bluesky gives likes only. For all other networks the owner types the number.

## Clients

The screen **לקוחות** (Clients) keeps every client in a workspace of its own: logo, colors, business text, videos, topics, calendar, network accounts and views. Nothing passes between workspaces. The studio takes the colors from the logo, and every new video of that client comes out in them. The owner's own videos look as they did.

- The name at the top of the menu says which workspace is open, and switches between them.
- A new client starts quiet: daily videos and posting are off. All workspaces share the owner's Claude plan and this computer, and videos are made one at a time.
- A client's accounts are connected on the client's own networks screen. An app code that the owner already entered for a network is used for the clients too, and each client signs in with an account of its own.
- Archiving a client deletes nothing. It stops its daily videos and its posting.

## Notice on the phone

Settings, "התראה לטלפון". **Off until the owner turns it on: leave it off while installing.** It uses ntfy, a free app that needs no account. One message says how many videos wait, for all clients together, between 08:00 and 22:00. The messages pass through the ntfy.sh server, so they hold no topic and no client name. A server of the owner's own can be typed there instead. A tap opens the studio only when the phone access above is set up.

## Backup

On from the first start. Once a day the studio saves its database into `data\backups` and keeps the newest five. It is small, and it is skipped when less than 1.2 GB would stay free. In Settings the owner can add a folder on another drive: the videos and recordings are copied there too, and nothing is ever deleted from there. The key that locks the connected accounts is not in the backup, so on a new computer the networks are connected again.

```powershell
npm run rm:restore                 # shows the backups
npm run rm:stop
npm run rm:restore -- <name>       # goes back to one, and keeps what was there before
npm run rm:open
```

## The narration voice

It reads the scripts in Hebrew, on this computer, with no credits and no account. **Install it only after the owner said yes to it**, because it downloads about 1 GB and has a licence of its own:

```powershell
npm run rm:voice
```

It needs 2.5 GB free and Python 3.12 or 3.13. It has its own folder (`.venv-voice`) and does not touch the speech recognition. It checks every file it downloads, then reads a test sentence into `data\voice-test.wav`. It was tested on Linux with a stand-in voice only, so please report: does the test sentence play, is the Hebrew clear, and how many seconds the last lines say it took.

After it: `npm run rm:stop` and `npm run rm:open`, then Settings in the studio, "Studio voice". There are 15 voices, each with a button to hear it. Choosing one is the owner's.

- Licences: the program and the Hebrew reading rules are MIT and Apache 2.0. The voice model is under BigScience OpenRAIL-M: business use is allowed, and what it makes has to say that it was made by AI. The studio does that by itself, in the video ("קול AI") and under the post. The voices are based on LibriTTS-R, CC BY 4.0.
- To use another program that already runs on this computer, such as VoiceStudio: Settings, "Another voice program on this computer". It has to be open while videos are made. The default voice of VoiceStudio is licensed for non-commercial use, so business videos need another engine in it.
- To remove it: `npm run rm:voice -- --remove`.

## Updating

Wait until no video is being built: stopping the studio in the middle makes that video start again from its first step. The update adds tables to the database and removes nothing.

```powershell
npm run rm:stop
git pull
node scripts/rm/setup.mjs
npm run rm:open
```

Videos, recordings and settings stay: they are in `data`, `storage` and `Ready to publish`, which git does not touch.

## If something fails

- `data\studio.log` has the log of the studio.
- Port 3090 taken: put another number in `PORT` in `.env.local`, then run step 3 again.
- Speech recognition says "ran on the processor" although there is an NVIDIA card: the driver is probably too old for CUDA 12. It works on the processor by itself, slower and with the same result. A newer driver from NVIDIA brings the card back, and updating it is the owner's choice.
- To skip the graphics card and save the try each time: put `RM_WHISPER_DEVICE='cpu'` in `.env.local`.
- Remove the icon and the automatic start: `powershell -ExecutionPolicy Bypass -File scripts\rm\shortcuts.ps1 -Node x -Root . -Remove`

## Rules for whoever installs

- Never put keys, passwords, recordings or videos in git. This repository is public.
- Do not commit or push from this computer.
- Never publish, pay, or spend credits. The studio asks the owner for those itself.
