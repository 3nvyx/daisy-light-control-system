-- Daisy demo seed. Runs after schema.sql (fresh tables), inside the same transaction.
--
-- Notes:
-- * CLIENT.GoogleID is NOT NULL UNIQUE, but Google IDs are only known after the first sign-in.
--   The seed stores 'pending:<email>'; the sign-in callback replaces it with the real Google ID.
-- * Every client owns a HUE_BRIDGE row with the same BridgeAddress (one physical demo bridge),
--   and each bridge has its own 5 LOAD rows. A scene's SCENE_LOAD rows therefore exist once per
--   client's loads; the app resolves a scene using only the rows on the signed-in client's bridge.
-- * Each LED on the demo board is one fixed colour, so the demo scenes give every light its own LED's
--   colour and differ only in which lights are on and how bright. They use no LIGHT_GROUP; a light
--   a scene leaves out is simply not in it.

INSERT INTO designer (GoogleID, Email, FirstName, LastName)
VALUES ('pending:envn001@gmail.com', 'envn001@gmail.com', 'Eric', 'Nguyen');

INSERT INTO client (GoogleID, Email, FirstName, LastName) VALUES
  ('pending:lnguyen1509@student.cccd.edu',   'lnguyen1509@student.cccd.edu',   'Eric',         'Nguyen'),
  ('pending:ychen98@student.cccd.edu',       'ychen98@student.cccd.edu',       'Yunting',      'Chen'),
  ('pending:jbryden1@student.cccd.edu',      'jbryden1@student.cccd.edu',      'Jackson',      'Bryden'),
  ('pending:lnguyen1573@student.cccd.edu',   'lnguyen1573@student.cccd.edu',   'Le Quynh Anh', 'Nguyen');

-- One bridge per client, all pointing at the shared demo bridge.
INSERT INTO hue_bridge (ClientID, BridgeAddress, BridgeName, ConnectionStatus, LastSyncDate)
SELECT ClientID, 'daisy-demo-01', 'Demo Hue Bridge', 'Connected', now() FROM client;

-- 5 loads per bridge; HueDeviceID matches the light IDs in docs/demo/bridge-api.md.
INSERT INTO load (BridgeID, HueDeviceID, LoadName)
SELECT b.BridgeID, l.id, l.name
FROM hue_bridge b
CROSS JOIN (VALUES ('1', 'Green LED'), ('2', 'Blue LED'), ('3', 'Red LED'),
                   ('4', 'Yellow LED'), ('5', 'White LED')) AS l (id, name);

INSERT INTO scene (DesignerID, SceneName, Description, IsDefault, IsLocked)
SELECT d.DesignerID, s.name, s.description, s.is_default, s.is_default
FROM designer d
CROSS JOIN (VALUES
  ('All On',        'Every light, full brightness',                    TRUE),
  ('All Off',       'Every light off',                                 TRUE),
  ('Traffic Light', 'Red, yellow and green at full brightness.',       FALSE),
  ('Sunset',        'Red with a softer yellow.',                       FALSE),
  ('Ocean',         'Blue and green with a little white.',             FALSE),
  ('Rainbow',       'All four colours at full brightness, white off.', FALSE)
) AS s (name, description, is_default);

-- Scene loads: only the lights a scene turns on, each in its LED's colour (swatches from the editor's palette).
--   1 Green #34C759   2 Blue #0A84FF   3 Red #FF3B30   4 Yellow #FFD60A   5 White #FFFFFF
CREATE TEMP TABLE seed_scene_load (scene_name TEXT, hue_id TEXT, color CHAR(7), brightness SMALLINT) ON COMMIT DROP;
INSERT INTO seed_scene_load VALUES
  -- Traffic Light: red, yellow, green.
  ('Traffic Light', '3', '#FF3B30', 100),
  ('Traffic Light', '4', '#FFD60A', 100),
  ('Traffic Light', '1', '#34C759', 100),
  -- Sunset: red, with yellow a little lower.
  ('Sunset',        '3', '#FF3B30', 100),
  ('Sunset',        '4', '#FFD60A', 70),
  -- Ocean: blue, green lower, a touch of white.
  ('Ocean',         '2', '#0A84FF', 100),
  ('Ocean',         '1', '#34C759', 60),
  ('Ocean',         '5', '#FFFFFF', 30),
  -- Rainbow: every colour, no white.
  ('Rainbow',       '1', '#34C759', 100),
  ('Rainbow',       '2', '#0A84FF', 100),
  ('Rainbow',       '3', '#FF3B30', 100),
  ('Rainbow',       '4', '#FFD60A', 100);

INSERT INTO scene_load (SceneID, LoadID, Color, Brightness, IsOn)
SELECT sc.SceneID, l.LoadID, s.color, s.brightness, TRUE
FROM seed_scene_load s
JOIN scene sc ON sc.SceneName = s.scene_name
JOIN load l ON l.HueDeviceID = s.hue_id;

-- Every scene (including All On / All Off) assigned to every client.
INSERT INTO scene_assignment (SceneID, ClientID, TransitionTime)
SELECT sc.SceneID, c.ClientID, CASE WHEN sc.SceneName = 'Sunset' THEN 30 ELSE 2 END
FROM scene sc CROSS JOIN client c;
