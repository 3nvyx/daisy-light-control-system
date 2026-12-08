# Daisy Light Control System

An app that lets lighting designers build lighting scenes for their clients' Philips Hue lights, and lets clients switch between those scenes.

## Language

### People

**Designer**:
An interior lighting designer who creates **Scenes** and assigns them to **Clients**. Works only in **Design Mode**.
_Avoid_: admin, creator

**Client**:
A home or business owner who operates the **Scenes** assigned to them. Works only in **Operation Mode**.
_Avoid_: customer, end user, Designer's client

### Modes

**Design Mode**:
The part of the app where a **Designer** creates, edits, locks, deletes and assigns **Scenes**. Kept separate from **Operation Mode**.

**Operation Mode**:
The part of the app where a **Client** selects and activates their assigned **Scenes**. A **Client** can never change a **Scene**'s design here.

### Lighting

**Load**:
A single dimmable RGB light, uniquely identified and reached through a **Hue Bridge**.
_Avoid_: light, bulb, device

**Hue Bridge**:
The **Client**'s Philips Hue hub that controls their **Loads**. One per **Client**.

**Scene**:
A uniquely named lighting configuration, made by one **Designer**, that sets which **Loads** are included and each one's on/off state, color and brightness.
_Avoid_: preset, mood, zone

**Default Scene**:
One of the two built-in **Scenes**: _All On_ (full brightness, near-white) and _All Off_. Each applies to every **Load** on the **Client**'s **Hue Bridge**. Always available; can never be edited or deleted.

**Load Group**:
A named set of **Loads** within one **Scene** that share one color and one brightness. A **Load** belongs to at most one **Load Group** per **Scene**, and may be in a different one in another **Scene**.
_Avoid_: light group, zone, room

**Locked Scene**:
A **Scene** that must be unlocked before it can be edited or deleted, to prevent accidental design changes.

**Transition Time**:
How many seconds (0–600, default 2) a **Client**'s lights take to fade into a **Scene**. 0 means no added time beyond what the lights need. Each **Client** keeps their own value per **Scene**.
_Avoid_: fade, delay

**Scene Assignment**:
A **Designer** giving a **Client** access to a **Scene**. Holds that **Client**'s **Transition Time** and favorite flag for the **Scene**.

## Relationships

- A **Designer** creates many **Scenes**; each **Scene** has exactly one **Designer**
- A **Scene** is assigned to many **Clients**, and a **Client** has many **Scenes**, through **Scene Assignments**
- A **Client** owns exactly one **Hue Bridge**; a **Hue Bridge** controls many **Loads**
- A **Scene** includes many **Loads**; a **Load** can be in many **Scenes** with different settings in each
- A **Scene** has many **Load Groups**; deleting a **Load Group** keeps its **Loads** in the **Scene**
- A color or brightness set on a single **Load** overrides its **Load Group**'s value within that **Scene**

## Flagged ambiguities

- "Load group" (use cases) and "light group" (database tables) name the same thing. Resolved: **Load Group**.
