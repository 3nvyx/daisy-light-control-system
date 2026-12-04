# Daisy Light Control System: speaker notes

Client presentation to Alex. Slides 1 to 17 take about 9:45. The live demo (18) ends by 13:45, which leaves about a minute for questions (19) before the 15:00 limit.

The ten features follow the approved Statement of Work. Features 1 to 8 are Design mode and 9 to 10 are Operation mode.

**Running the deck in Figma.** Open the template file, go to the page "Daisy Presentation", and click Present (the play button, top right). If Figma asks for a flow, pick "Daisy Presentation". Click or press the right arrow to go to the next slide. Press Esc to leave.

**Signing in on the teacher station.** Blank the projector before you type the Figma password. Use the station's AV mute or blank button, or unplug the display. Unblank only after the deck is open in present mode.

Speakers: S1 = ______  S2 = ______  S3 = ______  S4 = ______ (fill in before rehearsal). Each person speaks for about 2:25 to 2:30.

| Slide | Speaker | Target | Clock at end |
|---|---|---|---|
| 1 Title | S1 | 0:20 | 0:20 |
| 2 Agenda | S1 | 0:20 | 0:40 |
| 3 The project scenario | S1 | 0:50 | 1:30 |
| 4 Design philosophy: two users, two parts | S1 | 0:55 | 2:25 |
| 5 What we built | S2 | 0:40 | 3:05 |
| 6 How it fits together | S2 | 0:40 | 3:45 |
| 7 F1 Google sign in and roles | S2 | 0:30 | 4:15 |
| 8 F2 Bridge and loads | S2 | 0:35 | 4:50 |
| 9 F3 Create a scene | S3 | 0:40 | 5:30 |
| 10 F4 Group lights | S3 | 0:45 | 6:15 |
| 11 F5 Colour and brightness | S3 | 0:35 | 6:50 |
| 12 F6 Save and undo | S3 | 0:30 | 7:20 |
| 13 F7 Lock and protect | S4 | 0:30 | 7:50 |
| 14 F8 Assign scenes to clients | S4 | 0:30 | 8:20 |
| 15 F9 Your scenes | S4 | 0:30 | 8:50 |
| 16 F10 Choose the fade and activate | S4 | 0:30 | 9:20 |
| 17 Recap | S4 | 0:25 | 9:45 |
| 18 Live demo | All | 4:00 | 13:45 |
| 19 Thank you | All | Q&A | by 15:00 |

---

## 1. Title (S1, 0:20, clock 0:20)
- Hi Alex, thanks for having us. We're Daisy Innovations.
- I'm [name], and with me are [names]. Each of us will walk you through one part.

## 2. Agenda (S1, 0:20, clock 0:40)
- First we'll go back over your scenario, then explain how we approached it.
- Then we'll walk through what we built, show it live, and take your questions.

## 3. The project scenario (S1, 0:50, clock 1:30)
- You're a lighting designer. You set up Philips Hue lighting in your clients' homes.
- You told us today's apps get in your way. Grouping lights and building scenes are awkward, and so is choosing colours.
- There's no way to set how long a change takes, and the apps don't look or feel professional.
- Everything you'll see today answers one of these five points.

## 4. Design philosophy: two users, two parts (S1, 0:55, clock 2:25)
- We started by noticing that Daisy has two very different users, so we built it in two parts and kept them apart.
- The first part is for you. It should be a pleasure to design on, with no frustrations. That's eight features, from signing in and setting up the bridge through to building scenes and assigning them to clients.
- The second part is for your client. It should be easy, simple, and something they can use with confidence. That's their scene list, and choosing a fade when they switch.
- A light in a scene only needs to be on or off, with a colour and a brightness, and anything you leave out is off. As you put it, if it's off, it's meant to be off.

## 5. What we built (S2, 0:40, clock 3:05)
- These are the ten features from the Statement of Work we agreed with you, numbered the same way on each slide.
- One to eight are Design mode, the tools you use to build scenes.
- Nine and ten are Operation mode, what your client sees on their phone.

## 6. How it fits together (S2, 0:40, clock 3:45)
- You and your clients use the same web app, on a laptop or a phone.
- Everyone signs in with Google, so there are no new passwords to remember.
- The Daisy cloud keeps every scene in a database and sends commands to the client's Hue Bridge.
- The bridge then changes the lights.

## 7. F1 Google sign in and roles (S2, 0:30, clock 4:15)
- There's one sign in, with your Google account, for everyone.
- Daisy knows your role: designers go straight to Design mode, and clients go straight to Operation mode.
- Your client never sees the design tools.

## 8. F2 Bridge and loads (S2, 0:35, clock 4:50)
- Once the bridge is connected, every load, meaning every light, gets its own unique ID.
- You can rename a load and switch it on or off, and Daisy warns you when a load is unavailable.
- And there's Blink, which flashes a bulb so you can find it in the room. When we showed you, you said you liked it.

## 9. F3 Create a scene (S3, 0:40, clock 5:30)
- Every scene needs a unique name, and Daisy checks it for you as you type.
- You can add an optional description, which your client sees later.
- A scene can use one load, many, or all of them.

## 10. F4 Group lights (S3, 0:45, clock 6:15)
- To make a group, give it a name such as "Pendants" and tick the lights that belong in it.
- Then set one colour and one brightness, and every light in the group follows.
- To be candid: you told us groups should be reusable across a whole venue. Right now a group lives inside its scene and is copied with it. Venue groups are our next step.

## 11. F5 Colour and brightness (S3, 0:35, clock 6:50)
- You pick colour from a colour wheel, so you're choosing by eye, not by number.
- Brightness can be set for a whole group or for a single light.
- And you can preview it on the real lights as you go.

## 12. F6 Save and undo (S3, 0:30, clock 7:20)
- Nothing is saved until you press Save, so you can experiment freely.
- There's a one step undo for the last change.
- If you try to leave with unsaved changes, Daisy reminds you first.

## 13. F7 Lock and protect (S4, 0:30, clock 7:50)
- You asked us to make it hard to accidentally mess things up.
- You can lock a finished scene and unlock it when you need to change it.
- Daisy asks before you delete a scene or exit, and All On and All Off can't be edited or deleted. You called that a safety thing.

## 14. F8 Assign scenes to clients (S4, 0:30, clock 8:20)
- When a scene is ready, find your client by their Google email and pick the scenes they should get.
- If you later delete a scene, Daisy first tells you which clients will lose it.

## 15. F9 Your scenes (S4, 0:30, clock 8:50)
- This is what your client sees on their phone: the scenes you assigned, with your descriptions.
- All On and All Off are at the top, favourites come first, they can search, and they can see which scene is on now.
- That's so they can find the ones they want quickly, at go time.

## 16. F10 Choose the fade and activate (S4, 0:30, clock 9:20)
- The Statement of Work had you, the designer, setting the transition time. When we asked, you told us it's an operational setting, not a scene design setting. So it became the client's choice, made at go time.
- Quick presets cover 0 to 10 minutes. Under 2 minutes it moves in fine 1 second steps, and they can also type an exact time.
- Then one simple fade, and they tap Activate.

## 17. Recap (S4, 0:25, clock 9:45)
- Back to your scenario: every light is identified, and a scene can use one light or many.
- Transitions run from 0 to 10 minutes, scene names are unique, All On and All Off are locked, and design is kept apart from operation.
- Let's show you it working.

## 18. Live demo (All, 4:00, clock 13:45)
- Our demo runs the Daisy web app in the browser at phone size, a small cloud relay, and a Daisy bridge we built on an ESP32 that talks like a Hue Bridge.
- Sign in is a mock of Google sign in with preset demo accounts, so nobody types a password on the projector.
- The bridge drives five LEDs. White LEDs stand in for the colour bulbs in this mockup.
- Before the talk: open the site in Chrome, open Inspect, and switch the device toolbar to an iPhone so the app shows at phone size.
- Suggested run (agree on who drives and who narrates in rehearsal):
  1. Click Sign in with Google and pick the client account. (0:30, clock 10:15)
  2. On the home screen, point out All On, All Off and favourites. (0:30, clock 10:45)
  3. Open a scene, choose a 2 second fade, tap Activate, and watch the LEDs change. (0:45, clock 11:30)
  4. Switch to another scene with a 30 second fade, then change your mind partway through. (1:00, clock 12:30)
  5. Tap All Off, then All On. (0:30, clock 13:00)
  6. Keep 0:45 of buffer for a slow network. Stop by 13:45 at the latest, and never later than 14:00.
- If the demo fails, go back to slides 15 and 16 and talk through them, then move to questions.

## 19. Thank you (All, Q&A, by 15:00)
- Thank you, Alex. We'd love your questions and feedback.
- If you're asked about reusable venue groups, say they're our next step (slide 10).
- If you're asked about transition time, explain that it moved from the designer to the client after your answer (slide 16).
- Keep an eye on the clock and wrap up by 15:00.
